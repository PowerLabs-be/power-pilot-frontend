import type { HomeAssistant, TranslationDict } from "../../types";

export interface ResolutionIssue {
  type: string;
  context: string;
  reference: string | null;
  reference_extra: Record<string, unknown> | null;
  uuid: string;
}

export interface ResolutionSuggestion extends ResolutionIssue {
  auto: boolean;
}

export interface ResolutionCheck {
  enabled: boolean;
  slug: string;
}

export interface HassioResolution {
  unsupported: (keyof TranslationDict["ui"]["dialogs"]["unsupported"]["reasons"])[];
  unhealthy: (keyof TranslationDict["ui"]["dialogs"]["unhealthy"]["reasons"])[];
  issues: ResolutionIssue[];
  suggestions: ResolutionSuggestion[];
  checks: ResolutionCheck[];
}

// The Supervisor reports these two on every Power Pilot system, because we have
// our own version file and our own Core image. Core hides them too.
const EXPECTED_UNSUPPORTED_REASONS = new Set<string>([
  "custom_update_source",
  "home_assistant_core_custom_image",
]);

export const fetchHassioResolution = async (
  hass: Pick<HomeAssistant, "callWS">
): Promise<HassioResolution> => {
  const resolution = await hass.callWS<HassioResolution>({
    type: "supervisor/api",
    endpoint: "/resolution/info",
    method: "get",
  });
  return {
    ...resolution,
    unsupported: resolution.unsupported.filter(
      (reason) => !EXPECTED_UNSUPPORTED_REASONS.has(reason)
    ),
  };
};
