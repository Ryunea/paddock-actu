// Cartes d'articles, partagées par l'accueil, le catalogue, les fiches GP et "À lire aussi".
import { html, safeUrl } from '../lib/dom.js';
import { ROOT } from '../lib/data.js';
import { CATEGORY_LABELS, formatDate, frenchSpacing, gpShort, GP_NAMES } from '../lib/format.js';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function articleUrl(article) {
    return SLUG_RE.test(article.slug || '') ? `${ROOT}articles/${article.slug}.html` : '#';
}

function category(article) {
    return CATEGORY_LABELS[article.category] ? article.category : 'paddock';
}

export function kicker(article) {
    const cat = category(article);
    return html`<p class="kicker"><span class="tag tag-${cat}">${CATEGORY_LABELS[cat]}</span>${
        article.gp && GP_NAMES[article.gp] ? html`<span class="kicker-gp">${gpShort(article.gp)}</span>` : ''}</p>`;
}

/** variant : 'lead' (grande carte), 'side' (compacte) ou '' (standard) */
export function articleCard(article, { variant = '', eager = false } = {}) {
    const image = safeUrl(article.image);
    return html`
        <a class="card ${variant ? 'card-' + variant : ''}" href="${articleUrl(article)}" data-reveal data-tilt>
            <div class="card-media">
                ${image ? html`<img class="media-backdrop" src="${image}" alt="" aria-hidden="true" decoding="async" referrerpolicy="no-referrer" ${eager ? '' : html`loading="lazy"`}>
                <img class="media-main" src="${image}" alt="" width="800" height="450" decoding="async" referrerpolicy="no-referrer" ${eager ? '' : html`loading="lazy"`}>` : ''}
            </div>
            <div class="card-body">
                ${kicker(article)}
                <h3 class="card-title">${frenchSpacing(article.title)}</h3>
                <p class="card-excerpt">${frenchSpacing(article.excerpt)}</p>
                <p class="card-meta"><time datetime="${article.date}">${formatDate(article.date)}</time>${
                    article.read ? html`<span>${article.read} min</span>` : ''}</p>
            </div>
        </a>`;
}

export function cards(articles, options) {
    return articles.map(article => articleCard(article, options));
}
