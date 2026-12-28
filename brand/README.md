# Power Pilot layer

This branch is Home Assistant's frontend, at the tag in `upstream.json`, plus a thin layer that makes it Power Pilot. The layer has two parts:

- **This folder** changes texts, page titles and images while building. Upstream never touches it, so it never conflicts.
- **Small edits in `src/`** remove the cloud service, analytics and community links, and change names that are written in the code. These can conflict.

## What happens where

| File                     | Job                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| `upstream.json`          | The upstream version, our build number, and the SHA-256 of the two upstream release files           |
| `fetch-translations.mjs` | Rebuilds the translations from those two files. Upstream keeps them in Lokalise, we have no account |
| `rules.json`             | Which texts keep the name Home Assistant and why, and our own texts                                 |
| `translations.mjs`       | Applies the rules to every language and to the page templates                                       |
| `assets.mjs`             | Puts `public/` and `landing-page/` over the upstream images and removes unused logos                |
| `make_icons.py`          | Draws all icons from the logo. Run it again when the logo changes                                   |
| `check_build.py`         | Checks the finished files. The build stops when a name or logo slipped through                      |
| `build.sh`               | All steps in order, the same on your computer and in GitHub                                         |

A text about the cloud service becomes empty in every language when its **English** source names the service. The frontend shows nothing for an empty text.

## Update to a new upstream version

1. `git fetch upstream tag 20261216.0 && git merge 20261216.0`
2. Solve the conflicts. Most are "we removed this block": remove it again.
3. In `upstream.json`: set the version, set `build` to 1 and replace both SHA-256 values.
   The files are the `.tar.gz` of [home-assistant-frontend on PyPI](https://pypi.org/project/home-assistant-frontend/#files) and `home_assistant_frontend_landingpage-<version>.tar.gz` of the [upstream release](https://github.com/home-assistant/frontend/releases).
4. Change the version in `NOTICE.md`.
5. `pnpm install --frozen-lockfile && brand/build.sh`
   The build empties the files that the tests need. Before `pnpm test`, run `SKIP_FETCH_NIGHTLY_TRANSLATIONS=1 ./node_modules/.bin/gulp gen-icons-json build-translations build-locale-data gather-gallery-pages`.
6. Read what the check reports. For a new text with the name Home Assistant, decide: our product (nothing to do), or the phone app, website or community (add the key to `keep` in `rules.json`). For a name in the code, change the source file.
7. Commit and push. Then publish: push the tag `20261216.0+pp1`, or start the workflow by hand on the default branch.

For a second build of the same upstream version, raise `build` or use the tag `+pp2`.

## Agreements with Power Pilot Core

- The update titles in `src/data/update.ts` must be the same as in Core. The frontend compares them to recognize the system updates.
- The package keeps the name `home-assistant-frontend`. Core then accepts our wheel and does not install the upstream one over it.
- Core keeps reporting installation types such as "Home Assistant OS". Only the display is ours (`src/util/brand.ts`).
