/**
 * @vitest-environment node
 */

import { execFileSync } from "node:child_process";
import { IntlMessageFormat } from "intl-messageformat";
import { afterEach, describe, expect, it } from "vitest";
import { recoverTranslations } from "../../brand/recover-translations.mjs";
import {
  brandText,
  brandTranslations,
  cloudKeys,
  KEEP,
  KEEP_FIRST,
  OWN_TEXTS,
} from "../../brand/translations.mjs";
import english from "../../src/translations/en.json";

// Protects the texts of all 67 languages: nobody reads those after an upstream
// update, and a wrong rule shows up as an empty label or as the cloud service
// under our own name.

const flatten = (tree, prefix = "") =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "object"
      ? flatten(value, `${prefix}${key}.`)
      : [[prefix + key, value]]
  );

describe("brandText", () => {
  it.each([
    ["Home Assistant herstarten?", "Power Pilot herstarten?"],
    ["je Home Assistant-instantie", "je Power Pilot-instantie"],
    ["deine Home-Assistant-Instanz", "deine Power-Pilot-Instanz"],
    ["Home\u00a0Assistant", "Power\u00a0Pilot"],
    ["instancji Home Assistanta", "instancji Power Pilota"],
    ["w Home Assistancie", "w Power Pilocie"],
    ["Home assistantin asetukset", "Power Pilotin asetukset"],
    ["les journaux d'Home Assistant", "les journaux de Power Pilot"],
    ["D’Home\u00a0Assistant", "De Power\u00a0Pilot"],
  ])("replaces the name in %s", (text, expected) => {
    expect(brandText(text)).toBe(expected);
  });

  it.each([
    "https://www.home-assistant.io/docs",
    "homeassistant",
    "{home_assistant} backup",
    "Home Assistant Yellow",
    "Home Assistant Connect ZBT-2",
    "Home Assistant Companion-app",
    "vun d'Home Assistant Companion App",
  ])("leaves %s alone", (text) => {
    expect(brandText(text)).toBe(text);
  });

  it("does not take Bluetooth for the product Blue", () => {
    expect(brandText("Home Assistant Bluetooth")).toBe("Power Pilot Bluetooth");
  });

  it.each([
    [
      "The Home Assistant app connects to Home Assistant",
      "The Home Assistant app connects to Power Pilot",
    ],
    [
      "Give the Home Assistant Companion app access to Home Assistant",
      "Give the Home Assistant Companion app access to Power Pilot",
    ],
    [
      "l'accesso a Home Assistant all'app Home Assistant Companion",
      "l'accesso a Power Pilot all'app Home Assistant Companion",
    ],
  ])("can leave the name of the app alone in %s", (text, expected) => {
    expect(brandText(text, true)).toBe(expected);
    expect(brandText(expected, true)).toBe(expected);
  });
});

describe("brandTranslations", () => {
  const source = {
    title: "Home Assistant Link",
    copy: "[%key:title%]",
    other: "Home Assistant",
  };
  const cloud = new Set(cloudKeys(source));

  it("finds cloud texts in the English source, also through references", () => {
    expect([...cloud]).toEqual(["title", "copy"]);
  });

  it("empties a cloud text whose translation does not show the name", () => {
    expect(
      brandTranslations(
        {
          title: "Home Assistant Bağlan",
          copy: "Bağlan aboneliği",
          other: "Home Assistant'ı yeniden başlat",
        },
        "tr",
        cloud
      )
    ).toEqual({ title: "", copy: "", other: "Power Pilot'ı yeniden başlat" });
  });

  it("empties a cloud text that only one translation has", () => {
    expect(
      brandTranslations({ other: "Home Assistant Cloud" }, "ar", cloud)
    ).toEqual({ other: "" });
  });
});

describe("check_build.py", () => {
  const python = (code, ...args) =>
    execFileSync(
      "python3",
      ["-c", `from check_build import *\n${code}`, ...args],
      {
        cwd: new URL("../../brand", import.meta.url),
        encoding: "utf-8",
      }
    ).trim();

  // Texts as the build makes them, in the language that says it like that
  const problem = (language, text) =>
    python("print(text_problem('some.key', *sys.argv[1:]))", text, language);

  it.each([
    ["fr", "lorsqu'Home Assistant démarre"],
    ["ca", "l’Home Assistant"],
    ["it", "all'Home Assistant"],
    ["it", "la versione d'Home Assistant"],
  ])("stops at a wrong word before the name in %s: %s", (language, text) => {
    expect(problem(language, brandText(text))).toMatch(/^wrong word/);
  });

  it.each([
    ["fr", "la version d'Home Assistant"],
    ["ca", "la versió d'Home Assistant"],
    ["it", "la versione di Home Assistant"],
    ["tr", "Home Assistant'ı yeniden başlat"],
    ["en", "Open 'Home Assistant'"],
  ])("accepts %s: %s", (language, text) => {
    expect(problem(language, brandText(text))).toBe("None");
  });

  it("says what to do with a new name in the code", () => {
    const errors = (code) =>
      python(
        "check = Check('test', {'a.js': sys.argv[1].encode()}); check.code();" +
          "print(*check.errors, sep='\\n')",
        code
      );
    expect(errors('v="Some new Home Assistant thing"')).toMatch(/nameInCode/);
    expect(errors('v="Some new Power Pilot thing"')).toBe("");
  });

  it("stops at our own image at an address of upstream", () => {
    const errors = (code) =>
      python(
        `
root = HERE.parent / "public"
files = {}
for path in (root / "static/power-pilot").rglob("*"):
    if path.is_file():
        name = path.relative_to(root).as_posix()
        files[name] = files[name.replace("power-pilot/", "")] = path.read_bytes()
check = Check("test", {**files, "a.js": sys.argv[1].encode()})
check.images("public")
print(*check.errors, sep="\\n")`,
        code
      );
    expect(errors('src="/static/icons/favicon.ico"')).toMatch(
      /^static\/icons\/favicon\.ico can still be the image of Home Assistant/
    );
    expect(errors('src="/static/power-pilot/icons/favicon.ico"')).toBe("");
  });
});

describe("our own texts", () => {
  const tree = { title: "Upstream" };

  afterEach(() => {
    delete OWN_TEXTS.title;
  });

  it("uses our English where we have no translation", () => {
    OWN_TEXTS.title = { en: "Ours", nl: "Van ons" };
    const title = (language) => brandTranslations(tree, language).title;
    expect(title("en")).toBe("Ours");
    expect(title("nl")).toBe("Van ons");
    expect(title("nl-BE")).toBe("Van ons");
    expect(title("sv")).toBe("Ours");
  });

  it("can replace one translation only", () => {
    OWN_TEXTS.title = { nl: "Beter" };
    expect(brandTranslations(tree, "nl").title).toBe("Beter");
    expect(brandTranslations(tree, "sv").title).toBe("Upstream");
  });
});

describe("recoverTranslations", () => {
  const release = {
    en: { "a.old": "Old", "a.copy": "Old", same: "Same" },
    nl: { "a.old": "Oud", "a.copy": "Oud", same: "Zelfde" },
    pt: { "a.old": "Velho", "a.copy": "Velho", same: "Igual" },
    "pt-BR": { "a.old": "Antigo", "a.copy": "Old", same: "Igual" },
  };
  const source = {
    a: { old: "New", copy: "[%key:a::old%]", added: "Added" },
    same: "Same",
  };

  it("never keeps the translation of an English text that we changed", () => {
    const ours = { "a.old": {}, "a.copy": {}, "a.added": { nl: "Nieuw" } };
    expect(recoverTranslations(source, release, ours)).toEqual({
      translations: {
        nl: { same: "Zelfde" },
        pt: { same: "Igual" },
        "pt-BR": {},
      },
      own: ["a.old", "a.copy", "a.added"],
    });
  });

  it("stops at a text that is not in the release and not ours", () => {
    expect(() =>
      recoverTranslations(source, release, { "a.old": {}, "a.copy": {} })
    ).toThrow(/a\.added/);
  });
});

describe("rules for the current English source", () => {
  const source = new Map(flatten(english));
  const branded = flatten(brandTranslations(english, "en"));

  it("only names texts that exist", () => {
    const keys = [...KEEP, ...KEEP_FIRST, ...Object.keys(OWN_TEXTS)];
    expect(keys.filter((key) => !source.has(key))).toEqual([]);
  });

  it("has no empty own text and no wrong placeholder in one", () => {
    const placeholders = (text, language) => {
      const names = new Set();
      const collect = (parts) => {
        for (const { type, value, options, children } of parts) {
          if (type !== 0 && value) {
            names.add(value);
          }
          collect(children ?? []);
          Object.values(options ?? {}).forEach((o) => collect(o.value));
        }
      };
      collect(new IntlMessageFormat(text, language).getAst());
      return [...names].sort();
    };
    for (const [key, texts] of Object.entries(OWN_TEXTS)) {
      const expected = placeholders(texts.en ?? source.get(key), "en");
      for (const [language, text] of Object.entries(texts)) {
        expect(text, `${key} ${language}`).toBeTruthy();
        expect(placeholders(text, language), `${key} ${language}`).toEqual(
          expected
        );
      }
    }
  });

  it("does not change placeholders", () => {
    const placeholders = (text) => text.match(/\{\w+/g) ?? [];
    for (const [key, text] of branded) {
      if (text && !(key in OWN_TEXTS)) {
        expect(placeholders(text)).toEqual(placeholders(source.get(key)));
      }
    }
  });

  it("changes nothing the second time", () => {
    const once = brandTranslations(english, "en");
    expect(brandTranslations(once, "en")).toEqual(once);
  });
});
