// Animations. Règles : uniquement transform / opacity / clip-path (composités par le GPU),
// une seule boucle requestAnimationFrame partagée, rien ne tourne hors écran ou onglet caché,
// et tout est désactivé si l'utilisateur a demandé moins d'animations.
import { $$ } from './dom.js';
import { fx, flip, wipeTransition } from './fx.js';

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const rootEl = document.documentElement;

/* ---------- Apparition au défilement ---------- */

const revealObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            el.classList.add('is-in');
            revealObserver.unobserve(el);
            // Une fois entré, plus de délai de cascade (sinon le survol réagirait en retard)
            setTimeout(() => el.style.setProperty('--i', 0), 1200);
        });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 })
    : null;

/** Observe les éléments [data-reveal] (cascade via --i, recalculée par conteneur). */
export function reveal(root = document) {
    const items = $$('[data-reveal]:not(.is-in)', root);
    items.forEach((el, i) => {
        el.style.setProperty('--i', i % 8);
        if (reducedMotion || !revealObserver) el.classList.add('is-in');
        else revealObserver.observe(el);
    });
}

/* ---------- Titres découpés lettre par lettre ---------- */

export function splitText(root = document) {
    if (reducedMotion) return;
    $$('[data-split]:not(.is-split)', root).forEach(el => {
        const text = el.textContent.trim();
        if (!text || el.children.length) return;
        el.setAttribute('aria-label', text);
        let index = 0;
        const words = text.split(/(\s+)/).map(part => {
            if (/^\s+$/.test(part)) return document.createTextNode(' ');
            const word = document.createElement('span');
            word.className = 'sw';
            word.setAttribute('aria-hidden', 'true');
            for (const ch of part) {
                const c = document.createElement('span');
                c.className = 'sc';
                c.textContent = ch;
                c.style.setProperty('--ci', index++);
                word.appendChild(c);
            }
            return word;
        });
        el.replaceChildren(...words);
        el.classList.add('is-split');
        el.setAttribute('data-reveal', '');
    });
    reveal(root);
}

/* ---------- Compteurs ---------- */

const countObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            countObserver.unobserve(entry.target);
            runCount(entry.target);
        });
    }, { threshold: 0.4 })
    : null;

function runCount(el) {
    const target = Number(el.dataset.count);
    if (!Number.isFinite(target) || reducedMotion) { el.textContent = el.dataset.count; return; }
    const duration = 1100;
    const start = performance.now();
    const step = now => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 4);
        el.textContent = Math.round(target * eased).toLocaleString('fr-FR');
        if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

export function countUp(root = document) {
    $$('[data-count]:not(.is-counted)', root).forEach(el => {
        el.classList.add('is-counted');
        if (countObserver && !reducedMotion) countObserver.observe(el);
        else runCount(el);
    });
}

/* ---------- Inclinaison 3D + projecteur qui suit la souris ---------- */

export function tilt(root = document) {
    if (reducedMotion || !finePointer) return;
    $$('[data-tilt]:not(.is-tilt)', root).forEach(el => {
        el.classList.add('is-tilt');
        let frame = 0;
        el.addEventListener('pointermove', event => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const r = el.getBoundingClientRect();
                const x = (event.clientX - r.left) / r.width;
                const y = (event.clientY - r.top) / r.height;
                el.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
                el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
                el.style.setProperty('--rx', ((0.5 - y) * 6).toFixed(2) + 'deg');
                el.style.setProperty('--ry', ((x - 0.5) * 8).toFixed(2) + 'deg');
            });
        });
        el.addEventListener('pointerleave', () => {
            cancelAnimationFrame(frame);
            el.style.setProperty('--rx', '0deg');
            el.style.setProperty('--ry', '0deg');
        });
    });
}

/** Passe d'animation sur un conteneur fraîchement rendu. */
export function animate(root) {
    splitText(root);
    reveal(root);
    countUp(root);
    tilt(root);
    fx(root);
}

/* ---------- Boucle de défilement : vitesse, parallaxe, progression de lecture ---------- */

const marquees = new Set();
let lastY = window.scrollY;
let velocity = 0;
let ticking = false;
let loopRunning = false;
let lastTime = 0;

function onScroll() {
    if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateScroll);
    }
    startLoop();
}

function updateScroll() {
    ticking = false;
    const y = window.scrollY;
    velocity = velocity * 0.6 + (y - lastY) * 0.4;
    lastY = y;
    rootEl.style.setProperty('--scroll', y.toFixed(0));
    rootEl.classList.toggle('is-scrolled', y > 8);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    rootEl.style.setProperty('--progress', max > 0 ? Math.min(1, y / max).toFixed(4) : '0');
    if (!reducedMotion) {
        $$('[data-parallax]').forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.bottom < 0 || r.top > window.innerHeight) return;
            el.style.setProperty('--py', ((r.top + r.height / 2 - window.innerHeight / 2) * -0.12).toFixed(1) + 'px');
        });
    }
}

/** Bandeau défilant dont la vitesse suit celle du défilement de la page. */
export function marquee(track) {
    if (!track || reducedMotion) return;
    const state = { track, x: 0, visible: false };
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            state.visible = entry.isIntersecting;
            if (state.visible) startLoop();
        }).observe(track);
    } else {
        state.visible = true;
    }
    marquees.add(state);
    startLoop();
}

function startLoop() {
    if (loopRunning || reducedMotion) return;
    loopRunning = true;
    lastTime = performance.now();
    requestAnimationFrame(loop);
}

function loop(now) {
    const dt = Math.min(64, now - lastTime);
    lastTime = now;
    velocity *= 0.92;
    let active = Math.abs(velocity) > 0.05;
    const skew = Math.max(-8, Math.min(8, velocity * -0.25));
    rootEl.style.setProperty('--skew', skew.toFixed(2) + 'deg');
    rootEl.style.setProperty('--speed', Math.min(1, Math.max(0, Math.abs(velocity) - 6) / 40).toFixed(3));
    marquees.forEach(m => {
        if (!m.visible || document.hidden) return;
        active = true;
        const half = m.track.scrollWidth / 2;
        if (!half) return;
        m.x -= (0.05 + Math.min(1.6, Math.abs(velocity) * 0.04)) * dt * (velocity < -1 ? -1 : 1);
        if (m.x <= -half) m.x += half;
        if (m.x > 0) m.x -= half;
        m.track.style.transform = `translate3d(${m.x.toFixed(1)}px,0,0)`;
    });
    if (active) requestAnimationFrame(loop);
    else loopRunning = false;
}

export function initScroll() {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) startLoop(); });
    updateScroll();
}

/* ---------- Feux de départ (première visite de la session) ---------- */

export function intro() {
    if (!rootEl.classList.contains('intro')) return;
    let done = false;
    const finish = () => {
        if (done) return;
        done = true;
        rootEl.classList.add('intro-out');
        setTimeout(() => rootEl.classList.remove('intro', 'intro-out'), 450);
        window.removeEventListener('keydown', finish);
        window.removeEventListener('pointerdown', finish);
    };
    window.addEventListener('keydown', finish);
    window.addEventListener('pointerdown', finish);
    // 5 feux à 0,3 s d'intervalle, extinction, puis départ
    setTimeout(finish, 2100);
}

/* ---------- Transitions de page ---------- */

export function transition(update) {
    wipeTransition(update);
}

/* ---------- Compte à rebours ---------- */

/** Met à jour [data-unit] chaque seconde, uniquement quand c'est visible. Retourne stop(). */
export function countdown(container, targetIso, onDone) {
    const target = new Date(targetIso).getTime();
    const units = {
        d: container.querySelector('[data-unit="d"]'),
        h: container.querySelector('[data-unit="h"]'),
        m: container.querySelector('[data-unit="m"]'),
        s: container.querySelector('[data-unit="s"]')
    };
    const pad = n => String(n).padStart(2, '0');
    // Chaque chiffre qui change bascule comme un panneau de chronométrage
    const set = (el, value) => {
        if (!el || el.textContent === value) return;
        const first = !el.dataset.ready;
        el.textContent = value;
        el.dataset.ready = '1';
        if (!first) flip(el);
    };
    let timer = 0;
    const tick = () => {
        const left = Math.max(0, target - Date.now());
        const s = Math.floor(left / 1000);
        set(units.d, String(Math.floor(s / 86400)));
        set(units.h, pad(Math.floor(s / 3600) % 24));
        set(units.m, pad(Math.floor(s / 60) % 60));
        set(units.s, pad(s % 60));
        if (!left) { stop(); if (onDone) onDone(); }
    };
    const start = () => { if (!timer) { tick(); timer = setInterval(tick, 1000); } };
    const stop = () => { clearInterval(timer); timer = 0; };
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); };
}

/** Remplace le texte d'un titre découpé lettre par lettre et rejoue son animation. */
export function retitle(heading, text) {
    if (!heading || heading.getAttribute('aria-label') === text) return;
    heading.classList.remove('is-split', 'is-in');
    heading.removeAttribute('aria-label');
    heading.textContent = text;
    splitText(heading.parentElement);
}
