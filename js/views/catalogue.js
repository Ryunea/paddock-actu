// Catalogue : recherche + filtre par catégorie sur l'index en mémoire, rendu par pages de
// 12 cartes (défilement infini + bouton de secours). Avec 500 ou 5 000 articles, le DOM ne
// contient que les cartes visibles et le filtrage ne touche jamais au DOM existant.
import { $, $$, html, mount, append, debounce } from '../lib/dom.js';
import * as data from '../lib/data.js';
import { CATEGORY_LABELS, GP_NAMES, normalize, plural } from '../lib/format.js';
import { animate } from '../lib/motion.js';
import { articleCard } from './cards.js';
import { moveIndicator } from './segmented.js';

const PAGE_SIZE = 12;
let index = null;
let results = [];
let shown = 0;
let filter = 'tous';
let query = '';
let ready = null;
let sentinelObserver = null;

function prepare(items) {
    return items.map(article => ({
        article,
        category: article.category,
        haystack: normalize([
            article.title, article.excerpt, article.author,
            CATEGORY_LABELS[article.category], GP_NAMES[article.gp], article.gp
        ].join(' '))
    }));
}

function apply() {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    results = index.filter(entry =>
        (filter === 'tous' || entry.category === filter) &&
        terms.every(term => entry.haystack.includes(term)));
    shown = 0;
    mount($('#all-articles'), '');
    renderMore();
    $('#no-articles').hidden = results.length > 0;
    $('#catalogue-count').textContent = results.length === index.length
        ? plural(index.length, 'article publié', 'articles publiés')
        : `${plural(results.length, 'résultat')} sur ${index.length}`;
}

function renderMore() {
    const grid = $('#all-articles');
    const next = results.slice(shown, shown + PAGE_SIZE);
    if (next.length) {
        append(grid, next.map(entry => articleCard(entry.article)));
        shown += next.length;
        animate(grid);
    }
    $('#load-more').hidden = shown >= results.length;
    // Ré-observer force un nouveau calcul : si le bas est encore proche, la page suivante suit
    if (sentinelObserver && shown < results.length) {
        const sentinel = $('.load-more');
        sentinelObserver.unobserve(sentinel);
        sentinelObserver.observe(sentinel);
    }
}

function setFilter(value) {
    filter = CATEGORY_LABELS[value] ? value : 'tous';
    const group = $('#article-filters');
    $$('.seg-btn', group).forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    });
    moveIndicator(group);
}

function bind() {
    $('#article-filters').addEventListener('click', event => {
        const button = event.target.closest('.seg-btn');
        if (!button) return;
        setFilter(button.dataset.filter);
        // L'ancre garde le filtre (lien partageable, retour arrière) sans recharger la vue
        history.replaceState(null, '', filter === 'tous' ? '#tous-les-articles' : '#tous-les-articles/' + filter);
        if (index) apply();
    });
    $('#search').addEventListener('input', debounce(event => {
        query = event.target.value.slice(0, 80);
        if (index) apply();
    }, 120));
    $('#load-more').addEventListener('click', renderMore);
    // Défilement infini : charge la page suivante avant d'atteindre le bas
    if ('IntersectionObserver' in window) {
        sentinelObserver = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting && index && shown < results.length) renderMore();
        }, { rootMargin: '600px 0px' });
        sentinelObserver.observe($('.load-more'));
    }
}

export function enter(param) {
    if (!ready) {
        bind();
        mount($('#all-articles'), Array.from({ length: 6 }, () => html`<div class="card card-skeleton" aria-hidden="true"></div>`));
        ready = data.allArticles().then(items => { index = prepare(items); });
    }
    setFilter((param || '').toLowerCase());
    ready
        .then(apply)
        .catch(() => mount($('#all-articles'), html`<p class="empty">Le catalogue n'a pas pu être chargé. Rechargez la page pour réessayer.</p>`));
}
