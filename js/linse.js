/* ellmann.eu: die Linse über der Röntgenhand. In ihr sieht man dieselben Knochen räumlich, wie in einer 3D-Rekonstruktion aus der CT.
   Am Rechner folgt sie der Maus oder den Pfeiltasten. Auf dem Handy lässt sie sich zur Seite ziehen oder mit einem Tippen versetzen, Wischen nach oben und
   unten scrollt wie immer. Das Glas entsteht hier im Browser, ohne fremde Bibliothek. Kann ein Browser kein WebGL, fehlt nur die Linse. */
(async () => {
  'use strict';

  // Maße in Millimetern der Hand, Nullpunkt in der Mittelhand, y zeigt zu den Fingern, wie in werkzeuge/kopfbild.py
  const LINKS = -80, OBEN = 135, BREIT = 160;             // Ausschnitt des Röntgenbilds
  const RAUM = [-90, -95, 180, 236];                      // Ausschnitt der räumlichen Ansicht: links, unten, Breite, Höhe
  const RADIUS = 27, HALB = 37;                           // Linse und halbe Kante der Zeichenfläche, dazwischen ist Platz für den Schatten
  const TASTE = [-2.7, 82], HANDWURZEL = [-3.5, -31];     // Anfang und Ruheplatz

  const auftakt = document.querySelector('.auftakt');
  const feld = document.querySelector('.aufnahme');
  const flaeche = document.createElement('canvas');
  const gl = flaeche.getContext('webgl2', { antialias: false, depth: false });
  if (!gl) return;
  flaeche.className = 'linse';
  // Das Aussehen steht hier und nicht in seite.css, damit es auch stimmt, solange ein Browser noch das alte Stylesheet gespeichert hat.
  // pan-y: Wischen nach oben und unten scrollt weiter die Seite.
  flaeche.style.cssText = `position: absolute; left: 0; top: 0; width: calc(${2 * HALB} * var(--mm)); height: calc(${2 * HALB} * var(--mm)); border-radius: 50%; touch-action: pan-y; -webkit-tap-highlight-color: transparent`;
  flaeche.setAttribute('aria-hidden', 'true');

  const bild = new Image();
  bild.fetchPriority = 'low';
  bild.src = feld.dataset.raum;
  try { await bild.decode(); } catch { return; }      // fehlt das Bild, fehlt nur die Linse

  const ECKEN = `#version 300 es
    out vec2 v;
    void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; gl_Position = vec4(v, 0., 1.); }`;
  const GLAS = `#version 300 es
    precision highp float;
    in vec2 v; out vec4 aus;
    uniform sampler2D bild;
    uniform vec4 raum;
    uniform vec2 ort;                                     // Mitte der Linse
    uniform float halb, radius, pixel;                    // pixel: Millimeter je Bildpunkt
    uniform mat2 form;                                    // in Bewegung wird die Linse etwas länger
    vec3 hol(vec2 mm) { vec2 t = (mm - raum.xy) / raum.zw; return texture(bild, vec2(t.x, 1. - t.y)).rgb; }
    void main() {
      vec2 q = form * (v * halb);
      float l = length(q), r = l / radius;
      vec2 nach = q / max(l, 1e-4);

      // Form des Glases: in der Mitte flach, am Rand rund abfallend
      float x = clamp((1. - r) / .30, 0., 1.), y = 1. - x, k = 1. - y * y * y * y;
      vec3 n = normalize(vec3(nach * y * y * y / pow(max(k, .015), .75) * .46, 1.));
      float dick = radius * (.06 + .21 * pow(k, .25));

      // Lichtbrechung, für Rot, Grün und Blau etwas verschieden: daher der feine Farbsaum
      vec3 farbe = vec3(0.), summe = vec3(0.);
      for (int i = 0; i < 7; i++) {
        float f = float(i) / 6.;
        vec3 t = refract(vec3(0., 0., -1.), n, 1. / mix(1.495, 1.545, f));
        vec3 g = max(vec3(1. - 1.5 * f, 1. - abs(f - .5) * 1.6, 1.5 * f - .5), 0.);
        farbe += g * hol(ort + q / 1.06 + t.xy / -t.z * dick); summe += g;
      }
      farbe /= summe;

      // Glanz: Kante oben links hell, unten rechts schwächer, dazu ein weicher Schein auf der Kuppe
      float licht = dot(nach, vec2(-.62, .785));
      float kante = smoothstep(1. - 3.2 * pixel / radius - .03, 1. - 1.2 * pixel / radius, r);
      farbe = mix(farbe, vec3(.86, .85, .88), .30 * pow(1. - n.z, 1.6));
      farbe += kante * (.60 * pow(max(licht, 0.), 2.) + .30 * pow(max(-licht, 0.), 3.) + .06);
      vec2 s = q / radius - vec2(-.40, .52);
      farbe += .085 * exp(-dot(s, s) * 7.) + .03 * smoothstep(-.4, 1., licht * r);

      float maske = 1. - smoothstep(-.8 * pixel, .8 * pixel, l - radius);
      float schatten = .46 * (1. - smoothstep(.78, 1.30, length(q - vec2(1.4, -3.2)) / radius));
      aus = mix(vec4(0., 0., 0., schatten), vec4(min(farbe, 1.), 1.), maske);
    }`;
  const programm = gl.createProgram();
  for (const [art, text] of [[gl.VERTEX_SHADER, ECKEN], [gl.FRAGMENT_SHADER, GLAS]]) {
    const s = gl.createShader(art);
    gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(programm, s);
  }
  gl.linkProgram(programm);
  if (!gl.getProgramParameter(programm, gl.LINK_STATUS)) return;
  document.querySelector('.mit-linse').hidden = false;    // erst jetzt nennt die Bildzeile die Linse
  gl.useProgram(programm);
  const u = Object.fromEntries(['raum', 'halb', 'ort', 'radius', 'pixel', 'form'].map((n) => [n, gl.getUniformLocation(programm, n)]));
  gl.uniform4fv(u.raum, RAUM);
  gl.uniform1f(u.halb, HALB);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bild);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);

  // Ort und Größe hängen an Federn, deshalb schwingt die Linse etwas nach. Gerechnet wird nur, solange sie sich bewegt.
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  const ort = [...TASTE], ziel = [...TASTE], tempo = [0, 0];
  let gross = .02, wuchs = 0, steif = 90, bremse = 17;
  let skala = 1, laeuft = false, zuletzt = 0;             // skala: Bildpunkte je Millimeter

  const unterkante = (px) => OBEN - (px - feld.getBoundingClientRect().top) / skala;
  function gleite(x, y, s = steif, b = bremse) {
    steif = s; bremse = b;
    ziel[0] = Math.min(56, Math.max(-52, x));
    ziel[1] = Math.min(98, Math.max(unterkante(auftakt.getBoundingClientRect().bottom) + RADIUS * .8, y));
    if (!laeuft) { laeuft = true; zuletzt = performance.now(); requestAnimationFrame(takt); }
  }
  function takt(jetzt) {
    let rest = Math.min(.05, (jetzt - zuletzt) / 1000); zuletzt = jetzt;
    if (ruhig.matches) { ort[0] = ziel[0]; ort[1] = ziel[1]; tempo[0] = tempo[1] = wuchs = 0; gross = 1; }
    for (; rest > 0; rest -= 1 / 240) {
      const dt = Math.min(rest, 1 / 240);
      for (const i of [0, 1]) { tempo[i] += ((ziel[i] - ort[i]) * steif - tempo[i] * bremse) * dt; ort[i] += tempo[i] * dt; }
      wuchs += ((1 - gross) * 90 - wuchs * 13) * dt; gross += wuchs * dt;
    }
    zeichne();
    laeuft = Math.hypot(ziel[0] - ort[0], ziel[1] - ort[1]) + Math.hypot(...tempo) * .05 + Math.abs(1 - gross) * 20 + Math.abs(wuchs) > .02;
    if (laeuft) requestAnimationFrame(takt);
  }
  function zeichne() {
    const v = Math.hypot(...tempo), mehr = Math.min(.14, v / 1500), c = v ? tempo[0] / v : 1, s = v ? tempo[1] / v : 0;
    const a = 1 / (1 + mehr), b = 1 + mehr * .7;          // Umkehrung der Dehnung längs und quer zur Bewegung
    const px = (mm) => Math.round((mm - HALB) * skala * devicePixelRatio) / devicePixelRatio;
    flaeche.style.transform = `translate(${px(ort[0] - LINKS)}px, ${px(OBEN - ort[1])}px)`;
    gl.uniform2fv(u.ort, ort);
    gl.uniform1f(u.radius, RADIUS * gross);
    gl.uniform1f(u.pixel, 2 * HALB / flaeche.width);
    gl.uniformMatrix2fv(u.form, false, [a * c * c + b * s * s, (a - b) * c * s, (a - b) * c * s, a * s * s + b * c * c]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Ruheplatz: die Handwurzel. Ragt sie auf dem Handy noch unten aus dem Bild, bleibt die Linse darüber und gleitet beim Scrollen nach.
  const heim = () => [HANDWURZEL[0], Math.min(20, Math.max(HANDWURZEL[1], unterkante(innerHeight) + RADIUS + 5))];
  let selbst = false, steht = false, heimweg = 0;         // selbst: jemand hat sie in der Hand gehabt
  const stelle = (e) => { const f = feld.getBoundingClientRect(); return [LINKS + (e.clientX - f.left) / skala, OBEN - (e.clientY - f.top) / skala]; };
  const zurueck = () => { clearTimeout(heimweg); heimweg = setTimeout(() => gleite(...heim(), 40, 10), 900); };

  auftakt.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const [x, y] = stelle(e);
    if (Math.abs(x) > 76 || y > 128) { if (selbst) zurueck(); return; }
    clearTimeout(heimweg); selbst = true; gleite(x, y, 150, 19);
  });
  auftakt.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && selbst) zurueck(); });
  let griff = null;
  flaeche.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { const [x, y] = stelle(e); griff = [ort[0] - x, ort[1] - y]; } });
  flaeche.addEventListener('pointermove', (e) => { if (griff) { const [x, y] = stelle(e); selbst = true; gleite(x + griff[0], y + griff[1], 220, 24); } });
  for (const ende of ['pointerup', 'pointercancel']) flaeche.addEventListener(ende, () => { griff = null; });
  feld.addEventListener('click', (e) => { selbst = true; gleite(...stelle(e), 60, 12); });
  addEventListener('scroll', () => { if (steht && !selbst) gleite(...heim()); }, { passive: true });
  // Tastatur: Der Knopf erscheint erst, wenn man mit Tab bei ihm ankommt. Die Pfeiltasten versetzen die Linse um 8 Millimeter der Hand.
  // Er steht in der Bildzeile und nicht im Bild: Dort verdeckte er die Linse, und Eingabe- oder Leertaste galten als Klick ins Bild.
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'linse-knopf';
  knopf.textContent = 'Linse mit den Pfeiltasten bewegen';
  const schritt = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] };
  knopf.addEventListener('keydown', (e) => {
    if (!schritt[e.key]) return;
    e.preventDefault(); clearTimeout(heimweg); selbst = true;
    gleite(ziel[0] + schritt[e.key][0], ziel[1] + schritt[e.key][1], 150, 19);
  });
  knopf.addEventListener('click', (e) => e.stopPropagation());
  knopf.addEventListener('blur', () => { if (selbst) zurueck(); });
  flaeche.addEventListener('webglcontextlost', () => { flaeche.remove(); knopf.remove(); });

  // Auftritt nach der Belichtung: Sie wächst aus der leuchtenden Taste und gleitet am Mittelfinger entlang zur Handwurzel
  setTimeout(() => {
    feld.append(flaeche);
    (document.querySelector('.bildzeile') || feld).append(knopf);
    new ResizeObserver(() => {
      skala = feld.getBoundingClientRect().width / BREIT;
      flaeche.width = flaeche.height = Math.round(2 * HALB * skala * Math.min(devicePixelRatio, 3));
      gl.viewport(0, 0, flaeche.width, flaeche.width);
      gleite(...(steht && !selbst ? heim() : ziel));
    }).observe(auftakt);
    const start = performance.now() + (ruhig.matches ? -1e4 : 350);
    requestAnimationFrame(function weiter(t) {
      if (selbst) return;
      const a = Math.min(1, Math.max(0, (t - start) / 2100)), s = a * a * (3 - 2 * a), nach = heim();
      gleite(TASTE[0] + (nach[0] - TASTE[0]) * s, TASTE[1] + (nach[1] - TASTE[1]) * s);
      if (a < 1) requestAnimationFrame(weiter); else steht = true;
    });
  }, ruhig.matches ? 0 : Math.max(0, 1300 - performance.now()));
})();
