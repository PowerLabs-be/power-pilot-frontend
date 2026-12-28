import type { TemplateResult } from "lit";
import { css, LitElement, html } from "lit";
import { customElement, property } from "lit/decorators";

/** The Power Labs logo, see brand/README.md. */
@customElement("ha-logo-svg")
export class HaLogoSvg extends LitElement {
  /** Use the variant for dark backgrounds. */
  @property({ type: Boolean }) public dark = false;

  protected render(): TemplateResult {
    return html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="50 50 700 700">
      <path fill="#1EA851" d="M175 87h448v365h-166v-136h32v-93H311v497H175z" />
      <path
        fill=${this.dark ? "#a0a0a0" : "#000000"}
        d="M316 227h136v357h171v136H316z"
      />
    </svg>`;
  }

  static styles = css`
    :host {
      display: var(--ha-icon-display, inline-flex);
      align-items: center;
      justify-content: center;
      position: relative;
      vertical-align: middle;
      fill: currentcolor;
      width: var(--mdc-icon-size, 24px);
      height: var(--mdc-icon-size, 24px);
    }
    svg {
      width: 100%;
      height: 100%;
      pointer-events: none;
      display: block;
    }
  `;
}
declare global {
  interface HTMLElementTagNameMap {
    "ha-logo-svg": HaLogoSvg;
  }
}
