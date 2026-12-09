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

const YEAR_RE = /^\d{4}$/;

/** Saisons disponibles (data/seasons.json, écrit par scripts/update-data.py), plus récente en premier. */
export const seasons = () => getJson('data/seasons.json')
    .then(d => ({ current: Number(d.current) || null, list: list(d.seasons).filter(s => YEAR_RE.test(String(s.year))) }));

/**
 * Choisit la saison à afficher. Calendrier : l'année demandée, sinon la saison en cours.
 * Classement : l'année demandée, sinon la dernière qui a un classement (en intersaison,
 * la nouvelle saison n'a pas encore de points : on montre le bilan de la précédente).
 */
export async function pickSeason(kind, wanted, category) {
    const info = await seasons();
    const has = s => (kind === 'calendar' ? s.calendar : list(s.standings).includes(category));
    const available = info.list.filter(has);
    const entry = available.find(s => s.year === Number(wanted))
        || (kind === 'calendar' && available.find(s => s.year === info.current))
        || available[0];
    if (!entry) throw new Error('aucune saison disponible');
    return { entry, year: entry.year, years: available.map(s => s.year), current: info.current };
}

export function calendar(year) {
    if (!YEAR_RE.test(String(year))) return Promise.reject(new Error('saison inconnue'));
    return getJson(`data/${year}/calendar.json`).then(list);
}

export function standings(category, year) {
    if (!CATEGORIES.includes(category)) return Promise.reject(new Error('catégorie inconnue'));
    if (!YEAR_RE.test(String(year))) return Promise.reject(new Error('saison inconnue'));
    return getJson(`data/${year}/${category}.json`).then(d => list(d && d.classification));
}

export const riders = () => getJson('data/riders.json').then(object).catch(() => ({}));
