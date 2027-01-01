// Prépa U15 HBCCS — js/40-chrono-seance.js — dernière modification : version z148 (01/01/2027)
// ===== Chrono de séance en mode terrain (z148) : temps écoulé / restant, compte à rebours de l'étape, écart avec le prévu =====
// État gardé dans l'appareil (localStorage « seChr_<id séance> ») ; tous les temps sont calculés avec l'heure (Date.now), jamais avec un compteur : ils restent justes si l'écran se verrouille.
// st = { run: bool, since: ms de la dernière reprise (0 si en pause), spent: { n° d'étape: ms }, idx: étape suivie, al: { n°: {a,b} } alertes déjà jouées }
let seSt = null, seTimer = 0, seConfirm = 0;
function seKey(S) { return 'seChr_' + (S && S.p && S.p.id); }
function seLoad(S) {
  seSt = null; let raw = null; try { raw = localStorage.getItem(seKey(S)); } catch (e) { }
  if (raw) { try { seSt = JSON.parse(raw); } catch (e) { seSt = null; } }
  if (seSt && seSt.run) seEnsureTimer();
}
function seSave(S) { try { if (seSt) localStorage.setItem(seKey(S || crLect), JSON.stringify(seSt)); } catch (e) { } }
function seClear(S) { try { localStorage.removeItem(seKey(S || crLect)); } catch (e) { } seSt = null; if (seTimer) { clearInterval(seTimer); seTimer = 0; } }
function seEnsureTimer() { if (!seTimer) seTimer = setInterval(seTick, 250); }
// temps passé sur une étape (ms), segment en cours compris quand c'est l'étape suivie
function seSpent(i) { if (!seSt) return 0; let t = seSt.spent[i] || 0; if (seSt.run && seSt.idx === i && seSt.since) t += Date.now() - seSt.since; return t; }
function seTotalSpent() { if (!seSt) return 0; let t = 0; Object.keys(seSt.spent).forEach(k => { t += seSt.spent[k]; }); if (seSt.run && seSt.since) t += Date.now() - seSt.since; return t; }
function sePlanned(S, i) { const it = S.items[i]; return it ? (parseInt(it.x.minutes, 10) || 0) * 60000 : 0; }
function sePlannedTotal(S) { let t = 0; S.items.forEach((_, i) => { t += sePlanned(S, i); }); return t; }
// fait suivre l'étape affichée (appelé à chaque affichage de la Lecture)
function seSync(S) {
  if (!seSt || !S) return;
  if (seSt.run && seSt.idx !== S.k) {
    const now = Date.now(); seSt.spent[seSt.idx] = (seSt.spent[seSt.idx] || 0) + (now - seSt.since); seSt.since = now; seSt.idx = S.k; seSave(S);
  } else if (!seSt.run) seSt.idx = S.k;
}
function seStart() {
  const S = crLect; if (!S) return; crLectAudioInit();
  seSt = { run: true, since: Date.now(), spent: {}, idx: S.k, al: {} }; seSave(S); seEnsureTimer(); crLectBeep(440, 90); crLectRender();
}
function sePause() {
  const S = crLect; if (!S || !seSt) return; const now = Date.now();
  if (seSt.run) { seSt.spent[seSt.idx] = (seSt.spent[seSt.idx] || 0) + (now - seSt.since); seSt.run = false; seSt.since = 0; if (seTimer) { clearInterval(seTimer); seTimer = 0; } }
  else { crLectAudioInit(); seSt.run = true; seSt.since = now; seSt.idx = S.k; seEnsureTimer(); }
  seSave(S); crLectRender();
}
function seStop() {
  const S = crLect; if (!S || !seSt) return;
  if (!seConfirm || Date.now() - seConfirm > 3000) { seConfirm = Date.now(); const b = document.getElementById('se-stop'); if (b) b.textContent = 'Arrêter ?'; setTimeout(() => { const b2 = document.getElementById('se-stop'); if (b2 && seConfirm && Date.now() - seConfirm >= 2900) { b2.textContent = '■'; seConfirm = 0; } }, 3100); return; }
  seConfirm = 0; seClear(S); crLectRender();
}
function seNext() { const S = crLect; if (S && S.k < S.items.length - 1) crLectGo(1); }
// fermeture de la Lecture : le chrono se met en pause (il ne tourne pas « dans le vide »), l'état est gardé
function seOnClose() { if (seSt && seSt.run) { seSt.spent[seSt.idx] = (seSt.spent[seSt.idx] || 0) + (Date.now() - seSt.since); seSt.run = false; seSt.since = 0; seSave(); } if (seTimer) { clearInterval(seTimer); seTimer = 0; } }
function seFinish() { if (crLect) seClear(crLect); }
function seFmt(ms) { const neg = ms < 0; let s = Math.round(Math.abs(ms) / 1000); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); s = s % 60; const r = h ? h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') : m + ':' + String(s).padStart(2, '0'); return (neg ? '−' : '') + r; }
function seGap(S) {
  // avance / retard : temps prévu des étapes déjà passées moins le temps réellement passé dessus, moins le dépassement de l'étape en cours
  let planBefore = 0, spentBefore = 0; for (let i = 0; i < seSt.idx; i++) { planBefore += sePlanned(S, i); spentBefore += seSpent(i); }
  const cur = seSpent(seSt.idx), pc = sePlanned(S, seSt.idx), over = pc ? Math.max(0, cur - pc) : 0;
  return planBefore - spentBefore - over;
}
function seGapText(g) { const m = Math.round(Math.abs(g) / 60000); if (Math.abs(g) < 30000 || !m) return 'dans les temps'; return g < 0 ? '+' + m + ' min de retard' : m + ' min d’avance'; }
// valeurs affichées (utilisées à l'affichage et à chaque tick)
function seVals(S) {
  const i = seSt.idx, cur = seSpent(i), pc = sePlanned(S, i), tot = sePlannedTotal(S), sess = seTotalSpent(), left = pc - cur;
  return { sess: seFmt(sess), rem: tot ? ' · reste ' + seFmt(Math.max(0, tot - sess)) : '', stp: pc ? (left >= 0 ? seFmt(left) : '+' + seFmt(-left)) : seFmt(cur), cls: pc && left < 0 ? 'over' : (pc && left <= 60000 ? 'soon' : ''), gap: ' ' + seGapText(seGap(S)), pct: pc ? Math.min(100, cur / pc * 100) : 0, pc: pc, left: left, i: i };
}
function seBarHtml() {
  const S = crLect; if (!S) return ''; const n = S.items.length; if (!n) return '';
  const mute = typeof crLectMute === 'function' && crLectMute();
  if (!seSt) { const tot = sePlannedTotal(S); return `<div class="se-bar"><button type="button" class="se-go" onclick="seStart()">▶ Lancer la séance</button><span class="se-info">${tot ? 'Prévu : ' + seFmt(tot) : 'Aucune durée prévue'}</span></div>`; }
  const v = seVals(S);
  return `<div class="se-bar on${seSt.run ? '' : ' pause'}" id="se-bar">
    <button type="button" class="se-b" onclick="sePause()" aria-label="${seSt.run ? 'Pause' : 'Reprendre'}">${seSt.run ? '⏸' : '▶'}</button>
    <div class="se-c"><small>Séance</small><b id="se-sess">${v.sess}</b><span id="se-rem">${v.rem}</span></div>
    <div class="se-c se-step"><small>Étape</small><b id="se-stp" class="${v.cls}">${v.stp}</b><span id="se-gap">${v.gap}</span></div>
    <button type="button" class="se-b se-nx" onclick="seNext()" ${S.k >= n - 1 ? 'disabled' : ''}>Suivant ▶</button>
    <button type="button" class="se-b" onclick="crLectMuteToggle();crLectRender()" aria-label="Son">${mute ? '🔕' : '🔔'}</button>
    <button type="button" class="se-b" id="se-stop" onclick="seStop()" aria-label="Arrêter le chrono">■</button>
    <div class="se-prog"><i id="se-pbar" style="width:${v.pct}%"></i></div></div>`;
}
function seTick() {
  const S = crLect; if (!S || !seSt) return; if (!seSt.run) return;
  seSync(S); const v = seVals(S), el = id => document.getElementById(id);
  if (el('se-sess')) el('se-sess').textContent = v.sess;
  if (el('se-rem')) el('se-rem').textContent = v.rem;
  if (el('se-stp')) { el('se-stp').textContent = v.stp; el('se-stp').className = v.cls; }
  if (el('se-gap')) el('se-gap').textContent = v.gap;
  if (el('se-pbar')) el('se-pbar').style.width = v.pct + '%';
  // bips : 10 s avant la fin, puis à la fin du temps prévu (une seule fois par étape)
  if (v.pc) { const a = seSt.al[v.i] || (seSt.al[v.i] = {});
    if (v.left <= 10000 && v.left > 0 && !a.a) { a.a = 1; crLectBeep(660, 110); seSave(S); }
    if (v.left <= 0 && !a.b) { a.b = 1; crLectBeep(880, 600); crLectBuzz([300]); seSave(S); } }
}
