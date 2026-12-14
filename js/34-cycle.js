// Prépa U15 HBCCS — js/34-cycle.js — dernière modification : version z125 (14/12/2026)
// ===================== RAPPEL DU CYCLE (planning annuel) =====================
// Le planning vit dans un Google Sheet (onglet « Cycles »). Stephen le « publie sur le web » en CSV : l'appli lit ce lien (lecture seule),
// repère le cycle en cours d'après la date du jour, et y rattache les séances de l'appli (thème, titre, comportements attendus) par leur date.
// Rien n'est écrit dans le Sheet. Lien enregistré dans app_settings (clé cycles_csv_url). Écrit pour les navigateurs anciens (pas de ?. ni ??).
var cyState = { rows: null, plans: null, at: 0, err: '', busy: false, open: false };

function cyParseCsv(txt) { // CSV avec guillemets, retours à la ligne dans les cellules, virgules ou points-virgules
  var rows = [], row = [], cell = '', q = false, i, c, sep = ',';
  var first = String(txt || '').split('\n')[0]; if ((first.match(/;/g) || []).length > (first.match(/,/g) || []).length) sep = ';';
  txt = String(txt || '').replace(/\r/g, '');
  for (i = 0; i < txt.length; i++) {
    c = txt.charAt(i);
    if (q) { if (c === '"') { if (txt.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function cyNorm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function cyDate(s) { var m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(s || '').trim()); if (!m) return null; var y = +m[3]; if (y < 100) y += 2000; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
function cyFr(ds) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(ds || ''); return m ? m[3] + '/' + m[2] : ''; }
function cyCycles(grid) { // grille CSV -> liste de cycles (d'après la ligne d'en-tête qui commence par « N° »)
  var h = -1, i, j; for (i = 0; i < grid.length; i++) { if (cyNorm(grid[i][0]) === 'n°' || cyNorm(grid[i][0]) === 'no' || cyNorm(grid[i][0]) === 'n') { h = i; break; } }
  if (h < 0) return [];
  var col = {}, names = grid[h].map(cyNorm);
  names.forEach(function (n, k) {
    if (n === 'phase') col.phase = k; else if (n === 'cycle') col.cycle = k; else if (n === 'debut') col.debut = k; else if (n.indexOf('fin') === 0) col.fin = k;
    else if (n.indexOf('contenu') === 0) col.contenu = k; else if (n.indexOf('ajustement') === 0) col.adj = k; else if (n.indexOf('seances du cycle') === 0) col.nb = k;
  });
  var out = [];
  for (j = h + 1; j < grid.length; j++) {
    var r = grid[j], d = cyDate(r[col.debut]), f = cyDate(r[col.fin]);
    if (!d || !f || !String(r[col.cycle] || '').trim()) continue;
    out.push({ n: r[0], phase: String(r[col.phase] || '').trim(), name: String(r[col.cycle] || '').trim(), debut: d, fin: f, contenu: String(r[col.contenu] || '').trim(), adj: String(r[col.adj] || '').trim(), nb: parseInt(r[col.nb], 10) || 6 });
  }
  out.sort(function (a, b) { return a.debut < b.debut ? -1 : 1; });
  return out;
}
function cyUrl() { var u = (typeof appSettings !== 'undefined' && appSettings.cycles_csv_url) ? String(appSettings.cycles_csv_url).trim() : ''; return /^https:\/\/docs\.google\.com\//.test(u) ? u : ''; }
async function cyFetchCycles(force) {
  var url = cyUrl(); if (!url) return null;
  try {
    var res = await fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('http ' + res.status);
    var rows = cyCycles(cyParseCsv(await res.text())); if (!rows.length) throw new Error('vide');
    try { localStorage.setItem('cy_cache_v1', JSON.stringify({ at: Date.now(), url: url, rows: rows })); } catch (e) {}
    cyState.err = ''; return rows;
  } catch (e) {
    cyState.err = 'offline';
    try { var c = JSON.parse(localStorage.getItem('cy_cache_v1') || 'null'); if (c && c.url === url && c.rows) { cyState.err = 'cache'; cyState.at = c.at; return c.rows; } } catch (e2) {}
    cyState.err = 'fail'; return null;
  }
}
function cyToday() { return typeof dateStr === 'function' ? dateStr(new Date()) : ''; }
function cyFind(rows) { // cycle en cours, précédent, suivant
  var t = cyToday(), cur = null, prev = null, next = null, i;
  for (i = 0; i < rows.length; i++) { if (rows[i].debut <= t && t <= rows[i].fin) cur = rows[i]; else if (rows[i].fin < t) prev = rows[i]; else if (rows[i].debut > t && !next) next = rows[i]; }
  if (cur) { var k = rows.indexOf(cur); next = rows[k + 1] || null; }
  return { cur: cur, prev: prev, next: next };
}
async function cyFetchPlans(c) {
  try {
    await ensureCoachSession();
    var res = await fetch(SB_URL + '/rest/v1/seance_plans?select=id,seance_date,title,theme,status,comportements_attendus,categorie&is_template=eq.false&seance_date=gte.' + c.debut + '&seance_date=lte.' + c.fin + '&order=seance_date.asc&limit=100', { headers: coachAuthHeaders() });
    return res.ok ? await res.json() : [];
  } catch (e) { return []; }
}
function cyEsc(s) { return typeof msEsc === 'function' ? msEsc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
function cySeanceLi(p) {
  var today = cyToday(), done = p.status === 'terminee', draft = p.status === 'brouillon', label = (p.theme && String(p.theme).trim()) || (p.title || 'Séance');
  var comp = String(p.comportements_attendus || '').trim();
  return '<div class="cy-s' + (done ? ' ok' : '') + '"><div class="cy-sh"><b>' + cyEsc(typeof homeTileDate === 'function' ? homeTileDate(p.seance_date) : p.seance_date) + '</b> ' + cyEsc(label) +
    (p.theme && p.title && p.title !== p.theme ? '<small>' + cyEsc(p.title) + '</small>' : '') + (draft ? ' <em>· brouillon</em>' : (!done && p.seance_date >= today ? ' <em>· à venir</em>' : '')) + '</div>' +
    (comp ? '<div class="cy-c"><u>Comportements attendus</u>' + cyEsc(comp).replace(/\n/g, '<br>') + '</div>' : '') + '</div>';
}
function cyHtml(f, plans, compact) {
  var c = f.cur, h = '', done = 0;
  if (!c) {
    var nx = f.next, pv = f.prev;
    return '<div class="cy-card"><div class="cy-top"><span>🔄 Cycle</span></div><div class="cy-nm">Entre deux cycles</div>' +
      (pv ? '<div class="cy-sub">Dernier : ' + cyEsc(pv.name) + ' (jusqu\'au ' + cyFr(pv.fin) + ')</div>' : '') +
      (nx ? '<div class="cy-nx">Prochain : <b>' + cyEsc(nx.name) + '</b> dès le ' + cyFr(nx.debut) + '</div>' : '<div class="cy-sub">Aucun cycle suivant dans le planning.</div>') + '</div>';
  }
  var list = (plans || []);
  list.forEach(function (p) { if (p.status === 'terminee') done++; });
  var k = (cyState.rows || []).indexOf(c) + 1;
  h += '<details class="cy-card cy-fold"' + (cyState.open ? ' open' : '') + ' ontoggle="cyState.open=this.open"><summary><div class="cy-top"><span>🔄 Cycle en cours' + (c.n ? ' · n° ' + cyEsc(c.n) : '') + (c.phase ? ' · ' + cyEsc(c.phase) : '') + '</span><b>' + done + ' / ' + c.nb + ' séances</b></div>' +
    '<div class="cy-nm">' + cyEsc(c.name) + '</div><div class="cy-sub">du ' + cyFr(c.debut) + ' au ' + cyFr(c.fin) + '</div>';
  var pct = Math.min(100, Math.round(done / c.nb * 100));
  h += '<div class="cy-bar"><i style="width:' + pct + '%"></i></div><div class="cy-more">▾ Voir le détail du cycle</div></summary>';
  if (c.adj) h += '<div class="cy-adj"><b>Réellement :</b> ' + cyEsc(c.adj) + '</div>';
  if (f.next) h += '<div class="cy-nx">Ensuite : <b>' + cyEsc(f.next.name) + '</b> (dès le ' + cyFr(f.next.debut) + ')</div>';
  if (!compact) {
    h += '<details class="cy-det" data-cy="prevu"><summary>Contenu prévu</summary><div class="cy-txt">' + (c.contenu ? cyEsc(c.contenu).replace(/\n/g, '<br>') : '<span class="cy-sub">Rien de saisi dans le planning.</span>') + '</div></details>' +
      '<details class="cy-det" data-cy="seances" open><summary>Séances de ce cycle (' + list.length + ')</summary>' + (list.length ? list.map(cySeanceLi).join('') : '<div class="cy-sub" style="padding:6px 0;">Aucune séance datée dans cette période pour l\'instant.</div>') + '</details>';
  }
  if (cyState.err === 'cache') h += '<div class="cy-sub">Planning enregistré sur cet appareil (pas de connexion).</div>';
  return h + '</details>';
}
async function cyRefresh() {
  var box = document.getElementById('dash-cycle-box'), mini = document.getElementById('cy-mini');
  if (!box && !mini) return;
  if (!cyUrl() || !('cycles_push_url' in appSettings)) {
    if (typeof appSettings !== 'undefined' && (!('cycles_csv_url' in appSettings) || !('cycles_push_url' in appSettings))) { try { var r0 = await fetch(SB_URL + '/rest/v1/app_settings?key=in.(cycles_csv_url,cycles_push_url,cycles_push_token)&select=key,value', { headers: SB_HEADERS }); if (r0.ok) (await r0.json()).forEach(function (x) { appSettings[x.key] = x.value; }); } catch (e) {} }
    try { if (localStorage.getItem('cy_push_pending')) cyPushSoon(); } catch (e) {}
    if (!cyUrl()) { if (box) box.innerHTML = '<div class="cy-card"><div class="cy-top"><span>🔄 Cycle en cours</span></div><div class="cy-sub">Planning pas encore relié : Réglages › 🔄 Cycles, colle le lien publié de ton Google Sheet.</div></div>'; if (mini) mini.innerHTML = ''; return; }
  }
  var rows = await cyFetchCycles(); if (!rows) { if (box) box.innerHTML = '<div class="cy-card"><div class="cy-top"><span>🔄 Cycle en cours</span></div><div class="cy-sub" style="color:#e74c3c;">Impossible de lire le planning. Vérifie le lien dans Réglages › 🔄 Cycles.</div></div>'; return; }
  cyState.rows = rows; var f = cyFind(rows), plans = f.cur ? await cyFetchPlans(f.cur) : [];
  cyState.plans = plans;
  if (box) box.innerHTML = cyHtml(f, plans, false);
  if (mini) { var cc = f.cur, d2 = 0; plans.forEach(function (p) { if (p.status === 'terminee') d2++; }); mini.innerHTML = cc ? '<div class="cy-mini">🔄 <b>' + cyEsc(cc.name) + '</b> · ' + d2 + '/' + cc.nb + ' séances' + (f.next ? ' · ensuite : ' + cyEsc(f.next.name) : '') + '</div>' : ''; }
}
// ----- Réglages -----
function cySettingsFill() { var el = document.getElementById('cy-url'); if (el) el.value = (typeof appSettings !== 'undefined' && appSettings.cycles_csv_url) || ''; var a = document.getElementById('cyp-url'), b = document.getElementById('cyp-tok'); if (a) a.value = (typeof appSettings !== 'undefined' && appSettings.cycles_push_url) || ''; if (b) b.value = (typeof appSettings !== 'undefined' && appSettings.cycles_push_token) || ''; }
async function cySettingsSave() {
  var el = document.getElementById('cy-url'), msg = document.getElementById('cy-msg'); if (!el || !msg) return;
  var v = el.value.trim();
  if (v && !/^https:\/\/docs\.google\.com\//.test(v)) { msg.style.color = '#e74c3c'; msg.textContent = 'Le lien doit commencer par https://docs.google.com/ (lien « Publier sur le web », format CSV).'; return; }
  msg.style.color = 'var(--gris-texte)'; msg.textContent = 'Enregistrement…';
  try {
    await ensureCoachSession();
    var res = await fetch(SB_URL + '/rest/v1/app_settings?on_conflict=key', { method: 'POST', headers: Object.assign({}, coachAuthHeaders(), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }), body: JSON.stringify([{ key: 'cycles_csv_url', value: v, updated_at: new Date().toISOString() }]) });
    if (!res.ok) throw new Error('x');
    appSettings.cycles_csv_url = v;
    var rows = v ? await cyFetchCycles() : null;
    if (v && !rows) { msg.style.color = '#e74c3c'; msg.textContent = 'Lien enregistré, mais je n\'arrive pas à lire le planning : vérifie que c\'est bien l\'onglet « Cycles » publié en CSV.'; }
    else { msg.style.color = 'var(--vert)'; msg.textContent = v ? '✓ Enregistré : ' + rows.length + ' cycle(s) lus.' : '✓ Lien retiré.'; }
    cyRefresh();
  } catch (e) { msg.style.color = '#e74c3c'; msg.textContent = 'Erreur — réessaie.'; }
}

// ----- Envoi des séances vers le Google Sheet (onglet « Séances réalisées », via le script Apps Script de Stephen) -----
// Séances envoyées : terminées + à venir (date d'aujourd'hui ou plus tard, hors archivées et hors modèles). Les brouillons passés ne partent pas.
var cyPushTimer = 0;
function cyPushCfg() { var u = (typeof appSettings !== 'undefined' && appSettings.cycles_push_url) ? String(appSettings.cycles_push_url).trim() : '', t = (typeof appSettings !== 'undefined' && appSettings.cycles_push_token) ? String(appSettings.cycles_push_token) : ''; return /^https:\/\/script\.google\.com\//.test(u) && t ? { url: u, token: t } : null; }
function cyPushSoon() { if (!cyPushCfg()) return; clearTimeout(cyPushTimer); cyPushTimer = setTimeout(function () { cyPushNow(); }, 4000); }
async function cyPushNow() {
  var cfg = cyPushCfg(), msg = document.getElementById('cyp-msg'); if (!cfg) return false;
  try {
    await ensureCoachSession();
    var res = await fetch(SB_URL + '/rest/v1/seance_plans?select=id,seance_date,title,theme,status,comportements_attendus&is_template=eq.false&seance_date=not.is.null&seance_date=gte.2026-08-01&order=seance_date.asc&limit=500', { headers: coachAuthHeaders() });
    if (!res.ok) throw new Error('lecture');
    var today = cyToday(), list = (await res.json()).filter(function (p) { return p.status === 'terminee' || (p.status !== 'archivee' && p.seance_date >= today); }).map(function (p) {
      return { date: p.seance_date, title: p.title || '', theme: p.theme || '', statut: p.status === 'terminee' ? 'Terminée' : 'À venir', comp: p.comportements_attendus || '' };
    });
    await fetch(cfg.url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: cfg.token, today: today, seances: list }) });
    try { localStorage.removeItem('cy_push_pending'); localStorage.setItem('cy_push_last', String(Date.now())); } catch (e) {}
    if (msg) { msg.style.color = 'var(--vert)'; msg.textContent = '✓ ' + list.length + ' séance(s) envoyée(s). Regarde l\'onglet « Séances réalisées » de ton Sheet.'; }
    return true;
  } catch (e) {
    try { localStorage.setItem('cy_push_pending', '1'); } catch (e2) {}
    if (msg) { msg.style.color = '#e74c3c'; msg.textContent = 'Envoi impossible pour l\'instant : il sera retenté au retour du réseau.'; }
    return false;
  }
}
window.addEventListener('online', function () { try { if (localStorage.getItem('cy_push_pending')) cyPushSoon(); } catch (e) {} });
async function cyPushSettingsSave() {
  var u = document.getElementById('cyp-url'), t = document.getElementById('cyp-tok'), msg = document.getElementById('cyp-msg'); if (!u || !t || !msg) return;
  var url = u.value.trim(), tok = t.value;
  if (url && !/^https:\/\/script\.google\.com\//.test(url)) { msg.style.color = '#e74c3c'; msg.textContent = 'Le lien doit commencer par https://script.google.com/ (lien de l\'application web du script).'; return; }
  if (url && !tok) { msg.style.color = '#e74c3c'; msg.textContent = 'Ajoute aussi le mot de passe choisi dans le script.'; return; }
  msg.style.color = 'var(--gris-texte)'; msg.textContent = 'Enregistrement…';
  try {
    await ensureCoachSession();
    var res = await fetch(SB_URL + '/rest/v1/app_settings?on_conflict=key', { method: 'POST', headers: Object.assign({}, coachAuthHeaders(), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }), body: JSON.stringify([{ key: 'cycles_push_url', value: url, updated_at: new Date().toISOString() }, { key: 'cycles_push_token', value: tok, updated_at: new Date().toISOString() }]) });
    if (!res.ok) throw new Error('x');
    appSettings.cycles_push_url = url; appSettings.cycles_push_token = tok;
    if (url) { msg.textContent = 'Envoi des séances…'; await cyPushNow(); } else { msg.style.color = 'var(--vert)'; msg.textContent = '✓ Envoi désactivé.'; }
  } catch (e) { msg.style.color = '#e74c3c'; msg.textContent = 'Erreur — réessaie.'; }
}
