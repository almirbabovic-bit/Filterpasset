// Bygger sajten till mappen _site/ från data/*.json och site.config.json.
// Kör lokalt med:  node build.mjs   (kräver Node 18 eller senare, inga paket behövs)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const OUT = '_site';
const read = f => JSON.parse(readFileSync(f, 'utf8'));
const cfg = read('site.config.json');
const FILTER = read('data/filter.json');
delete FILTER._info;
const MODELLER = read('data/modeller.json');
const BILDER = read('data/bilder.json');
const B = cfg.bas.endsWith('/') ? cfg.bas : cfg.bas + '/';
const TEST = !!cfg.testlage;
const harBild = k => existsSync(`assets/filter/${k}.webp`) && existsSync(`assets/filter/${k}-800.webp`);

// ---------- Kontroll av data: stoppar bygget med ett tydligt fel ----------
const fel = [];
const sedda = new Set();
for (const [i, m] of MODELLER.entries()) {
  const var_ = `modeller.json, rad ${i + 1} (${m.id || 'saknar id'})`;
  if (!m.id || !/^[a-z0-9-]+$/.test(m.id)) fel.push(`${var_}: "id" får bara innehålla a–z, 0–9 och bindestreck.`);
  if (sedda.has(m.id)) fel.push(`${var_}: id:t finns redan.`);
  sedda.add(m.id);
  if (!['franluft', 'ftx'].includes(m.typ)) fel.push(`${var_}: "typ" måste vara "franluft" eller "ftx".`);
  if (!m.tillverkare || !m.modell) fel.push(`${var_}: "tillverkare" och "modell" måste fyllas i.`);
  if (!FILTER[m.filter]) fel.push(`${var_}: filtret "${m.filter}" finns inte i filter.json.`);
}
for (const [k, f] of Object.entries(FILTER)) {
  if (!['verifierad', 'delvis', 'ska-verifieras'].includes(f.status)) fel.push(`filter.json, ${k}: "status" måste vara verifierad, delvis eller ska-verifieras.`);
  if (!Array.isArray(f.delar) || !f.delar.length) fel.push(`filter.json, ${k}: "delar" saknas.`);
  if (f.pris != null && typeof f.pris !== 'number') fel.push(`filter.json, ${k}: "pris" ska vara en siffra utan citattecken, till exempel 449.`);
  if (!harBild(k)) console.warn(`Obs: ${k} har ingen bild än. Sidan visar en platshållare. Se verktyg/README.md.`);
}
if (fel.length) { console.error('Bygget stoppades:\n- ' + fel.join('\n- ')); process.exit(1); }

// ---------- Hjälpare ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ph = t => `<span class="ph">[${esc(t)}]</span>`;
const val = (v, t) => (v === null || v === undefined || v === '') ? ph(t) : esc(v);
const TYP = { franluft: 'Frånluftsvärmepump', ftx: 'FTX-aggregat' };
const STATUS = { 'verifierad': 'Verifierad', 'delvis': 'Delvis verifierad', 'ska-verifieras': 'Ska verifieras' };
const label = m => `${m.tillverkare} ${m.modell}`;
const note = html => TEST ? `<div class="note">${html}</div>` : '';
const vecka = val(cfg.forstaLeveransVecka, 'X');
const IV = { 3: 'var 3:e månad', 6: 'var 6:e månad', 12: 'en gång per år', 24: 'vartannat år' };
// Filterklass som skiljer sig mellan källor får inte se säker ut för kunden
const klass = k => /källor/.test(k || '') ? ph('skiljer sig mellan källor, verifieras') : val(k, 'verifieras');
const stor = s => s[0].toUpperCase() + s.slice(1);

// Pris: riktigt pris, annars testpris (bara i testläge), annars platshållare
const prisTal = f => f.pris ?? (TEST ? f.testpris ?? null : null);
const arTest = f => f.pris == null && prisTal(f) != null;
const pris = f => prisTal(f) == null ? `${ph('pris')} kr` : `<span class="pr${arTest(f) ? ' test' : ''}">${prisTal(f)} kr</span>`;

// Erbjudande: vad en leverans innehåller
const erb = m => {
  const f = FILTER[m.filter], e = { ...cfg.erbjudande[m.typ], ...(f.erbjudande || {}) };
  if (!e.antal) e.antal = f.delar.length;
  e.perByte = m.antal || f.delar.length;
  return e;
};
const matt = f => (f.delar[0].matt.match(/\d+(?: × \d+)+/) || [`${f.bredd} × ${f.hojd}`])[0];

// ---------- Filterbild med måttlinjer (3D-renderad efter måtten i filter.json) ----------
function mattlinjer(k) {
  const b = BILDER[k], f = FILTER[k]; if (!b || !harBild(k)) return '';
  const P = b.punkter, W = 100, H = 80;
  const s = p => [p[0] * W, p[1] * H];
  // Flyttar en linje utåt, vinkelrätt från bildens mitt
  const linje = (a, c, ut) => {
    const [x1, y1] = s(P[a]), [x2, y2] = s(P[c]); const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy); let nx = -dy / l, ny = dx / l;
    const mx = (x1 + x2) / 2 - W / 2, my = (y1 + y2) / 2 - H / 2; if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
    const o = [nx * ut, ny * ut];
    return { a: [x1 + o[0], y1 + o[1]], c: [x2 + o[0], y2 + o[1]], n: [nx, ny] };
  };
  const djup = +(f.delar[0].matt.match(/\d+ × \d+ × (\d+)/) || [])[1] || 0;
  const L = [{ ...linje('vn', 'hn', 3.2), t: f.bredd }, { ...linje('vb', 'vub', 2.6), t: f.hojd }];
  if (djup > 20) L.push({ ...linje('vn', 'vb', 3.2), t: djup });
  const tick = (p, n) => `M${(p[0] - n[0]).toFixed(2)} ${(p[1] - n[1]).toFixed(2)}L${(p[0] + n[0]).toFixed(2)} ${(p[1] + n[1]).toFixed(2)}`;
  const d = L.map(l => `M${l.a.map(v => v.toFixed(2)).join(' ')}L${l.c.map(v => v.toFixed(2)).join(' ')}${tick(l.a, l.n)}${tick(l.c, l.n)}`).join('');
  return `<svg class="mlin" viewBox="0 0 100 80" aria-hidden="true"><path d="${d}"/></svg>` +
    L.map(l => { const x = (l.a[0] + l.c[0]) / 2 + l.n[0] * 4.3, y = (l.a[1] + l.c[1]) / 2 + l.n[1] * 3.7; return `<span class="mtxt" aria-hidden="true" style="left:${x.toFixed(1)}%;top:${(y / 0.8).toFixed(1)}%">${l.t}</span>`; }).join('');
}
const bildAlt = k => `${FILTER[k].namn}, 3D-bild ritad efter måtten`;
const bild = (k, { ivrig, sizes = '(max-width:900px) 100vw, 58vw' } = {}) => !harBild(k) ? `<div class="utan-bild">${ph('bild på ' + FILTER[k].namn)}</div>` :
  `<img src="${B}assets/filter/${k}-800.webp" srcset="${B}assets/filter/${k}-800.webp 800w, ${B}assets/filter/${k}.webp 1400w" sizes="${sizes}" width="1400" height="1120" alt="${esc(bildAlt(k))}"${ivrig ? ' fetchpriority="high"' : ' loading="lazy"'}>`;

rmSync(OUT, { recursive: true, force: true });
function write(path, html) {
  const p = join(OUT, path);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, html);
}

const logoSvg = `<svg width="30" height="24" viewBox="0 0 30 24" aria-hidden="true"><path d="M2 21L7 3l5 18L17 3l5 18L27 3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ---------- Sidmall ----------
const NAV = [['hitta/', 'Hitta filter'], ['#sa-funkar-det', 'Så funkar det'], ['#pris', 'Pris'], ['fragor/', 'Frågor']];
function layout({ path, title, desc, page, body, himmel, kort }) {
  return `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | ${esc(cfg.namn)}</title>
<meta name="description" content="${esc(desc || 'Kompatibla filter till FTX-aggregat och frånluftsvärmepumpar, hemskickade när det är dags att byta.')}">
<meta name="theme-color" content="${himmel ? '#c6dae7' : '#ffffff'}">
${cfg.doljForSokmotorer ? '<meta name="robots" content="noindex, nofollow">' : ''}
<link rel="icon" href="${B}assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="${B}assets/fonts/familjen-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${B}assets/fonts/instrument-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${B}assets/site.css">
</head>
<body class="${himmel ? 'himmel' : ''}" data-page="${page}" data-bas="${B}"${TEST ? ' data-test' : ''}>
<a class="skip" href="#main">Hoppa till innehållet</a>
${TEST ? `<div class="proto" role="region" aria-label="Testversion">Testversion. Inga köp genomförs och priserna är testpriser.</div>` : ''}
<header class="hdr"><div class="wrap">
<a class="logo" href="${B}">${logoSvg}<span>${esc(cfg.namn)}</span></a>
${kort ? `<span class="hdr-trygg">Inget dras idag</span>` : `<nav class="nav" id="nav" aria-label="Huvudmeny">${NAV.map(([h, t]) => `<a href="${B}${h}"${path === h ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
<div class="hdr-h"><a class="mina" href="${B}mina-abonnemang/"${path === 'mina-abonnemang/' ? ' aria-current="page"' : ''}>Mina sidor</a><button class="meny" type="button" id="meny" aria-expanded="false" aria-controls="nav">Meny</button></div>`}
</div></header>
<main id="main">
${body}
</main>
<footer class="ftr"><div class="wrap">
<div class="ftr-a"><a class="logo" href="${B}">${logoSvg}<span>${esc(cfg.namn)}</span></a><p>Drivs av ${esc(cfg.foretag)}, org.nr ${val(cfg.orgnr, 'org.nr')}.<br>Vi säljer kompatibla filter och har ingen koppling till tillverkarna.</p></div>
<nav aria-label="Sidfot"><ul>
<li><a href="${B}hitta/">Hitta filter</a></li><li><a href="${B}fragor/">Frågor och svar</a></li><li><a href="${B}kontakt/">Kontakt</a></li>
</ul><ul>
<li><a href="${B}angra-kop/">Ångra köp här</a></li><li><a href="${B}mina-abonnemang/">Säg upp abonnemang</a></li><li><a href="${B}villkor/">Villkor</a></li>
</ul><ul>
<li><a href="${B}integritet/">Integritet</a></li><li><a href="${B}cookies/">Cookies</a></li>
</ul></nav>
</div></footer>
<div class="ck" id="ck" role="region" aria-labelledby="ck-h" hidden>
<div><h2 id="ck-h">Får vi mäta besöket?</h2>
<p>Statistik och annonsmätning, bara om du säger ja. <a href="${B}cookies/">Läs mer</a></p></div>
<div id="ck-custom" hidden>
<label><input type="checkbox" checked disabled> Nödvändiga (alltid på)</label>
<label><input type="checkbox" id="ck-stat"> Statistik</label>
<label><input type="checkbox" id="ck-mark"> Annonsmätning</label>
</div>
<div class="ck-k">
<button class="btn sek" type="button" data-ck="nec">Nej tack</button>
<button class="btn sek" type="button" data-ck="all">Ja, okej</button>
<button class="lank" type="button" data-ck="custom" id="ck-cbtn">Välj själv</button>
</div>
</div>
${TEST ? `<button class="tp-btn" type="button" id="tp-btn" aria-expanded="false" aria-controls="tp">Testpanel</button>
<aside class="tp" id="tp" aria-label="Testpanel" hidden>
<h2>Testpanel</h2>
<p class="dis">Syns bara i testläge. Data sparas i din webbläsare.</p>
<div class="field"><label for="ad">Annonskostnad hittills (kr)</label><input id="ad" type="number" inputmode="numeric" min="0" step="1"></div>
<div class="kpis" id="kpis"></div>
<label class="sw"><input type="checkbox" id="notes-sw"> Visa UX- och juridikanteckningar</label>
<div class="rad">
<a class="btn sek" href="${B}modell/flexit-nordic-s4/?utm_source=google&amp;utm_campaign=flexit-nordic-s4" id="sim-ad">Simulera annonsklick (Flexit S4)</a>
<button class="btn sek" type="button" id="reset">Nollställ testdata</button>
</div>
<h3>Händelselogg</h3>
<ol id="log" reversed></ol>
</aside>` : ''}
<div class="visually-hidden" aria-live="polite" id="live"></div>
<script src="${B}assets/data.js"></script>
<script src="${B}assets/site.js"></script>
</body>
</html>
`;
}

// ---------- Byggstenar ----------
const marken = typ => { const o = {}; MODELLER.filter(m => m.typ === typ).forEach(m => (o[m.tillverkare] ??= []).push(m)); return o; };
const modellista = `<div class="mlista">${['ftx', 'franluft'].map(t => `<section><h3>${t === 'ftx' ? 'FTX-aggregat' : 'Frånluftsvärmepumpar'}</h3><dl>${Object.entries(marken(t)).map(([k, ms]) => `<div><dt>${esc(k)}</dt><dd>${ms.map(m => `<a href="${B}modell/${m.id}/"><span class="visually-hidden">${esc(k)} </span>${esc(m.modell)}</a>`).join('')}</dd></div>`).join('')}</dl></section>`).join('')}</div>`;
const spann = t => { const l = [...new Set(MODELLER.filter(m => m.typ === t && !FILTER[m.filter].erbjudande).map(m => prisTal(FILTER[m.filter])).filter(Boolean))].sort((a, b) => a - b); if (!l.length) return `${ph('pris')} kr`; const test = MODELLER.some(m => m.typ === t && arTest(FILTER[m.filter])); return `<span class="pr${test ? ' test' : ''}">${l.length > 1 ? `${l[0]}–${l.at(-1)}` : l[0]} kr</span>`; };
const FRAGOR = {
  dras: ['När dras pengarna?', `<p>När paketet skickas, aldrig tidigare. När du beställer sparas bara ditt kort. Har du abonnemang får du e-post ${cfg.dagarForeDragning} dagar före varje dragning, så att du hinner hoppa över eller säga upp.</p>`],
  original: ['Är det originalfilter?', `<p>Nej. Det är kompatibla filter från ${ph('leverantör')}, gjorda efter samma mått som originalet. Kräver tillverkaren originalfilter står det på modellens sida.</p>`],
  garanti: ['Påverkar ett kompatibelt filter garantin på aggregatet?', `<p>${ph('svaret ska utredas med tillverkare och jurist före lansering')}</p>`],
  fel: ['Vad händer om filtret inte passar?', `<p>Hör av dig, så skickar vi rätt filter eller betalar tillbaka. ${ph('villkor och returfrakt fastställs')}</p>`],
  ofta: ['Hur ofta behöver jag byta?', `<p>Det beror på huset, läget och filtret. Finns det ett råd från tillverkaren står det på din modells sida. Du väljer själv hur ofta vi skickar och kan ändra när du vill.</p>`],
  sagupp: ['Hur säger jag upp?', `<p>På <a href="${B}mina-abonnemang/">Mina sidor</a>. Uppsägningen gäller direkt och inga fler dragningar görs.</p>`],
  angra: ['Hur ångrar jag ett köp?', `<p>Inom 14 dagar från att du fått paketet. Använd <a href="${B}angra-kop/">ångerfunktionen</a>, så får du en bekräftelse direkt.</p>`]
};
const fragor = ks => ks.map(k => `<details><summary>${FRAGOR[k][0]}</summary>${FRAGOR[k][1]}</details>`).join('');

// ---------- Startsida ----------
const ren = alt => `<img src="${B}assets/filter/flexit-s4-solo-800.webp" width="1400" height="1120" alt="${alt}" loading="lazy">`;
const START = 'flexit-nordic-s4';
const startM = MODELLER.find(m => m.id === START) || MODELLER[0];
const sokfalt = (extra = '') => `<form class="finder" id="sok-form" role="search" aria-label="Sök filter efter modell" novalidate>
<div class="combo">
<label for="sok">Vilken modell har du?</label>
<div class="sbar">
<input id="sok" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sok-lista" aria-describedby="sok-tom" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="Till exempel Flexit S4">
<button class="btn" type="submit">Hitta filter</button>
</div>
<ul id="sok-lista" role="listbox" aria-label="Modeller" hidden></ul>
</div>
<p class="sokmsg" id="sok-tom" aria-live="polite"></p>
${extra}</form>`;

write('index.html', layout({ path: '', page: 'start', himmel: true, title: 'Filter till FTX-aggregat och frånluftsvärmepump, hemskickat', body: `
<section class="hero"><div class="wrap">
<div class="hero-t">
<h1>Rätt filter hemma när det är dags att byta</h1>
<p class="lead">Till FTX-aggregat och frånluftsvärmepumpar. Sök din modell, så ser du filter, mått och pris direkt.</p>
${sokfalt(`<p class="hjalp">Vet du inte modellen? <a href="${B}hitta/">Hitta den på märket eller måtten</a></p>`)}
</div>
<figure class="hero-b" id="hero-b" data-start="${startM.id}">
<div class="duk">${bild(startM.filter, { ivrig: true })}<div class="matt">${mattlinjer(startM.filter)}</div></div>
<figcaption id="hero-c"><b>${esc(label(startM))}</b><span>${esc(FILTER[startM.filter].namn)}, ${matt(FILTER[startM.filter])} mm</span></figcaption>
</figure>
</div></section>
<div class="wrap">${note('<b>Bilden är en del av sökningen:</b> när man markerar en modell i listan byts filtret mot just den modellens, med rätt mått. Den som har sitt gamla filter framför sig kan jämföra direkt (igenkänning före minne, NN/g). Sökningen tar även gamla artikelnummer och mått, eftersom kunder söker delar på det de har i handen (Baymard om kompatibla produkter).')}</div>

<section class="band ar" id="sa-funkar-det"><div class="wrap">
<div class="ar-h"><h2>Ett år med och utan oss</h2>
<p>Ett fullt filter syns inte utifrån, så bytet glöms bort. Dra i reglaget och se vad som händer månad för månad.</p></div>
<div class="ar-b">
<figure><div class="duo">${ren('Filter som byts i tid')}<img class="smuts" id="sm-med" src="${B}assets/filter/flexit-s4-solo-smuts-800.webp" width="1400" height="1120" alt="" loading="lazy"></div><figcaption><b>Med filter var 6:e månad</b></figcaption></figure>
<figure><div class="duo">${ren('Samma filter utan byte')}<img class="smuts" id="sm-utan" src="${B}assets/filter/flexit-s4-solo-smuts-800.webp" width="1400" height="1120" alt="" loading="lazy"></div><figcaption><b>Utan byte</b></figcaption></figure>
</div>
<div class="ar-r">
<label for="manad">Månad <span id="manad-t">9</span></label>
<input type="range" id="manad" min="0" max="12" step="1" value="9" aria-valuetext="Månad 9">
<div class="skala" aria-hidden="true"><span>Beställning</span><span>6 månader</span><span>12 månader</span></div>
<ol class="hand" id="hand">
<li data-fran="0" data-till="5"><b>Första satsen kommer</b><span>Kortet dras när paketet skickas, inte när du beställer. En kort film visar hur du byter.</span></li>
<li data-fran="5" data-till="6"><b>E-post ${cfg.dagarForeDragning} dagar innan</b><span>Du ser vad som kommer och vad det kostar. Hoppa över eller säg upp om du inte behöver det.</span></li>
<li data-fran="6" data-till="12"><b>Ny sats och ett SMS</b><span>Paketet kommer och SMS:et påminner. Byt filter och slipp tänka på det i ett halvår.</span></li>
</ol>
<p class="fin">Bilderna är en illustration. Hur fort ett filter blir fullt beror på huset och var du bor.</p>
</div>
${note('<b>Så funkar det som kunden själv styr:</b> Baymards tester av abonnemangssajter visar att folk avgör om tjänsten passar dem på den här förklaringen, och att den ska täcka vad som ingår, pris och leverans. Reglaget ersätter tre textrutor. Det går att styra med piltangenter och läses upp som "Månad 9".')}
</div></section>

<section class="band pris" id="pris"><div class="wrap">
<h2>Ett pris per leverans, med allt inräknat</h2>
<div class="pris-g">
<div><h3>FTX-aggregat</h3><p class="stort">${spann('ftx')}</p><p>En sats med filter till både tilluft och frånluft. Var 6:e månad eller en gång per år.</p></div>
<div><h3>Frånluftsvärmepump</h3><p class="stort">${spann('franluft')}</p><p>En box med fyra filter, en gång per år eller vartannat år, och ett SMS var tredje månad när det är dags att titta till filtret.</p></div>
<ul class="ingar"><li>${cfg.fraktIngar ? 'Frakt och moms ingår' : 'Moms ingår'}</li><li>Ingen bindningstid</li><li>Samma pris om du bara köper en gång</li><li>0 kr idag, kortet dras när vi skickar</li></ul>
</div>
${note('<b>Pris på startsidan:</b> i Baymards tester lämnade många sajten när de inte hittade priset inom några minuter, och ett gömt pris uppfattades som ett försök att lura dem. <b>Samma pris för abonnemang och engångsköp:</b> då mäter testet om folk vill ha tjänsten, inte om de vill ha rabatten. Priserna är förslagen i fliken Kalkyl.')}
</div></section>

<section class="band komp"><div class="wrap">
<div><h2>Kompatibelt, inte original. Det säger vi rakt ut.</h2>
<p class="lead">Billiga filter har dåligt rykte av en anledning: glapp i kanten släpper igenom damm, och för tät väv stryper luften. Därför säljer vi bara filter där leverantören kan visa tre saker.</p></div>
<ul class="krav">
<li><b>Måtten stämmer med originalets</b><span>Så att filtret sluter tätt mot ramen. Måtten står på varje modellsida.</span></li>
<li><b>Filterklassen är testad enligt ISO 16890</b><span>Testrapport: ${ph('från leverantören')}</span></li>
<li><b>Luften kommer igenom</b><span>Tryckfall jämfört med originalet: ${ph('mätvärde från leverantören')}</span></li>
</ul>
${note('<b>Varför så rakt?</b> På Byggahus beskriver villaägare att billiga filterbutiker känns suspekta, att filter haft glapp vid ramen och för högt tryckfall. Det är invändningen sajten måste svara på. <b>Obs:</b> de tre kraven är löften. Lansera dem inte förrän leverantören har lämnat underlaget.')}
</div></section>

<section class="band utan-topp" id="modeller"><div class="wrap">
<h2>${MODELLER.length} modeller från ${new Set(MODELLER.map(m => m.tillverkare)).size} tillverkare</h2>
${modellista}
<p class="saknas">Saknas din? <a href="${B}saknas-modell/">Tipsa oss, så hör vi av oss när vi har filtret</a></p>
</div></section>

<section class="band fr"><div class="wrap">
<h2>Innan du bestämmer dig</h2>
<div class="fr-l">${fragor(['original', 'fel', 'dras', 'ofta'])}<p><a href="${B}fragor/">Alla frågor och svar</a></p></div>
</div></section>` }));

// ---------- Modellsidor ----------
for (const m of MODELLER) {
  const F = FILTER[m.filter], e = erb(m), same = MODELLER.filter(x => x.filter === m.filter && x.id !== m.id);
  const delar = [...F.delar, ...(m.extraDelar || [])];
  const innehall = m.typ === 'ftx' ? `${e.antal} filter i varje ${e.enhet}, till tilluft och frånluft` : e.antal > 1 ? `${e.antal} filter i varje ${e.enhet}${e.perByte > 1 ? `, räcker till ${Math.floor(e.antal / e.perByte)} byten` : ''}` : '1 filter';
  write(`modell/${m.id}/index.html`, layout({
    path: `modell/${m.id}/`, page: 'modell', himmel: true, title: `Filter till ${label(m)}`,
    desc: `${F.namn} som passar ${label(m)}. Hemskickat när det är dags att byta, betala per leverans.`,
    body: `
<section class="pdp"><div class="wrap">
<div class="pdp-t">
<p class="brod"><a href="${B}hitta/">Hitta filter</a> <span aria-hidden="true">/</span> ${esc(m.tillverkare)}</p>
<h1>Filter till ${esc(label(m))}</h1>
<p class="pdp-i">${esc(F.namn)}. ${stor(innehall)}.</p>
</div>
<figure class="pdp-b"><div class="duk">${bild(m.filter, { ivrig: true })}<div class="matt">${mattlinjer(m.filter)}</div></div>
<figcaption>3D-bild ritad efter måtten i mm. Färg och ram kan skilja sig. ${ph('ersätts med foto på riktigt filter')}</figcaption></figure>
<form class="kop" id="plan-form" data-model="${m.id}" novalidate>
<p class="kop-p"><span class="stort">${pris(F)}</span> <span>per ${esc(e.enhet)}${cfg.fraktIngar ? ', frakt och moms ingår' : ' inkl. moms'}</span></p>
<fieldset><legend>Hur vill du köpa?</legend>
<p class="errmsg" id="plan-err" hidden>Välj abonnemang eller en gång, så kan du gå vidare.</p>
<div class="val">
<label class="opt"><input type="radio" name="plan" value="abo"><span><b>Abonnemang</b><small>${esc(e.ny)} ${esc(e.enhet)} ${e.intervall.length > 1 ? 'så ofta du vill' : IV[e.intervall[0]]}. Säg upp när som helst.</small></span></label>
<div class="ivl" id="ivl"${e.intervall.length > 1 ? '' : ' data-ett'} hidden><fieldset><legend>Hur ofta?</legend><div class="seg">${e.intervall.map(i => `<label><input type="radio" name="iv" value="${i}"${i === e.forvalt ? ' checked' : ''}><span>${stor(IV[i])}</span></label>`).join('')}</div></fieldset></div>
<label class="opt"><input type="radio" name="plan" value="eng"><span><b>En gång</b><small>${esc(e.en)} ${esc(e.enhet)}, inget mer.</small></span></label>
</div></fieldset>
<dl class="nar" id="nar"><div><dt>Idag</dt><dd>0 kr</dd></div><div><dt>När vi skickar, vecka ${vecka}</dt><dd>${pris(F)}</dd></div><div id="nar-s" hidden><dt>Sedan <span id="nar-iv"></span></dt><dd>${pris(F)}</dd></div></dl>
<button class="btn bred" type="submit">Till kassan</button>
<p class="kop-f">Fel filter? Vi skickar rätt eller betalar tillbaka.</p>
</form>
</div></section>
${m.notis ? `<div class="wrap"><p class="notis"><b>Bra att veta om ${esc(label(m))}</b> ${esc(m.notis)}</p></div>` : ''}
<div class="wrap">${note(`<b>Datastatus:</b> <span class="status ${F.status}">${STATUS[F.status]}</span> ${esc(F.kommentar)} Källor (interna): ${F.kallor.map((u, i) => `<a href="${esc(u)}">källa ${i + 1}</a>`).join(', ')}.<br><b>Köpvalet först:</b> på mobil låg det tidigare 1 400 px ner, efter tabell och bilder. Nu syns bild, pris och val först och fakta efteråt. <b>Inget förval av abonnemang:</b> ett förval skulle snedvrida andelen du mäter. Intervallet visas först när det är relevant (progressiv visning, NN/g).`)}</div>
<section class="band koll"><div class="wrap">
<div class="koll-h"><h2>Jämför med ditt gamla filter</h2><p>Mät det gamla filtret utvändigt, eller läs på kanten. Några millimeters skillnad är normalt.</p></div>
<div>
<div class="tw"><table class="tab"><thead><tr><th scope="col">Sitter i</th><th scope="col">Mått</th><th scope="col">Filterklass</th></tr></thead><tbody>
${delar.map(d => `<tr><th scope="row">${esc(d.plats)}</th><td>${esc(d.matt)}</td><td>${klass(d.klass)}</td></tr>`).join('')}
</tbody></table></div>
<dl class="fakta">
<div><dt>Ersätter</dt><dd>${val(F.ersatter, 'originalets artikelnummer verifieras')}</dd></div>
<div><dt>Tillverkarens råd</dt><dd>${val(F.tillverkarensRad, 'verifieras i manualen')}</dd></div>
${same.length ? `<div><dt>Passar även</dt><dd>${same.map(x => `<a href="${B}modell/${x.id}/">${esc(label(x))}</a>`).join(', ')}</dd></div>` : ''}
</dl>
<p>Stämmer det inte? <a href="${B}hitta/#matt">Sök på måtten i stället</a></p>
</div></div></section>
<section class="band byt"><div class="wrap"><div class="koll-h"><h2>Så byter du</h2><p>Filmen kommer med varje SMS, så du behöver inte leta.</p></div>
<div class="film">${ph('film: byta filter i ' + label(m))}</div></div></section>
<section class="band fr"><div class="wrap"><h2>Innan du bestämmer dig</h2><div class="fr-l">${fragor(['original', 'garanti', 'dras', 'sagupp', 'angra'])}</div></div></section>
<div class="klist" id="klist" hidden><span><b>${pris(F)}</b><small>per ${esc(e.enhet)}, 0 kr idag</small></span><button class="btn" type="button" id="klist-b">Välj</button></div>` }));
}

// ---------- Hitta filter: märke, mått eller typskylt ----------
write('hitta/index.html', layout({ path: 'hitta/', page: 'hitta', title: 'Hitta filter', body: `
<section class="band topp"><div class="wrap">
<h1>Hitta ditt filter</h1>
<p class="lead">Välj det du har närmast till hands: namnet på fronten, det gamla filtret eller typskylten.</p>
<nav class="hopp" aria-label="Sätt att hitta"><a href="#marke">Jag ser ett märke</a><a href="#matt">Jag har det gamla filtret</a><a href="#typskylt">Jag är framme vid aggregatet</a></nav>
</div></section>
<section class="band smal" id="marke"><div class="wrap"><h2>Märke och modell</h2><p>Namnet står oftast på fronten eller på typskylten.</p>${modellista}
<p class="saknas">Saknas din? <a href="${B}saknas-modell/">Tipsa oss, så hör vi av oss när vi har filtret</a></p>
${note('<b>Guiden är borttagen:</b> den frågade först om aggregattyp, men märket avgör redan typen i vårt sortiment, och många vet inte skillnaden. Tre steg med nio tomma bildrutor blev ett klick. Sidan fungerar utan JavaScript och bakåtknappen gör det man väntar sig.')}</div></section>
<section class="band smal dim" id="matt"><div class="wrap"><h2>Mät det gamla filtret</h2><p>Mät ramen utvändigt i millimeter. Ordningen spelar ingen roll.</p>
<form id="matt-form" class="mform" novalidate><div class="field"><label for="mb">Bredd (mm)</label><input id="mb" inputmode="numeric" autocomplete="off"></div><span aria-hidden="true">×</span><div class="field"><label for="mh">Höjd (mm)</label><input id="mh" inputmode="numeric" autocomplete="off"></div><button class="btn" type="submit">Sök på mått</button></form>
<div id="matt-svar" aria-live="polite"></div></div></section>
<section class="band smal" id="typskylt"><div class="wrap tsk"><div><h2>Läs på typskylten</h2><p>Typskylten är en etikett på aggregatet med tillverkare, modell och ofta tillverkningsnummer. Ta en bild med mobilen, så har du modellen nästa gång också.</p></div><div class="film">${ph('egna foton: var typskylten sitter')}</div></div></section>` }));

// ---------- Köpflöde och konto (fylls av site.js) ----------
const dyn = (path, page, title, id, opt = {}) => write(`${path}index.html`, layout({ path, page, title, ...opt, body: `<section class="band topp"><div class="wrap${opt.bred ? '' : ' text'}" id="${id}"><h1>${esc(title)}</h1><p>Sidan kräver JavaScript.</p></div></section>` }));
dyn('kassa/', 'kassa', 'Kassa', 'kassa-body', { kort: true, bred: true });
dyn('tack/', 'tack', 'Tack för din beställning', 'tack-body', { bred: true });
dyn('angra-kop/', 'angra', 'Ångra köp', 'angra-body');
dyn('mina-abonnemang/', 'mina', 'Mina sidor', 'mina-body', { bred: true });
dyn('saknas-modell/', 'saknas', 'Saknas din modell?', 'saknas-body');

// ---------- Info ----------
const info = (path, title, body, page = 'info') => write(`${path}index.html`, layout({ path, page, title, body: `<section class="band topp"><div class="wrap text"><h1>${esc(title)}</h1>${body}</div></section>` }));
info('fragor/', 'Frågor och svar', `${fragor(Object.keys(FRAGOR))}<p class="efter">Hittade du inte svaret? <a href="${B}kontakt/">Kontakta oss</a></p>
${note('<b>Att kontrollera:</b> garantifrågan är den största osäkerheten med kompatibla filter. Svara inte innan det är utrett.')}`, 'fragor');
info('villkor/', 'Köp- och abonnemangsvillkor', `<p>${ph('villkoren skrivs eller granskas av jurist före lansering')}</p>
${note('<b>Måste finnas:</b> säljarens namn, org.nr och kontaktuppgifter, pris per leverans inkl. moms och frakt, leveransfönster för första leveransen, hur och när kortet dras, abonnemangets löptid och uppsägning, ångerrätt 14 dagar, ångerfunktionen och standardformulär, reklamation, villkor för fel filter, personuppgifter.')}`);
info('integritet/', 'Integritetspolicy', `<p>${ph('integritetspolicy')}</p>
${note('<b>Måste finnas:</b> personuppgiftsansvarig, vilka uppgifter (namn, adress, e-post, mobil, modell), ändamål och rättslig grund (avtal för leverans och påminnelse-SMS, samtycke för marknadsföring), biträden (Stripe, SMS-leverantör, e-post, hosting), överföring utanför EU, lagringstid, dina rättigheter, klagomål till IMY.')}`);
info('cookies/', 'Cookies', `<p>Sajten behöver komma ihåg din beställning för att fungera. Statistik och annonsmätning används bara om du säger ja.</p>
<p><button class="btn sek" type="button" data-open-ck>Ändra mina val</button></p>
${note('<b>Att kontrollera:</b> lista varje cookie med syfte och lagringstid. Annonspixlar från Google och Meta får bara laddas efter samtycke.')}`);
info('kontakt/', 'Kontakt', `<p>${esc(cfg.namn)} drivs av ${esc(cfg.foretag)}, org.nr ${val(cfg.orgnr, 'org.nr')}.</p><p>E-post: ${val(cfg.epost, 'e-postadress')}<br>Adress: ${val(cfg.adress, 'postadress')}</p>
${note('<b>Förslag:</b> skriv vem du är, med namn och bild. Villaägare på Byggahus tvekar inför okända filterbutiker, och en person bakom sajten är den billigaste förtroendesignal du har innan det finns omdömen.')}`);

write('404.html', layout({ path: '404', page: 'info', title: 'Sidan finns inte', body: `<section class="band topp"><div class="wrap text"><h1>Sidan finns inte</h1><p>Adressen kan vara fel, eller så har sidan flyttats.</p><p><a class="btn" href="${B}hitta/">Hitta filter</a></p></div></section>` }));

// ---------- Tillgångar ----------
mkdirSync(join(OUT, 'assets'), { recursive: true });
cpSync('assets', join(OUT, 'assets'), { recursive: true });
const clientData = {
  bas: B, test: TEST, vecka: cfg.forstaLeveransVecka || null, dagarForeDragning: cfg.dagarForeDragning, fraktIngar: !!cfg.fraktIngar,
  filter: Object.fromEntries(Object.entries(FILTER).map(([k, f]) => [k, {
    namn: f.namn, bredd: f.bredd, hojd: f.hojd, matt: matt(f), pris: prisTal(f), prisTest: arTest(f), bild: harBild(k), linjer: mattlinjer(k),
    // Sökbara mått och artikelnummer (minst fem tecken) från det gamla filtret
    ytor: f.delar.map(d => (d.matt.match(/\d+/g) || []).slice(0, 2).map(Number)), nr: (f.ersatter || '').match(/[A-Z]?\d{3,}[A-Z]?/g)?.filter(x => x.length >= 5) || []
  }])),
  modeller: MODELLER.map(m => { const e = erb(m); return { id: m.id, typ: m.typ, undertyp: m.undertyp || null, tillverkare: m.tillverkare, modell: m.modell, sokord: m.sokord || [], filter: m.filter, erb: { enhet: e.enhet, ny: e.ny, en: e.en, antal: e.antal, intervall: e.intervall, paminnelse: e.paminnelse } }; })
};
writeFileSync(join(OUT, 'assets', 'data.js'), `window.FP=${JSON.stringify(clientData)};\n`);
writeFileSync(join(OUT, 'robots.txt'), cfg.doljForSokmotorer ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n`);
writeFileSync(join(OUT, '.nojekyll'), '');
console.log(`Klart: ${MODELLER.length} modellsidor och ${Object.keys(FILTER).length} filter byggda till ${OUT}/`);
