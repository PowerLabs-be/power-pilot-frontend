import type { PropertyValues, TemplateResult } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../common/decorators/consume";
import { fireEvent } from "../common/dom/fire_event";
import "../components/ha-alert";
import { apiContext } from "../data/context";
import type { HomeAssistantApi } from "../types";
import "./onboarding-loading";

const RETRY_INTERVAL = 5000;

/**
 * Power Pilot sends no analytics, so there is nothing to ask. Core still has
 * the step and refuses to finish onboarding without it, so complete it here.
 */
@customElement("onboarding-skip-analytics")
class OnboardingSkipAnalytics extends LitElement {
  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _error?: string;

  private _retryTimeout?: number;

  protected render(): TemplateResult {
    return html`
      ${
        this._error
          ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
          : nothing
      }
      <onboarding-loading></onboarding-loading>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._completeStep();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._retryTimeout);
  }

  private async _completeStep(): Promise<void> {
    try {
      await this._api.callApi("POST", "onboarding/analytics");
    } catch (err: any) {
      // 403: the step was already done, for example in another browser tab.
      if (err.status_code !== 403) {
        this._error = err.body?.message || err.error || err.message;
        this._retryTimeout = window.setTimeout(
          () => this._completeStep(),
          RETRY_INTERVAL
        );
        return;
      }
    }
    fireEvent(this, "onboarding-step", { type: "analytics" });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "onboarding-skip-analytics": OnboardingSkipAnalytics;
  }
}
