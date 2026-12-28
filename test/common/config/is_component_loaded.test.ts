import { describe, it, expect } from "vitest";
import { isComponentLoaded } from "../../../src/common/config/is_component_loaded";
import type { HomeAssistant } from "../../../src/types";

describe("isComponentLoaded", () => {
  it("should return if the component is loaded", () => {
    const hass = {
      config: { components: ["test_component"] },
    } as unknown as HomeAssistant;
    expect(isComponentLoaded(hass.config, "test_component")).toBe(true);
    expect(isComponentLoaded(hass.config, "other_component")).toBe(false);
  });

  // Core can list its inert stand-in, which has none of the cloud commands.
  it("should never report the cloud service", () => {
    const hass = {
      config: { components: ["cloud"] },
    } as unknown as HomeAssistant;
    expect(isComponentLoaded(hass.config, "cloud")).toBe(false);
  });
});
