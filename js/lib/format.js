// Formats d'affichage (dates, drapeaux, noms de GP). Les formateurs Intl sont créés une
// seule fois : les recréer pour chaque ligne coûtait cher dès quelques centaines d'éléments.

export const CATEGORY_LABELS = { motogp: 'MotoGP', moto2: 'Moto2', moto3: 'Moto3', paddock: 'Paddock' };

// Même table que GP_NAMES dans scripts/build.py
export const GP_NAMES = {
    THA: 'Grand Prix de Thaïlande', BRA: 'Grand Prix du Brésil', USA: 'Grand Prix des États-Unis',
    AME: 'Grand Prix des Amériques', ARG: "Grand Prix d'Argentine", SPA: "Grand Prix d'Espagne",
    FRA: 'Grand Prix de France', CAT: 'Grand Prix de Catalogne', ITA: "Grand Prix d'Italie",
    HUN: 'Grand Prix de Hongrie', CZE: 'Grand Prix de Tchéquie', NED: 'Grand Prix des Pays-Bas',
    GER: "Grand Prix d'Allemagne", GBR: 'Grand Prix de Grande-Bretagne', ARA: "Grand Prix d'Aragón",
    RSM: 'Grand Prix de Saint-Marin', EMI: "Grand Prix d'Émilie-Romagne", AUT: "Grand Prix d'Autriche",
    JPN: 'Grand Prix du Japon', INA: "Grand Prix d'Indonésie", AUS: "Grand Prix d'Australie",
    MAL: 'Grand Prix de Malaisie', QAT: 'Grand Prix du Qatar', POR: 'Grand Prix du Portugal',
    VAL: 'Grand Prix de Valence', KAZ: 'Grand Prix du Kazakhstan', IND: "Grand Prix d'Inde"
};

// Couleur d'identification des constructeurs (petite barre dans les classements)
const MANUFACTURER_COLORS = {
    ducati: '#e4002b', aprilia: '#19c3b4', ktm: '#ff6a00', honda: '#f2f2f2', yamaha: '#2f62ff',
    kalex: '#ffd02b', boscoscuro: '#c084fc', gasgas: '#ff3b30', husqvarna: '#7ab8ff', cfmoto: '#3ddc84',
    triumph: '#9a9ca6', forward: '#ff8fab'
};

export function manufacturerColor(name) {
    const key = String(name || '').toLowerCase().replace(/[^a-z]/g, '');
    return MANUFACTURER_COLORS[key] || '#6b6e78';
}

const formatters = {
    long: new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
    short: new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }),
    monthLong: new Intl.DateTimeFormat('fr-FR', { month: 'long' }),
    monthShort: new Intl.DateTimeFormat('fr-FR', { month: 'short' })
};

let regionNames = null;

export function flag(iso) {
    if (!/^[a-z]{2}$/i.test(iso || '')) return '';
    return String.fromCodePoint(...[...iso.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
}

export function countryName(iso) {
    if (!/^[a-z]{2}$/i.test(iso || '')) return '';
    try {
        regionNames = regionNames || new Intl.DisplayNames(['fr'], { type: 'region' });
        return regionNames.of(iso.toUpperCase()) || iso;
    } catch (e) {
        return iso;
    }
}

/** "2026-10-02T08:00:00+09:00" -> jour local du circuit, sans décalage de fuseau. */
export function localDay(iso) {
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
}

const dayLabel = date => (date.getDate() === 1 ? '1er' : String(date.getDate()));

export function formatDate(iso) {
    const d = localDay(iso);
    return d.getDate() === 1 ? formatters.long.format(d).replace(/^1 /, '1er ') : formatters.long.format(d);
}

export function shortDate(iso) {
    return formatters.short.format(localDay(iso));
}

export function monthName(iso) {
    return formatters.monthLong.format(localDay(iso));
}

/** "du 2 au 4 octobre" ou "du 27 février au 1er mars" */
export function dateRange(startIso, endIso, style = 'long') {
    const s = localDay(startIso), e = localDay(endIso);
    const month = style === 'long' ? formatters.monthLong : formatters.monthShort;
    if (s.getMonth() === e.getMonth()) return `du ${dayLabel(s)} au ${dayLabel(e)} ${month.format(e)}`;
    return `du ${dayLabel(s)} ${month.format(s)} au ${dayLabel(e)} ${month.format(e)}`;
}

/** Colle la ponctuation haute au mot précédent (pas de ":" en début de ligne). */
export function frenchSpacing(str) {
    return String(str ?? '').replace(/ ([:;!?»])/g, ' $1').replace(/« /g, '« ');
}

export function titleCase(str) {
    return String(str ?? '').toLowerCase().replace(/(^|\s|-)\S/g, c => c.toUpperCase());
}

export function gpName(event) {
    return GP_NAMES[event.shortname] || 'Grand Prix ' + titleCase(event.name || event.shortname || '');
}

export function gpNameFromCode(code) {
    return GP_NAMES[code] || (code ? 'Grand Prix ' + code : '');
}

/** "Grand Prix du Japon" -> "Japon" */
export function gpShort(nameOrEvent) {
    const name = typeof nameOrEvent === 'string' ? gpNameFromCode(nameOrEvent) : gpName(nameOrEvent);
    return name.replace(/^Grand Prix (du |de la |des |de |d')/, '');
}

/** "Marc Marquez" -> "M. Marquez" (format des tableaux de chronométrage) */
export function riderShort(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/);
    if (parts.length < 2) return parts[0] || '';
    return parts[0][0] + '. ' + parts.slice(1).join(' ');
}

/** Minuscules sans accents, pour une recherche tolérante. */
export function normalize(str) {
    return String(str ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function plural(n, word, wordPlural = word + 's') {
    return `${n} ${n > 1 ? wordPlural : word}`;
}

export function formatKm(meters) {
    return (meters / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' km';
}
