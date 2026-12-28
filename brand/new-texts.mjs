// Lists what a person has to judge in the English texts of a new version:
//
//   node brand/new-texts.mjs 20261125.7 20261223.0
//
// The build renames the product in every text. It can not know that a new text
// means the phone app or the website, or that an own text is out of date.

import { execFileSync } from "node:child_process";
import {
  brandTranslations,
  cloudKeys,
  KEEP,
  KEEP_FIRST,
  OWN_TEXTS,
} from "./translations.mjs";

const read = (version, branded) => {
  const english = JSON.parse(
    execFileSync("git", ["show", `${version}:src/translations/en.json`], {
      maxBuffer: 2 ** 26,
    })
  );
  const cloud = new Set(cloudKeys(english));
  const texts = {};
  const collect = (tree, prefix) => {
    for (const [key, value] of Object.entries(tree)) {
      if (typeof value === "object") {
        collect(value, `${prefix}${key}.`);
      } else {
        texts[prefix + key] = value;
      }
    }
  };
  collect(branded ? brandTranslations(english, "en", cloud) : english, "");
  return texts;
};

const [oldVersion, newVersion] = process.argv.slice(2);
const before = read(oldVersion);
const after = read(newVersion);
const shown = read(newVersion, true);

for (const [key, text] of Object.entries(after)) {
  if (text === before[key]) {
    continue;
  }
  if (key in OWN_TEXTS) {
    console.log(`own text, upstream changed it: ${key}: ${text}`);
  } else if (KEEP.has(key) || KEEP_FIRST.has(key)) {
    console.log(`keeps the name, upstream changed it: ${key}: ${text}`);
  } else if (shown[key] !== text) {
    console.log(
      `${shown[key] ? "renamed" : "cloud service, now empty"}: ${key}: ${shown[key] || text}`
    );
  }
}
for (const key of [...KEEP, ...KEEP_FIRST, ...Object.keys(OWN_TEXTS)]) {
  if (key in before && !(key in after)) {
    console.log(`gone, remove it from rules.json or own-texts.json: ${key}`);
  }
}
