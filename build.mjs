// Bygger sajten till mappen _site/ från data/*.json och site.config.json.
// Kör lokalt med:  node build.mjs   (kräver Node 18 eller senare, inga paket behövs)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';

const OUT = '_site';
const read = f => JSON.parse(readFileSync(f, 'utf8'));
const cfg = read('site.config.json');
const FILTER = read('data/filter.json');
delete FILTER._info;
const MODELLER = read('data/modeller.json');
const B = cfg.bas.endsWith('/') ? cfg.bas : cfg.bas + '/';
const TEST = !!cfg.testlage;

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
}
if (fel.length) { console.error('Bygget stoppades:\n- ' + fel.join('\n- ')); process.exit(1); }

// ---------- Hjälpare ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ph = t => `<span class="ph">[${esc(t)}]</span>`;
const val = (v, t) => (v === null || v === undefined || v === '') ? ph(t) : esc(v);
const TYP = { franluft: 'Frånluftsvärmepump', ftx: 'FTX-aggregat' };
const STATUS = { 'verifierad': 'Verifierad', 'delvis': 'Delvis verifierad', 'ska-verifieras': 'Ska verifieras' };
const label = m => `${m.tillverkare} ${m.modell}`;
const antal = m => m.antal || FILTER[m.filter].delar.length;
const note = html => TEST ? `<div class="note">${html}</div>` : '';
const vecka = val(cfg.forstaLeveransVecka, 'X');

rmSync(OUT, { recursive: true, force: true });
function write(path, html) {
  const p = join(OUT, path);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, html);
}

let svgN = 0;
function filterSvg(f) {
  const id = 'p' + (++svgN), W = 400, H = 250, mx = 60, my = 40;
  const r = Math.min((W - 2 * mx) / f.bredd, (H - 2 * my - 20) / f.hojd), w = f.bredd * r, h = f.hojd * r, x = (W - w) / 2, y = (H - h) / 2 - 6;
  let body = '';
  if (f.typ === 'duk' || f.typ === 'matta') {
    const c = f.klippaHorn ? 14 : 0;
    body = `<path d="M${x + c} ${y}H${x + w - c}L${x + w} ${y + c}V${y + h - c}L${x + w - c} ${y + h}H${x + c}L${x} ${y + h - c}V${y + c}Z" fill="url(#${id})" stroke="#18211e" stroke-width="2"/>`;
    if (f.typ === 'matta') body += `<path d="M${x} ${y + h}l8 8H${x + w + 8}V${y + 8}l-8 -8" fill="#d9d3bd" stroke="#18211e" stroke-width="1.5"/>`;
  } else if (f.typ === 'pase') {
    const k = f.fickor || 2, pw = w / k;
    body = `<rect x="${x}" y="${y}" width="${w}" height="16" rx="3" fill="#1e5b4f"/>` + Array.from({ length: k }, (_, i) => `<path d="M${x + i * pw + 4} ${y + 16}L${x + i * pw + 10} ${y + h}H${x + (i + 1) * pw - 10}L${x + (i + 1) * pw - 4} ${y + 16}Z" fill="url(#${id})" stroke="#18211e" stroke-width="1.8"/>`).join('');
  } else {
    const d = f.typ === 'kompakt' ? 14 : 0, step = f.typ === 'kompakt' ? 7 : 11;
    let pl = '';
    for (let px = x + 10; px < x + w - 8; px += step) pl += `<line x1="${px}" y1="${y + 10}" x2="${px}" y2="${y + h - 10}" stroke="#c9c2a6" stroke-width="2"/>`;
    body = (d ? `<path d="M${x} ${y}l${d} -${d}H${x + w + d}V${y + h - d}l-${d} ${d}" fill="#174a40" stroke="#18211e" stroke-width="1.5"/>` : '') +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#1e5b4f" stroke="#18211e" stroke-width="2"/><rect x="${x + 7}" y="${y + 7}" width="${w - 14}" height="${h - 14}" fill="#f3f0e4"/>${pl}`;
  }
  return `<svg class="fsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Illustration: ${esc(f.namn)}"><defs><pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#f6f2e2"/><circle cx="2" cy="3" r="1.1" fill="#cfc6a3"/><circle cx="6" cy="6" r=".9" fill="#d9d1b2"/></pattern></defs>${body}<g font-family="Public Sans,sans-serif" font-size="14" font-weight="600" fill="currentColor"><line x1="${x}" y1="${y + h + 18}" x2="${x + w}" y2="${y + h + 18}" stroke="currentColor" stroke-width="1.5"/><text x="${x + w / 2}" y="${y + h + 36}" text-anchor="middle">${f.bredd} mm</text><line x1="${x - 16}" y1="${y}" x2="${x - 16}" y2="${y + h}" stroke="currentColor" stroke-width="1.5"/><text x="${x - 22}" y="${y + h / 2 + 5}" text-anchor="end">${f.hojd}</text></g></svg>`;
}

const logoSvg = `<svg width="28" height="28" viewBox="0 0 30 30" aria-hidden="true"><rect x="2" y="2" width="26" height="26" rx="7" fill="var(--cobalt)"/><path d="M8 10l3.5 10L15 10l3.5 10L22 10" fill="none" stroke="var(--accent-ink)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23" cy="7" r="3.2" fill="var(--yellow)"/></svg>`;

// ---------- Sidmall ----------
const NAV = [['hitta/', 'Hitta din modell'], ['fragor/', 'Frågor och svar'], ['mina-abonnemang/', 'Mina abonnemang']];
function layout({ path, title, desc, page, body }) {
  return `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | ${esc(cfg.namn)}</title>
<meta name="description" content="${esc(desc || 'Filter till frånluftsvärmepumpar och FTX-aggregat, hemskickade när det är dags att byta.')}">
${cfg.doljForSokmotorer ? '<meta name="robots" content="noindex, nofollow">' : ''}
<link rel="icon" href="${B}assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="${B}assets/fonts/public-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${B}assets/site.css">
</head>
<body data-page="${page}" data-bas="${B}"${TEST ? ' data-test' : ''}>
<a class="skip" href="#main">Hoppa till innehållet</a>
${TEST ? `<div class="proto" role="note">Testversion. Inga betalningar, SMS eller e-post skickas. Allt inom <span class="ph">[ ]</span> ska ersättas med verifierad data.</div>` : ''}
<header class="hdr"><div class="wrap">
<a class="logo" href="${B}">${logoSvg}${esc(cfg.namn)}</a>
<nav class="nav" aria-label="Huvudmeny">${NAV.map(([h, t]) => `<a href="${B}${h}"${path === h ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
</div></header>
<main id="main">
${body}
</main>
<footer class="ftr"><div class="wrap">
<div><b>${esc(cfg.namn)}</b><br>${esc(cfg.foretag)} · org.nr ${val(cfg.orgnr, 'org.nr')}</div>
<ul>
<li><a href="${B}angra-kop/">Ångra köp</a></li>
<li><a href="${B}mina-abonnemang/">Säg upp abonnemang</a></li>
<li><a href="${B}villkor/">Villkor</a></li>
<li><a href="${B}integritet/">Integritet</a></li>
<li><a href="${B}cookies/">Cookies</a></li>
<li><a href="${B}kontakt/">Kontakt</a></li>
</ul>
</div></footer>
<div class="ck" id="ck" role="region" aria-labelledby="ck-h" hidden>
<h2 id="ck-h">Cookies</h2>
<p>Vi använder nödvändiga cookies. Med ditt samtycke använder vi också statistik och annonsmätning, så att vi ser vilka annonser som fungerar.</p>
<div id="ck-custom" hidden>
<label><input type="checkbox" checked disabled> Nödvändiga (alltid på)</label>
<label><input type="checkbox" id="ck-stat"> Statistik</label>
<label><input type="checkbox" id="ck-mark"> Annonsmätning</label>
</div>
<div class="row">
<button class="btn ghost" type="button" data-ck="all">Godkänn alla</button>
<button class="btn ghost" type="button" data-ck="nec">Bara nödvändiga</button>
<button class="btn link" type="button" data-ck="custom" id="ck-cbtn">Anpassa</button>
</div>
</div>
${TEST ? `<button class="tp-btn" type="button" id="tp-btn" aria-expanded="false" aria-controls="tp">Testpanel</button>
<aside class="tp" id="tp" aria-label="Testpanel" hidden>
<h2>Testpanel</h2>
<p style="color:var(--muted)">Syns bara i testläge. Data sparas i din webbläsare.</p>
<div class="field" style="margin:0"><label for="ad">Annonskostnad hittills (kr)</label><input id="ad" type="number" inputmode="numeric" min="0" step="1"></div>
<div class="kpis" id="kpis"></div>
<label class="sw"><input type="checkbox" id="notes-sw" checked> Visa UX- och juridikanteckningar</label>
<div class="row">
<a class="btn ghost" href="${B}modell/nibe-f750/?utm_source=google&amp;utm_campaign=nibe-f750" id="sim-ad">Simulera annonsklick (NIBE F750)</a>
<button class="btn ghost" type="button" id="reset">Nollställ testdata</button>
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

// ---------- Startsida ----------
const pleat = []; for (let x = 100; x <= 320; x += 11) pleat.push(`${x},${(x - 100) / 11 % 2 ? 226 : 78}`);
const heroSvg = `<svg class="unit" viewBox="0 0 420 440" role="img" aria-label="Ett öppet ventilationsaggregat med veckat filter och en gul servicedekal som visar när nästa byte är">
<defs><linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef2f0"/></linearGradient></defs>
<ellipse cx="210" cy="418" rx="160" ry="12" fill="#18211e" opacity=".07"/>
<rect x="60" y="30" width="300" height="384" rx="14" fill="url(#g1)" stroke="#18211e" stroke-width="2"/>
<rect x="88" y="62" width="244" height="180" rx="8" fill="#1e5b4f"/>
<rect x="100" y="74" width="220" height="156" rx="4" fill="#f3f0e4"/>
<polyline fill="none" stroke="#c9c2a6" stroke-width="2" stroke-linejoin="round" points="${pleat.join(' ')}"/>
<g stroke="#1e5b4f" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".45">${[0, 1, 2, 3].map(i => `<path d="M14 ${96 + i * 34} q22 -10 44 0 t44 0"/>`).join('')}</g>
<rect x="88" y="266" width="244" height="12" rx="6" fill="#dce2df"/>
<rect x="88" y="292" width="160" height="12" rx="6" fill="#dce2df"/>
<circle cx="306" cy="330" r="20" fill="#18211e"/><circle cx="306" cy="330" r="7" fill="#7fd6a3"/>
<g transform="rotate(-6 250 360)">
<rect x="170" y="322" width="170" height="86" rx="8" fill="#f1cf6b" stroke="#18211e" stroke-width="2"/>
<text x="186" y="352" font-family="Public Sans,sans-serif" font-size="15" font-weight="600" fill="#18211e">Nästa filterbyte</text>
<text x="186" y="388" font-family="Public Sans,sans-serif" font-size="27" font-weight="700" fill="#18211e">om 6 mån</text>
</g></svg>`;

const modelList = t => `<div><h3>${t === 'franluft' ? 'Frånluftsvärmepumpar' : 'FTX-aggregat'}</h3><ul>${MODELLER.filter(m => m.typ === t).map(m => `<li><a href="${B}modell/${m.id}/">${esc(label(m))}</a></li>`).join('')}</ul></div>`;

write('index.html', layout({ path: '', page: 'start', title: 'Filter till värmepump och FTX, hemskickat', body: `
<div class="hero"><div class="wrap">
<div class="ha">
<h1>Filter till värmepump och FTX, hemskickat när det är dags att byta</h1>
<p class="lead">Ange din modell en gång. Vi skickar filter som passar, med en film som visar bytet och ett SMS när det är dags.</p>
</div>
<div class="hc">
<form class="finder" id="sok-form" role="search" aria-label="Sök filter efter modell" novalidate>
<div class="combo">
<label for="sok">Vilken modell har du?</label>
<div class="sbar">
<input id="sok" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sok-lista" aria-describedby="sok-tom" autocomplete="off" placeholder="T.ex. NIBE F750 eller Flexit S4">
<button class="btn" type="submit">Hitta filter</button>
</div>
<ul id="sok-lista" role="listbox" aria-label="Modeller" hidden></ul>
</div>
<p class="empty" id="sok-tom" aria-live="polite"></p>
<p class="pop"><span>Till exempel:</span> ${['nibe-f750', 'nibe-f730', 'ivt-490', 'flexit-nordic-s4'].map(id => { const m = MODELLER.find(x => x.id === id); return m ? `<a href="${B}modell/${m.id}/">${esc(label(m))}</a>` : ''; }).join('')}</p>
<p class="alt">Vet du inte vilken modell du har? <a href="${B}hitta/">Hitta den med bilder</a></p>
</form>
<ul class="assure">
<li>Passar-garanti</li>
<li>Ingen bindningstid</li>
<li>Kortet dras först när filtret skickas</li>
</ul>
${note('<b>Ett sökfält för båda typerna:</b> många vet inte om de har frånluft eller FTX. Flikar som begränsar sökningen gör att folk tror att modellen saknas (NN/g, "Scoped Search"). Autokomplettering tål delord och stavfel (Baymard). <b>Synlig sökknapp och klickbara exempel:</b> en knapp visar att fältet är en sökning och exemplen hjälper den som inte minns modellnamnet (NN/g, igenkänning före minne).')}
</div>
<div class="pic">${heroSvg}</div>
</div></div>
<div class="band"><div class="wrap">
<h2>Så funkar det</h2>
<ol class="steps">
<li><h3>Välj din modell</h3><p>Sök på namnet eller hitta den med bilder. Osäker? Typskylten visar exakt modell.</p></li>
<li><h3>Välj abonnemang eller engångsköp</h3><p>Du betalar per leverans. Inget dras förrän filtret skickas.</p></li>
<li><h3>Byt filtret själv</h3><p>Du får SMS när det är dags och en kort film som visar bytet. Ingen certifiering behövs.</p></li>
</ol>
</div></div>
<div class="band trust"><div class="wrap">
<div><h3>Passar-garanti</h3><p>Passar filtret inte din modell skickar vi rätt filter utan kostnad. ${ph('villkor verifieras')}</p></div>
<div><h3>Säg upp när du vill</h3><p>Ingen bindningstid. Du säger upp med två klick på <a href="${B}mina-abonnemang/">Mina abonnemang</a>.</p></div>
<div><h3>14 dagars ångerrätt</h3><p>Ångra köpet direkt på sajten med <a href="${B}angra-kop/">ångerknappen</a>.</p></div>
</div></div>
<div class="band"><div class="wrap">
<h2>Modeller vi har filter till</h2>
<p>Filteruppgifterna kommer från tillverkarnas manualer, grossister och återförsäljare.</p>
<div class="models">${modelList('franluft')}${modelList('ftx')}</div>
<p style="margin-top:18px">Hittar du inte din? <a href="${B}saknas-modell/">Be oss bevaka den</a></p>
</div></div>` }));

// ---------- Modellsidor ----------
for (const m of MODELLER) {
  const F = FILTER[m.filter], n = antal(m), same = MODELLER.filter(x => x.filter === m.filter && x.id !== m.id);
  const delar = [...F.delar, ...(m.extraDelar || [])];
  const pris = F.pris ? `${esc(F.pris)} kr` : `${ph('pris')} kr`;
  write(`modell/${m.id}/index.html`, layout({
    path: `modell/${m.id}/`, page: 'modell', title: `Filter till ${label(m)}`,
    desc: `${F.namn} som passar ${label(m)}. Hemskickat när det är dags att byta, betala per leverans.`,
    body: `
<div class="mhead"><div class="wrap">
<div>
<span class="typ">${esc(m.undertyp || TYP[m.typ])}</span>
<h1>Filter som passar ${esc(label(m))}</h1>
<p>Kompatibla filter, skickade hem när det är dags. Du betalar per leverans och kan säga upp när du vill.</p>
<h2 style="font-size:21px;margin-top:18px">${esc(F.namn)}${n > 1 ? ` · ${n} st per byte` : ''}</h2>
<table class="ftbl"><thead><tr><th scope="col">Plats</th><th scope="col">Mått</th><th scope="col">Filterklass</th></tr></thead><tbody>
${delar.map(d => `<tr><th scope="row">${esc(d.plats)}</th><td>${esc(d.matt)}</td><td>${val(d.klass, 'verifieras')}</td></tr>`).join('')}
</tbody></table>
<dl class="facts">
<dt>Ersätter</dt><dd>${val(F.ersatter, 'originalets art.nr verifieras')}</dd>
<dt>Tillverkarens råd</dt><dd>${val(F.tillverkarensRad, 'verifieras i manual')}</dd>
</dl>
${m.notis ? `<p><b>Bra att veta:</b> ${esc(m.notis)}</p>` : ''}
${same.length ? `<p style="font-size:15.5px"><b>Samma filter passar även:</b> ${same.map(x => `<a href="${B}modell/${x.id}/">${esc(label(x))}</a>`).join(', ')}</p>` : ''}
${note(`<b>Datastatus:</b> <span class="status ${F.status}">${STATUS[F.status]}</span> ${esc(F.kommentar)} Källor (interna): ${F.kallor.map((u, i) => `<a href="${esc(u)}">källa ${i + 1}</a>`).join(', ')}.<br><b>Message match:</b> annonsen för just denna modell landar här, med modellnamnet i rubriken.`)}
</div>
<div><div class="fpic">${filterSvg(F)}<p class="cap">Illustration av filtertypen med mått.${n > 1 ? ` Du får ${n} st per leverans.` : ''}</p></div>
<div class="slot" style="aspect-ratio:16/9;margin-top:14px">Foto på ${esc(label(m))} ${ph('eget foto eller med tillverkarens tillstånd')}</div>
<p style="margin-top:10px;font-size:15.5px"><b>Är det här din?</b> Kontrollera modellnamnet på <a href="${B}typskylt/">typskylten</a>.</p></div>
</div></div>
<div class="band"><div class="wrap narrow">
<form id="plan-form" data-model="${m.id}" novalidate>
<fieldset><legend>Hur ofta vill du ha nya filter?</legend>
<div class="ints">${[3, 6, 12].map(i => `<label class="choice"><input type="radio" name="iv" value="${i}"${i === 6 ? ' checked' : ''}><span class="card"><b>Var ${i}:e månad</b></span></label>`).join('')}</div>
${note('<b>Att besluta:</b> tillverkarna anger oftast byte minst 1 gång/år med påminnelse var 3:e månad. Här är 6 månader förvalt och 12 månader ett val, så att erbjudandet inte uppfattas som merförsäljning. Ändra i build.mjs om du vill ha andra intervall.')}
</fieldset>
<fieldset><legend>Abonnemang eller engångsköp?</legend>
<p class="errmsg" id="plan-err" hidden>Välj abonnemang eller engångsköp för att fortsätta.</p>
<div class="choices">
<label class="choice"><input type="radio" name="plan" value="abo"><span class="card"><b>Abonnemang</b><span class="price">${pris} / leverans</span><small>inkl. moms, ${ph('rabatt %')} lägre än engångsköp</small><small>Ingen bindningstid. Säg upp när du vill.</small></span></label>
<label class="choice"><input type="radio" name="plan" value="eng"><span class="card"><b>Engångsköp</b><span class="price">${pris}</span><small>inkl. moms. En leverans, inget mer.</small><small>Påminnelse-SMS ingår ändå.</small></span></label>
</div>
</fieldset>
<p>Frakt: ${ph('frakt')} kr. Första leverans vecka ${vecka}. Kortet dras först när filtret skickas.</p>
<button class="btn" type="submit">Fortsätt</button>
${note('<b>Inget förval av abonnemang:</b> ett förval skulle snedvrida andelen du mäter och ligger nära manipulativ design. Knappen är aldrig inaktiverad; saknas val visas ett felmeddelande.')}
</form>
<div class="check"><h2>Passar-garanti</h2><p>Passar filtret inte, skickar vi rätt filter utan kostnad. ${ph('villkor verifieras')}</p></div>
</div></div>` }));
}

// ---------- Guide och typskylt ----------
write('hitta/index.html', layout({ path: 'hitta/', page: 'hitta', title: 'Hitta din modell', body: `
<div class="band"><div class="wrap narrow" id="wiz">
<h1>Hitta din modell</h1><p>Guiden kräver JavaScript. Du kan också välja i <a href="${B}#main">listan på startsidan</a>.</p>
</div></div>` }));

write('typskylt/index.html', layout({ path: 'typskylt/', page: 'typskylt', title: 'Så hittar du typskylten', body: `
<div class="band"><div class="wrap narrow">
<h1>Så hittar du typskylten</h1>
<p>Typskylten är en etikett på aggregatet med tillverkare, modell och ofta tillverkningsnummer. Med den vet du säkert vilken modell du har.</p>
<div class="models" style="margin-top:20px">
<div><h2>Frånluftsvärmepump</h2><div class="slot">Foto: var typskylten sitter ${ph('egen bild')}</div><p style="margin-top:10px">Placering: ${ph('verifieras per modell')}</p></div>
<div><h2>FTX-aggregat</h2><div class="slot">Foto: var typskylten sitter ${ph('egen bild')}</div><p style="margin-top:10px">Placering: ${ph('verifieras per modell')}</p></div>
</div>
<p style="margin-top:18px"><b>Tips:</b> Ta en bild av typskylten med mobilen. Då har du den nästa gång också.</p>
${note('<b>Att kontrollera:</b> tillverkarnas bilder får inte användas utan tillstånd. Ta egna foton eller be grossisten om bildrättigheter.')}
<div class="row"><a class="btn" href="${B}hitta/">Till guiden</a><a class="btn ghost" href="${B}">Sök på modellnamn</a></div>
</div></div>` }));

// ---------- Köpflödet (fylls av site.js) ----------
const dyn = (path, page, title, id) => write(`${path}index.html`, layout({ path, page, title, body: `<div class="band"><div class="wrap narrow form" id="${id}"><h1>${esc(title)}</h1><p>Sidan kräver JavaScript.</p></div></div>` }));
dyn('kassa/', 'kassa', 'Kontrollera din beställning', 'sum-body');
dyn('tack/', 'tack', 'Tack för din beställning', 'tack-body');
dyn('angra-kop/', 'angra', 'Ångra köp', 'angra-body');
dyn('mina-abonnemang/', 'mina', 'Mina abonnemang', 'mina-body');
dyn('saknas-modell/', 'saknas', 'Saknas din modell?', 'saknas-body');

// Simulerad Stripe Checkout (ersätts av riktig Stripe i skarp version)
write('betalning/index.html', layout({ path: 'betalning/', page: 'betalning', title: 'Betalning', body: `
${TEST ? '<div class="stripebar">Simulerad Stripe Checkout. I skarp version är detta Stripes egen sida.</div>' : ''}
<div class="band"><div class="wrap form" id="pay-body"><h1>Leverans och betalning</h1><p>Sidan kräver JavaScript.</p></div></div>` }));

// ---------- Info ----------
write('fragor/index.html', layout({ path: 'fragor/', page: 'fragor', title: 'Frågor och svar', body: `
<div class="band"><div class="wrap narrow">
<h1>Frågor och svar</h1>
<details><summary>När dras pengarna?</summary><p>Först när filtret skickas. När du beställer sparas bara ditt kort. Du får e-post ${cfg.dagarForeDragning} dagar före varje dragning.</p></details>
<details><summary>Hur ofta kommer filtren?</summary><p>Var 3:e, 6:e eller 12:e månad, du väljer. Tillverkarens råd för din modell står på modellsidan.</p></details>
<details><summary>Är filtren original?</summary><p>Nej, de är kompatibla filter från ${ph('leverantör')}, med samma mått och filterklass som originalet. Passar filtret inte skickar vi rätt utan kostnad.</p></details>
<details><summary>Påverkar kompatibla filter garantin på mitt aggregat?</summary><p>${ph('svar verifieras med tillverkare/jurist')}</p></details>
<details><summary>Hur säger jag upp?</summary><p>På <a href="${B}mina-abonnemang/">Mina abonnemang</a>. Uppsägningen gäller direkt och inga fler dragningar görs.</p></details>
<details><summary>Hur ångrar jag ett köp?</summary><p>Inom 14 dagar från att du fått leveransen. Använd <a href="${B}angra-kop/">ångerknappen</a>.</p></details>
${note('<b>Att kontrollera:</b> garantifrågan är den största osäkerheten med kompatibla filter. Svara inte innan det är utrett.')}
</div></div>` }));

const info = (path, title, body) => write(`${path}index.html`, layout({ path, page: 'info', title, body: `<div class="band"><div class="wrap narrow"><h1>${esc(title)}</h1>${body}</div></div>` }));
info('villkor/', 'Köp- och abonnemangsvillkor', `<p>Villkoren ska skrivas eller granskas av jurist innan lansering.</p>
${note('<b>Måste finnas:</b> säljarens namn, org.nr och kontaktuppgifter · pris per leverans inkl. moms och frakt · leveransfönster för första leveransen · hur och när kortet dras · abonnemangets löptid och uppsägning · ångerrätt 14 dagar, ångerfunktionen och standardformulär · reklamation · passar-garantins villkor · personuppgifter.')}`);
info('integritet/', 'Integritetspolicy', `<p>${ph('integritetspolicy')}</p>
${note('<b>Måste finnas:</b> personuppgiftsansvarig · vilka uppgifter (namn, adress, e-post, mobil, modell) · ändamål och rättslig grund (avtal för leverans och påminnelse-SMS, samtycke för marknadsföring) · biträden (Stripe, SMS-leverantör, e-post, hosting) · överföring utanför EU · lagringstid · dina rättigheter · klagomål till IMY.')}`);
info('cookies/', 'Cookies', `<p>Vi använder nödvändiga cookies för att sajten ska fungera. Statistik och annonsmätning används bara om du godkänner det.</p>
<p><button class="btn ghost" type="button" data-open-ck>Ändra dina cookieval</button></p>
${note('<b>Att kontrollera:</b> lista varje cookie med syfte och lagringstid. Annonspixlar från Google och Meta får bara laddas efter samtycke.')}`);
info('kontakt/', 'Kontakt', `<p>${esc(cfg.namn)} drivs av ${esc(cfg.foretag)}, org.nr ${val(cfg.orgnr, 'org.nr')}.</p><p>E-post: ${val(cfg.epost, 'e-postadress')}<br>Adress: ${val(cfg.adress, 'postadress')}</p>`);

write('404.html', layout({ path: '404', page: 'info', title: 'Sidan finns inte', body: `<div class="band"><div class="wrap narrow"><h1>Sidan finns inte</h1><p>Adressen kan vara fel, eller så har sidan flyttats.</p><div class="row"><a class="btn" href="${B}">Till startsidan</a><a class="btn ghost" href="${B}hitta/">Hitta din modell</a></div></div></div>` }));

// ---------- Tillgångar ----------
mkdirSync(join(OUT, 'assets'), { recursive: true });
cpSync('assets', join(OUT, 'assets'), { recursive: true });
const clientData = {
  bas: B, test: TEST, vecka: cfg.forstaLeveransVecka || null, dagarForeDragning: cfg.dagarForeDragning,
  modeller: MODELLER.map(m => ({ id: m.id, typ: m.typ, undertyp: m.undertyp || null, tillverkare: m.tillverkare, modell: m.modell, sokord: m.sokord || [], antal: antal(m), filter: FILTER[m.filter].namn, pris: FILTER[m.filter].pris }))
};
writeFileSync(join(OUT, 'assets', 'data.js'), `window.FP=${JSON.stringify(clientData)};\n`);
writeFileSync(join(OUT, 'robots.txt'), cfg.doljForSokmotorer ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n`);
writeFileSync(join(OUT, '.nojekyll'), '');
console.log(`Klart: ${MODELLER.length} modellsidor och ${Object.keys(FILTER).length} filter byggda till ${OUT}/`);
