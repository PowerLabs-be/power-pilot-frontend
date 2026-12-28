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

export const copyBrandAssets = (target, outputRoot) => {
  for (const file of REMOVE[target]) {
    fs.unlinkSync(join(outputRoot, file));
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
