// Prépa U15 HBCCS — js/31-animer-replay.js — dernière modification : version z103 (30/11/2026)
// Mode « Animer » d'un Replay : la séance vidéo collective (≈ 20 min), projetée sur un écran.
// Pas à pas : clip (lecteur) → question (résultats des joueurs en barres, réponses libres SANS noms) → clip suivant…
// - Anonyme en permanence (aucun nom, aucune liste de joueurs manquants).
// - La bonne réponse n'apparaît que si le coach appuie sur « ✔ Montrer la bonne réponse ».
// - Chrono de séance (durée = extras.minutes du Replay, 20 min par défaut) à démarrer / mettre en pause.
// - Le mémo du coach (table devoir_memos) est CACHÉ par défaut : bouton discret « 📝 Mémo », qui se recache à chaque étape.
// Dépend de js/29-devoirs-video.js (dvAdm, dvAdmById, dvVideoUrl, dvEsc, dvCoachHeaders, DV_COLORS, DV_SHAPES).
// Code classique (pas de ?. ni ??), fonctions préfixées dvx…

var dvx = null;

function dvxFmt(ms) { var neg = ms < 0, s = Math.floor(Math.abs(ms) / 1000); return (neg ? '+' : '') + Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
function dvxElapsed() { return dvx.acc + (dvx.run ? Date.now() - dvx.ts : 0); }

async function dvxOpen(id) {
  var d = dvAdmById(id); if (!d || !(d.clips || []).length) return;
  var steps = [];
  d.clips.forEach(function (c, ci) { steps.push({ k: 'clip', ci: ci }); (c.questions || []).forEach(function (q, qi) { steps.push({ k: 'q', ci: ci, qi: qi }); }); });
  steps.push({ k: 'end' });
  var X = (d.extras && typeof d.extras === 'object') ? d.extras : {};
  dvx = { d: d, steps: steps, i: 0, total: (X.minutes > 0 ? X.minutes : 20) * 60 * 1000, run: false, acc: 0, ts: 0, memo: false, reveal: false, ver: 0, mainKey: '', timer: null };
  var el = document.getElementById('dvx'); if (!el) { el = document.createElement('div'); el.id = 'dvx'; el.className = 'dvx'; document.body.appendChild(el); }
  el.innerHTML = '<div id="dvx-top" class="dvx-top"></div><div class="dvx-main" id="dvx-main"></div><div id="dvx-memo"></div><div class="dvx-bot" id="dvx-bot"></div>';
  el.style.display = 'block'; document.body.style.overflow = 'hidden'; document.body.classList.add('dvx-on');
  document.addEventListener('keydown', dvxKey);
  dvx.timer = setInterval(dvxTick, 1000);
  dvxRender();
  dvxReload(true);
}
function dvxClose() {
  if (dvx && dvx.timer) clearInterval(dvx.timer);
  document.removeEventListener('keydown', dvxKey);
  var el = document.getElementById('dvx'); if (el) { el.style.display = 'none'; el.innerHTML = ''; }
  document.body.style.overflow = ''; document.body.classList.remove('dvx-on'); dvx = null; dvAdminRender();
}
function dvxKey(e) {
  if (!dvx) return; var t = (e.target && e.target.tagName) || '';
  if (/INPUT|TEXTAREA|SELECT/.test(t)) return;
  if (e.key === 'ArrowRight') dvxNext(); else if (e.key === 'ArrowLeft') dvxPrev(); else if (e.key === 'Escape') dvxClose();
}
async function dvxReload(silent) {
  if (!dvx) return;
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/devoir_reponses?select=*&devoir_id=eq.' + dvx.d.id + '&limit=5000', { headers: dvCoachHeaders() });
    if (!r.ok) throw new Error('x');
    var rows = await r.json();
    dvAdm.ans = dvAdm.ans.filter(function (a) { return a.devoir_id !== dvx.d.id; }).concat(rows);
    if (dvx) { dvx.ver++; dvxRender(); }
  } catch (e) { if (!silent && dvx) alert('Impossible d\'actualiser les réponses.'); }
}
function dvxGo(i) { if (!dvx) return; dvx.i = Math.max(0, Math.min(dvx.steps.length - 1, i)); dvx.memo = false; dvx.reveal = false; dvxRender(); }
function dvxNext() { if (dvx) dvxGo(dvx.i + 1); }
function dvxPrev() { if (dvx) dvxGo(dvx.i - 1); }
function dvxMemo() { if (!dvx) return; dvx.memo = !dvx.memo; dvxRender(); }
function dvxReveal() { if (!dvx) return; dvx.reveal = !dvx.reveal; dvxRender(); }
function dvxChrono() {
  if (!dvx) return;
  if (dvx.run) { dvx.acc += Date.now() - dvx.ts; dvx.run = false; } else { dvx.ts = Date.now(); dvx.run = true; }
  dvxRender();
}
function dvxTick() {
  if (!dvx) return; var el = document.getElementById('dvx-chrono'); if (!el) return;
  var left = dvx.total - dvxElapsed();
  el.textContent = dvxFmt(left); el.className = 'dvx-chrono' + (left < 0 ? ' over' : (left < 120000 ? ' low' : ''));
}
function dvxMemoText(ci) {
  var c = dvx.d.clips[ci], i;
  for (i = 0; i < dvAdm.memos.length; i++) if (dvAdm.memos[i].devoir_id === dvx.d.id && dvAdm.memos[i].clip_id === c.id) return String(dvAdm.memos[i].memo || '');
  return '';
}
function dvxQHtml(c, q) {
  var A = dvAdm.ans.filter(function (a) { return a.devoir_id === dvx.d.id && a.question_id === q.id; }), n = dvAdm.players.length;
  var h = '<div class="dvx-qt">' + dvEsc(q.text) + '</div><div class="dvx-sub">' + A.length + (n ? ' sur ' + n : '') + ' réponse' + (A.length > 1 ? 's' : '') + ' · anonyme</div>';
  if (q.type === 'free') {
    h += A.length ? '<div class="dvx-free">' + A.map(function (a) { return '<div>💬 ' + dvEsc(a.answer && a.answer.l) + '</div>'; }).join('') + '</div>' : '<div class="dvx-sub">Pas encore de réponse.</div>';
  } else {
    (q.choices || []).forEach(function (ch, i) {
      var pick = A.filter(function (a) { var v = a.answer && a.answer.v; return a.answer && a.answer.t === 'multi' ? (v || []).indexOf(i) >= 0 : v === i; }).length;
      var pc = A.length ? Math.round(100 * pick / A.length) : 0, good = q.correct && q.correct.indexOf(i) >= 0;
      h += '<div class="dvx-b' + (dvx.reveal && good ? ' good' : '') + '"><div class="dvx-bf" style="width:' + pc + '%;background:' + DV_COLORS[i % 4] + '"></div><div class="dvx-bt"><span>' + DV_SHAPES[i % 4] + ' ' + dvEsc(ch) + (dvx.reveal && good ? ' ✔' : '') + '</span><span>' + pick + ' · ' + pc + ' %</span></div></div>';
    });
    if (q.correct && q.correct.length) h += '<button type="button" class="dvx-btn" onclick="dvxReveal()">' + (dvx.reveal ? '🙈 Cacher la bonne réponse' : '✔ Montrer la bonne réponse') + '</button>';
  }
  return h;
}
function dvxRender() {
  var el = document.getElementById('dvx'); if (!el || !dvx) return;
  var d = dvx.d, st = dvx.steps[dvx.i], cur = (st.k === 'end') ? d.clips.length : st.ci, h = '';
  // barre du haut : progression par clip + chrono
  document.getElementById('dvx-top').innerHTML = '<div class="dvx-prog">' + d.clips.map(function (c, ci) { return '<span class="' + (ci < cur ? 'd' : (ci === cur ? 'c' : '')) + '"></span>'; }).join('') + '</div>' +
    '<div class="dvx-row"><b class="dvx-title">' + dvEsc(d.title) + '</b><span class="dvx-grow"></span><button type="button" class="dvx-btn sm" onclick="dvxChrono()">' + (dvx.run ? '⏸' : '▶ Chrono') + '</button><span id="dvx-chrono" class="dvx-chrono">' + dvxFmt(dvx.total - dvxElapsed()) + '</span><button type="button" class="dvx-btn sm" onclick="dvxClose()" title="Fermer">✕</button></div>';
  // bandeau collectif (z103) : combien de joueurs ont tout fini + objectif du groupe — jamais de noms
  var nbP = dvAdm.players.length, fin = dvFinis(d), g = (d.extras && d.extras.goal) ? d.extras.goal : null, co = '';
  if (nbP) co += '<div class="dvx-co"><span>👥 ' + fin + '/' + nbP + ' ont tout fini</span><div class="dvx-g"><i style="width:' + Math.min(100, Math.round(100 * fin / nbP)) + '%"></i></div></div>';
  if (g && g.n) { var ok = fin >= g.n; co += '<div class="dvx-co' + (ok ? ' ok' : '') + '"><span>' + (ok ? '✅' : '🎯') + ' Objectif ' + g.n + (g.text ? ' → ' + dvEsc(g.text) : '') + '</span><div class="dvx-g"><i style="width:' + Math.min(100, Math.round(100 * fin / g.n)) + '%"></i></div></div>'; }
  document.getElementById('dvx-top').innerHTML += (co ? '<div class="dvx-cos">' + co + '</div>' : '');
  // zone centrale : un clip n'est redessiné que si l'étape change (afficher le mémo ne doit pas relancer la vidéo)
  var key = dvx.i + '|' + (st.k === 'clip' ? '' : dvx.reveal + '|' + dvx.ver);
  if (key !== dvx.mainKey) {
    dvx.mainKey = key;
    if (st.k === 'clip') {
      var c = d.clips[st.ci], v = dvVideoUrl(c.url);
      h += '<div class="dvx-ct">🎬 Clip ' + (st.ci + 1) + '/' + d.clips.length + ' · ' + dvEsc(c.title || '') + (c.positive ? ' ⭐' : '') + (c.player ? ' · 🎯 ' + dvEsc(c.player) : '') + '</div>' +
        (v.url ? '<video class="dvx-v" src="' + dvEsc(v.url) + '" controls playsinline preload="metadata"></video>' : '<div class="dvx-sub">' + dvEsc(v.error || 'Lien de la vidéo invalide.') + (v.nokey ? ' Ajoute la clé dans Réglages › Replay Déclic.' : '') + '</div>') +
        (c.discuss ? '<div class="dvx-sub">⏱ prévu : ' + c.discuss + ' min</div>' : '');
    } else if (st.k === 'q') {
      var c2 = d.clips[st.ci];
      h += '<div class="dvx-ct">🎬 Clip ' + (st.ci + 1) + '/' + d.clips.length + ' · ' + dvEsc(c2.title || '') + '</div>' + dvxQHtml(c2, c2.questions[st.qi]);
    } else {
      h += '<div class="dvx-qt" style="text-align:center;margin-top:8vh">👏 Séance terminée</div><div class="dvx-sub" style="text-align:center">Temps utilisé : ' + dvxFmt(dvxElapsed()) + ' sur ' + dvxFmt(dvx.total) + '</div>' +
        '<div style="text-align:center;margin-top:18px"><button type="button" class="dvx-btn" onclick="dvxClose()">Fermer</button></div>';
    }
    document.getElementById('dvx-main').innerHTML = h;
  }
  // mémo : caché par défaut, jamais affiché tout seul
  var memo = '';
  if (dvx.memo && st.k !== 'end') { var m = dvxMemoText(st.ci); memo = '<div class="dvx-memo"><b>📝 Mon mémo</b><br>' + (m ? dvEsc(m).replace(/\n/g, '<br>') : '<i>Pas de mémo pour ce clip.</i>') + '</div>'; }
  document.getElementById('dvx-memo').innerHTML = memo;
  document.getElementById('dvx-bot').innerHTML = '<button type="button" class="dvx-btn dim" onclick="dvxMemo()">' + (dvx.memo ? '🙈 Cacher' : '📝 Mémo') + '</button><button type="button" class="dvx-btn dim" onclick="dvxReload()" title="Actualiser les réponses">↻</button><span class="dvx-grow"></span>' +
    '<button type="button" class="dvx-btn" onclick="dvxPrev()"' + (dvx.i === 0 ? ' disabled' : '') + '>← Précédent</button><button type="button" class="dvx-btn main" onclick="dvxNext()"' + (st.k === 'end' ? ' disabled' : '') + '>' + (dvx.i === dvx.steps.length - 2 ? 'Terminer →' : 'Suivant →') + '</button>';
  dvxTick();
}
