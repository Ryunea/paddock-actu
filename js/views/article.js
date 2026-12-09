// Page article : bloc "À lire aussi" (même Grand Prix, puis même catégorie, puis les plus récents).
// Il s'appuie sur latest.json (12 articles) : une page article ne télécharge jamais tout le catalogue.
import { $, mount } from '../lib/dom.js';
import * as data from '../lib/data.js';
import { animate } from '../lib/motion.js';
import { cards } from './cards.js';

export function enter() {
    const section = $('.related');
    if (!section) return;
    const { slug, gp, category } = document.body.dataset;
    data.latestArticles().then(({ items }) => {
        const score = a => (gp && a.gp === gp ? 2 : 0) + (a.category === category ? 1 : 0);
        const related = items
            .filter(a => a.slug !== slug)
            .map((a, i) => ({ a, s: score(a), i }))
            .sort((x, y) => y.s - x.s || x.i - y.i)
            .slice(0, 3)
            .map(x => x.a);
        if (!related.length) return;
        const grid = section.querySelector('.related-grid');
        mount(grid, cards(related));
        section.hidden = false;
        animate(section);
    }).catch(() => { /* bloc facultatif : on le laisse masqué */ });
}
