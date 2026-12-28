import { describe, expect, it, vi } from "vitest";
import { fetchHassioResolution } from "../../../src/data/hassio/resolution";

// Every Power Pilot system has two "unsupported" reasons by design. Hiding them
// must not hide a real problem.
describe("fetchHassioResolution", () => {
  it("only hides the reasons that Power Pilot itself causes", async () => {
    const callWS = vi.fn().mockResolvedValue({
      unsupported: [
        "custom_update_source",
        "docker_version",
        "home_assistant_core_custom_image",
      ],
      unhealthy: ["privileged"],
      issues: [],
      suggestions: [],
      checks: [],
    });

    const resolution = await fetchHassioResolution({ callWS });

    expect(resolution.unsupported).toEqual(["docker_version"]);
    expect(resolution.unhealthy).toEqual(["privileged"]);
  });
});
