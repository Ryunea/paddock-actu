// Classements pilotes : une catégorie chargée à la fois, à la demande.
import { $, $$, html, mount, applyVars } from '../lib/dom.js';
import * as data from '../lib/data.js';
import { flag, formatDate, GP_NAMES, manufacturerColor, plural } from '../lib/format.js';
import { animate } from '../lib/motion.js';
import { seasonState, riderPhoto } from '../lib/season.js';
import { moveIndicator } from './segmented.js';
import { yearStrip } from './years.js';

let current = null; // "motogp/2026"
let currentCat = 'motogp';
let currentYear = null;
let bound = false;
let renderToken = 0;

/** Trois derniers GP, du plus ancien au plus récent (l'API les donne dans l'autre sens). */
function formChips(item) {
    const entries = Object.entries(item.last_positions || {}).reverse();
    return entries.map(([code, pos]) => {
        const gp = GP_NAMES[code] || code;
        if (pos == null) return html`<span class="chip is-nc" title="${gp} : non classé">NC</span>`;
        const cls = pos === 1 ? ' is-win' : pos <= 3 ? ' is-podium' : '';
        return html`<span class="chip${cls}" title="${gp} : ${pos}${pos === 1 ? 'er' : 'e'}">${pos}</span>`;
    });
}

function renderPodium(container, classification, riders) {
    const leader = classification[0] ? classification[0].points ?? 0 : 0;
    mount(container, classification.slice(0, 3).map((item, i) => {
        const rider = item.rider || {};
        const bust = riderPhoto(rider, 'bust', riders);
        const gap = leader - (item.points ?? 0);
        return html`
            <article class="podium-tile p${i + 1}" data-reveal data-tilt data-color="${manufacturerColor(item.manufacturer)}">
                <span class="podium-number" aria-hidden="true">${rider.number ?? ''}</span>
                ${bust ? html`<img class="podium-bust" src="${bust}" alt="" width="260" height="320" decoding="async">` : ''}
                <div class="podium-body">
                    <span class="podium-rank">P${item.position ?? i + 1}</span>
                    <h3 class="podium-name"><span class="flag">${flag(rider.country)}</span>${rider.full_name || ''}</h3>
                    <p class="podium-team">${item.team ? item.team.name : ''}</p>
                    <p class="podium-points"><b data-count="${item.points ?? 0}">${item.points ?? 0}</b> pts
                        <em>${i === 0 ? 'Leader' : `à ${gap} pts`}</em></p>
                </div>
            </article>`;
    }));
}

function renderStats(container, classification, season) {
    const leader = classification[0] ? classification[0].points ?? 0 : 0;
    const second = classification[1] ? classification[1].points ?? 0 : 0;
    const tiles = [{ label: 'Écart entre P1 et P2', value: leader - second, unit: 'pts' }];
    const champion = classification[0];
    if (season && !season.remaining && champion) {
        tiles.push(
            { label: 'Victoires du champion', value: champion.race_wins ?? 0, unit: 'en course' },
            { label: 'Podiums du champion', value: champion.podiums ?? 0, unit: 'sur ' + season.total },
            { label: 'Manches disputées', value: season.total, unit: 'Grands Prix' }
        );
    } else if (season) {
        const contenders = classification.filter(r => (r.points ?? 0) + season.pointsLeft >= leader).length;
        tiles.push(
            { label: 'Manches restantes', value: season.remaining, unit: 'sur ' + season.total },
            { label: 'Points encore en jeu', value: season.pointsLeft, unit: 'pts' },
            { label: 'En lice pour le titre', value: contenders, unit: contenders > 1 ? 'pilotes' : 'pilote' }
        );
    }
    mount(container, tiles.map(t => html`
        <div class="stat" data-reveal>
            <span class="stat-label">${t.label}</span>
            <span class="stat-value"><b data-count="${t.value}">${t.value}</b><small>${t.unit}</small></span>
        </div>`));
}

function renderTable(tbody, classification, riders) {
    const leader = classification[0] ? classification[0].points ?? 0 : 0;
    mount(tbody, classification.map(item => {
        const rider = item.rider || {};
        const points = item.points ?? 0;
        const gap = leader - points;
        const photo = riderPhoto(rider, 'head', riders);
        return html`
            <tr data-color="${manufacturerColor(item.manufacturer)}">
                <td class="c-pos">${item.position ?? ''}</td>
                <td class="c-rider">
                    <span class="rider">
                        ${photo ? html`<img class="rider-photo" src="${photo}" alt="" width="40" height="40" loading="lazy" decoding="async">` : html`<span class="rider-photo"></span>`}
                        <span class="rider-text">
                            <strong><span class="flag">${flag(rider.country)}</span>${rider.full_name || ''}<span class="rider-number">${rider.number != null ? '#' + rider.number : ''}</span></strong>
                            <small>${item.team ? item.team.name : ''}</small>
                        </span>
                    </span>
                </td>
                <td class="hide-md"><span class="mf">${item.manufacturer || ''}</span></td>
                <td class="hide-sm"><span class="chips">${formChips(item)}</span></td>
                <td class="num hide-sm">${item.race_wins ?? 0}</td>
                <td class="num hide-sm">${item.podiums ?? 0}</td>
                <td class="num c-points">
                    <span class="points">${points}</span>
                    <span class="bar"><i data-w="${leader ? Math.max(2, Math.round(points / leader * 100)) : 0}"></i></span>
                    ${gap > 0 ? html`<small class="gap">-${gap}</small>` : ''}
                </td>
            </tr>`;
    }));
}

async function show(category, wantedYear) {
    if (!data.CATEGORIES.includes(category)) category = 'motogp';
    const token = ++renderToken;
    const tabs = $('#standings-tabs');
    $$('.seg-btn', tabs).forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.cat === category)));
    moveIndicator(tabs);

    const panel = $('#standings-panel');
    panel.classList.add('is-loading');
    try {
        const { year, entry, years } = await data.pickSeason('standings', wantedYear, category);
        current = `${category}/${year}`;
        currentCat = category;
        currentYear = year;
        const [classification, riders, calendar] = await Promise.all([
            data.standings(category, year), data.riders(), data.calendar(year).catch(() => [])
        ]);
        if (token !== renderToken) return; // un autre onglet a été choisi entre-temps
        if (!classification.length) throw new Error('classement vide');
        yearStrip($('#standings-years'), years, year, y => `#classements/${category}/${y}`);
        const season = seasonState(calendar, entry, category);
        renderPodium($('#podium'), classification, riders);
        renderStats($('#standings-stats'), classification, season);
        renderTable($('#standings-body'), classification, riders);
        applyVars(panel);
        animate(panel);
        let context = `Saison ${year}`;
        if (season && !season.remaining) context += `, terminée après ${plural(season.total, 'manche')}`;
        else if (season) context += `, après ${plural(season.done, 'manche')} sur ${season.total}`;
        if (season && season.remaining && entry.updated_at) context += `, données du ${formatDate(entry.updated_at)}`;
        $('#standings-context').textContent = context;
    } catch (e) {
        if (token !== renderToken) return;
        current = null; // la prochaine visite de la page réessaiera
        mount($('#podium'), '');
        mount($('#standings-stats'), '');
        mount($('#standings-body'), html`<tr><td colspan="7" class="empty">Le classement ${category} n'a pas pu être chargé. Rechargez la page pour réessayer.</td></tr>`);
    } finally {
        if (token === renderToken) panel.classList.remove('is-loading');
    }
}

export function enter(param) {
    if (!bound) {
        bound = true;
        $('#standings-tabs').addEventListener('click', event => {
            const tab = event.target.closest('.seg-btn');
            if (!tab || tab.dataset.cat === currentCat) return;
            const year = currentYear || '';
            history.replaceState(null, '', `#classements/${tab.dataset.cat}${year ? '/' + year : ''}`);
            show(tab.dataset.cat, year);
        });
        // Flèches gauche/droite entre les onglets (motif ARIA tablist)
        $('#standings-tabs').addEventListener('keydown', event => {
            if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
            const tabs = $$('.seg-btn', event.currentTarget);
            const i = tabs.indexOf(document.activeElement);
            const next = tabs[(i + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
            next.focus();
            next.click();
        });
    }
    // "#classements" (reprend la vue courante), "#classements/moto2" ou "#classements/moto2/2019"
    let [cat, year] = (param || '').toLowerCase().split('/');
    if (/^\d{4}$/.test(cat)) [cat, year] = [currentCat, cat];
    const category = cat || currentCat;
    const wantedYear = year ? Number(year) : cat ? null : currentYear;
    if (wantedYear && current === `${category}/${wantedYear}`) {
        moveIndicator($('#standings-tabs'));
        return;
    }
    show(category, wantedYear);
}
