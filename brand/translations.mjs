// Turns the upstream texts into Power Pilot texts while the translations are
// built. Every language and the landing page pass through here, so
// src/translations/en.json stays the upstream file. See brand/README.md.

import { readFileSync } from "node:fs";

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf-8"));

const RULES = readJson("rules.json");

const keyList = (groups) => new Set(Object.values(groups).flat());

export const KEEP = keyList(RULES.keep);
export const KEEP_FIRST = keyList(RULES.keepFirst);
export const OWN_TEXTS = readJson("own-texts.json");

const CLOUD =
  /Nabu[ \u00a0-]?Casa|Home[ \u00a0-]Assistant[ \u00a0-](?:Link|Cloud)/i;

// Upstream's translators also wrote "Home assistant", "Home Assistent" and a
// few typos. Lowercase with a hyphen is left alone, that is a web address.
// French has "d'Home Assistant", but "de Power Pilot". Core has the same rule.
const nameRegExp = (exception) =>
  new RegExp(
    `(?:\\b([Dd])['’])?(?:Home([ \\u00a0-])|home([ \\u00a0]))${exception}` +
      "[Aa]ssis(?:tatnt|tatn|tant|tent|tance|ten|tat|tan|ant)",
    "g"
  );
const NAME = nameRegExp(`(?!Assistant[ \\u00a0-](?:${RULES.productNames}))`);
const FIRST_NAME = nameRegExp("");
const PRODUCT = new RegExp(
  `Home[ \\u00a0-]Assistant[ \\u00a0-](?:${RULES.productNames})`
);
const NAME_ONE_WORD = /\bHomeassistant\b/g;
const NAME_POLISH_LOCATIVE = /Home([ \u00a0-])Assistancie/g;

/**
 * Replaces the product name in a text. With `keepFirst` the first name stays,
 * unless the text has a longer product name: that one always stays.
 */
export const brandText = (text, keepFirst = false) => {
  if (keepFirst && !PRODUCT.test(text)) {
    const [first] = text.matchAll(FIRST_NAME);
    const end = first ? first.index + first[0].length : 0;
    return text.slice(0, end) + brandText(text.slice(end));
  }
  return text
    .replace(NAME_POLISH_LOCATIVE, "Power$1Pilocie")
    .replace(
      NAME,
      (_match, d, upper, lower) =>
        `${d ? `${d}e ` : ""}Power${upper ?? lower}Pilot`
    )
    .replace(NAME_ONE_WORD, "Power Pilot");
};

/** Our own text for a language, or nothing when the upstream text is fine. */
const ownText = (path, language) => {
  const texts = OWN_TEXTS[path];
  return texts?.[language] ?? texts?.[language.split("-")[0]] ?? texts?.en;
};

const isTree = (value) => typeof value === "object" && value !== null;

const KEY_REFERENCE = /\[%key:([^%]+)%\]/;

export const resolveReference = (text, root) =>
  text.replace(KEY_REFERENCE, (_match, key) =>
    key.split("::").reduce((tree, part) => tree[part], root)
  );

/** Paths of all texts that name the cloud service in the English source. */
export const cloudKeys = (english, tree = english, prefix = "") =>
  Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix + key;
    if (isTree(value)) {
      return cloudKeys(english, value, `${path}.`);
    }
    return !KEEP.has(path) && CLOUD.test(resolveReference(value, english))
      ? [path]
      : [];
  });

const CLOUD_KEYS = new Set(cloudKeys(readJson("../src/translations/en.json")));

/**
 * Applies the brand rules to the (nested) texts of one language.
 *
 * A text that names the cloud service becomes empty. The English source
 * decides that, not the text itself: some languages translate the name of the
 * service (Turkish "Home Assistant Bağlan"), and a plain search misses those.
 */
export const brandTranslations = (
  data,
  language,
  cloud = CLOUD_KEYS,
  prefix = ""
) =>
  Object.fromEntries(
    Object.entries(data).map(([key, value]) => {
      const path = prefix + key;
      if (isTree(value)) {
        return [key, brandTranslations(value, language, cloud, `${path}.`)];
      }
      const own = ownText(path, language);
      if (own !== undefined) {
        return [key, own];
      }
      if (typeof value !== "string" || KEEP.has(path)) {
        return [key, value];
      }
      if (cloud.has(path) || CLOUD.test(value)) {
        return [key, ""];
      }
      return [key, brandText(value, KEEP_FIRST.has(path))];
    })
  );
