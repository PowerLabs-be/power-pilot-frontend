import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { extractSearchParam } from "../../../common/url/search-params";
import "../../../components/ha-card";
import "../../../components/ha-spinner";
import "../../../components/ha-switch";
import "../../../components/item/ha-row-item";
import { getConfigEntries } from "../../../data/config_entries";
import {
  fetchZwaveDataCollectionStatus,
  setZwaveDataCollectionPreference,
} from "../../../data/zwave_js";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant } from "../../../types";

/** What is left of ha-config-analytics: Power Pilot itself sends no analytics. */
@customElement("ha-config-zwave-data-collection")
class ConfigZwaveDataCollection extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _zwaveEntryId?: string;

  @state() private _zwaveDataCollectionOptIn?: boolean;

  @state() private _highlightedSection?: string;

  protected render(): TemplateResult {
    return html`
      ${
        this._zwaveEntryId !== undefined
          ? html`<ha-card
              outlined
              data-section="zwave"
              class=${this._highlightedSection === "zwave" ? "highlighted" : ""}
              .header=${this.hass.localize(
                "ui.panel.config.zwave_js.dashboard.data_collection.title"
              )}
            >
              <div class="card-content">
                <p>
                  ${this.hass.localize(
                    "ui.panel.config.zwave_js.dashboard.data_collection.info",
                    {
                      documentation_link: html`<a
                        target="_blank"
                        href="https://zwave-js.github.io/node-zwave-js/#/data-collection/data-collection"
                        rel="noreferrer"
                        >${this.hass.localize(
                          "ui.panel.config.zwave_js.dashboard.data_collection.documentation_link"
                        )}</a
                      >`,
                    }
                  )}
                </p>
                <ha-row-item>
                  <span slot="headline">
                    ${this.hass.localize(
                      "ui.panel.config.zwave_js.dashboard.data_collection.toggle_title"
                    )}
                  </span>
                  <span slot="supporting-text">
                    ${this.hass.localize(
                      "ui.panel.config.zwave_js.dashboard.data_collection.toggle_description"
                    )}
                  </span>
                  ${
                    this._zwaveDataCollectionOptIn !== undefined
                      ? html`
                          <ha-switch
                            slot="end"
                            .accessibleLabel=${this.hass.localize(
                              "ui.panel.config.zwave_js.dashboard.data_collection.toggle_title"
                            )}
                            @change=${this._zwaveDataCollectionToggled}
                            .checked=${this._zwaveDataCollectionOptIn === true}
                          ></ha-switch>
                        `
                      : html`<ha-spinner slot="end" size="small"></ha-spinner>`
                  }
                </ha-row-item>
              </div>
            </ha-card>`
          : nothing
      }
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    const section = extractSearchParam("section");
    if (section) {
      this._highlightedSection = section;
    }
    this._loadZwaveDataCollection();
  }

  private async _loadZwaveDataCollection() {
    if (!isComponentLoaded(this.hass.config, "zwave_js")) {
      return;
    }
    try {
      const entries = await getConfigEntries(this.hass, {
        domain: "zwave_js",
      });
      const entry = entries.find((e) => !e.disabled_by);
      if (entry) {
        this._zwaveEntryId = entry.entry_id;
        const status = await fetchZwaveDataCollectionStatus(
          this.hass,
          entry.entry_id
        );
        this._zwaveDataCollectionOptIn =
          status.opted_in === true || status.enabled === true;
        if (this._highlightedSection === "zwave") {
          this.updateComplete.then(() => {
            this._scrollToSection("zwave");
          });
        }
      }
    } catch {
      // Z-Wave data collection status is optional
    }
  }

  private _scrollToSection(section: string): void {
    // eslint-disable-next-line lit/prefer-query-decorators
    const card = this.shadowRoot?.querySelector(
      `[data-section="${section}"]`
    ) as HTMLElement;
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => {
        this._highlightedSection = undefined;
      }, 3000);
    }
  }

  private _zwaveDataCollectionToggled(ev: Event) {
    setZwaveDataCollectionPreference(
      this.hass,
      this._zwaveEntryId!,
      (ev.target as HTMLInputElement).checked
    );
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        p {
          margin-top: 0;
        }
        ha-card:not(:first-of-type) {
          margin-top: 24px;
        }
        ha-row-item {
          --ha-row-item-padding-inline: 0;
        }
        ha-card {
          transition: box-shadow 0.3s ease;
        }
        ha-card.highlighted {
          animation: highlight-fade 2.5s ease-out forwards;
        }
        @keyframes highlight-fade {
          0% {
            box-shadow:
              0 0 0 var(--ha-border-width-md) var(--primary-color),
              0 0 12px rgba(var(--rgb-primary-color), 0.4);
          }
          100% {
            box-shadow:
              0 0 0 var(--ha-border-width-md) transparent,
              0 0 0 transparent;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-zwave-data-collection": ConfigZwaveDataCollection;
  }
}
