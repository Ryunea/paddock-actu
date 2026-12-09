// Logique de saison partagée par l'accueil, les classements et le calendrier.
import { ROOT } from './data.js';
import { localDay } from './format.js';

// Points distribués par Grand Prix (course + sprint en MotoGP)
const POINTS_PER_ROUND = { motogp: 25 + 12, moto2: 25, moto3: 25 };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Où en est la saison au moment où les classements ont été relevés. */
export function seasonState(calendar, season, category) {
    if (!calendar.length) return null;
    // Date du relevé des points (seasons.json) ; à défaut, maintenant
    const ref = season && season.updated_at ? new Date(season.updated_at) : new Date();
    const done = calendar.filter(ev => new Date(ev.date_end) <= ref).length;
    const remaining = calendar.length - done;
    return { done, total: calendar.length, remaining, pointsLeft: remaining * (POINTS_PER_ROUND[category] || 25) };
}

/** Vignette générée par scripts/rider-images.py ('bust' ou 'head'), '' si absente. */
export function riderPhoto(rider, kind, riders) {
    if (!rider || !UUID_RE.test(rider.uuid || '') || !riders[rider.uuid]) return '';
    return `${ROOT}img/riders/${rider.uuid}-${kind}.webp`;
}

export function nextEventIndex(calendar, now = new Date()) {
    return calendar.findIndex(event => new Date(event.date_end) >= now);
}

/** 'live', 'next', 'done' ou 'upcoming' */
export function eventState(calendar, index, nextIndex, now = new Date()) {
    if (index === nextIndex) return new Date(calendar[index].date_start) <= now ? 'live' : 'next';
    if (nextIndex === -1 || index < nextIndex) return 'done';
    return 'upcoming';
}

export const STATE_LABELS = { live: 'En piste', next: 'Prochain', done: 'Terminé', upcoming: 'À venir' };

/** "J-11", "Aujourd'hui" ou "En piste" */
export function countdownLabel(event, now = new Date()) {
    const start = localDay(event.date_start);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((start - today) / 86400000);
    if (days > 0) return 'J-' + days;
    if (new Date(event.date_start) > now) return 'Aujourd\'hui';
    return 'En piste';
}
