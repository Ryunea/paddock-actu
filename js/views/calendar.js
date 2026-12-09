// Calendrier : tour de saison, liste des Grands Prix et fiche détaillée.
// #calendrier (saison en cours), #calendrier/2019, #calendrier/AUT, #calendrier/2019/AUT
import { $, html, mount, safeUrl, applyVars } from '../lib/dom.js';
import * as data from '../lib/data.js';
import {
    flag, gpName, gpShort, dateRange, localDay, monthName, countryName, formatKm, plural, shortDate
} from '../lib/format.js';
import { animate, retitle } from '../lib/motion.js';
import { nextEventIndex, eventState, STATE_LABELS, countdownLabel } from '../lib/season.js';
import { cards } from './cards.js';
import { yearStrip } from './years.js';

let listYear = null;

function seasonLap(container, calendar, nextIndex, year) {
    const done = nextIndex === -1 ? calendar.length : nextIndex;
    const progress = calendar.length > 1 ? Math.round(Math.max(0, done - 0.5) / (calendar.length - 1) * 100) : 100;
    mount(container, html`
        <div class="lap-track" data-reveal>
            <span class="lap-fill" data-w="${Math.min(100, progress)}"></span>
            <span class="lap-bike" data-w="${Math.min(100, progress)}" aria-hidden="true"><i></i></span>
            ${calendar.map((event, i) => html`
                <a class="lap-dot is-${eventState(calendar, i, nextIndex)}" href="#calendrier/${year}/${event.shortname}"
                   title="${gpName(event)}, ${shortDate(event.date_start)}" aria-label="${gpName(event)}">
                    <span>${event.shortname}</span>
                </a>`)}
        </div>`);
}

function stats(container, calendar, nextIndex) {
    const done = nextIndex === -1 ? calendar.length : nextIndex;
    const next = nextIndex === -1 ? null : calendar[nextIndex];
    const last = calendar[calendar.length - 1];
    const tiles = [
        { label: 'Manches disputées', value: html`<b data-count="${done}">${done}</b><small>sur ${calendar.length}</small>` },
        { label: 'Prochain Grand Prix', value: next ? html`<b>${countdownLabel(next)}</b><small>${gpShort(next)}</small>` : html`<b class="is-text">Saison terminée</b>` },
        { label: 'Fin de saison', value: html`<b>${shortDate(last.date_end)}</b><small>${gpShort(last)}</small>` }
    ];
    mount(container, tiles.map(t => html`
        <div class="stat" data-reveal><span class="stat-label">${t.label}</span><span class="stat-value">${t.value}</span></div>`));
}

function list(container, calendar, nextIndex, gpCounts, year) {
    let month = '';
    const items = [];
    calendar.forEach((event, i) => {
        const m = monthName(event.date_start);
        if (m !== month) {
            month = m;
            items.push(html`<li class="cal-month">${m}</li>`);
        }
        const state = eventState(calendar, i, nextIndex);
        const count = gpCounts[`${year}/${event.shortname}`] || 0;
        items.push(html`
            <li class="cal-item is-${state}" data-reveal>
                <a class="cal-link" href="#calendrier/${year}/${event.shortname}">
                    <span class="cal-round">${event.round}</span>
                    <span class="cal-dates">${dateRange(event.date_start, event.date_end, 'short')}</span>
                    <span class="cal-name">
                        <strong><span class="flag">${flag(event.country)}</span>${gpName(event)}</strong>
                        <small>${event.circuit || ''}</small>
                    </span>
                    <span class="cal-articles">${count ? plural(count, 'article') : ''}</span>
                    <span class="badge">${state === 'next' ? countdownLabel(event) : STATE_LABELS[state]}</span>
                </a>
            </li>`);
    });
    mount(container, items);
}

async function renderList(year, years) {
    const [calendar, latest] = await Promise.all([
        data.calendar(year), data.latestArticles().catch(() => ({ gp: {} }))
    ]);
    if (!calendar.length) throw new Error('calendrier vide');
    const nextIndex = nextEventIndex(calendar);
    retitle($('#calendar-title'), `Calendrier ${year}`);
    yearStrip($('#calendar-years'), years, year, y => `#calendrier/${y}`);
    seasonLap($('#season-lap'), calendar, nextIndex, year);
    stats($('#calendar-stats'), calendar, nextIndex);
    list($('#calendar'), calendar, nextIndex, latest.gp, year);
    const view = $('#calendar-list-view');
    applyVars(view);
    animate(view);
}

async function renderDetail(container, calendar, index, year) {
    const event = calendar[index];
    const nextIndex = nextEventIndex(calendar);
    const state = eventState(calendar, index, nextIndex);
    const label = state === 'next' ? `${STATE_LABELS.next}, ${countdownLabel(event)}` : STATE_LABELS[state];
    const track = event.track || {};
    const laps = event.laps || {};
    const corners = (track.left_corners || 0) + (track.right_corners || 0);
    const tiles = [];
    if (track.length_m) tiles.push({ label: 'Longueur du circuit', value: formatKm(track.length_m), unit: '' });
    if (corners) tiles.push({ label: 'Virages', value: corners, unit: `${track.right_corners || 0} à droite, ${track.left_corners || 0} à gauche`, count: true });
    if (track.longest_straight_m) tiles.push({ label: 'Plus longue ligne droite', value: track.longest_straight_m, unit: 'm', count: true });
    if (laps.motogp) tiles.push({ label: 'Tours en MotoGP', value: laps.motogp, unit: laps.motogp_sprint ? `${laps.motogp_sprint} en sprint` : '', count: true });
    if (laps.moto2 || laps.moto3) tiles.push({ label: 'Tours Moto2 et Moto3', value: `${laps.moto2 || '?'} et ${laps.moto3 || '?'}`, unit: '' });
    const prev = calendar[index - 1];
    const next = calendar[index + 1];
    const trackImage = safeUrl(event.track_image);

    mount(container, html`
        <header class="gp-hero is-${state}">
            <div class="gp-hero-body">
                <p class="next-round">Manche ${event.round} sur ${calendar.length}</p>
                <h1 class="gp-title" data-split>${gpName(event)}</h1>
                <p class="gp-place"><span class="flag">${flag(event.country)}</span>${event.circuit || ''}${event.city ? `, ${event.city}` : ''}${event.country ? `, ${countryName(event.country)}` : ''}</p>
                <p class="gp-dates">${dateRange(event.date_start, event.date_end)} ${localDay(event.date_end).getFullYear()}</p>
                <span class="badge">${label}</span>
            </div>
            ${trackImage ? html`<div class="track-reveal" data-reveal><img class="gp-track" src="${trackImage}" alt="Tracé du circuit" width="600" height="400" decoding="async" referrerpolicy="no-referrer"></div>` : ''}
        </header>
        ${tiles.length ? html`<div class="stat-row">${tiles.map(t => html`
            <div class="stat" data-reveal>
                <span class="stat-label">${t.label}</span>
                <span class="stat-value"><b ${t.count ? html`data-count="${t.value}"` : ''}>${t.value}</b><small>${t.unit}</small></span>
            </div>`)}</div>` : ''}
        <h2 class="section-title">Articles du Grand Prix</h2>
        <div class="card-grid gp-articles"><div class="card card-skeleton" aria-hidden="true"></div></div>
        <nav class="gp-nav" aria-label="Grand Prix précédent et suivant">
            ${prev ? html`<a class="gp-prev" href="#calendrier/${year}/${prev.shortname}"><small>Précédent</small>${gpName(prev)}</a>` : html`<span></span>`}
            ${next ? html`<a class="gp-next" href="#calendrier/${year}/${next.shortname}"><small>Suivant</small>${gpName(next)}</a>` : html`<span></span>`}
        </nav>`);
    animate(container);
    document.title = gpName(event) + ' - PaddockActu';

    const grid = container.querySelector('.gp-articles');
    try {
        const articles = (await data.allArticles()).filter(a => a.gp === event.shortname && Number(a.season) === year);
        if (!container.contains(grid)) return; // la fiche a changé entre-temps
        if (articles.length) {
            mount(grid, cards(articles));
            animate(grid);
        } else {
            grid.outerHTML = '<p class="empty">Aucun article sur ce Grand Prix pour le moment.</p>';
        }
    } catch (e) {
        if (container.contains(grid)) grid.outerHTML = '<p class="empty">Les articles n\'ont pas pu être chargés.</p>';
    }
}

export async function enter(param) {
    const listView = $('#calendar-list-view');
    const detailView = $('#calendar-detail-view');
    // "2019/AUT", "2019", "AUT" ou rien
    const parts = (param || '').toUpperCase().split('/').filter(Boolean);
    const wantedYear = /^\d{4}$/.test(parts[0] || '') ? Number(parts.shift()) : null;
    const code = parts[0] || '';
    try {
        const { year, years } = await data.pickSeason('calendar', wantedYear);
        if (code) {
            const calendar = await data.calendar(year);
            const index = calendar.findIndex(ev => ev.shortname === code);
            if (index !== -1) {
                listView.hidden = true;
                detailView.hidden = false;
                $('#calendar-back').href = `#calendrier/${year}`;
                $('#calendar-back').textContent = `Calendrier ${year}`;
                await renderDetail($('#gp-detail'), calendar, index, year);
                return;
            }
        }
        listView.hidden = false;
        detailView.hidden = true;
        if (listYear !== year) {
            listYear = year;
            await renderList(year, years);
        }
    } catch (e) {
        listYear = null;
        listView.hidden = false;
        detailView.hidden = true;
        mount($('#calendar'), html`<li class="empty">Le calendrier n'a pas pu être chargé. Rechargez la page pour réessayer.</li>`);
    }
}
