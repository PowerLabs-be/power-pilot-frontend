// Rebuilds translations/frontend/*.json, which upstream keeps in Lokalise, from
// upstream's own published release. No token needed, and because both files are
// pinned by SHA-256 in brand/upstream.json the texts match the tag exactly.

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { list } from "tar";
import { mergeTranslations } from "../build-scripts/gulp/merge-translations.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const downloadDir = join(root, "translations/upstream");
const outDir = join(root, "translations/frontend");

const readJson = async (path) =>
  JSON.parse(await readFile(join(root, path), "utf-8"));

const pin = await readJson("brand/upstream.json");

const pyproject = await readFile(join(root, "pyproject.toml"), "utf-8");
if (!pyproject.includes(`"${pin.version}"`)) {
  throw new Error(
    `brand/upstream.json is for ${pin.version}, pyproject.toml is not. Update the version and both SHA-256 values.`
  );
}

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

const BUILT_FILE =
  /static\/translations\/(?:.+\/)?([A-Za-z0-9-]+)-[0-9a-f]{32}\.json$/;

// Collects the flat texts per language from the built files in a tarball.
const readBuilt = async (file, languages, prefix = "") => {
  await list({
    file,
    filter: (path) => BUILT_FILE.test(path),
    onReadEntry: (entry) => {
      const language = entry.path.match(BUILT_FILE)[1];
      const chunks = [];
      entry.on("data", (chunk) => chunks.push(chunk));
      entry.on("end", () => {
        const texts = (languages[language] ??= {});
        for (const [key, value] of Object.entries(
          JSON.parse(Buffer.concat(chunks).toString("utf-8"))
        )) {
          texts[prefix + key] = value;
        }
      });
    },
  });
};

const isTree = (value) => typeof value === "object" && value !== null;

const leaves = function* (tree, path = []) {
  for (const [key, value] of Object.entries(tree)) {
    if (isTree(value)) {
      yield* leaves(value, [...path, key]);
    } else {
      yield [[...path, key], value];
    }
  }
};

const flatten = (tree) =>
  Object.fromEntries([...leaves(tree)].map(([path, v]) => [path.join("."), v]));

await mkdir(downloadDir, { recursive: true });

const languages = {};
const appName = `home_assistant_frontend-${pin.version}.tar.gz`;
await readBuilt(
  await release(appName, pin.sha256.app, async () => {
    const info = JSON.parse(
      await get(
        `https://pypi.org/pypi/home-assistant-frontend/${pin.version}/json`
      )
    );
    return info.urls.find(({ filename }) => filename === appName).url;
  }),
  languages
);
const landingPageName = `home_assistant_frontend_landingpage-${pin.version}.tar.gz`;
await readBuilt(
  await release(
    landingPageName,
    pin.sha256.landing_page,
    () =>
      `https://github.com/home-assistant/frontend/releases/download/${pin.version}/${landingPageName}`
  ),
  languages,
  "landing-page."
);

// The release must belong to the English source in this checkout.
const { en: english, ...others } = languages;
const paths = new Map(
  [...leaves(await readJson("src/translations/en.json"))].map(([path]) => [
    path.join("."),
    path,
  ])
);
const unknown = [...paths.keys()].filter((key) => !(key in english));
if (unknown.length || Object.keys(english).length !== paths.size) {
  throw new Error(
    `The release does not match src/translations/en.json, for example ${unknown.slice(0, 3)}`
  );
}

const setPath = (tree, path, value) => {
  const last = path.at(-1);
  let node = tree;
  for (const part of path.slice(0, -1)) {
    node = node[part] ??= {};
  }
  node[last] = value;
};

const englishTree = {};
for (const [key, path] of paths) {
  setPath(englishTree, path, english[key]);
}

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

// Parents first: the build merges pt.json before pt-BR.json, so a text only
// belongs in pt-BR.json when it differs from English *merged with* pt.json.
const written = {};
const parentTrees = (language) => {
  const tags = language.split("-");
  return tags
    .slice(1)
    .map((_tag, i) => written[tags.slice(0, i + 1).join("-")])
    .filter(Boolean);
};
const merged = (trees) =>
  flatten(mergeTranslations(structuredClone(englishTree), trees, true));

let differences = 0;
for (const language of Object.keys(others).sort(
  (a, b) => a.split("-").length - b.split("-").length || (a < b ? -1 : 1)
)) {
  const built = others[language];
  const parents = parentTrees(language);
  const inherited = merged(parents);
  const tree = {};
  for (const [key, path] of paths) {
    if (built[key] && built[key] !== inherited[key]) {
      setPath(tree, path, built[key]);
    }
  }
  written[language] = tree;

  const rebuilt = merged([...parents, tree]);
  const wrong = [...paths.keys()].filter((key) => rebuilt[key] !== built[key]);
  if (wrong.length) {
    differences += wrong.length;
    console.error(`${language}: ${wrong.length} texts differ, ${wrong[0]}`);
  }
}
if (differences) {
  throw new Error("The recovered translations do not match the release");
}

await Promise.all(
  Object.entries(written).map(([language, tree]) =>
    writeFile(
      join(outDir, `${language}.json`),
      `${JSON.stringify(tree, null, 2)}\n`
    )
  )
);
console.log(
  `Recovered ${Object.keys(written).length} languages into ${basename(root)}/translations/frontend, identical to the release`
);
