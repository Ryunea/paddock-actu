// PaddockActu : point d'entrée. L'accueil (index.html) est une application à ancres
// (#accueil, #tous-les-articles, #classements, #calendrier/AUT) ; le code de chaque vue est
// chargé à la première visite de la vue (import dynamique), les données aussi.
import { $, $$ } from './lib/dom.js';
import { animate, initScroll, intro, transition } from './lib/motion.js';
import { initFx } from './lib/fx.js';
import { initMedia } from './lib/media.js';
import { moveIndicator } from './views/segmented.js';

const SITE_TITLE = document.title;
const page = document.body.dataset.page;

const ROUTES = {
    'accueil': () => import('./views/home.js'),
    'tous-les-articles': () => import('./views/catalogue.js'),
    'classements': () => import('./views/standings.js'),
    'calendrier': () => import('./views/calendar.js')
};

/** "#calendrier/2026/AUT" -> { route: 'calendrier', param: '2026/AUT' } ; null pour une ancre interne (#contenu) */
function parseHash() {
    let hash = location.hash.replace(/^#\/?/, '');
    try { hash = decodeURIComponent(hash); } catch (e) { hash = ''; }
    const [name, ...rest] = hash.split('/');
    const param = rest.join('/');
    if (!name) return { route: 'accueil', param: '' };
    // Paramètres : "motogp/2025", "2025/AUT"... jamais autre chose que des segments simples
    if (ROUTES[name]) return { route: name, param: /^[a-z0-9-]{1,32}(\/[a-z0-9-]{1,32}){0,2}$/i.test(param) ? param : '' };
    if (document.getElementById(name)) return null;
    return { route: 'accueil', param: '' };
}

function setActiveNav(route) {
    const nav = $('.site-nav');
    $$('a[data-route]', nav).forEach(link => {
        if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
    moveIndicator(nav);
}

let currentRoute = null;
let currentParam = '';

function showRoute(isFirst = false) {
    const target = parseHash();
    if (!target) return;
    const { route, param } = target;
    const changed = route !== currentRoute;
    const paramChanged = param !== currentParam;

    const apply = () => {
        $$('.page').forEach(el => { el.hidden = el.dataset.route !== route; });
        setActiveNav(route);
        if (changed) document.title = SITE_TITLE;
        if ((changed || (paramChanged && route === 'calendrier')) && !isFirst) {
            window.scrollTo({ top: 0, behavior: 'instant' });
        }
        currentRoute = route;
        currentParam = param;
        // Les indicateurs ne peuvent être mesurés qu'une fois la vue affichée
        requestAnimationFrame(() => $$(`.page[data-route="${route}"] .segmented`).forEach(group => moveIndicator(group)));
    };
    if ((changed || (paramChanged && route === 'calendrier')) && !isFirst) transition(apply);
    else apply();

    animate($(`.page[data-route="${route}"]`));
    ROUTES[route]().then(view => view.enter(param)).then(() => {
        // Le lecteur d'écran annonce la nouvelle vue
        if (changed && !isFirst) {
            const heading = $(`.page[data-route="${route}"] h1, .page[data-route="${route}"] h2`);
            if (heading) {
                heading.setAttribute('tabindex', '-1');
                heading.focus({ preventScroll: true });
            }
        }
    }).catch(error => console.error('Vue', route, error));
}

function initRouter() {
    window.addEventListener('hashchange', () => showRoute());
    showRoute(true);
}

// Image externe cassée (lien mort, blocage anti-hotlink) : on garde le fond de la carte
document.addEventListener('error', event => {
    const img = event.target;
    if (img instanceof HTMLImageElement) {
        img.classList.add('is-broken');
        img.removeAttribute('srcset');
    }
}, true);

// Windows n'affiche pas les drapeaux emoji (il écrit "FR") : on les masque dans ce cas
function detectFlagEmoji() {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 20;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.font = '16px sans-serif';
        ctx.textBaseline = 'top';
        ctx.fillText('\u{1F1EB}\u{1F1F7}', 0, 0);
        const pixels = ctx.getImageData(0, 0, 20, 20).data;
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] && (pixels[i] !== pixels[i + 1] || pixels[i + 1] !== pixels[i + 2])) return;
        }
        document.documentElement.classList.add('no-flag-emoji');
    } catch (e) { /* canvas indisponible : on laisse les drapeaux */ }
}

detectFlagEmoji();
initScroll();
initFx();
initMedia();
intro();

// Pied de page commun à toutes les pages
animate($('.site-footer'));

if (page === 'home') {
    initRouter();
} else {
    setActiveNav(page === 'article' ? 'tous-les-articles' : '');
    animate(document);
    if (page === 'article') import('./views/article.js').then(view => view.enter());
}

window.addEventListener('resize', () => moveIndicator($('.site-nav')), { passive: true });
document.fonts && document.fonts.ready.then(() => {
    moveIndicator($('.site-nav'));
    $$('.segmented').forEach(group => moveIndicator(group));
});
