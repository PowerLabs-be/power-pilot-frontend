// Puts the Power Pilot images over the upstream ones in the build output.
//
// Our own pages and code use static/power-pilot/, which comes from the public
// folder like every other file. A browser keeps an image for a month, so after
// moving from Home Assistant it would still show the old one at the old address.
// Core and custom cards do use the old addresses, so those get our images too.

import fs from "fs-extra";
import { join } from "node:path";

// Logos of Home Assistant, Nabu Casa and the Open Home Foundation that nothing
// uses any more. A missing file stops the build: then upstream renamed it.
const REMOVE = {
  app: [
    "static/icons/logo_ohf.svg",
    "static/icons/ohf.svg",
    "static/images/logo_nabu_casa.png",
    "static/images/logo_nabu_casa_dark.png",
    "static/images/ohf-badge.svg",
    "static/images/open-home-foundation-on-dark.svg",
    "static/images/open-home-foundation-on-light.svg",
  ],
  landingPage: ["static/icons/logo_ohf.svg", "static/icons/ohf.svg"],
};

// Drawings of upstream with Home Assistant's blue written in them. The colors of
// the interface itself are in src/resources/theme/color/.
const BLUE = /#(?:009AC7|00AFFF|03A9F4)\b/gi;
const TEAL = "#00A090";
const RECOLOR = {
  app: [
    "static/images/dashboard-options/dark",
    "static/images/dashboard-options/light",
    "static/images/form",
    "static/images/z-wave-add-node",
  ],
  landingPage: [],
};

const recolor = (folder) => {
  let found = 0;
  for (const name of fs.readdirSync(folder)) {
    if (!name.endsWith(".svg")) {
      continue;
    }
    const file = join(folder, name);
    const old = fs.readFileSync(file, "utf8");
    const svg = old.replace(BLUE, TEAL);
    if (svg !== old) {
      fs.writeFileSync(file, svg);
      found++;
    }
  }
  if (!found) {
    throw new Error(`${folder} has no blue drawings any more`);
  }
};

export const copyBrandAssets = (target, outputRoot) => {
  for (const file of REMOVE[target]) {
    fs.unlinkSync(join(outputRoot, file));
  }
  for (const folder of RECOLOR[target]) {
    recolor(join(outputRoot, folder));
  }
  const staticDir = join(outputRoot, "static");
  fs.copySync(join(staticDir, "power-pilot"), staticDir, {
    filter: (from, to) => {
      if (fs.statSync(from).isFile() && !fs.existsSync(to)) {
        throw new Error(`${from} does not replace an upstream file`);
      }
      return true;
    },
  });
};
