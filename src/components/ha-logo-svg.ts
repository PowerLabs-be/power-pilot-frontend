import type { TemplateResult } from "lit";
import { css, LitElement, html } from "lit";
import { customElement } from "lit/decorators";

/** The Power Labs logo, the same for light and dark. See brand/README.md. */
@customElement("ha-logo-svg")
export class HaLogoSvg extends LitElement {
  protected render(): TemplateResult {
    return html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <path
        fill="#04A695"
        d="M40 88A48 48 0 0 1 88 40L358.24 40A117.12 117.12 0 0 1 475.36 157.12A117.12 117.12 0 0 1 358.24 274.24L328 274.24L328 181.12L355.36 181.12A24 24 0 0 0 379.36 157.12A24 24 0 0 0 355.36 133.12L136 133.12L136 472L40 472Z"
      />
      <path
        fill="#8F57E4"
        d="M184 181.12L280 181.12L280 354.88A24 24 0 0 0 304 378.88L472 378.88L472 472L304 472A120 120 0 0 1 184 352Z"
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
