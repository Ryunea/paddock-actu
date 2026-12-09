// Indicateur glissant sous l'option active d'un groupe de boutons (filtres, onglets, menu).
export function moveIndicator(group, activeSelector = '[aria-pressed="true"], [aria-selected="true"], [aria-current="page"]') {
    if (!group) return;
    const indicator = group.querySelector('.seg-indicator, .nav-indicator');
    const active = group.querySelector(activeSelector);
    if (!indicator) return;
    if (!active || !active.offsetWidth) {
        indicator.style.opacity = '0';
        return;
    }
    const groupBox = group.getBoundingClientRect();
    const box = active.getBoundingClientRect();
    indicator.style.opacity = '1';
    indicator.style.setProperty('--x', (box.left - groupBox.left + group.scrollLeft).toFixed(1) + 'px');
    indicator.style.setProperty('--w', box.width.toFixed(1) + 'px');
}
