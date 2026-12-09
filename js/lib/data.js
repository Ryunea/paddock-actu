// Accès aux données : chaque fichier est demandé au plus une fois par page et seulement
// quand une vue en a besoin. Le cache HTTP du serveur (ETag / max-age) fait le reste :
// plus de "?v=Date.now()", qui obligeait à retélécharger tout à chaque visite.

export const ROOT = document.body.dataset.root || '';
export const CATEGORIES = ['motogp', 'moto2', 'moto3'];

const cache = new Map();

export function getJson(path) {
    if (!cache.has(path)) {
        const request = fetch(ROOT + path, { credentials: 'same-origin' }).then(response => {
            if (!response.ok) throw new Error(`${path} : HTTP ${response.status}`);
            return response.json();
        });
        // Une erreur réseau ne doit pas rester en cache : la vue pourra réessayer
        request.catch(() => cache.delete(path));
        cache.set(path, request);
    }
    return cache.get(path);
}

const list = value => (Array.isArray(value) ? value : []);
const object = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

/** 12 derniers articles + nombre d'articles par GP (léger, utilisé sur toutes les pages). */
export const latestArticles = () => getJson('data/articles/latest.json')
    .then(d => ({ total: d.total || 0, gp: object(d.gp), items: list(d.items) }));

/** Catalogue complet, chargé uniquement par le catalogue et les fiches GP. */
export const allArticles = () => getJson('data/articles/index.json').then(d => list(d.items));

export const calendar = () => getJson('data/calendar.json').then(list);

export function standings(category) {
    if (!CATEGORIES.includes(category)) return Promise.reject(new Error('catégorie inconnue'));
    return getJson(`data/${category}.json`).then(d => list(d && d.classification));
}

export const riders = () => getJson('data/riders.json').then(object).catch(() => ({}));
export const meta = () => getJson('data/meta.json').then(object).catch(() => ({}));
