// Sélecteur de saison : une bande d'années défilable, la saison affichée est mise en avant.
import { html, mount } from '../lib/dom.js';

export function yearStrip(container, years, active, href) {
    if (!container) return;
    if (!container.dataset.wheel) {
        // Molette verticale -> défilement horizontal de la bande (souris sans molette latérale)
        container.dataset.wheel = '1';
        container.addEventListener('wheel', event => {
            if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
            const max = container.scrollWidth - container.clientWidth;
            const left = container.scrollLeft;
            // Arrivé au bout de la bande, la molette fait de nouveau défiler la page
            if (max <= 0 || (event.deltaY < 0 && left <= 0) || (event.deltaY > 0 && left >= max - 1)) return;
            event.preventDefault();
            container.scrollLeft += event.deltaY;
        }, { passive: false });
    }
    container.hidden = years.length < 2;
    mount(container, years.map(year => html`
        <a class="year-chip" href="${href(year)}" ${year === active ? html`aria-current="true"` : ''}>${year}</a>`));
    const chip = container.querySelector('[aria-current]');
    // La saison active reste visible quand la bande déborde (sans faire défiler la page)
    if (chip) container.scrollLeft = chip.offsetLeft - container.clientWidth / 2 + chip.offsetWidth / 2;
}
