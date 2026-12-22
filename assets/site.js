// Klientlogik för Filterpasset. I testläge simuleras betalning, SMS och e-post.
{
const FP = window.FP || { modeller: [], bas: '/' };
const B = FP.bas;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ph = t => `<span class="ph">[${esc(t)}]</span>`;
const TYP = { franluft: 'Frånluftsvärmepump', ftx: 'FTX-aggregat' };
const byId = id => FP.modeller.find(m => m.id === id);
const label = m => `${m.tillverkare} ${m.modell}`;
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const vecka = FP.vecka ? esc(FP.vecka) : ph('X');
const pris = m => m && m.pris ? `${esc(m.pris)} kr` : `${ph('pris')} kr`;
const page = document.body.dataset.page;
const TEST = document.body.hasAttribute('data-test');

// ---------- Lagring (bara i webbläsaren) ----------
const KEY = 'filterpasset-v1';
let S = { events: [], orders: [], watches: [], consent: null, notes: false, sel: null, ad: '', src: 'direkt' };
try { const r = localStorage.getItem(KEY); if (r) S = Object.assign(S, JSON.parse(r)); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const log = (name, data) => { S.events.push({ t: Date.now(), name, data: data || '' }); if (S.events.length > 300) S.events.shift(); save(); renderPanel(); };
const say = t => { const l = $('#live'); if (!l) return; l.textContent = ''; setTimeout(() => { l.textContent = t; }, 50); };
const focusH1 = el => { const h = el.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } };
const emailOk = v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

// Källa: annonsklick sätter utm-parametrar
const qs = new URLSearchParams(location.search);
if (qs.get('utm_source')) { S.src = `${qs.get('utm_source')} / ${qs.get('utm_campaign') || '-'}`; save(); log('annonsklick', S.src); }

// ---------- Sök (kombinationsruta enligt ARIA APG) ----------
const inp = $('#sok');
if (inp) {
  const lst = $('#sok-lista'), tom = $('#sok-tom');
  let hits = [], act = -1;
  const match = q => {
    const n = norm(q); if (!n) return [];
    return FP.modeller.map(m => {
      const hay = norm(label(m) + ' ' + m.sokord.join(' ') + ' ' + TYP[m.typ]);
      let s = hay.includes(n) ? 2 : 0;
      if (!s) { let i = 0; for (const c of hay) { if (c === n[i]) i++; if (i === n.length) break; } if (i === n.length) s = 1; }
      return { m, s };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.m).slice(0, 8);
  };
  const close = () => { lst.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); act = -1; };
  const draw = () => {
    lst.innerHTML = hits.map((m, i) => `<li role="option" id="opt-${m.id}" aria-selected="${i === act}" data-id="${m.id}">${esc(label(m))} <small>${esc(m.undertyp || TYP[m.typ])}</small></li>`).join('');
    if (act >= 0) inp.setAttribute('aria-activedescendant', 'opt-' + hits[act].id); else inp.removeAttribute('aria-activedescendant');
  };
  const pick = m => { log('modell_vald', label(m) + ' (sök)'); location.href = `${B}modell/${m.id}/`; };
  inp.addEventListener('input', () => {
    hits = match(inp.value); act = -1;
    if (hits.length) { lst.hidden = false; inp.setAttribute('aria-expanded', 'true'); draw(); tom.textContent = `${hits.length} träffar.`; }
    else { close(); tom.innerHTML = inp.value.trim() ? `Ingen träff på ”${esc(inp.value)}”. <a href="${B}hitta/">Hitta modellen med bilder</a> eller <a href="${B}saknas-modell/">be oss bevaka den</a>.` : ''; }
    if (inp.value.trim().length > 2) { S.lastQ = inp.value; save(); }
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); if (lst.hidden) { lst.hidden = false; inp.setAttribute('aria-expanded', 'true'); } act = (act + 1) % hits.length; draw(); }
    else if (e.key === 'ArrowUp' && hits.length) { e.preventDefault(); act = act <= 0 ? hits.length - 1 : act - 1; draw(); }
    else if (e.key === 'Enter') { if (act >= 0) { e.preventDefault(); pick(hits[act]); } else if (hits.length === 1) { e.preventDefault(); pick(hits[0]); } }
    else if (e.key === 'Escape') close();
  });
  lst.addEventListener('mousedown', e => e.preventDefault());
  lst.addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (li) pick(byId(li.dataset.id)); });
  let bt; inp.addEventListener('blur', () => { bt = setTimeout(close, 150); });
  inp.addEventListener('focus', () => clearTimeout(bt));
  const form = $('#sok-form');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    const q = inp.value.trim();
    if (!q) { tom.textContent = 'Skriv namnet på din modell, till exempel NIBE F750.'; inp.focus(); return; }
    hits = match(q);
    if (act >= 0 && hits[act]) return pick(hits[act]);
    if (hits.length === 1 || (hits.length && norm(label(hits[0])) === norm(q))) return pick(hits[0]);
    if (!hits.length) { inp.dispatchEvent(new Event('input')); inp.focus(); return; }
    act = -1; lst.hidden = false; inp.setAttribute('aria-expanded', 'true'); draw();
    tom.textContent = `${hits.length} modeller matchar. Välj din i listan.`; inp.focus(); clearTimeout(bt);
  });
}

// ---------- Modellsida: val av plan ----------
const pf = $('#plan-form');
if (pf) {
  const m = byId(pf.dataset.model);
  if (S.sel && S.sel.model === m.id) {
    const iv = pf.querySelector(`input[name=iv][value="${S.sel.interval}"]`); if (iv) iv.checked = true;
    const pl = pf.querySelector(`input[name=plan][value="${S.sel.plan}"]`); if (pl) pl.checked = true;
  }
  pf.addEventListener('change', () => { $('#plan-err').hidden = true; });
  pf.addEventListener('submit', e => {
    e.preventDefault();
    const plan = (pf.querySelector('input[name=plan]:checked') || {}).value, iv = +(pf.querySelector('input[name=iv]:checked') || {}).value || 6, err = $('#plan-err');
    if (!plan) { err.hidden = false; pf.querySelector('input[name=plan]').focus(); say(err.textContent); return; }
    S.sel = { model: m.id, interval: iv, plan }; save();
    log('plan_vald', `${label(m)} · ${plan === 'abo' ? 'Abonnemang' : 'Engångsköp'} · var ${iv}:e mån`);
    location.href = `${B}kassa/`;
  });
}

// ---------- Guide ----------
const wiz = $('#wiz');
if (wiz) {
  let W = { step: 1, typ: null, maker: null };
  const hiddenLegend = t => `<legend class="visually-hidden">${t}</legend>`;
  const render = () => {
    if (W.step === 1) {
      wiz.innerHTML = `<p class="progress">Steg 1 av 3</p><h1>Vilken sorts aggregat har du?</h1>
<form id="wf" novalidate><fieldset>${hiddenLegend('Typ av aggregat')}<div class="choices">
<label class="choice"><input type="radio" name="t" value="franluft"${W.typ === 'franluft' ? ' checked' : ''}><span class="card"><b>Frånluftsvärmepump</b><small>Ett skåp som värmer huset och varmvattnet med värme ur ventilationsluften.</small></span></label>
<label class="choice"><input type="radio" name="t" value="ftx"${W.typ === 'ftx' ? ' checked' : ''}><span class="card"><b>FTX-aggregat</b><small>Ventilation som både tar in och blåser ut luft och återvinner värmen. Värmer inte huset självt.</small></span></label>
</div></fieldset><p class="errmsg" id="wf-err" hidden>Välj en typ, eller kontrollera typskylten.</p>
<div class="row"><button class="btn" type="submit">Nästa</button><a class="btn ghost" href="${B}typskylt/">Vet inte, visa typskylten</a></div></form>`;
    } else if (W.step === 2) {
      const makers = [...new Set(FP.modeller.filter(m => m.typ === W.typ).map(m => m.tillverkare))];
      wiz.innerHTML = `<p class="progress">Steg 2 av 3 · ${TYP[W.typ]}</p><h1>Vem har tillverkat den?</h1><p>Namnet står ofta på fronten eller typskylten.</p>
<form id="wf" novalidate><fieldset>${hiddenLegend('Tillverkare')}<div class="grid3">${makers.map(k => `<label class="choice"><input type="radio" name="t" value="${esc(k)}"${W.maker === k ? ' checked' : ''}><span class="card"><b>${esc(k)}</b><small>${FP.modeller.filter(m => m.typ === W.typ && m.tillverkare === k).length} modeller</small></span></label>`).join('')}</div></fieldset>
<p class="errmsg" id="wf-err" hidden>Välj tillverkare.</p>
<div class="row"><button class="btn" type="submit">Nästa</button><button class="btn ghost" type="button" id="wb">Tillbaka</button></div>
<p style="margin-top:16px">Ingen av dem? <a href="${B}saknas-modell/">Be oss bevaka din modell</a></p></form>`;
    } else {
      const ms = FP.modeller.filter(m => m.typ === W.typ && m.tillverkare === W.maker);
      wiz.innerHTML = `<p class="progress">Steg 3 av 3 · ${esc(W.maker)}</p><h1>Vilken har du?</h1><p>Modellnamnet står på typskylten. <a href="${B}typskylt/">Så hittar du den</a>.</p>
<form id="wf" novalidate><fieldset>${hiddenLegend('Modell')}<div class="grid3">${ms.map(m => `<label class="choice"><input type="radio" name="t" value="${m.id}"><span class="card"><span class="slot" style="aspect-ratio:4/3;display:grid">Foto ${ph('eget foto')}</span><b>${esc(label(m))}</b><small>${esc(m.undertyp || TYP[m.typ])} · ${esc(m.filter)}</small></span></label>`).join('')}</div></fieldset>
<p class="errmsg" id="wf-err" hidden>Välj din modell.</p>
<div class="row"><button class="btn" type="submit">Visa filter</button><button class="btn ghost" type="button" id="wb">Tillbaka</button></div>
<p style="margin-top:16px">Ingen stämmer? <a href="${B}saknas-modell/">Be oss bevaka din modell</a></p></form>`;
    }
    const f = $('#wf');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const ch = f.querySelector('input[name=t]:checked'), v = ch ? ch.value : '';
      if (!v) { $('#wf-err').hidden = false; f.querySelector('input').focus(); say($('#wf-err').textContent); return; }
      if (W.step === 1) { W.typ = v; W.step = 2; log('guide_steg', 'Typ: ' + TYP[v]); }
      else if (W.step === 2) { W.maker = v; W.step = 3; log('guide_steg', 'Tillverkare: ' + v); }
      else { const m = byId(v); log('modell_vald', label(m) + ' (guide)'); location.href = `${B}modell/${m.id}/`; return; }
      render(); focusH1(wiz);
    });
    const wb = $('#wb'); if (wb) wb.addEventListener('click', () => { W.step--; render(); focusH1(wiz); });
  };
  render();
}

// ---------- Sammanfattning ----------
const needSel = el => { el.innerHTML = `<h1>Välj en modell först</h1><p>Du har inte valt något filter än.</p><a class="btn" href="${B}">Sök din modell</a>`; };
const sum = $('#sum-body');
if (sum) {
  const m = S.sel && byId(S.sel.model);
  if (!m) needSel(sum); else {
    const abo = S.sel.plan === 'abo';
    sum.innerHTML = `<h1>Kontrollera din beställning</h1>
<table class="sumtbl"><tbody>
<tr><th scope="row">Filter</th><td>${esc(m.filter)} till ${esc(label(m))}${m.antal > 1 ? `, ${m.antal} st` : ''}</td></tr>
<tr><th scope="row">Typ</th><td>${abo ? `Abonnemang, var ${S.sel.interval}:e månad` : 'Engångsköp'}</td></tr>
<tr><th scope="row">Pris per leverans</th><td>${pris(m)}</td></tr>
<tr><th scope="row">Frakt</th><td>${ph('frakt')} kr</td></tr>
<tr class="tot"><th scope="row">Att betala vid ${abo ? 'varje ' : ''}leverans</th><td>${ph('totalt')} kr</td></tr>
<tr><th scope="row">Varav moms</th><td>${ph('moms')} kr</td></tr>
</tbody></table>
<p><a href="${B}modell/${m.id}/">Ändra</a></p>
<div class="info"><h2>Det här händer</h2><ul>
<li>Inget dras idag. Ditt kort sparas säkert hos vår betalpartner.</li>
<li>Första leveransen skickas vecka ${vecka}. Då dras ${ph('totalt')} kr.</li>
${abo ? `<li>Därefter en leverans och en dragning var ${S.sel.interval}:e månad. Du får e-post ${FP.dagarForeDragning} dagar före varje dragning.</li><li>Ingen bindningstid. Säg upp när du vill på Mina abonnemang.</li>` : '<li>Bara en leverans. Inget abonnemang startas.</li>'}
<li>Du har 14 dagars ångerrätt från att du fått leveransen. Ångra direkt med ångerknappen. <a href="${B}villkor/">Standardformulär för ånger</a>.</li>
</ul></div>
<a class="btn" href="${B}betalning/" id="to-pay">Gå till betalning</a>
${TEST ? `<div class="note"><b>Att kontrollera:</b> all förhandsinformation ska ges innan kunden binder sig. Stripe Checkout visar ”0 kr idag” vid senarelagd dragning; kontrollera att informationen i direkt anslutning till beställningsknappen räcker.</div>` : ''}`;
    $('#to-pay').addEventListener('click', () => log('checkout_start', label(m)));
  }
}

// ---------- Simulerad betalning ----------
const FIELDS = [['fn', 'Förnamn', 'given-name', 'text'], ['en', 'Efternamn', 'family-name', 'text'], ['ep', 'E-post', 'email', 'email', 'Hit skickar vi orderbekräftelse och besked före varje dragning.'], ['mb', 'Mobilnummer', 'tel', 'tel', 'För SMS när det är dags att byta filter.'], ['ad', 'Gatuadress', 'street-address', 'text'], ['pn', 'Postnummer', 'postal-code', 'text'], ['ort', 'Ort', 'address-level2', 'text']];
const validate = (id, v) => {
  v = v.trim(); if (!v) return 'Fyll i ' + FIELDS.find(f => f[0] === id)[1].toLowerCase() + '.';
  if (id === 'ep' && !emailOk(v)) return 'Skriv e-postadressen som namn@exempel.se.';
  if (id === 'pn' && !/^\d{3}\s?\d{2}$/.test(v)) return 'Postnumret ska ha fem siffror, t.ex. 252 21.';
  if (id === 'mb' && v.replace(/\D/g, '').length < 9) return 'Skriv ett mobilnummer, t.ex. 070-123 45 67.';
  return '';
};
const pay = $('#pay-body');
if (pay) {
  const m = S.sel && byId(S.sel.model);
  if (!m) needSel(pay); else {
    const abo = S.sel.plan === 'abo';
    const fld = f => `<div class="field"><label for="k-${f[0]}">${f[1]}</label>${f[4] ? `<span class="hint" id="k-${f[0]}-h">${f[4]}</span>` : ''}<input id="k-${f[0]}" name="${f[0]}" type="${f[3]}" autocomplete="${f[2]}"${f[0] === 'pn' ? ' inputmode="numeric"' : ''} aria-describedby="${f[4] ? `k-${f[0]}-h ` : ''}k-${f[0]}-e"><div class="err" id="k-${f[0]}-e"></div></div>`;
    pay.innerHTML = `<h1>Leverans och betalning</h1><p>${esc(label(m))} · ${abo ? `abonnemang var ${S.sel.interval}:e mån` : 'engångsköp'} · ${ph('totalt')} kr per leverans</p>
<div id="errsum"></div>
<form id="kf" novalidate>
<div class="two">${fld(FIELDS[0])}${fld(FIELDS[1])}</div>${fld(FIELDS[2])}${fld(FIELDS[3])}${fld(FIELDS[4])}<div class="two">${fld(FIELDS[5])}${fld(FIELDS[6])}</div>
<div class="stripe"><b>Kortuppgifter</b><br>Här visas Stripes kortfält i skarp version. I testläget sparas inget kort.</div>
<p style="font-size:15.5px">Genom att beställa godkänner du <a href="${B}villkor/">villkoren</a>. Inget dras förrän filtret skickas vecka ${vecka}.</p>
<button class="btn" type="submit">Beställ med betalningsskyldighet</button>
${TEST ? `<div class="note"><b>Beställningsknappen:</b> enligt distansavtalslagen ska knappen visa att beställningen innebär en skyldighet att betala. Kontrollera formuleringen innan lansering. Felsammanfattning överst och fel vid varje fält följer WCAG 3.3.1 och 3.3.3; <code>autocomplete</code> följer 1.3.5.</div>` : ''}
</form>`;
    const f = $('#kf');
    f.addEventListener('submit', e => {
      e.preventDefault(); const errs = [];
      FIELDS.forEach(([id]) => { const el = f.elements[id], msg = validate(id, el.value); $('#k-' + id + '-e').textContent = msg; el.setAttribute('aria-invalid', msg ? 'true' : 'false'); if (msg) errs.push([id, msg]); });
      const es = $('#errsum');
      if (errs.length) {
        es.innerHTML = `<div class="errsum" tabindex="-1" id="es"><h2>Rätta ${errs.length} ${errs.length === 1 ? 'uppgift' : 'uppgifter'}</h2><ul>${errs.map(([id, msg]) => `<li><a href="#k-${id}" data-f="k-${id}">${esc(msg)}</a></li>`).join('')}</ul></div>`;
        es.querySelectorAll('a[data-f]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); document.getElementById(a.dataset.f).focus(); }));
        $('#es').focus(); log('kassa_fel', errs.length + ' fel'); return;
      }
      const no = 'FP-' + String(Math.floor(1000 + Math.random() * 9000));
      S.orders.push({ no, model: m.id, plan: S.sel.plan, interval: S.sel.interval, email: f.elements.ep.value.trim(), name: f.elements.fn.value.trim(), mobile: f.elements.mb.value.trim(), status: 'aktiv', src: S.src, t: Date.now() });
      log('kop_klar', `${no} · ${abo ? 'Abonnemang' : 'Engångsköp'} · källa: ${S.src}`);
      log(S.consent && S.consent.mark ? 'annonspixel_skickad' : 'annonspixel_blockerad', S.consent && S.consent.mark ? 'Konvertering rapporterad till annonsplattform' : 'Inget samtycke, plattformen ser inte köpet');
      S.src = 'direkt'; save(); location.href = `${B}tack/`;
    });
  }
}

// ---------- Tack ----------
const tack = $('#tack-body');
if (tack) {
  const o = S.orders[S.orders.length - 1], m = o && byId(o.model);
  if (!m) needSel(tack); else {
    const abo = o.plan === 'abo';
    tack.innerHTML = `<h1>Tack ${esc(o.name)}, din beställning är klar</h1><p>Ordernummer <b>${esc(o.no)}</b>. Bekräftelsen är skickad till ${esc(o.email)}.</p>
<h2>Det här händer nu</h2>
<ol class="tl">
<li><b>Idag</b>Ditt kort är sparat. Inget har dragits.</li>
<li><b>Vecka ${vecka}</b>Filtren till ${esc(label(m))} skickas och ${ph('totalt')} kr dras.</li>
<li><b>När filtret ska bytas</b>Du får ett SMS med länk till filmen som visar bytet.</li>
${abo ? `<li><b>Var ${o.interval}:e månad</b>Ny leverans. E-post ${FP.dagarForeDragning} dagar innan kortet dras.</li>` : ''}
</ol>
<div class="row">${abo ? `<a class="btn ghost" href="${B}mina-abonnemang/">Mina abonnemang</a>` : ''}<a class="btn ghost" href="${B}angra-kop/">Ångra köp</a></div>
${TEST ? `<h2 style="margin-top:28px">Simulerade utskick</h2>
<div class="msgs">
<div class="msg"><h3>E-post: Orderbekräftelse ${esc(o.no)}</h3><p>Hej ${esc(o.name)}! Du har beställt ${esc(m.filter)} till ${esc(label(m))}${abo ? `, abonnemang var ${o.interval}:e månad` : ''}. Första leverans vecka ${vecka}. Villkor, ångerformulär och länk för uppsägning finns i mejlet.</p></div>
<div class="msg"><h3>SMS till ${esc(o.mobile)}</h3><p class="sms">Hej! Dags att byta filter i ${esc(label(m))}. Så gör du (2 min): ${ph('länk till film')} /Filterpasset</p></div>
</div>
<div class="note"><b>Att kontrollera:</b> bekräftelsen på varaktigt medium (e-post) ska innehålla villkoren och ångerformuläret. Påminnelse-SMS är en del av tjänsten (avtal som grund); marknadsföring via SMS kräver separat samtycke.</div>` : ''}`;
  }
}

// ---------- Ångerknapp (två steg) ----------
const ang = $('#angra-body');
if (ang) {
  let A = { step: 1, no: null };
  const render = () => {
    if (A.step === 1) {
      const last = S.orders[S.orders.length - 1];
      ang.innerHTML = `<h1>Ångra köp</h1><p>Du har 14 dagars ångerrätt från att du fått leveransen. Fyll i ordernummer och e-post, så får du bekräfta i nästa steg.</p>
<form id="af" novalidate><div id="af-err"></div>
<div class="field"><label for="a-no">Ordernummer</label><span class="hint" id="a-no-h">Står i orderbekräftelsen, t.ex. FP-1234.${TEST && last ? ` (Senaste i testet: ${esc(last.no)})` : ''}</span><input id="a-no" aria-describedby="a-no-h" autocomplete="off"></div>
<div class="field"><label for="a-ep">E-post</label><input id="a-ep" type="email" autocomplete="email"></div>
<button class="btn" type="submit">Fortsätt</button></form>
${TEST ? `<div class="note"><b>Ångerfunktionen:</b> krav sedan 19 juni 2026 i distansavtalslagen. Den ska vara tydligt märkt och lätt att hitta, och kunden ska bekräfta i ett andra steg. Länken finns i sidfoten på varje sida.</div>` : ''}`;
      $('#af').addEventListener('submit', e => {
        e.preventDefault();
        const no = $('#a-no').value.trim().toUpperCase(), ep = $('#a-ep').value.trim().toLowerCase();
        const o = S.orders.find(x => x.no === no && x.email.toLowerCase() === ep);
        if (!o || o.status === 'ångrad') { $('#af-err').innerHTML = `<div class="errsum" tabindex="-1" id="afe"><h2>Vi hittar ingen aktiv order</h2><p>Kontrollera ordernummer och e-post.${o ? ' Ordern är redan ångrad.' : ''}</p></div>`; $('#afe').focus(); return; }
        A = { step: 2, no }; render(); focusH1(ang);
      });
    } else if (A.step === 2) {
      const o = S.orders.find(x => x.no === A.no), m = byId(o.model);
      ang.innerHTML = `<h1>Bekräfta att du ångrar köpet</h1><p>Order <b>${esc(o.no)}</b>: ${esc(label(m))}, ${o.plan === 'abo' ? 'abonnemang' : 'engångsköp'}.</p><p>${o.plan === 'abo' ? 'Abonnemanget avslutas och inga fler dragningar görs. ' : ''}Har du fått filtren skickar vi en returinstruktion. Pengarna betalas tillbaka inom 14 dagar.</p>
<div class="row"><button class="btn" type="button" id="a-ok">Bekräfta ånger</button><button class="btn ghost" type="button" id="a-cancel">Avbryt</button></div>`;
      $('#a-ok').addEventListener('click', () => { o.status = 'ångrad'; log('anger', o.no); save(); A = { step: 3, no: o.no }; render(); focusH1(ang); });
      $('#a-cancel').addEventListener('click', () => { A = { step: 1, no: null }; render(); });
    } else {
      ang.innerHTML = `<h1>Köpet är ångrat</h1><p>Order ${esc(A.no)} är ångrad. En bekräftelse har skickats till din e-post.</p><a class="btn ghost" href="${B}">Till startsidan</a>`;
    }
  };
  render();
}

// ---------- Mina abonnemang / uppsägning ----------
const mina = $('#mina-body');
if (mina) {
  const render = () => {
    const subs = S.orders.filter(o => o.plan === 'abo' && o.status === 'aktiv');
    mina.innerHTML = `<h1>Mina abonnemang</h1>${TEST ? '<p>I skarp version loggar du in med en länk i e-posten, och uppsägningen sker i Stripes kundportal.</p>' : ''}
${subs.length ? subs.map(o => `<div class="sub" id="sub-${esc(o.no)}"><h2 style="font-size:21px">${esc(label(byId(o.model)))}</h2><p>Order ${esc(o.no)} · var ${o.interval}:e månad · nästa leverans vecka ${vecka}</p><div class="row"><button class="btn ghost" type="button" data-cancel="${esc(o.no)}">Säg upp abonnemang</button></div><div class="conf" hidden></div></div>`).join('') : `<p><b>Du har inga aktiva abonnemang.</b> <a href="${B}">Hitta filter till din modell</a></p>`}
${TEST ? '<div class="note"><b>Enkel uppsägning:</b> två steg, inga hinder och ingen skuldbeläggande text. Anledningen är frivillig och ger dig data om varför folk lämnar.</div>' : ''}`;
    mina.querySelectorAll('[data-cancel]').forEach(btn => btn.addEventListener('click', () => {
      const no = btn.dataset.cancel, c = document.querySelector(`#sub-${CSS.escape(no)} .conf`);
      c.hidden = false;
      c.innerHTML = `<p style="margin-top:12px"><b>Abonnemanget avslutas direkt.</b> Inga fler leveranser eller dragningar.</p>
<div class="field"><label for="r-${esc(no)}">Varför säger du upp? (frivilligt)</label><select id="r-${esc(no)}"><option value="">Vill inte svara</option><option>För dyrt</option><option>Fel filter</option><option>Byter filter på annat sätt</option><option>Flyttar</option><option>Annat</option></select></div>
<div class="row"><button class="btn" type="button" data-ok>Bekräfta uppsägning</button><button class="btn ghost" type="button" data-keep>Behåll abonnemanget</button></div>`;
      c.querySelector('select').focus();
      c.querySelector('[data-ok]').addEventListener('click', () => { const o = S.orders.find(x => x.no === no); o.status = 'uppsagd'; o.reason = c.querySelector('select').value; log('uppsagning', no + (o.reason ? ' · ' + o.reason : '')); save(); render(); say('Abonnemanget är uppsagt.'); focusH1(mina); });
      c.querySelector('[data-keep]').addEventListener('click', () => { c.hidden = true; btn.focus(); });
    }));
  };
  render();
}

// ---------- Saknas modell ----------
const sak = $('#saknas-body');
if (sak) {
  sak.innerHTML = `<h1>Saknas din modell?</h1><p>Berätta vilken du har så hör vi av oss när vi har filter till den.</p>
<form id="sf" novalidate><div id="sf-msg" aria-live="polite"></div>
<div class="field"><label for="s-m">Tillverkare och modell</label><span class="hint" id="s-m-h">Som det står på typskylten.</span><input id="s-m" aria-describedby="s-m-h" value="${esc(S.lastQ || '')}"></div>
<div class="field"><label for="s-e">E-post</label><input id="s-e" type="email" autocomplete="email"></div>
<button class="btn" type="submit">Bevaka modellen</button></form>
${TEST ? '<div class="note"><b>Validering:</b> varje bevakning är efterfrågan på nästa modeller. Använd listan för att välja vilka modeller som läggs till.</div>' : ''}`;
  $('#sf').addEventListener('submit', e => {
    e.preventDefault(); const mv = $('#s-m').value.trim(), ev = $('#s-e').value.trim(), msg = $('#sf-msg');
    if (!mv || !emailOk(ev)) { msg.innerHTML = '<p class="errmsg" style="margin:0 0 12px">Fyll i modell och en giltig e-postadress.</p>'; return; }
    S.watches.push({ model: mv, t: Date.now() }); log('bevakning', mv);
    msg.innerHTML = `<p style="color:var(--ok);font-weight:700">Klart. Vi mejlar dig när vi har filter till ${esc(mv)}.</p>`; e.target.reset();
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
<div class="kpi"><b>${canc}</b>uppsägningar · ${ang} ångrade</div>
<div class="kpi"><b>${valid.length}</b>beställningar</div>
<div class="kpi"><b>${S.watches.length}</b>bevakade modeller</div>`;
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
