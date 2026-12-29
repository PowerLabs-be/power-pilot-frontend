import { afterEach, describe, expect, it, vi } from "vitest";
import { FormerPort } from "../../src/onboarding/restore-backup/former-port";

// Without this the wizard never ends for a home on port 8123, although the
// restore went well.

const WIZARD = { protocol: "http:", hostname: "home.example", port: "" };
const HOME = "http://home.example:8123/";

const find = async (location: typeof WIZARD, answers: boolean[]) => {
  const fetchMock = vi.fn();
  answers.forEach((answer) =>
    answer
      ? fetchMock.mockResolvedValueOnce({ type: "opaque" })
      : fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
  );
  vi.stubGlobal("fetch", fetchMock);
  const formerPort = new FormerPort(location);
  const found: (string | undefined)[] = [];
  for (const _ of answers) {
    // eslint-disable-next-line no-await-in-loop
    found.push(await formerPort.find());
  }
  return { found, fetchMock };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("FormerPort", () => {
  it("finds the home after a number of answers in a row", async () => {
    const { found, fetchMock } = await find(WIZARD, Array(5).fill(true));
    expect(found.slice(0, 4)).toEqual(Array(4).fill(undefined));
    expect(found[4]).toBe(HOME);
    expect(fetchMock.mock.calls[0][0]).toBe(`${HOME}manifest.json`);
  });

  it("does not follow a Core that is still closing its ports", async () => {
    const { found } = await find(WIZARD, [true, true, false, true, true, true]);
    expect(found).toEqual(Array(6).fill(undefined));
  });

  it.each([
    { ...WIZARD, port: "8123" },
    { ...WIZARD, protocol: "https:" },
  ])("does nothing for a wizard at another address", async (location) => {
    const { found, fetchMock } = await find(location, Array(6).fill(true));
    expect(found).toEqual(Array(6).fill(undefined));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
