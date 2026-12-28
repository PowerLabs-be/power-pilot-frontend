# Power Pilot frontend

The interface of Power Pilot: the frontend of Home Assistant with a thin layer of our own. GitHub shows this page and not the [README.md](../README.md) of Home Assistant, because that one changes with every update.

Based on Home Assistant (Apache-2.0). Not affiliated with or endorsed by the Open Home Foundation or Nabu Casa, see [NOTICE](../NOTICE.md). [brand/README.md](../brand/README.md) explains the layer itself.

You need Node, pnpm, and Python with the package `build`, on a Mac or Linux. On Windows, use WSL. After cloning, and after every update: `pnpm install --frozen-lockfile`.

## Which change goes where

| Change                                        | Place                                           |
| --------------------------------------------- | ----------------------------------------------- |
| Interface: screens, buttons, behaviour, texts | A normal commit in this repository              |
| Other wording or a better translation         | [brand/own-texts.json](../brand/own-texts.json) |
| Behaviour of Core or of an integration        | `fixes/` in `power-pilot-core`                  |
| A whole new integration                       | `overlay/` in `power-pilot-core`                |
| Name of the product, logos                    | [brand/](../brand/README.md)                    |

## Our own fixes

A fix is one commit, and its message says why we need it. `brand/upstream.sh own` lists them all, and `git diff <version> -- src`, with the version in [brand/upstream.json](../brand/upstream.json), shows every line that is not from Home Assistant.

### Make one

```bash
git switch power-pilot && git pull
git switch -c fix/short-name
# change the code
brand/test.sh
git commit -am "What it does and why"
```

Then open a pull request to `power-pilot`. To see your change in the browser, connected to a test installation:

```bash
node brand/fetch-translations.mjs
SKIP_FETCH_NIGHTLY_TRANSLATIONS=1 pnpm dev:serve -c http://<address>:8123
```

Every line that we change in a file of Home Assistant can be in conflict at an update. So change few lines, do not move or reformat code, and put something bigger in a new file.

Is the fix useful for everybody? Offer it to [Home Assistant](https://github.com/home-assistant/frontend) too. Once they have it, it disappears from our list.

### Texts

- **New text:** the English goes in `src/translations/en.json`, the Dutch in `brand/own-texts.json`:
  `"ui.panel.config.logs.hint": { "nl": "Stuur dit bestand naar Power Labs" }`
- **Other wording for an existing text:** only in `brand/own-texts.json`, with `en` and `nl`. Leave `en.json` alone.
- **Better Dutch only:** the same file, with only `nl`.

A language that we did not write shows our English. The build stops when you forget the Dutch.

### Take over a fix that Home Assistant made but did not release yet

On the page of their pull request, click the id in "merged commit ... into dev", and copy the address. The ids in the list of commits are only parts of the fix.

```bash
brand/upstream.sh backport <address>
```

This makes a commit with the id and the title of theirs. Leave both as they are: the next update uses them to remove our copy. Does the fix change `en.json`? Then add our Dutch to `brand/own-texts.json`.

### Release it

1. In the same pull request, raise `build` in [brand/upstream.json](../brand/upstream.json): `20261125.7+pp1` becomes `+pp2`.
2. After the merge, start the workflow [Power Pilot](workflows/power-pilot.yaml) by hand on `power-pilot`.
3. In `power-pilot-core`, change `frontend` in `pins.json` to the new version, raise `rebuild`, and release that Core. That includes the last step, in `power-pilot-version`. Until then, no device gets the fix.

Forgot step 1? The workflow stops in the first minute and says so. A published version never changes.

### Remove one

`git revert <commit>`, and release again. For a fix that we took over with `backport`, the update does it.

## Move to a new version of Home Assistant

`power-pilot-core` looks every day and opens an issue that names the frontend version it needs. Do only that version, not every version that appears here.

1. Start the update. It makes a branch, merges the new version, and changes the version and checksums:

   ```bash
   git switch power-pilot && git pull
   brand/upstream.sh update 20261223.0
   ```

2. Solve the conflicts it lists. Nearly always: take the new code of Home Assistant and put our small change back. The script prints the command that shows what our change in a file was.
3. Read the texts it lists. The build changes the name in all of them. Is a text about the phone app, the website or the community? Then add its key to `keep` in [brand/rules.json](../brand/rules.json).
4. `git add` and `git commit`, unless there were no conflicts. Then `pnpm install --frozen-lockfile && brand/test.sh && brand/build.sh`. An error from the type check is a place that git merged, but where Home Assistant changed something that our code uses. The build can also stop at a new name in the code, "name in code". Is it our own product? Then use `PRODUCT_NAME` from [src/util/brand.ts](../src/util/brand.ts). Must it stay, such as the name of a program or website of Home Assistant? Then add it to `nameInCode` in `brand/rules.json`.
5. Open a pull request, look at the interface, and merge it with **Create a merge commit**. Never with Squash or Rebase: git then forgets that we have this version, and the next update refuses to start.
6. Release it: steps 2 and 3 above. `build` is 1 again.

You can try a beta, a week before the release, in the same way. It can not be published, but your solutions stay: start the real update from that branch.

**Why merge, and not rebase?** A rebase makes all our commits again. That needs a forced push to a protected branch, and you solve the same conflict in one commit after the other. With a merge you solve everything once, and released versions stay in the history.

## Settings on GitHub

- Default branch: `power-pilot`. Protect it: pull requests only, no forced pushes, and the checks **Lint and test** and **Build and check** required.
- Pull requests: allow merge commits, switch off squash and rebase.
- Actions: switch off every workflow except **Power Pilot**. The others are of Home Assistant. An update lists the new ones.
- No secrets are needed.
