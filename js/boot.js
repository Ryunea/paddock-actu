// Chargé de façon synchrone dans <head>, avant le premier rendu : pose les classes qui
// pilotent les animations pour éviter tout flash. Le reste du site est dans js/app.js (module).
(function () {
    'use strict';
    var root = document.documentElement;
    root.classList.add('js');
    try {
        var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var src = document.currentScript ? document.currentScript.getAttribute('src') : '';
        var isHome = /^js\//.test(src) && (!location.hash || location.hash === '#accueil');
        // Feux de départ : une fois par session, sur l'accueil uniquement
        if (!reduce && isHome && !sessionStorage.getItem('pa-intro')) {
            root.classList.add('intro');
            sessionStorage.setItem('pa-intro', '1');
        }
    } catch (e) { /* stockage indisponible (navigation privée stricte) : pas d'intro */ }
})();
