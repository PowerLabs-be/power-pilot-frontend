// Puts the Power Pilot images over the upstream ones in the build output.
// They live in their own folders, so an upstream merge never touches them.

import fs from "fs-extra";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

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

const SOURCE = { app: "brand/public", landingPage: "brand/landing-page" };

export const copyBrandAssets = (target, outputRoot) => {
  for (const file of REMOVE[target]) {
    fs.unlinkSync(join(outputRoot, file));
  }
  fs.copySync(join(root, SOURCE[target]), outputRoot, {
    filter: (from, to) => {
      if (fs.statSync(from).isFile() && !fs.existsSync(to)) {
        throw new Error(`${from} does not replace an upstream file`);
      }
      return true;
    },
  });
};
