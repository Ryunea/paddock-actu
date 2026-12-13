// Cadrage des images d'articles : l'image remplit toujours son cadre, sans être déformée.
//  - Cartes : le cadre prend les proportions de l'image (rien n'est coupé, aucune bande).
//  - Une et en-tête d'article (hauteur imposée par la mise en page) : une photo remplit le
//    cadre ; seules les formes extrêmes (logo très allongé, photo en hauteur) gardent le fond
//    flouté, sinon elles seraient presque entièrement coupées.
import { $$ } from './dom.js';

const CARD_MIN = 1;      // en dessous (photo en hauteur), le cadre deviendrait trop haut
const CARD_MAX = 4.5;    // au-delà, bandeau illisible
const HERO_TOLERANCE = 1.4; // écart de proportions accepté avant de garder le fond flouté

const heroObserver = 'ResizeObserver' in window
    ? new ResizeObserver(entries => entries.forEach(entry => {
        const img = entry.target.querySelector(':scope > .media-main');
        if (img && img.complete) fit(img);
    }))
    : null;

function fit(img) {
    const frame = img.parentElement;
    if (!frame || !img.naturalWidth || !img.naturalHeight) return;
    const ratio = img.naturalWidth / img.naturalHeight;
    // La grande carte de l'accueil a une taille imposée par la grille : traitée comme la une
    if (frame.classList.contains('card-media') && !frame.closest('.card-lead')) {
        const fill = ratio >= CARD_MIN && ratio <= CARD_MAX;
        frame.classList.toggle('is-fill', fill);
        if (fill) frame.style.setProperty('--ar', ratio.toFixed(4));
        return;
    }
    // Suivi de la taille du cadre : fenêtre redimensionnée, ou vue encore cachée (taille nulle)
    if (heroObserver && !frame.dataset.fitWatched) {
        frame.dataset.fitWatched = '1';
        heroObserver.observe(frame);
    }
    const box = frame.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const frameRatio = box.width / box.height;
    const gap = Math.max(ratio / frameRatio, frameRatio / ratio);
    frame.classList.toggle('is-fill', gap <= HERO_TOLERANCE);
}

export function initMedia() {
    // load ne remonte pas dans le DOM : écoute en phase de capture (images ajoutées plus tard)
    document.addEventListener('load', event => {
        if (event.target instanceof HTMLImageElement && event.target.classList.contains('media-main')) fit(event.target);
    }, true);
    // Images déjà chargées avant ce script (en-tête d'article rendu côté serveur, cache)
    $$('img.media-main').forEach(img => { if (img.complete) fit(img); });
}
