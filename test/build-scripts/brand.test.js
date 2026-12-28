/**
 * @vitest-environment node
 */

import { describe, expect, it } from "vitest";
import {
  brandText,
  brandTranslations,
  cloudKeys,
  KEEP,
  KEEP_FIRST,
  OVERRIDE,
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

  it("uses our own text in every language", () => {
    const [[key, texts]] = Object.entries(OVERRIDE);
    const path = key.split(".");
    const tree = path.reduceRight((value, part) => ({ [part]: value }), "x");
    const result = (language) =>
      flatten(brandTranslations(tree, language))[0][1];
    expect(result("nl")).toBe(texts.nl);
    expect(result("de-CH")).toBe(texts.de);
    expect(result("sv")).toBe(texts.en);
  });
});

describe("rules for the current English source", () => {
  const source = new Map(flatten(english));
  const branded = flatten(brandTranslations(english, "en"));

  it("only names texts that exist", () => {
    const keys = [...KEEP, ...KEEP_FIRST, ...Object.keys(OVERRIDE)];
    expect(keys.filter((key) => !source.has(key))).toEqual([]);
  });

  it("does not change placeholders", () => {
    const placeholders = (text) => text.match(/\{\w+/g) ?? [];
    for (const [key, text] of branded) {
      if (text && !(key in OVERRIDE)) {
        expect(placeholders(text)).toEqual(placeholders(source.get(key)));
      }
    }
  });

  it("changes nothing the second time", () => {
    const once = brandTranslations(english, "en");
    expect(brandTranslations(once, "en")).toEqual(once);
  });
});
