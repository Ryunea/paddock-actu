// Rendu HTML sûr : toute valeur interpolée dans html`` est échappée, sauf si elle provient
// elle-même de html`` (fragments imbriqués) ou de raw(). Les données de l'API MotoGP et des
// articles ne peuvent donc jamais injecter de balise ni d'attribut.

class SafeHtml {
    constructor(value) { this.value = value; }
    toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"'`]/g, c => ESCAPES[c]);
}

function render(value) {
    if (value == null || value === false || value === true) return '';
    if (value instanceof SafeHtml) return value.value;
    if (Array.isArray(value)) return value.map(render).join('');
    return escapeHtml(value);
}

export function html(strings, ...values) {
    let out = strings[0];
    for (let i = 0; i < values.length; i++) out += render(values[i]) + strings[i + 1];
    return new SafeHtml(out);
}

/** À réserver aux chaînes construites par le code lui-même (jamais de données externes). */
export function raw(value) {
    return new SafeHtml(String(value));
}

export function mount(element, content) {
    if (element) element.innerHTML = render(content);
    return element;
}

export function append(element, content) {
    if (element) element.insertAdjacentHTML('beforeend', render(content));
    return element;
}

/** N'accepte que https:// (ou une ressource du site lui-même) : bloque javascript:, data:, etc. */
export function safeUrl(url) {
    if (!url) return '';
    try {
        const parsed = new URL(url, location.href);
        if (parsed.protocol === 'https:') return parsed.href;
        if (parsed.origin === location.origin && parsed.protocol === 'http:') return parsed.href;
    } catch (e) { /* URL invalide */ }
    return '';
}

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export function debounce(fn, delay) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

/** Applique des variables CSS depuis des attributs data-* (la CSP interdit les attributs style). */
export function applyVars(root) {
    $$('[data-w]', root).forEach(el => el.style.setProperty('--w', el.dataset.w + '%'));
    $$('[data-color]', root).forEach(el => el.style.setProperty('--c', el.dataset.color));
}
