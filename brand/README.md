# Power Pilot layer

[How to make a fix, release it, or move to a new version of Home Assistant](../.github/README.md) is on the first page of this repository.

This branch is Home Assistant's frontend, at the tag in `upstream.json`, plus a thin layer that makes it Power Pilot. The layer has three parts:

- **This folder** changes texts and page titles while building, and puts our images over the upstream ones. Upstream never touches it, so it never conflicts.
- **Our images** are in `public/static/power-pilot/` and, for the first start page, `landing-page/public/static/power-pilot/`. Upstream does not have those folders.
- **Small edits in `src/`** remove the cloud service, analytics and community links, and change names and addresses of images that are written in the code. These can conflict.

## What happens where

| File                       | Job                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| `upstream.json`            | The upstream version, our build number, and the SHA-256 of the two upstream release files           |
| `upstream.sh`              | Lists our own commits, and moves to a new upstream version                                          |
| `new-texts.mjs`            | Lists the new texts that a person has to judge at an update                                         |
| `fetch-translations.mjs`   | Rebuilds the translations from those two files. Upstream keeps them in Lokalise, we have no account |
| `recover-translations.mjs` | The rules for that. A text that we changed never keeps its old translation                          |
| `own-texts.json`           | Our own texts and translations                                                                      |
| `rules.json`               | Which texts keep the name Home Assistant and why                                                    |
| `translations.mjs`         | Applies the rules and our own texts to every language, and to the page templates                    |
| `assets.mjs`               | Puts our images over the upstream ones too, makes blue drawings teal, and removes unused logos      |
| `make_icons.py`            | Draws all icons from the logo. When the logo changes: its first lines say what else to change       |
| `test.sh`                  | Checks types and style and runs the unit tests, the same on your computer and in GitHub             |
| `build.sh`                 | Builds everything in order, the same on your computer and in GitHub                                 |
| `check_build.py`           | Checks the finished files. The build stops when a name, logo or blue slipped through                |

Upstream's workflow files stay as they are, `.husky/pre-commit` skips the check of a merge, and `.github/README.md` is ours.

A text about the cloud service becomes empty in every language when its **English** source names the service. The frontend shows nothing for an empty text.

## Colors

The teal is in the built-in theme, the one that the list of themes calls "Power Pilot", and not in an extra theme. Home Assistant loads extra themes after the login, so the login page and the first start would stay blue.

- The eleven steps of `--ha-color-primary-*` are in `src/resources/theme/color/core.globals.ts`. A few loose ones are in `color.globals.ts` next to it.
- Every step has the hue of our logo and the brightness of the blue that it replaces, so all texts stay as readable as they were.
- Colors with a meaning stay: warnings, cooling, rain, and solar, grid and battery in the charts about energy. The home in those charts has the color of the theme, so that one is teal.
- Icons of devices at rest (`--state-icon-color`) stay blue-gray. In teal, a robot vacuum in its dock looks the same as one that cleans.
- The selected step in the trace of an automation has the color for information. In teal it is hard to find between the green ones.
- People keep their own theme, or the color that they chose in their profile.

Another teal? Change it there, in `assets.mjs` and `src/html/_style_launch_screen.html.template`, make `screenshot-1.png` again, and change the two other repositories: `use_own_color` and the start test in `power-pilot-core`, and `transform/colors.py` in `power-pilot-android`.

## Agreements with Power Pilot Core

- The update titles in `src/data/update.ts` must be the same as in Core. The frontend compares them to recognize the system updates.
- The package keeps the name `home-assistant-frontend`. Core then accepts our wheel and does not install the upstream one over it.
- Our code uses images at `/static/power-pilot/`, and Core does the same in the manifest of the web app. A browser keeps an image for a month, so at an address of upstream it can still show the Home Assistant logo. A `?` behind the address is not enough: the service worker ignores it.
- Core keeps reporting installation types such as "Home Assistant OS". Only the display is ours (`src/util/brand.ts`).
