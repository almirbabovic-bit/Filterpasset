// Klientlogik. I testläge simuleras betalning, SMS och e-post.
{
const FP = window.FP || { modeller: [], filter: {}, bas: '/' };
const B = FP.bas;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ph = t => `<span class="ph">[${esc(t)}]</span>`;
const TYP = { franluft: 'Frånluftsvärmepump', ftx: 'FTX-aggregat' };
const IV = { 3: 'var 3:e månad', 6: 'var 6:e månad', 12: 'en gång per år', 24: 'vartannat år' };
const stor = s => s[0].toUpperCase() + s.slice(1);
const byId = id => FP.modeller.find(m => m.id === id);
const filt = m => FP.filter[m.filter];
const label = m => `${m.tillverkare} ${m.modell}`;
const vecka = FP.vecka ? esc(FP.vecka) : ph('X');
const pris = m => { const f = filt(m); return f.pris == null ? `${ph('pris')} kr` : `<span class="pr${f.prisTest ? ' test' : ''}">${f.pris} kr</span>`; };
const moms = m => { const f = filt(m); return f.pris == null ? `${ph('moms')} kr` : `${(f.pris * 0.2).toFixed(2).replace('.', ',')} kr`; };
const bild = m => !filt(m).bild ? '' : `<img src="${B}assets/filter/${m.filter}-800.webp" width="1400" height="1120" alt="">`;
const TEST = document.body.hasAttribute('data-test');
const lugn = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- Lagring (bara i webbläsaren) ----------
const KEY = 'filterpasset-v2';
let S = { events: [], orders: [], watches: [], consent: null, notes: false, sel: null, ad: '', src: 'direkt' };
try { const r = localStorage.getItem(KEY); if (r) S = Object.assign(S, JSON.parse(r)); } catch (e) {}
// I skarp version sparas bara det nödvändiga: valt filter och cookieval. Annonskällan kräver samtycke.
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(TEST ? S : { consent: S.consent, sel: S.sel, ...(S.consent && S.consent.mark ? { src: S.src } : {}) })); } catch (e) {} };
const log = (name, data) => { S.events.push({ t: Date.now(), name, data: data || '' }); if (S.events.length > 300) S.events.shift(); save(); renderPanel(); };
const say = t => { const l = $('#live'); if (!l) return; l.textContent = ''; setTimeout(() => { l.textContent = t; }, 50); };
const focusH1 = el => { const h = el.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } };
const emailOk = v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

// Källa: annonsklick sätter utm-parametrar
const qs = new URLSearchParams(location.search);
if (qs.get('utm_source')) { S.src = `${qs.get('utm_source')} / ${qs.get('utm_campaign') || '-'}`; save(); log('annonsklick', S.src); }

// Mjuk övergång mellan sidor (CSS). Avbryts den gör det inget.
['pageswap', 'pagereveal'].forEach(n => addEventListener(n, e => { const v = e.viewTransition; if (v) { v.ready.catch(() => {}); v.finished.catch(() => {}); } }));

// ---------- Meny på mobil ----------
const meny = $('#meny');
if (meny) {
  const nav = $('#nav'), stang = () => { nav.classList.remove('oppen'); meny.setAttribute('aria-expanded', 'false'); };
  meny.addEventListener('click', () => { const o = nav.classList.toggle('oppen'); meny.setAttribute('aria-expanded', String(o)); });
  nav.addEventListener('click', stang);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('oppen')) { stang(); meny.focus(); } });
}

// ---------- Sökmotor ----------
// Regel: hellre "vi har inte den" än fel modell. Fel träff betyder fel filter hem till kunden.
const platt = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const ord = s => platt(s).split(/[^a-z0-9]+/).filter(Boolean);
const FYLL = new Set(['filter', 'filtret', 'till', 'for', 'min', 'mitt', 'aggregat', 'varmepump', 'ventilation', 'st', 'mm', 'x']);
const INDEX = FP.modeller.map(m => { const w = [...ord(label(m)), ...m.sokord.flatMap(ord)]; return { m, w, tat: ord(label(m)).join(''), alla: w.join('') + '|' + m.sokord.map(k => ord(k).join('')).join('|'), typ: ord(TYP[m.typ] + ' ' + (m.undertyp || '')).join(' ') }; });
const avstand1 = (a, b) => { // högst ett skrivfel: utbytt, tappad, extra eller omkastad bokstav
  if (a === b) return true; const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
};
const sokMatt = (b, h, tol = 5) => Object.entries(FP.filter).filter(([, f]) => f.ytor.some(([x, y]) => (Math.abs(x - b) <= tol && Math.abs(y - h) <= tol) || (Math.abs(x - h) <= tol && Math.abs(y - b) <= tol))).map(([k]) => k);
const sok = q => {
  const mt = q.match(/(\d{2,4})\s*(?:mm)?\s*[x×*]\s*(\d{2,4})/i);
  if (mt) { const ks = sokMatt(+mt[1], +mt[2]); return FP.modeller.filter(m => ks.includes(m.filter)); }
  const nr = q.replace(/[\s-]/g, '').toUpperCase();
  if (/\d{5,}/.test(nr) || /^[A-Z]\d{3}[A-Z]$/.test(nr)) { const ks = Object.entries(FP.filter).filter(([, f]) => f.nr.some(n => nr.includes(n))).map(([k]) => k); if (ks.length) return FP.modeller.filter(m => ks.includes(m.filter)); }
  const t = ord(q).filter(w => !FYLL.has(w)); if (!t.length) return [];
  const hop = t.join('');
  return INDEX.map(x => {
    let p = 0;
    if (x.tat === hop) p = 100;
    else if (hop.length > 1 && x.alla.includes(hop)) p = 80;
    else {
      const per = t.map(w => x.w.some(v => v === w) ? 6 : x.w.some(v => v.startsWith(w)) ? 5 : w.length > 1 && /\d/.test(w) && x.alla.includes(w) ? 4 : x.typ.split(' ').some(v => v.startsWith(w)) && w.length > 2 ? 3 : w.length > 3 && x.w.some(v => !/\d/.test(v) && v.length > 2 && avstand1(v, w)) ? 2 : 0);
      if (per.every(Boolean)) p = 10 + per.reduce((a, b) => a + b, 0);
    }
    return { m: x.m, p };
  }).filter(x => x.p).sort((a, b) => b.p - a.p).map(x => x.m);
};

// ---------- Sökfält (kombinationsruta enligt ARIA APG) ----------
const inp = $('#sok');
if (inp) {
  const lst = $('#sok-lista'), tom = $('#sok-tom'), form = $('#sok-form'), hb = $('#hero-b');
  let hits = [], act = -1, bt, visar = hb && byId(hb.dataset.start).filter;
  // Bilden följer den markerade modellen
  const visa = m => {
    if (!hb || !m) return;
    const f = filt(m); $('#hero-c').innerHTML = `<b>${esc(label(m))}</b><span>${esc(f.namn)}, ${esc(f.matt)} mm</span>`;
    if (visar === m.filter || !f.bild) return; visar = m.filter;
    const src = `${B}assets/filter/${m.filter}`, ny = new Image(); ny.srcset = `${src}-800.webp 800w, ${src}.webp 1400w`; ny.sizes = '(max-width:900px) 100vw, 58vw'; ny.src = `${src}-800.webp`; ny.alt = `${f.namn}, 3D-bild ritad efter måtten`; ny.width = 1400; ny.height = 1120;
    ny.decode().catch(() => {}).then(() => { if (visar !== m.filter) return; const d = hb.querySelector('.duk'); d.classList.remove('in'); d.querySelector('img').replaceWith(ny); d.querySelector('.matt').innerHTML = f.linjer; void d.offsetWidth; d.classList.add('in'); });
  };
  const oppna = () => { lst.hidden = false; inp.setAttribute('aria-expanded', 'true'); };
  const close = () => { lst.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); act = -1; };
  const draw = () => {
    lst.innerHTML = hits.map((m, i) => `<li role="option" id="opt-${m.id}" aria-selected="${i === act}" data-id="${m.id}"><span>${esc(label(m))}</span><small>${esc(m.undertyp || TYP[m.typ])}, ${esc(filt(m).matt)}</small></li>`).join('');
    if (act >= 0) { inp.setAttribute('aria-activedescendant', 'opt-' + hits[act].id); document.getElementById('opt-' + hits[act].id).scrollIntoView({ block: 'nearest' }); visa(hits[act]); } else inp.removeAttribute('aria-activedescendant');
  };
  const pick = m => { log('modell_vald', label(m) + ' (sök)'); location.href = `${B}modell/${m.id}/`; };
  const saknas = q => { tom.innerHTML = `Vi har inget filter till ”${esc(q)}” än. <a href="${B}saknas-modell/?modell=${encodeURIComponent(q)}">Tipsa oss</a> eller <a href="${B}hitta/#matt">sök på filtrets mått</a>.`; };
  inp.addEventListener('input', () => {
    const q = inp.value.trim(); hits = sok(q); act = -1; tom.textContent = '';
    if (hits.length) { oppna(); draw(); visa(hits[0]); say(`${hits.length} ${hits.length === 1 ? 'modell' : 'modeller'}`); }
    else { close(); if (q.length > 2) saknas(q); }
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); if (lst.hidden) oppna(); act = (act + 1) % hits.length; draw(); }
    else if (e.key === 'ArrowUp' && hits.length) { e.preventDefault(); if (lst.hidden) oppna(); act = act <= 0 ? hits.length - 1 : act - 1; draw(); }
    else if (e.key === 'Escape') close();
  });
  lst.addEventListener('mousedown', e => e.preventDefault());
  lst.addEventListener('mouseover', e => { const li = e.target.closest('li[data-id]'); if (li) visa(byId(li.dataset.id)); });
  lst.addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (li) pick(byId(li.dataset.id)); });
  inp.addEventListener('blur', () => { bt = setTimeout(close, 150); });
  inp.addEventListener('focus', () => { clearTimeout(bt); if (inp.value.trim() && hits.length) { oppna(); draw(); } });
  form.addEventListener('submit', e => {
    e.preventDefault(); const q = inp.value.trim();
    if (!q) { tom.textContent = 'Skriv din modell, till exempel Flexit Nordic S4.'; inp.focus(); return; }
    if (act >= 0 && hits[act]) return pick(hits[act]);
    hits = sok(q);
    if (hits.length === 1 || (hits.length && ord(label(hits[0])).join('') === ord(q).join(''))) return pick(hits[0]);
    if (!hits.length) { log('sok_utan_traff', q); saknas(q); inp.focus(); return; }
    act = -1; oppna(); draw(); tom.textContent = `${hits.length} modeller stämmer. Välj din i listan.`; inp.focus(); clearTimeout(bt);
  });
}

// ---------- Ett år: reglaget ----------
const man = $('#manad');
if (man) {
  const rita = () => {
    const v = +man.value, med = v >= 12 ? 0 : v % 6;
    $('#sm-utan').style.opacity = Math.pow(v / 12, .85).toFixed(3); $('#sm-med').style.opacity = Math.pow(med / 12, .85).toFixed(3);
    man.style.setProperty('--p', v / 12 * 100 + '%'); $('#manad-t').textContent = v;
    const nu = $$('#hand li').find(l => v >= +l.dataset.fran && (v < +l.dataset.till || +l.dataset.till === 12)); $$('#hand li').forEach(l => { l.classList.toggle('nu', l === nu); });
    man.setAttribute('aria-valuetext', `Månad ${v}. ${nu ? nu.querySelector('b').textContent : ''}`);
  };
  man.addEventListener('input', rita); let loggad = false; man.addEventListener('change', () => { if (!loggad) { loggad = true; log('reglage', 'Månad ' + man.value); } }); rita();
}

// ---------- Modellsida: val av köp ----------
const pf = $('#plan-form');
if (pf) {
  const m = byId(pf.dataset.model), ivl = $('#ivl');
  const plan = () => (pf.querySelector('input[name=plan]:checked') || {}).value, iv = () => +(pf.querySelector('input[name=iv]:checked') || {}).value;
  const upd = () => {
    const p = plan(), abo = p === 'abo'; ivl.hidden = !(abo && m.erb.intervall.length > 1);
    $('#nar-s').hidden = !abo; $('#nar-iv').textContent = IV[iv()]; if (p) $('#plan-err').hidden = true;
    const kb = $('#klist-b'); if (kb) kb.textContent = p ? 'Till kassan' : 'Välj';
  };
  if (S.sel && S.sel.model === m.id) {
    const a = pf.querySelector(`input[name=iv][value="${S.sel.interval}"]`), b = pf.querySelector(`input[name=plan][value="${S.sel.plan}"]`); if (a) a.checked = true; if (b) b.checked = true;
  }
  upd(); addEventListener('pageshow', upd);
  pf.addEventListener('change', upd);
  pf.addEventListener('submit', e => {
    e.preventDefault(); const p = plan(), err = $('#plan-err');
    if (!p) { err.hidden = false; pf.querySelector('input[name=plan]').focus(); say(err.textContent); return; }
    S.sel = { model: m.id, interval: iv(), plan: p }; save();
    log('plan_vald', `${label(m)}, ${p === 'abo' ? 'abonnemang ' + IV[iv()] : 'engångsköp'}`);
    location.href = `${B}kassa/`;
  });
  // Köpraden längst ner på mobil visas bara när varken valen eller knappen syns
  const kl = $('#klist'), syns = new Set(), io = new IntersectionObserver(xs => { xs.forEach(x => x.isIntersecting ? syns.add(x.target) : syns.delete(x.target)); kl.hidden = syns.size > 0; }, { rootMargin: '0px 0px -90px' });
  [pf.querySelector('.val'), pf.querySelector('button[type=submit]')].forEach(x => io.observe(x));
  $('#klist-b').addEventListener('click', () => { if (plan()) pf.requestSubmit(); else { pf.scrollIntoView({ block: 'center', behavior: lugn ? 'auto' : 'smooth' }); pf.querySelector('input[name=plan]').focus({ preventScroll: true }); } });
}

// ---------- Sök på mått ----------
const mf = $('#matt-form');
if (mf) mf.addEventListener('submit', e => {
  e.preventDefault(); const b = parseInt($('#mb').value, 10), h = parseInt($('#mh').value, 10), ut = $('#matt-svar');
  if (!b || !h) { ut.innerHTML = '<p class="errmsg">Fyll i både bredd och höjd i millimeter, till exempel 365 och 247.</p>'; (b ? $('#mh') : $('#mb')).focus(); return; }
  const ks = sokMatt(b, h); log('sok_matt', `${b} × ${h}: ${ks.length} träffar`);
  ut.innerHTML = ks.length ? ks.map(k => { const f = FP.filter[k], ms = FP.modeller.filter(m => m.filter === k); return `<div class="traff">${f.bild ? `<img src="${B}assets/filter/${k}-800.webp" width="1400" height="1120" alt="">` : ''}<div><h3>${esc(f.namn)}</h3><p>${esc(f.matt)} mm. Vilken modell har du?</p><p class="chips">${ms.map(m => `<a href="${B}modell/${m.id}/">${esc(label(m))}</a>`).join('')}</p></div></div>`; }).join('')
    : `<p><b>Vi har inget filter på ${b} × ${h} mm.</b> Kontrollera att du mätte ramen utvändigt i millimeter. <a href="${B}saknas-modell/">Tipsa oss om din modell</a></p>`;
});

// ---------- Kassa: allt på en sida ----------
const needSel = el => { el.innerHTML = `<h1>Du har inte valt något filter än</h1><p>Sök din modell först, så hamnar filtret här.</p><p><a class="btn" href="${B}">Sök din modell</a></p>`; };
const FIELDS = [
  ['ep', 'E-post', 'email', 'email', 'Hit skickar vi bekräftelsen och besked före varje dragning.'],
  ['mb', 'Mobilnummer', 'tel', 'tel', 'För avisering och SMS när det är dags att byta.'],
  ['nm', 'För- och efternamn', 'name', 'text'],
  ['ad', 'Gatuadress', 'street-address', 'text'],
  ['pn', 'Postnummer', 'postal-code', 'text'],
  ['ort', 'Ort', 'address-level2', 'text']];
const validate = (id, v) => {
  v = v.trim(); if (!v) return { ep: 'Fyll i din e-postadress.', mb: 'Fyll i ditt mobilnummer.', nm: 'Fyll i ditt namn.', ad: 'Fyll i din gatuadress.', pn: 'Fyll i ditt postnummer.', ort: 'Fyll i din ort.' }[id];
  if (id === 'ep' && !emailOk(v)) return 'E-postadressen saknar något. Skriv den som namn@exempel.se.';
  if (id === 'pn' && !/^\d{3}\s?\d{2}$/.test(v)) return 'Postnumret ska ha fem siffror, till exempel 252 21.';
  if (id === 'mb' && v.replace(/\D/g, '').length < 9) return 'Numret är för kort. Skriv det som 070-123 45 67.';
  return '';
};
const kas = $('#kassa-body');
if (kas) {
  const m = S.sel && byId(S.sel.model);
  if (!m) needSel(kas); else {
    const abo = S.sel.plan === 'abo', e = m.erb, f = filt(m);
    const fld = id => { const x = FIELDS.find(y => y[0] === id); return `<div class="field"><label for="k-${id}">${x[1]}</label>${x[4] ? `<span class="hint" id="k-${id}-h">${x[4]}</span>` : ''}<input id="k-${id}" name="${id}" type="${x[3]}" autocomplete="${x[2]}"${id === 'pn' ? ' inputmode="numeric" maxlength="6"' : ''} required aria-describedby="${x[4] ? `k-${id}-h ` : ''}k-${id}-e"><div class="err" id="k-${id}-e"></div></div>`; };
    kas.innerHTML = `<div class="kassa">
<div class="kassa-f"><h1>Kassa</h1><div id="errsum"></div>
<form id="kf" novalidate>
<fieldset><legend>Dina uppgifter</legend>${fld('ep')}${fld('mb')}</fieldset>
<fieldset><legend>Leveransadress</legend>${fld('nm')}${fld('ad')}<div class="two">${fld('pn')}${fld('ort')}</div></fieldset>
<fieldset><legend>Kort</legend><div class="stripe"><b>Här visas Stripes kortfält</b>I testversionen sparas inget kort. I den skarpa versionen hamnar kortuppgifterna hos Stripe, aldrig hos oss.</div></fieldset>
<div class="avtal"><p><b>Det här beställer du:</b> ${esc(f.namn)} till ${esc(label(m))}. ${pris(m)} dras när vi skickar, vecka ${vecka}.${abo ? ` Sedan samma pris ${IV[S.sel.interval]}, tills du säger upp. Ingen bindningstid.` : ' Inget mer dras efter det.'}</p>
<p>Du har 14 dagars ångerrätt från att du fått paketet. Du ångrar dig med <a href="${B}angra-kop/">ångerfunktionen</a>, som finns längst ner på alla sidor. Genom att beställa godkänner du <a href="${B}villkor/">villkoren</a>.</p></div>
<button class="btn bred" type="submit">Beställ med betalningsskyldighet</button>
</form>
${TEST ? `<div class="note"><b>Kassan är en sida i stället för två:</b> sammanfattning och betalning låg på var sin sida med samma uppgifter. Nu står pris, dragning och bindningstid precis intill knappen, vilket distansavtalslagen kräver. Kräver att Stripe bäddas in på sidan (Embedded Checkout eller Payment Element) och samma serverfunktion som tidigare. <b>Att kontrollera med jurist:</b> knappens formulering och informationen intill. Fält med <code>autocomplete</code> följer WCAG 1.3.5, felsammanfattning och fel vid fälten 3.3.1 och 3.3.3.</div>` : ''}
</div>
<aside class="kvitto" aria-label="Din beställning">${bild(m)}
<h2>${esc(label(m))}</h2><p>${esc(f.namn)}<br>${abo ? `Abonnemang, ${IV[S.sel.interval]}` : 'En gång'} <a href="${B}modell/${m.id}/">Ändra</a></p>
<dl><div><dt>${stor(e.en)} ${esc(e.enhet)}</dt><dd>${pris(m)}</dd></div><div><dt>Frakt</dt><dd>${FP.fraktIngar ? 'Ingår' : `${ph('frakt')} kr`}</dd></div><div><dt>Varav moms</dt><dd>${moms(m)}</dd></div>
<div class="tot"><dt>Att betala idag</dt><dd>0 kr</dd></div><div><dt>När vi skickar, vecka ${vecka}</dt><dd>${pris(m)}</dd></div></dl></aside></div>`;
    log('checkout_start', label(m));
    const kf = $('#kf');
    const visaFel = (id, tyst) => { const el = kf.elements[id], msg = validate(id, el.value); $('#k-' + id + '-e').textContent = msg; if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); return msg; };
    // Fel visas när man lämnat ett ifyllt fält, och försvinner medan man rättar
    let trycker = false; // felraden får inte flytta knappen medan man klickar på den
    kf.querySelector('button[type=submit]').addEventListener('pointerdown', () => { trycker = true; setTimeout(() => { trycker = false; }, 600); });
    FIELDS.forEach(([id]) => { const el = kf.elements[id]; el.addEventListener('blur', () => { if (el.value.trim() && !trycker) visaFel(id); }); el.addEventListener('input', () => { if (el.getAttribute('aria-invalid') && !validate(id, el.value)) visaFel(id); }); });
    kf.addEventListener('submit', ev => {
      ev.preventDefault(); const errs = FIELDS.map(([id]) => [id, visaFel(id)]).filter(x => x[1]), es = $('#errsum');
      if (errs.length) {
        es.innerHTML = `<div class="errsum" tabindex="-1" id="es"><h2>${errs.length === 1 ? 'En uppgift saknas eller är fel' : errs.length + ' uppgifter saknas eller är fel'}</h2><ul>${errs.map(([id, msg]) => `<li><a href="#k-${id}" data-f="k-${id}">${esc(msg)}</a></li>`).join('')}</ul></div>`;
        es.querySelectorAll('a[data-f]').forEach(a => a.addEventListener('click', x => { x.preventDefault(); document.getElementById(a.dataset.f).focus(); }));
        $('#es').focus(); log('kassa_fel', errs.length + ' fel'); return;
      }
      const no = 'FP-' + String(Math.floor(1000 + Math.random() * 9000)), v = id => kf.elements[id].value.trim();
      S.orders.push({ no, model: m.id, plan: S.sel.plan, interval: S.sel.interval, email: v('ep'), name: v('nm').split(' ')[0], mobile: v('mb'), status: 'aktiv', hoppa: false, bytt: [], src: S.src, t: Date.now() });
      log('kop_klar', `${no}, ${abo ? 'abonnemang' : 'engångsköp'}, källa: ${S.src}`);
      log(S.consent && S.consent.mark ? 'annonspixel_skickad' : 'annonspixel_blockerad', S.consent && S.consent.mark ? 'Konvertering rapporterad till annonsplattform' : 'Inget samtycke, plattformen ser inte köpet');
      S.src = 'direkt'; S.sel = null; save(); location.href = `${B}tack/`;
    });
  }
}

// ---------- Tack ----------
const tack = $('#tack-body');
if (tack) {
  const o = S.orders[S.orders.length - 1], m = o && byId(o.model);
  if (!m) needSel(tack); else {
    const abo = o.plan === 'abo', e = m.erb;
    tack.innerHTML = `<div class="tack"><div><h1>Klart, ${esc(o.name)}. Filtret är beställt.</h1><p class="lead">Bekräftelsen är skickad till ${esc(o.email)}. Ditt ordernummer är <b>${esc(o.no)}</b>.</p>
<ol class="tl">
<li class="nu"><b>Idag, 0 kr</b><span>Kortet är sparat. Inget har dragits.</span></li>
<li><b>Vecka ${vecka}, ${pris(m)}</b><span>Vi skickar ${esc(filt(m).namn[0].toLowerCase() + filt(m).namn.slice(1))} till ${esc(label(m))}.</span></li>
<li><b>${e.paminnelse ? `SMS ${IV[e.paminnelse]}` : 'SMS när det är dags att byta'}</b><span>Med länk till filmen som visar hur du gör.</span></li>
${abo ? `<li><b>${esc(e.ny)} ${esc(e.enhet)} ${IV[o.interval]}</b><span>E-post ${FP.dagarForeDragning} dagar innan kortet dras. Hoppa över eller säg upp när du vill.</span></li>` : ''}
</ol>
<p class="rad">${abo ? `<a class="btn" href="${B}mina-abonnemang/">Till Mina sidor</a>` : ''}<a class="btn sek" href="${B}angra-kop/">Ångra köpet</a></p></div>
<div class="tack-b">${bild(m)}</div></div>
${TEST ? `<h2 class="sim">Simulerade utskick</h2>
<div class="msgs">
<div class="msg"><h3>E-post: orderbekräftelse ${esc(o.no)}</h3><p>Hej ${esc(o.name)}! Du har beställt ${esc(filt(m).namn)} till ${esc(label(m))}${abo ? `, abonnemang ${IV[o.interval]}` : ''}. Första leverans vecka ${vecka}. Villkor, ångerformulär och länk för uppsägning finns i mejlet.</p></div>
<div class="msg"><h3>SMS till ${esc(o.mobile)}</h3><p class="sms">Hej! Dags att titta till filtret i ${esc(label(m))}. Så byter du: ${ph('länk till film')} /Filterpasset</p></div>
</div>
<div class="note"><b>Att kontrollera:</b> bekräftelsen på varaktigt medium (e-post) ska innehålla villkoren och ångerformuläret. Påminnelse-SMS är en del av tjänsten (avtal som grund). Marknadsföring via SMS kräver separat samtycke.</div>` : ''}`;
  }
}

// ---------- Ångerfunktion (två steg) ----------
const ang = $('#angra-body');
if (ang) {
  let A = { step: 1, no: null };
  const render = () => {
    if (A.step === 1) {
      const last = S.orders.filter(o => o.status !== 'ångrad').at(-1);
      ang.innerHTML = `<h1>Ångra köp</h1><p>Du har 14 dagars ångerrätt från att du fått paketet. Du behöver inte ange någon anledning.</p>
<form id="af" novalidate><div id="af-err"></div>
<div class="field"><label for="a-no">Ordernummer</label><span class="hint" id="a-no-h">Står i orderbekräftelsen, till exempel FP-1234.${TEST && last ? ` Senaste i testet: ${esc(last.no)}` : ''}</span><input id="a-no" aria-describedby="a-no-h" autocomplete="off"></div>
<div class="field"><label for="a-ep">E-post</label><span class="hint" id="a-ep-h">Samma adress som vid köpet. Hit skickas bekräftelsen.</span><input id="a-ep" type="email" autocomplete="email" aria-describedby="a-ep-h"></div>
<button class="btn" type="submit">Gå vidare</button></form>
${TEST ? `<div class="note"><b>Ångerfunktionen:</b> krav sedan 19 juni 2026 i distansavtalslagen. Den ska vara tydligt märkt och lätt att hitta, och kunden ska bekräfta i ett andra steg. Länken finns i sidfoten på varje sida.</div>` : ''}`;
      $('#af').addEventListener('submit', e => {
        e.preventDefault();
        const no = $('#a-no').value.trim().toUpperCase(), ep = $('#a-ep').value.trim().toLowerCase();
        const o = S.orders.find(x => x.no === no && x.email.toLowerCase() === ep);
        if (!o || o.status === 'ångrad') { $('#af-err').innerHTML = `<div class="errsum" tabindex="-1" id="afe"><h2>${o ? 'Köpet är redan ångrat' : 'Vi hittar ingen sådan order'}</h2><p>${o ? 'Du har fått en bekräftelse på e-post.' : 'Kontrollera ordernumret och att e-posten är den du beställde med.'}</p></div>`; $('#afe').focus(); return; }
        A = { step: 2, no }; render(); focusH1(ang);
      });
    } else if (A.step === 2) {
      const o = S.orders.find(x => x.no === A.no), m = byId(o.model);
      ang.innerHTML = `<h1>Bekräfta att du ångrar köpet</h1><p><b>${esc(o.no)}</b>, ${esc(filt(m).namn)} till ${esc(label(m))}, ${o.plan === 'abo' ? 'abonnemang' : 'engångsköp'}.</p><p>${o.plan === 'abo' ? 'Abonnemanget avslutas och inga fler dragningar görs. ' : ''}Har du fått filtren skickar vi en returinstruktion. Pengarna betalas tillbaka inom 14 dagar.</p>
<div class="rad"><button class="btn" type="button" id="a-ok">Bekräfta ånger</button><button class="btn sek" type="button" id="a-cancel">Avbryt</button></div>`;
      $('#a-ok').addEventListener('click', () => { o.status = 'ångrad'; log('anger', o.no); save(); A = { step: 3, no: o.no }; render(); focusH1(ang); });
      $('#a-cancel').addEventListener('click', () => { A = { step: 1, no: null }; render(); focusH1(ang); });
    } else {
      ang.innerHTML = `<h1>Köpet är ångrat</h1><p>Order ${esc(A.no)} är ångrad och en bekräftelse är skickad till din e-post.</p><p><a class="btn sek" href="${B}">Till startsidan</a></p>`;
    }
  };
  render();
}

// ---------- Mina sidor ----------
const mina = $('#mina-body');
if (mina) {
  const dag = t => new Date(t).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' });
  let oppen = null; // vilken order som har uppsägningen öppen
  const render = fokus => {
    const os = S.orders.filter(o => o.status === 'aktiv');
    mina.innerHTML = `<h1>Mina sidor</h1>${TEST ? '<p class="dis">I den skarpa versionen loggar du in med en länk i e-posten.</p>' : ''}
${os.length ? os.map(o => {
      const m = byId(o.model), abo = o.plan === 'abo', n = esc(o.no);
      return `<article class="agg" id="o-${n}"><div class="agg-b">${bild(m)}</div><div class="agg-t">
<h2>${esc(label(m))}</h2><p class="dis">${esc(filt(m).namn)}, order ${n}</p>
<dl class="agg-d"><div><dt>Nästa leverans</dt><dd>${o.hoppa ? `<s>Vecka ${vecka}</s> Överhoppad` : `Vecka ${vecka}, ${pris(m)}`}</dd></div>
${abo ? `<div><dt>Hur ofta</dt><dd>${stor(IV[o.interval])}</dd></div>` : '<div><dt>Köp</dt><dd>En gång</dd></div>'}
<div><dt>Senast bytt</dt><dd>${o.bytt && o.bytt.length ? dag(o.bytt.at(-1)) : 'Inte registrerat'}</dd></div></dl>
<div class="rad"><button class="btn" type="button" data-a="bytt" data-no="${n}">Jag har bytt filter idag</button>
${abo ? `<button class="btn sek" type="button" data-a="hoppa" data-no="${n}">${o.hoppa ? 'Ta tillbaka leveransen' : 'Hoppa över nästa'}</button>` : ''}</div>
${abo ? `${m.erb.intervall.length > 1 ? `<fieldset class="ivb"><legend>Ändra hur ofta</legend><div class="seg">${m.erb.intervall.map(i => `<label><input type="radio" name="iv-${n}" value="${i}" data-no="${n}"${i === o.interval ? ' checked' : ''}><span>${stor(IV[i])}</span></label>`).join('')}</div></fieldset>` : ''}
<button class="lank" type="button" data-a="sag" data-no="${n}" aria-expanded="${oppen === o.no}">Säg upp abonnemanget</button>
${oppen === o.no ? `<div class="conf"><p><b>Abonnemanget avslutas direkt.</b> Inga fler leveranser eller dragningar.${o.hoppa ? '' : ' Behöver du bara en paus? Då räcker det att hoppa över nästa.'}</p>
<div class="field"><label for="r-${n}">Varför säger du upp? (frivilligt)</label><select id="r-${n}"><option value="">Vill inte svara</option><option>För dyrt</option><option>Fick filter för ofta</option><option>Fel filter</option><option>Byter filter på annat sätt</option><option>Flyttar</option><option>Annat</option></select></div>
<div class="rad"><button class="btn" type="button" data-a="ok" data-no="${n}">Säg upp nu</button><button class="btn sek" type="button" data-a="behall" data-no="${n}">Behåll abonnemanget</button></div></div>` : ''}` : ''}
</div></article>`; }).join('') : `<p class="lead">Här samlas ditt aggregat, nästa leverans och när du senast bytte filter.</p><p>Du har inga aktiva beställningar än.</p><p><a class="btn" href="${B}">Hitta filter till din modell</a></p>`}
${TEST ? '<div class="note"><b>Hoppa över och ändra intervall:</b> tidigare gick det bara att säga upp. Att kunna hoppa över är en av de villkorsfrågor som deltagarna i Baymards abonnemangstester brydde sig om, och den fångar kunder som annars hade sagt upp. Uppsägningen är två klick utan övertalning. <b>Att bygga:</b> uppsägning och kortbyte finns i Stripes kundportal, men hoppa över och Jag har bytt behöver en egen liten serverfunktion.</div>' : ''}`;
    if (fokus) { const el = mina.querySelector(fokus); if (el) el.focus(); }
  };
  mina.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const no = b.dataset.no, o = S.orders.find(x => x.no === no), a = b.dataset.a;
    if (a === 'bytt') { (o.bytt ??= []).push(Date.now()); log('filter_bytt', no); say('Bytet är registrerat.'); render(`[data-a=bytt][data-no="${no}"]`); }
    if (a === 'hoppa') { o.hoppa = !o.hoppa; log(o.hoppa ? 'hoppa_over' : 'hoppa_angrad', no); say(o.hoppa ? 'Nästa leverans är överhoppad.' : 'Leveransen är tillbaka.'); render(`[data-a=hoppa][data-no="${no}"]`); }
    if (a === 'sag') { oppen = oppen === no ? null : no; render(oppen ? `#r-${CSS.escape(no)}` : `[data-a=sag][data-no="${no}"]`); }
    if (a === 'behall') { oppen = null; render(`[data-a=sag][data-no="${no}"]`); }
    if (a === 'ok') { o.reason = document.getElementById('r-' + no).value; o.status = 'uppsagd'; oppen = null; log('uppsagning', no + (o.reason ? ', ' + o.reason : '')); render(); say('Abonnemanget är uppsagt.'); focusH1(mina); }
  });
  mina.addEventListener('change', e => { if (e.target.type !== 'radio') return; const o = S.orders.find(x => x.no === e.target.dataset.no); o.interval = +e.target.value; log('intervall_andrat', `${o.no}, ${IV[o.interval]}`); say('Ändrat till ' + IV[o.interval] + '.'); render(`input[name="${e.target.name}"]:checked`); });
  render();
}

// ---------- Saknas modell ----------
const sak = $('#saknas-body');
if (sak) {
  sak.innerHTML = `<h1>Saknas din modell?</h1><p>Berätta vilken du har, så mejlar vi när vi har filtret. Du får inget annat från oss.</p>
<form id="sf" novalidate><div id="sf-msg" aria-live="polite"></div>
<div class="field"><label for="s-m">Tillverkare och modell</label><span class="hint" id="s-m-h">Som det står på typskylten.</span><input id="s-m" aria-describedby="s-m-h" value="${esc(qs.get('modell') || '')}"></div>
<div class="field"><label for="s-e">E-post</label><input id="s-e" type="email" autocomplete="email"></div>
<button class="btn" type="submit">Mejla mig när ni har den</button></form>
${TEST ? '<div class="note"><b>Validering:</b> varje tips är efterfrågan. Använd listan för att välja vilka modeller som läggs till.</div>' : ''}`;
  $('#sf').addEventListener('submit', e => {
    e.preventDefault(); const mv = $('#s-m').value.trim(), ev = $('#s-e').value.trim(), msg = $('#sf-msg');
    if (!mv) { msg.innerHTML = '<p class="errmsg">Skriv vilken modell du har.</p>'; $('#s-m').focus(); return; }
    if (!emailOk(ev)) { msg.innerHTML = '<p class="errmsg">Skriv e-postadressen som namn@exempel.se.</p>'; $('#s-e').focus(); return; }
    S.watches.push({ model: mv, t: Date.now() }); log('bevakning', mv);
    msg.innerHTML = `<p class="okmsg">Tack. Vi mejlar när vi har filter till ${esc(mv)}.</p>`; e.target.reset();
  });
}

// ---------- Cookies ----------
const ck = $('#ck');
const setCk = c => { S.consent = c; save(); ck.hidden = true; log('cookieval', c.mark ? 'annonsmätning: ja' : 'annonsmätning: nej'); };
ck.addEventListener('click', e => {
  const b = e.target.closest('[data-ck]'); if (!b) return; const k = b.dataset.ck;
  if (k === 'all') setCk({ stat: true, mark: true });
  else if (k === 'nec') setCk({ stat: false, mark: false });
  else { const cu = $('#ck-custom'); if (cu.hidden) { cu.hidden = false; b.textContent = 'Spara val'; $('#ck-stat').focus(); } else setCk({ stat: $('#ck-stat').checked, mark: $('#ck-mark').checked }); }
});
const openCk = $('[data-open-ck]');
if (openCk) openCk.addEventListener('click', () => { ck.hidden = false; $('#ck-custom').hidden = false; $('#ck-cbtn').textContent = 'Spara val'; $('#ck-stat').checked = !!(S.consent && S.consent.stat); $('#ck-mark').checked = !!(S.consent && S.consent.mark); $('#ck-stat').focus(); });
if (!S.consent) ck.hidden = false;

// ---------- Testpanel ----------
function renderPanel() {
  const k = $('#kpis'); if (!k) return;
  const valid = S.orders.filter(o => o.status !== 'ångrad'), subs = valid.filter(o => o.plan === 'abo'), canc = S.orders.filter(o => o.status === 'uppsagd').length, ang = S.orders.length - valid.length;
  const ad = parseFloat(S.ad), cpa = valid.length && ad > 0 ? Math.round(ad / valid.length) : null, share = valid.length ? Math.round(subs.length / valid.length * 100) : null, active = subs.filter(o => o.status === 'aktiv').length;
  k.innerHTML = `<div class="kpi goal"><b>${active} / 50</b>aktiva abonnenter (mål inom 90 d)</div>
<div class="kpi"><b>${cpa === null ? '–' : cpa + ' kr'}</b>kostnad per kund (mål &lt; 150)</div>
<div class="kpi"><b>${share === null ? '–' : share + ' %'}</b>väljer abonnemang</div>
<div class="kpi"><b>${canc}</b>uppsägningar, ${ang} ångrade</div>
<div class="kpi"><b>${valid.length}</b>beställningar</div>
<div class="kpi"><b>${S.watches.length}</b>tips om modeller</div>
<div class="kpi"><b>${S.orders.filter(o => o.hoppa).length}</b>hoppar över nästa</div>`;
  $('#log').innerHTML = S.events.slice(-40).reverse().map(e => `<li><b>${esc(e.name)}</b> ${esc(e.data)} <small>${new Date(e.t).toLocaleTimeString('sv-SE')}</small></li>`).join('');
}
if (TEST) {
  const tp = $('#tp'), tpb = $('#tp-btn');
  tpb.addEventListener('click', () => { const o = tp.hidden; tp.hidden = !o; tpb.setAttribute('aria-expanded', String(o)); });
  $('#ad').value = S.ad || '';
  $('#ad').addEventListener('input', e => { S.ad = e.target.value; save(); renderPanel(); });
  $('#notes-sw').checked = S.notes === true;
  $('#notes-sw').addEventListener('change', e => { S.notes = e.target.checked; document.body.classList.toggle('hide-notes', !S.notes); save(); });
  $('#reset').addEventListener('click', () => { S = { events: [], orders: [], watches: [], consent: S.consent, notes: S.notes, sel: null, ad: '', src: 'direkt' }; save(); $('#ad').value = ''; renderPanel(); say('Testdata nollställd.'); });
}
document.body.classList.toggle('hide-notes', S.notes !== true);
log('sidvisning', location.pathname.replace(B, '/'));
}
