// Effets « bord de piste » : curseur, aimantation, écran de chrono, volet de page,
// cascades. Mêmes règles que motion.js : transform / opacity uniquement, une boucle rAF
// qui s'arrête dès que rien ne bouge, tout coupé si moins d'animations est demandé.
import { $$ } from './dom.js';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const rootEl = document.documentElement;

/* ---------- Curseur : point + anneau qui suit avec du retard ---------- */

const LINK_SELECTOR = 'a, button, [role="tab"], input, label, summary';
const READ_SELECTOR = '.card, .feature';

function initCursor() {
    const ring = document.createElement('div');
    ring.className = 'cursor';
    ring.setAttribute('aria-hidden', 'true');
    ring.innerHTML = '<span class="cursor-label">Lire</span>';
    const dot = document.createElement('div');
    dot.className = 'cursor-dot';
    dot.setAttribute('aria-hidden', 'true');
    document.body.append(ring, dot);

    const target = { x: -100, y: -100 };
    const pos = { x: -100, y: -100 };
    let running = false;

    const frame = () => {
        pos.x += (target.x - pos.x) * 0.2;
        pos.y += (target.y - pos.y) * 0.2;
        ring.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`;
        if (Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) > 0.3) requestAnimationFrame(frame);
        else running = false;
    };

    window.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse') return;
        target.x = event.clientX;
        target.y = event.clientY;
        dot.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
        rootEl.classList.add('has-cursor');
        if (!running) { running = true; requestAnimationFrame(frame); }
    }, { passive: true });

    document.addEventListener('pointerover', event => {
        const el = event.target instanceof Element ? event.target : null;
        ring.classList.toggle('is-read', !!(el && el.closest(READ_SELECTOR)));
        ring.classList.toggle('is-link', !!(el && el.closest(LINK_SELECTOR)));
    });
    document.addEventListener('pointerdown', () => ring.classList.add('is-down'));
    document.addEventListener('pointerup', () => ring.classList.remove('is-down'));
    document.documentElement.addEventListener('pointerleave', () => rootEl.classList.remove('has-cursor'));
}

/* ---------- Aimantation : les boutons se penchent vers la souris ---------- */

const MAGNET_SELECTOR = '.btn, .site-nav a, .year-chip, .seg-btn, .tower-more, .logo, .gp-prev, .gp-next, .back-link';

function initMagnet() {
    let current = null;
    let frame = 0;
    const release = el => {
        el.style.setProperty('--mgx', '0px');
        el.style.setProperty('--mgy', '0px');
    };
    document.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse') return;
        const el = event.target instanceof Element ? event.target.closest(MAGNET_SELECTOR) : null;
        if (current && current !== el) release(current);
        current = el;
        if (!el) return;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
            const r = el.getBoundingClientRect();
            const x = (event.clientX - (r.left + r.width / 2)) / r.width;
            const y = (event.clientY - (r.top + r.height / 2)) / r.height;
            el.style.setProperty('--mgx', (x * 10).toFixed(1) + 'px');
            el.style.setProperty('--mgy', (y * 8).toFixed(1) + 'px');
        });
    }, { passive: true });
}

/* ---------- Écran de chrono : les lettres défilent avant de se figer ---------- */

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** Fait défiler le texte d'un élément (texte seul) puis rétablit l'original. */
export function scramble(el, duration = 520) {
    if (reducedMotion || !el || el.children.length || el.dataset.scrambling) return;
    const original = el.textContent;
    if (!original.trim()) return;
    el.dataset.scrambling = '1';
    const start = performance.now();
    const step = now => {
        const t = Math.min(1, (now - start) / duration);
        const settled = Math.floor(original.length * t);
        let out = original.slice(0, settled);
        for (let i = settled; i < original.length; i++) {
            const ch = original[i];
            out += /\s|[,.:'’-]/.test(ch) ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }
        el.textContent = out;
        if (t < 1) requestAnimationFrame(step);
        else { el.textContent = original; delete el.dataset.scrambling; }
    };
    requestAnimationFrame(step);
}

const SCRAMBLE_ON_VIEW = '.stat-label, .next-round, .cal-month, .kicker-gp, .tower-head .tower-round, .eyebrow';
const scrambleObserver = 'IntersectionObserver' in window && !reducedMotion
    ? new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        scrambleObserver.unobserve(entry.target);
        scramble(entry.target, 650);
    }), { threshold: 0.6 })
    : null;

function initHoverScramble() {
    document.addEventListener('pointerover', event => {
        const el = event.target instanceof Element ? event.target.closest('.site-nav a, .year-chip, .seg-btn, .footer-links a') : null;
        if (el && !(event.relatedTarget instanceof Node && el.contains(event.relatedTarget))) scramble(el, 380);
    });
}

/* ---------- Cascades : les enfants de [data-stagger] arrivent un par un ---------- */

function stagger(root) {
    $$('[data-stagger]', root).forEach(list => {
        Array.from(list.children).forEach((child, i) => child.style.setProperty('--si', Math.min(i, 24)));
        list.classList.remove('is-staggered');
        // Une frame d'écart pour que l'animation reparte à chaque nouveau rendu
        requestAnimationFrame(() => list.classList.add('is-staggered'));
    });
}

/* ---------- Projecteur qui suit la souris sur les cartes ---------- */

function initSpotlight() {
    let frame = 0;
    document.addEventListener('pointermove', event => {
        const card = event.target instanceof Element ? event.target.closest('.card, .stat, .cal-link, .podium-tile') : null;
        if (!card) return;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
            const r = card.getBoundingClientRect();
            card.style.setProperty('--sx', (event.clientX - r.left).toFixed(0) + 'px');
            card.style.setProperty('--sy', (event.clientY - r.top).toFixed(0) + 'px');
            card.style.setProperty('--mx', ((event.clientX - r.left) / r.width * 100).toFixed(1) + '%');
            card.style.setProperty('--my', ((event.clientY - r.top) / r.height * 100).toFixed(1) + '%');
        });
    }, { passive: true });
}

/* ---------- Volet de changement de page ---------- */

let wipe = null;

/** Un volet diagonal couvre l'écran, la vue change dessous, puis il s'en va. */
export function wipeTransition(update) {
    if (reducedMotion || !Element.prototype.animate) { update(); return; }
    if (!wipe) {
        wipe = document.createElement('div');
        wipe.className = 'wipe';
        wipe.setAttribute('aria-hidden', 'true');
        wipe.innerHTML = '<i></i><i></i><i></i>';
        document.body.appendChild(wipe);
    }
    const bars = Array.from(wipe.children);
    const ease = 'cubic-bezier(0.7, 0, 0.3, 1)';
    wipe.classList.add('is-on');
    const cover = bars.map((bar, i) => bar.animate(
        [{ transform: 'translateX(-130%) skewX(-18deg)' }, { transform: 'translateX(0) skewX(-18deg)' }],
        { duration: 340, delay: i * 55, easing: ease, fill: 'forwards' }
    ));
    Promise.all(cover.map(a => a.finished)).catch(() => {}).then(() => {
        update();
        const leave = bars.map((bar, i) => bar.animate(
            [{ transform: 'translateX(0) skewX(-18deg)' }, { transform: 'translateX(130%) skewX(-18deg)' }],
            { duration: 420, delay: (bars.length - 1 - i) * 55, easing: ease, fill: 'forwards' }
        ));
        return Promise.all(leave.map(a => a.finished));
    }).catch(() => {}).then(() => wipe.classList.remove('is-on'));
}

/* ---------- Bascule des chiffres (compte à rebours, compteurs) ---------- */

export function flip(el) {
    if (reducedMotion || !el.animate) return;
    el.animate(
        [{ transform: 'translateY(-55%) rotateX(70deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
    );
}

/** Passe d'effets sur un conteneur fraîchement rendu. */
export function fx(root) {
    if (reducedMotion || !root) return;
    stagger(root);
    if (scrambleObserver) $$(SCRAMBLE_ON_VIEW, root).forEach(el => scrambleObserver.observe(el));
}

export function initFx() {
    if (reducedMotion) return;
    const lines = document.createElement('div');
    lines.className = 'speedlines';
    lines.setAttribute('aria-hidden', 'true');
    document.body.appendChild(lines);
    if (finePointer) {
        initCursor();
        initMagnet();
        initHoverScramble();
        initSpotlight();
    }
}
