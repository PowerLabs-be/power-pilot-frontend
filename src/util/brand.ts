/** Name of the product, for texts that do not come from the translations. */
export const PRODUCT_NAME = "Power Pilot";

/**
 * Core reports for example "Home Assistant OS" as the installation type. That
 * value stays as it is, because Core and the onboarding compare it. Only what
 * the user reads gets our name.
 */
export const installationTypeName = (installationType: string): string =>
  installationType.replace("Home Assistant", PRODUCT_NAME);
