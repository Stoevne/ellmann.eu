/* ellmann.eu: Die Seite ist ohne dieses Skript vollständig lesbar.
   Es macht die Mailadresse anklickbar, markiert den aktuellen Abschnitt in der Navigation
   und führt alte Links auf #impressum zur eigenen Impressumsseite. */
(() => {
  'use strict';

  const zumImpressum = () => { if (location.hash === '#impressum') location.replace('impressum.html'); };
  if (document.getElementById('impressum')) {
    zumImpressum();
    addEventListener('hashchange', zumImpressum);
  }

  // Im Quelltext steht die Adresse nur als "(at)" und "(punkt)", damit Sammelprogramme sie nicht finden.
  document.querySelectorAll('.mail').forEach((a) => {
    const adresse = a.textContent.trim().replace(/\s*\(at\)\s*/, '@').replace(/\s*\(punkt\)\s*/g, '.');
    a.textContent = adresse;
    a.href = 'mailto:' + adresse;
  });

  const kopf = document.querySelector('.kopf');
  const name = document.querySelector('.auftakt h1');
  if (!name || !('IntersectionObserver' in window)) {
    kopf.classList.remove('ganz-oben', 'name-steht');
    return;
  }

  // Kopfzeile: am Seitenanfang durchsichtig, der Name erscheint dort erst, wenn der große aus dem Bild ist
  const oben = () => kopf.classList.toggle('ganz-oben', scrollY < 8);
  addEventListener('scroll', oben, { passive: true });
  oben();
  new IntersectionObserver(([e]) => kopf.classList.toggle('name-steht', e.isIntersecting), { rootMargin: '-72px 0px 0px' }).observe(name);

  // Aktuellen Abschnitt in der Navigation markieren
  const links = new Map();
  kopf.querySelectorAll('nav a[href^="#"]').forEach((a) => links.set(document.querySelector(a.hash), a));
  const sichtbar = new IntersectionObserver((eintraege) => {
    eintraege.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) links.get(target).setAttribute('aria-current', 'true');
      else links.get(target).removeAttribute('aria-current');
    });
  }, { rootMargin: '-40% 0px -59.9% 0px' });
  links.forEach((_, abschnitt) => sichtbar.observe(abschnitt));
})();
