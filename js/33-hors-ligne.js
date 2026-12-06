// Prépa U15 HBCCS — js/33-hors-ligne.js — dernière modification : version z114 (06/12/2026)
// ===================== MODE TERRAIN (hors ligne) =====================
// Copie de tes séances dans la mémoire de l'appareil (IndexedDB) : sans réseau, la liste s'affiche depuis cette copie.
// La copie est remplacée à chaque mise à jour (elle ne grossit pas). Tout reste enregistré dans Supabase ; la copie n'est qu'un double.
// Les modifications faites hors ligne sont gardées (crUnsaved_…, déjà en place) puis envoyées au retour du réseau.
let hlDbP = null, hlTimer = 0, hlLastPut = 0;
function hlDb() {
  if (hlDbP) return hlDbP;
  hlDbP = new Promise((res, rej) => {
    try { const r = indexedDB.open('prepa_hl', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('bloqué')); }
    catch (e) { rej(e); }
  });
  hlDbP.catch(() => { hlDbP = null; });
  return hlDbP;
}
function hlTx(mode, fn) { return hlDb().then(db => new Promise((res, rej) => { const t = db.transaction('kv', mode), st = t.objectStore('kv'), r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); })); }
function hlGet(k) { return hlTx('readonly', st => st.get(k)); }
function hlPut(k, v) { return hlTx('readwrite', st => st.put(v, k)); }
function hlDel(k) { return hlTx('readwrite', st => st.delete(k)); }
function hlKey() { return 'plans:' + ((typeof coachSession !== 'undefined' && coachSession && coachSession.login) || '?'); }
// fetch avec délai maximum : en réseau très faible, on bascule sur la copie au lieu d'attendre sans fin
function hlFetch(url, opts, ms) {
  if (typeof AbortController === 'undefined') return fetch(url, opts);
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), ms || 8000);
  return fetch(url, Object.assign({}, opts, { signal: ac.signal })).then(r => { clearTimeout(to); return r; }, e => { clearTimeout(to); throw e; });
}
// À appeler après chaque changement des séances (anti-rebond : une écriture toutes les 2 s au plus)
function hlPlansSoon() {
  if (!crLoaded || typeof crPlans === 'undefined' || !crPlans.length || !coachSession) return;
  clearTimeout(hlTimer); hlTimer = setTimeout(hlPlansNow, 2000);
}
async function hlPlansNow() {
  if (!crLoaded || !coachSession || !crPlans.length) return;
  try {
    const plans = JSON.parse(JSON.stringify(crPlans));
    await hlPut(hlKey(), { at: Date.now(), bytes: JSON.stringify(plans).length, plans });
    hlLastPut = Date.now();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // demande au navigateur de ne pas vider la copie
    hlRenderUi();
  } catch (e) { /* stockage plein ou indisponible : on continue sans copie */ }
}
async function hlLoadPlans() { try { const c = await hlGet(hlKey()); return c && Array.isArray(c.plans) ? c : null; } catch (e) { return null; } }
// Envoie au retour du réseau les séances modifiées hors ligne et jamais envoyées (p._unsent) et non ouvertes
async function hlFlushUnsent() {
  if (!navigator.onLine || !coachSession || typeof crPlans === 'undefined') return;
  const list = crPlans.filter(p => p._unsent && p !== crCur);
  for (const p of list) {
    try {
      let b = null; try { b = JSON.parse(localStorage.getItem('crUnsaved_' + p.id) || 'null'); } catch (e) {}
      const known = p.updated_at, body = Object.assign({}, crBody(b && b.body ? Object.assign({}, p, b.body) : p), { updated_at: new Date().toISOString() });
      await ensureCoachSession();
      const url = SB_URL + '/rest/v1/seance_plans?id=eq.' + p.id + (known ? '&updated_at=lte.' + encodeURIComponent(known) : '') + '&select=id,updated_at';
      const res = await fetch(url, { method: 'PATCH', headers: Object.assign({}, coachAuthHeaders(), { 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify(body) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const rows = await res.json();
      if (!rows.length) { if (b && b.body) Object.assign(p, b.body); await crConflict(p); continue; } // modifiée ailleurs : ta version est gardée en copie
      if (b && b.body) Object.assign(p, b.body);
      p.updated_at = rows[0].updated_at || body.updated_at; delete p._unsent; crBackupDrop(p.id);
    } catch (e) { break; }
  }
  hlPlansSoon();
}
window.addEventListener('online', () => { setTimeout(hlFlushUnsent, 1500); });
// ----- Réglages › Mode terrain -----
function hlSize(b) { return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' ko' : (b / 1048576).toFixed(1).replace('.', ',') + ' Mo'; }
async function hlRenderUi() {
  const el = document.getElementById('hl-ui'); if (!el) return;
  const c = await hlLoadPlans(); let shell = false; try { shell = !!(window.caches && await caches.match('./index.html', { ignoreSearch: true })); } catch (e) {}
  const live = (typeof crLoaded !== 'undefined' && crLoaded && crPlans.length) ? crPlans.length : 0;
  const unsent = (typeof crPlans !== 'undefined' ? crPlans.filter(p => p._unsent).length : 0);
  const t = c ? crStampLabel(c.at) : '';
  el.innerHTML = (c ? `<div style="font-weight:700;color:${shell ? '#2ecc71' : '#f5c400'};">${shell ? '✅ Prêt pour le terrain' : '⚠ Copie des séances OK, mais l’appli n’est pas encore gardée hors ligne : ouvre-la une fois avec du réseau'}</div>`
      + `<div style="font-size:12px;margin:6px 0;">📦 Copie hors ligne : <b>${c.plans.length} séance${c.plans.length > 1 ? 's' : ''}</b> · ${hlSize(c.bytes || 0)} · mise à jour le ${t}</div>`
    : `<div style="font-weight:700;color:#f5c400;">Pas encore de copie</div><div style="font-size:12px;margin:6px 0;">${live ? 'Elle se crée automatiquement dans quelques secondes.' : 'Ouvre « Créer une séance » avec du réseau : la copie se crée toute seule.'}</div>`)
    + (unsent ? `<div style="font-size:12px;color:#f5c400;">✏️ ${unsent} séance${unsent > 1 ? 's' : ''} modifiée${unsent > 1 ? 's' : ''} hors ligne, en attente d’envoi (partira au retour du réseau).</div>` : '')
    + `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;"><button type="button" class="btn-secondary" onclick="hlRefresh()">🔄 Mettre à jour la copie maintenant</button><button type="button" class="btn-secondary" onclick="hlClear()">🗑 Vider la copie</button></div><div id="hl-msg" style="font-size:11px;min-height:14px;margin-top:6px;"></div>`;
}
async function hlRefresh() {
  const m = document.getElementById('hl-msg'); if (!navigator.onLine) { if (m) m.textContent = 'Pas de réseau pour le moment.'; return; }
  if (typeof crDirty !== 'undefined' && crDirty) { if (m) m.textContent = 'Une séance est en cours de modification : réessaie dans un instant.'; return; }
  if (m) m.textContent = 'Mise à jour…'; try { await crPullPlans(); if (!crLoaded) await crLoadPlans(); await hlPlansNow(); if (m) m.textContent = '✓ Copie à jour.'; } catch (e) { if (m) m.textContent = 'Impossible pour l’instant.'; }
}
async function hlClear() {
  if (!confirm('Vider la copie hors ligne de cet appareil ?\n\nTes séances restent enregistrées en ligne. La copie se recrée à la prochaine ouverture avec du réseau.')) return;
  try { await hlDel(hlKey()); } catch (e) {} hlRenderUi();
}
