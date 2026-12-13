// Accueil : article à la une, tour de chronométrage (top 10 MotoGP), bandeau défilant,
// derniers articles et compte à rebours du prochain Grand Prix.
import { $, html, mount, safeUrl, applyVars } from '../lib/dom.js';
import * as data from '../lib/data.js';
import { flag, formatDate, frenchSpacing, gpName, dateRange, riderShort, manufacturerColor, plural, localDay } from '../lib/format.js';
import { animate, marquee, countdown, retitle } from '../lib/motion.js';
import { articleCard, articleUrl, kicker } from './cards.js';
import { seasonState, riderPhoto } from '../lib/season.js';

let started = false;
let stopCountdown = null;

function renderFeature(container, article) {
    const image = safeUrl(article.image);
    mount(container, html`
        <a class="feature" href="${articleUrl(article)}" data-tilt>
            <div class="feature-media" data-parallax>
                ${image ? html`<img class="media-backdrop" src="${image}" alt="" aria-hidden="true" decoding="async" referrerpolicy="no-referrer">` : ''}
            </div>
            ${image ? html`<img class="feature-image media-main" src="${image}" alt="" width="1600" height="900" fetchpriority="high" decoding="async" referrerpolicy="no-referrer">` : ''}
            <div class="feature-shade"></div>
            <div class="feature-lines" aria-hidden="true"></div>
            <div class="feature-body">
                ${kicker(article)}
                <h1 class="feature-title">${frenchSpacing(article.title)}</h1>
                <p class="feature-excerpt">${frenchSpacing(article.excerpt)}</p>
                <p class="feature-meta">Par ${article.author || 'PaddockActu'}, le <time datetime="${article.date}">${formatDate(article.date)}</time></p>
                <span class="feature-cta">Lire l'article</span>
            </div>
        </a>`);
}

function renderTower(list, classification, riders) {
    const top = classification.slice(0, 10);
    const leader = top[0] ? top[0].points ?? 0 : 0;
    mount(list, top.map((item, i) => {
        const rider = item.rider || {};
        const photo = riderPhoto(rider, 'head', riders);
        const gap = leader - (item.points ?? 0);
        return html`
            <li class="tower-row${i === 0 ? ' is-leader' : ''}" data-color="${manufacturerColor(item.manufacturer)}">
                <span class="tower-pos">${item.position ?? i + 1}</span>
                <span class="tower-mf" title="${item.manufacturer || ''}"></span>
                ${photo ? html`<img class="tower-photo" src="${photo}" alt="" width="40" height="40" decoding="async">` : html`<span class="tower-photo"></span>`}
                <span class="tower-name"><span class="flag">${flag(rider.country)}</span>${riderShort(rider.full_name)}</span>
                <span class="tower-gap">${i === 0 ? html`<b>${leader}</b> pts` : '-' + gap}</span>
            </li>`;
    }));
    applyVars(list);
    list.classList.add('is-ready');
}

function renderTicker(track, classification) {
    const items = classification.slice(0, 15).map(item => html`
        <span class="ticker-item"><b>P${item.position}</b>${item.rider ? item.rider.full_name : ''}<em>${item.points ?? 0} pts</em></span>`);
    // Contenu doublé pour une boucle sans couture
    mount(track, [items, items]);
    marquee(track);
}

function renderNextGp(container, calendar, year, gpCounts) {
    if (stopCountdown) { stopCountdown(); stopCountdown = null; }
    const now = new Date();
    const index = calendar.findIndex(ev => new Date(ev.date_end) >= now);
    const seasonOver = index === -1;
    // Intersaison : on garde la dernière manche à l'affiche plutôt qu'un bloc vide
    const event = calendar[seasonOver ? calendar.length - 1 : index];
    if (seasonOver) {
        retitle($('#next-title'), 'Saison terminée');
        const track = safeUrl(event.track_image);
        const count = gpCounts[`${year}/${event.shortname}`] || 0;
        const nextYear = localDay(event.date_end).getFullYear() + 1;
        mount(container, html`
            <div class="next-info">
                <p class="next-round">Dernière manche, ${event.round} sur ${calendar.length}</p>
                <h3 class="next-name"><span class="flag">${flag(event.country)}</span>${gpName(event)}</h3>
                <p class="next-circuit">${event.circuit || ''}</p>
                <p class="next-dates">${dateRange(event.date_start, event.date_end)}</p>
                <p class="season-over">Rendez-vous en ${nextYear}. Le calendrier de la nouvelle saison s'affichera ici dès sa publication.</p>
                <a class="btn" href="#calendrier/${year}/${event.shortname}">Revoir la fiche du Grand Prix${count ? ` (${plural(count, 'article')})` : ''}</a>
            </div>
            <a class="next-track track-reveal" href="#calendrier/${year}/${event.shortname}" aria-label="Tracé du circuit" data-reveal>
                ${track ? html`<img src="${track}" alt="" width="600" height="400" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
            </a>`);
        animate(container);
        return;
    }
    const live = new Date(event.date_start) <= now;
    const track = safeUrl(event.track_image);
    const count = gpCounts[`${year}/${event.shortname}`] || 0;
    retitle($('#next-title'), 'Prochain départ');
    mount(container, html`
        <div class="next-info">
            <p class="next-round">${event.round === 1 ? `Ouverture de la saison ${year}` : `Manche ${event.round} sur ${calendar.length}`}</p>
            <h3 class="next-name"><span class="flag">${flag(event.country)}</span>${gpName(event)}</h3>
            <p class="next-circuit">${event.circuit || ''}</p>
            <p class="next-dates">${dateRange(event.date_start, event.date_end)}</p>
            ${live
                ? html`<p class="live-badge"><i></i>En piste en ce moment</p>`
                : html`<div class="countdown" role="timer" aria-label="Temps restant avant le début du week-end">
                    <span><b data-unit="d">0</b><small>jours</small></span>
                    <span><b data-unit="h">00</b><small>heures</small></span>
                    <span><b data-unit="m">00</b><small>minutes</small></span>
                    <span><b data-unit="s">00</b><small>secondes</small></span>
                </div>`}
            <a class="btn" href="#calendrier/${year}/${event.shortname}">Voir la fiche du Grand Prix${count ? ` (${plural(count, 'article')})` : ''}</a>
        </div>
        <a class="next-track track-reveal" href="#calendrier/${year}/${event.shortname}" aria-label="Tracé du circuit" data-reveal>
            ${track ? html`<img src="${track}" alt="" width="600" height="400" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
        </a>`);
    if (!live) stopCountdown = countdown(container, event.date_start, () => renderNextGp(container, calendar, year, gpCounts));
    animate(container);
}

function showError(container, message) {
    mount(container, html`<p class="empty">${message}</p>`);
}

export async function enter() {
    if (started) return;
    started = true;

    const hero = $('#hero');
    const bento = $('#home-articles');
    data.latestArticles().then(({ items, gp }) => {
        if (!items.length) {
            showError(hero, 'Aucun article publié pour le moment.');
            bento.closest('.section').hidden = true;
            return;
        }
        renderFeature(hero, items[0]);
        const rest = items.slice(1, 6);
        mount(bento, rest.map((a, i) => articleCard(a, { variant: i === 0 ? 'lead' : '' })));
        animate(hero);
        animate(bento);
        return gp;
    }).catch(() => {
        showError(hero, 'Les articles n\'ont pas pu être chargés. Rechargez la page pour réessayer.');
        return {};
    }).then(async gpCounts => {
        try {
            const { year } = await data.pickSeason('calendar');
            const calendar = await data.calendar(year);
            if (!calendar.length) throw new Error('calendrier vide');
            renderNextGp($('#next-gp'), calendar, year, gpCounts || {});
        } catch (e) {
            showError($('#next-gp'), "Le calendrier n'a pas pu être chargé. Rechargez la page pour réessayer.");
        }
    });

    // Tour de chrono : dernier classement disponible (bilan de la saison passée en intersaison)
    data.pickSeason('standings', null, 'motogp')
        .then(({ year, entry }) => Promise.all([
            data.standings('motogp', year), data.riders(), data.calendar(year).catch(() => []), year, entry
        ]))
        .then(([classification, riders, calendar, year, entry]) => {
            if (!classification.length) throw new Error('classement vide');
            renderTower($('#tower'), classification, riders);
            renderTicker($('#ticker'), classification);
            $('#tower-title').textContent = `MotoGP ${year}`;
            const season = seasonState(calendar, entry, 'motogp');
            if (season) $('#tower-round').textContent = season.remaining ? `${season.done}/${season.total}` : 'Final';
            $('.tower-more').href = `#classements/motogp/${year}`;
        })
        .catch(() => {
            mount($('#tower'), html`<li class="empty">Classement indisponible pour le moment.</li>`);
            $('.ticker').hidden = true;
        });
}
