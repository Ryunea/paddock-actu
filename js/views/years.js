// Sélecteur de saison : une bande d'années défilable, la saison affichée est mise en avant.
import { html, mount } from '../lib/dom.js';

export function yearStrip(container, years, active, href) {
    if (!container) return;
    container.hidden = years.length < 2;
    mount(container, years.map(year => html`
        <a class="year-chip" href="${href(year)}" ${year === active ? html`aria-current="true"` : ''}>${year}</a>`));
    const chip = container.querySelector('[aria-current]');
    // La saison active reste visible quand la bande déborde (sans faire défiler la page)
    if (chip) container.scrollLeft = chip.offsetLeft - container.clientWidth / 2 + chip.offsetWidth / 2;
}
