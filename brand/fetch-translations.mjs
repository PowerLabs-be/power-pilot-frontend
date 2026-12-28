// Rebuilds translations/frontend/*.json, which upstream keeps in Lokalise, from
// upstream's own published release. No token needed, and because both files are
// pinned by SHA-256 in brand/upstream.json the texts match the tag exactly.
//
//   node brand/fetch-translations.mjs                   rebuild the translations
//   node brand/fetch-translations.mjs --pin 20261223.0  pin another version
//
// A text that we changed or added in src/translations/en.json has no upstream
// translation, or worse, one that belongs to the old English. It gets ours from
// brand/own-texts.json, or else our English.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  glob,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { recoverTranslations } from "./recover-translations.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const downloadDir = join(root, "translations/upstream");
const outDir = join(root, "translations/frontend");

const readJson = async (path) =>
  JSON.parse(await readFile(join(root, path), "utf-8"));

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

const get = async (url, attempts = 4) => {
  for (let attempt = 1; ; attempt++) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`${url}: HTTP ${response.status}`);
      }
      // eslint-disable-next-line no-await-in-loop
      return Buffer.from(await response.arrayBuffer());
    } catch (err) {
      if (attempt === attempts) {
        throw err;
      }
      console.warn(`${err.message}, trying again`);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => {
        setTimeout(resolve, attempt * 5000);
      });
    }
  }
};

const appName = (version) => `home_assistant_frontend-${version}.tar.gz`;
const landingPageName = (version) =>
  `home_assistant_frontend_landingpage-${version}.tar.gz`;

// What PyPI knows about the release file with the app.
const appInfo = async (version) => {
  const { urls } = JSON.parse(
    await get(`https://pypi.org/pypi/home-assistant-frontend/${version}/json`)
  );
  return urls.find(({ filename }) => filename === appName(version));
};
const landingPageUrl = (version) =>
  `https://github.com/home-assistant/frontend/releases/download/${version}/${landingPageName(version)}`;

// Returns the path of a release file, downloaded once and always checked.
const release = async (name, checksum, getUrl) => {
  const path = join(downloadDir, name);
  if (!existsSync(path)) {
    const url = await getUrl();
    console.log(`Downloading ${url}`);
    await writeFile(`${path}.part`, await get(url));
    await rename(`${path}.part`, path);
  }
  const actual = sha256(await readFile(path));
  if (actual !== checksum) {
    throw new Error(`${path}: SHA-256 is ${actual}, expected ${checksum}`);
  }
  return path;
};

if (process.argv[2] === "--pin") {
  const version = process.argv[3];
  const { prerelease, assets } = JSON.parse(
    await get(
      `https://api.github.com/repos/home-assistant/frontend/releases/tags/${version}`
    )
  );
  // Upstream makes no landing page for a beta. The pin is then empty, and the
  // landing page English.
  const landingPage = assets.find(
    ({ name }) => name === landingPageName(version)
  );
  if (!landingPage && !prerelease) {
    throw new Error(`Upstream is still building ${version}, try again later`);
  }
  if (!landingPage) {
    console.warn(
      `${version} is a beta. Test with it, but do not publish: brand/build.sh stops because the landing page is only in English.`
    );
  }
  const pin = {
    version,
    build: 1,
    sha256: {
      app: (await appInfo(version)).digests.sha256,
      landing_page: landingPage?.digest.replace("sha256:", "") ?? null,
    },
  };
  await writeFile(
    join(root, "brand/upstream.json"),
    `${JSON.stringify(pin, null, 2)}\n`
  );
  process.exit();
}

const pin = await readJson("brand/upstream.json");

const pyproject = await readFile(join(root, "pyproject.toml"), "utf-8");
if (!pyproject.includes(`"${pin.version}"`)) {
  throw new Error(
    `brand/upstream.json is for ${pin.version}, pyproject.toml is not. Update with brand/upstream.sh, not by hand.`
  );
}

const BUILT_FILE = /([A-Za-z0-9-]+)-[0-9a-f]{32}\.json$/;

// Collects the flat texts per language from the built files in a tarball. With
// the tar of the system, because the npm package changes with every version.
const readBuilt = async (file, languages, prefix = "") => {
  const folder = await mkdtemp(join(tmpdir(), "translations-"));
  execFileSync("tar", ["-xzf", file, "-C", folder]);
  for await (const path of glob("**/static/translations/**/*.json", {
    cwd: folder,
  })) {
    const texts = (languages[path.match(BUILT_FILE)[1]] ??= {});
    for (const [key, value] of Object.entries(
      JSON.parse(await readFile(join(folder, path), "utf-8"))
    )) {
      texts[prefix + key] = value;
    }
  }
  await rm(folder, { recursive: true });
};

await mkdir(downloadDir, { recursive: true });

const languages = {};
await readBuilt(
  await release(
    appName(pin.version),
    pin.sha256.app,
    async () => (await appInfo(pin.version)).url
  ),
  languages
);
if (pin.sha256.landing_page) {
  await readBuilt(
    await release(landingPageName(pin.version), pin.sha256.landing_page, () =>
      landingPageUrl(pin.version)
    ),
    languages,
    "landing-page."
  );
}

const source = await readJson("src/translations/en.json");
if (!pin.sha256.landing_page) {
  delete source["landing-page"];
}
const { translations, own } = recoverTranslations(source, languages);

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

await Promise.all(
  Object.entries(translations).map(([language, tree]) =>
    writeFile(
      join(outDir, `${language}.json`),
      `${JSON.stringify(tree, null, 2)}\n`
    )
  )
);
console.log(
  `Recovered ${Object.keys(translations).length} languages into ${basename(root)}/translations/frontend, identical to the release except ${own.length} own texts`
);
