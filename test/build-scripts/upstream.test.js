/**
 * @vitest-environment node
 */

import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "node:process";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Half a fix still builds and passes the tests, and an update does not
// recognize it. So the script has to refuse it.

describe("brand/upstream.sh backport", () => {
  const folder = mkdtempSync(join(tmpdir(), "upstream-"));
  const upstream = join(folder, "upstream");
  const ours = join(folder, "ours");

  const git = (cwd, ...args) =>
    execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
      { cwd, encoding: "utf-8", stdio: "pipe" }
    ).trim();
  const commit = (title) => {
    writeFileSync(join(upstream, title.replace(/\W/g, "")), title);
    git(upstream, "add", ".");
    git(upstream, "commit", "--quiet", "--message", title);
    return git(upstream, "rev-parse", "HEAD");
  };
  const backport = (address) =>
    spawnSync(join(ours, "brand/upstream.sh"), ["backport", address], {
      encoding: "utf-8",
      env: {
        ...env,
        UPSTREAM_URL: `file://${upstream}`,
        GIT_COMMITTER_NAME: "Test",
        GIT_COMMITTER_EMAIL: "test@example.com",
      },
    });

  beforeAll(() => {
    git(folder, "init", "--quiet", "upstream");
    commit("Start");
    git(folder, "clone", "--quiet", upstream, ours);
    mkdirSync(join(ours, "brand"));
    writeFileSync(join(ours, "brand/upstream.json"), '{ "version": "1.0" }');
    copyFileSync(
      fileURLToPath(new URL("../../brand/upstream.sh", import.meta.url)),
      join(ours, "brand/upstream.sh")
    );
  });

  afterAll(() => {
    rmSync(folder, { recursive: true });
  });

  it("takes over a complete pull request, with its id and title", () => {
    const id = commit("Fix the filter (#1)");
    const result = backport(
      `https://github.com/home-assistant/frontend/commit/${id}?diff=split`
    );
    expect(result.stderr).toBe("");
    expect(git(ours, "log", "-1", "--format=%B")).toBe(
      `Fix the filter (#1)\n\n(cherry picked from commit ${id})`
    );
  });

  it("refuses one commit of a pull request", () => {
    const id = commit("Fix the first half");
    const before = git(ours, "rev-parse", "HEAD");
    const result = backport(id);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/can be one part of a fix/);
    expect(git(ours, "rev-parse", "HEAD")).toBe(before);
  });

  it("refuses the number of a pull request", () => {
    const result = backport(
      "https://github.com/home-assistant/frontend/pull/57041"
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/click the id in 'merged commit/);
  });
});
