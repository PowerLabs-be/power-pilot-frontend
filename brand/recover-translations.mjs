// Turns the texts of a built release back into the files that upstream gets from
// Lokalise: only what differs from English, and never a translation of an
// English text that we changed. See fetch-translations.mjs.

import { mergeTranslations } from "../build-scripts/gulp/merge-translations.js";
import { OWN_TEXTS, resolveReference } from "./translations.mjs";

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

const setPath = (tree, path, value) => {
  const last = path.at(-1);
  let node = tree;
  for (const part of path.slice(0, -1)) {
    node = node[part] ??= {};
  }
  node[last] = value;
};

/**
 * @param source the nested texts of src/translations/en.json
 * @param languages the flat texts of the release, per language
 * @returns the nested translations per language, and the keys of our own texts
 */
export const recoverTranslations = (
  source,
  { en: released, ...languages },
  ownTexts = OWN_TEXTS
) => {
  const paths = new Map();
  const english = {};
  const englishTree = {};
  for (const [path, text] of leaves(source)) {
    const key = path.join(".");
    paths.set(key, path);
    english[key] = resolveReference(text, source);
    setPath(englishTree, path, english[key]);
  }

  // Asking for every text by name also notices an en.json that went wrong in an
  // update: otherwise those texts would be English for everybody.
  const own = new Set(
    [...paths.keys()].filter((key) => english[key] !== released[key])
  );
  const unknown = [...own].filter((key) => !(key in ownTexts));
  if (unknown.length) {
    throw new Error(
      `${unknown.length} texts in src/translations/en.json are not from this version of Home Assistant: ${unknown.slice(0, 10).join(", ")}.\n` +
        "Did you write them? Add them to brand/own-texts.json with your translation, for example\n" +
        `  "${unknown[0]}": { "nl": "..." }`
    );
  }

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
  for (const language of Object.keys(languages).sort(
    (a, b) => a.split("-").length - b.split("-").length || (a < b ? -1 : 1)
  )) {
    const built = languages[language];
    const parents = parentTrees(language);
    const inherited = merged(parents);
    const tree = {};
    for (const [key, path] of paths) {
      if (!own.has(key) && built[key] && built[key] !== inherited[key]) {
        setPath(tree, path, built[key]);
      }
    }
    written[language] = tree;

    const rebuilt = merged([...parents, tree]);
    const wrong = [...paths.keys()].filter(
      (key) => rebuilt[key] !== (own.has(key) ? english[key] : built[key])
    );
    if (wrong.length) {
      differences += wrong.length;
      console.error(`${language}: ${wrong.length} texts differ, ${wrong[0]}`);
    }
  }
  if (differences) {
    throw new Error("The recovered translations do not match the release");
  }
  return { translations: written, own: [...own] };
};
