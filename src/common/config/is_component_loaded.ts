import type { HomeAssistant } from "../../types";

/** Return if a component is loaded. */
export const isComponentLoaded = (
  hassConfig: HomeAssistant["config"],
  component: string
): boolean =>
  // Power Pilot has no cloud service. Core may still list the inert stand-in.
  component !== "cloud" &&
  hassConfig &&
  hassConfig.components.includes(component);
