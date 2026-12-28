import { describe, expect, it } from "vitest";
import type { UpdateEntity } from "../../src/data/update";
import { isSystemUpdate } from "../../src/data/update";
import { installationTypeName } from "../../src/util/brand";

// Power Pilot Core sends exactly these titles. When only one side changes, the
// system updates are no longer recognized and nothing else reports it.
describe("agreement with Power Pilot Core", () => {
  it.each([
    "Power Pilot Core",
    "Power Pilot Supervisor",
    "Power Pilot Operating System",
  ])("recognizes the update %s", (title) => {
    expect(isSystemUpdate({ attributes: { title } } as UpdateEntity)).toBe(
      true
    );
  });

  it("shows our name for the installation type", () => {
    expect(installationTypeName("Home Assistant OS")).toBe("Power Pilot OS");
  });
});
