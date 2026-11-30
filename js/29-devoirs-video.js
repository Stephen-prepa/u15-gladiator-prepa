// Prépa U15 HBCCS — js/29-devoirs-video.js — dernière modification : version z103 (30/11/2026)
// ===================== REPLAY DÉCLIC (ex « Devoirs vidéo ») =====================
// Le coach prépare un « Replay » : 1 à 5 clips (liens Drive / Dropbox / lien direct) avec, pour chaque clip, 0 à 3 questions
// (choix unique, choix multiples, réponse libre). Tous les joueurs U15 (équipes 1 et 2) le voient dans leur espace, regardent
// le clip dans un lecteur simple et répondent comme dans un quiz en ligne.
// z97 : « Pause & devine » (le clip s'arrête avant l'action), « ⭐ belle action », points / niveaux / série de semaines / badges
// (calculés sur l'appareil du joueur, jamais de classement), objectif collectif, vote « Action de la semaine », messages variés.
// Tables Supabase : devoirs (lecture publique si visible ; extras = {goal:{n,text}, until:'AAAA-MM-JJ', vote:bool}),
// devoir_reponses et devoir_votes (JAMAIS lisibles par les joueurs : coachs seulement).
// Fonctions serveur (code + jeton vérifiés) : joueur_devoir_repondre / _reponses / _collectif / _vote / _votes.
// Clé Google (lecture Drive) : app_settings.drive_key. Code classique (pas de ?. ni ??), fonctions préfixées dv…

var DV_NAME = 'Replay Déclic';
var DV_COLORS = ['#E21B3C', '#1368CE', '#D89E00', '#26890C'], DV_SHAPES = ['▲', '◆', '●', '■'];
var DV_TYPES = { single: 'Choix unique', multi: 'Choix multiples', free: 'Réponse libre' };
var DV_MAXCLIPS = 5, DV_MAXQ = 3;
var DV_OK = ['✔ Bien vu !', '🎯 En plein dans le mille !', '🔥 Œil de lynx !', '👏 Tu lis le jeu comme un pro !', '⚡ Exactement !'];
var DV_KO = ['Presque ! 😅 La bonne réponse :', 'Pas tout à fait… regarde :', 'Raté de peu ! La bonne réponse :'];
var DV_NEUTRAL = ['Réponse enregistrée 👍', 'Noté ! Ça m\'aide à préparer la séance 🙌', 'Merci, bien joué 📝'];
var DV_FREE = ['Belle idée, noté 💡', 'Intéressant ! Je lirai ça 👀', 'Merci pour ton avis 🙌'];
var DV_LEVELS = [[0, 'Remplaçant', '🪑'], [60, 'Titulaire', '👕'], [150, 'Capitaine', '🎖️'], [300, 'Légende', '🏆']];
function dvPick1(a) { return a[Math.floor(Math.random() * a.length)]; }
function dvEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function dvUid() { return 'q' + Math.random().toString(36).slice(2, 9); }
function dvKey() { try { return String((typeof appSettings !== 'undefined' && appSettings.drive_key) || '').replace(/\s+/g, ''); } catch (e) { return ''; } }
function dvExtras(d) { var e = d && d.extras; return (e && typeof e === 'object') ? e : {}; }

// Lien → adresse lisible par le lecteur. { url } ou { error }
function dvVideoUrl(raw) {
  raw = String(raw || '').replace(/^\s+|\s+$/g, ''); if (!raw) return { error: 'Pas de lien.' };
  var u; try { u = new URL(raw); } catch (e) { return { error: 'Lien invalide.' }; }
  if (!/^https?:$/.test(u.protocol)) return { error: 'Lien invalide.' };
  if (/(^|\.)drive\.google\.com$|(^|\.)docs\.google\.com$/.test(u.hostname)) {
    var mt = /\/d\/([\w-]+)/.exec(u.pathname), id = mt ? mt[1] : u.searchParams.get('id');
    if (!id) return { error: 'Lien Drive invalide.' };
    if (!dvKey()) return { error: 'Clé Google manquante.', nokey: true };
    return { url: 'https://www.googleapis.com/drive/v3/files/' + id + '?alt=media&key=' + encodeURIComponent(dvKey()) };
  }
  if (/(^|\.)dropbox\.com$/.test(u.hostname)) { u.searchParams.delete('dl'); u.searchParams.set('raw', '1'); return { url: u.toString() }; }
  return { url: u.toString() };
}
// z99 : vignette d'un clip Drive (image fabriquée par Drive, vidéo partagée « avec le lien ») ; '' si le lien n'est pas Drive
function dvThumbUrl(raw) {
  var u; try { u = new URL(String(raw || '').replace(/^\s+|\s+$/g, '')); } catch (e) { return ''; }
  if (!/(^|\.)drive\.google\.com$|(^|\.)docs\.google\.com$/.test(u.hostname)) return '';
  var mt = /\/d\/([\w-]+)/.exec(u.pathname), id = mt ? mt[1] : u.searchParams.get('id');
  return id ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w640' : '';
}
// Clip de couverture : le premier ⭐ belle action, sinon le premier clip
function dvCover(d) {
  var cl = d.clips || [], i; for (i = 0; i < cl.length; i++) if (cl[i].positive) return cl[i];
  return cl[0] || null;
}
function dvThumbHtml(d) {
  var c = dvCover(d); if (!c) return '';
  var src = dvThumbUrl(c.url);
  return '<div class="dv-thumb"><span class="dv-th-fb">🎬<small>' + dvEsc(c.title || '') + '</small></span>' +
    (src ? '<img src="' + dvEsc(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display=\'none\'">' : '') +
    '<span class="dv-th-play">▶</span>' + (c.positive ? '<span class="dv-th-star">⭐</span>' : '') + '</div>';
}
function dvFmt(t) { t = isFinite(t) ? Math.max(0, Math.floor(t)) : 0; return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
// « 1:23 », « 83 », « 1m23 » → 83 (secondes) ; vide ou invalide → null
function dvParseTime(s) {
  s = String(s == null ? '' : s).replace(/\s+/g, '').replace(',', '.'); if (!s) return null;
  var m = /^(\d+)[:m](\d{1,2})s?$/.exec(s); if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  if (/^\d+(\.\d+)?s?$/.test(s)) return parseFloat(s);
  return null;
}

// ============================== CÔTÉ JOUEUR ==============================
var dvList = [], dvMine = {}, dvColl = {}, dvVotesMine = {}, dvOk = false, dvRun = null, dvSel = [];
function dvTok() { try { return getOrCreateDeviceToken(); } catch (e) { return ''; } }
async function dvLoad() {
  try {
    var res = await fetch(SB_URL + '/rest/v1/devoirs?select=*&visible=eq.true&order=published_at.desc.nullslast&limit=30', { headers: SB_HEADERS });
    if (!res.ok) throw new Error('x');
    dvList = await res.json(); dvOk = true;
  } catch (e) { dvOk = false; }
  try {
    if (appState && appState.playerCode) {
      var rows = await sbRpc('joueur_devoir_reponses', { p_code: appState.playerCode, p_token: dvTok() });
      (rows || []).forEach(function (r) { var a = r.answer || {}; a.at = r.updated_at; dvMine[r.devoir_id + '|' + r.question_id] = a; });
      var co = await sbRpc('joueur_devoir_collectif', { p_code: appState.playerCode, p_token: dvTok() });
      (co || []).forEach(function (c) { dvColl[c.devoir_id] = c; });
    }
  } catch (e) {}
  dvRender();
}
function dvQuestions(d) { var n = 0; (d.clips || []).forEach(function (c) { n += (c.questions || []).length; }); return n; }
function dvDone(d) { var n = 0; (d.clips || []).forEach(function (c) { (c.questions || []).forEach(function (q) { if (dvMine[d.id + '|' + q.id]) n++; }); }); return n; }

// ----- points, niveaux, série de semaines, badges (calculés ici, sur l'appareil du joueur) -----
function dvWeek(t) { return Math.floor((t - 4 * 86400000) / (7 * 86400000)); }   // semaines du lundi au dimanche
function dvStats() {
  var pts = 0, answers = [], nbFree = 0, weeks = {}, run = 0, best = 0, finished = 0;
  Object.keys(dvMine).forEach(function (k) { var a = dvMine[k]; answers.push(a); });
  answers.sort(function (x, y) { return String(x.at || '').localeCompare(String(y.at || '')); });
  answers.forEach(function (a) {
    pts += 10; if (a.ok === true) pts += 10; if (a.t === 'free') { pts += 5; nbFree++; }
    if (a.ok === true) { run++; if (run > best) best = run; } else if (a.ok === false) run = 0;
    var t = a.at ? Date.parse(a.at) : Date.now(); if (isFinite(t)) weeks[dvWeek(t)] = 1;
  });
  dvList.forEach(function (d) { var nq = dvQuestions(d); if (nq && dvDone(d) >= nq) { finished++; pts += 20; } });
  Object.keys(dvVotesMine).forEach(function (k) { if (dvVotesMine[k]) pts += 5; });
  var w = dvWeek(Date.now()), streak = 0; if (!weeks[w]) w--; while (weeks[w]) { streak++; w--; }
  var lvl = 0; for (var i = 0; i < DV_LEVELS.length; i++) if (pts >= DV_LEVELS[i][0]) lvl = i;
  var nxt = DV_LEVELS[lvl + 1] || null;
  var badges = [
    { ic: '🎬', n: 'Premier Replay', hint: 'Termine ton 1er Replay', on: finished >= 1 },
    { ic: '👁️', n: 'Œil de lynx', hint: '3 bonnes réponses d\'affilée', on: best >= 3 },
    { ic: '🔥', n: 'En série', hint: '2 semaines de suite', on: streak >= 2 },
    { ic: '💡', n: 'Penseur', hint: '3 réponses libres', on: nbFree >= 3 },
    { ic: '🏅', n: 'Fidèle', hint: '5 Replays terminés', on: finished >= 5 }
  ];
  return { pts: pts, lvl: lvl, nxt: nxt, streak: streak, badges: badges, n: answers.length };
}
function dvStatsHtml() {
  if (!(appState && appState.playerCode) || appState.playerCode === 'COACHTEST') return '';
  var s = dvStats(), L = DV_LEVELS[s.lvl], pc = s.nxt ? Math.min(100, Math.round(100 * (s.pts - L[0]) / (s.nxt[0] - L[0]))) : 100;
  return '<div class="dv-stats"><div class="dv-st-top"><span class="dv-lvl">' + L[2] + ' ' + L[1] + '</span><span class="dv-pts">' + s.pts + ' pts</span>' + (s.streak ? '<span class="dv-streak">🔥 ' + s.streak + ' sem.</span>' : '') + '</div>' +
    '<div class="dv-bar"><i style="width:' + pc + '%"></i></div><div class="dv-st-nx">' + (s.nxt ? 'Prochain niveau : ' + s.nxt[1] + ' (' + s.nxt[0] + ' pts)' : 'Niveau maximum, bravo !') + '</div>' +
    '<div class="dv-badges">' + s.badges.map(function (b) { return '<span class="dv-badge' + (b.on ? ' on' : '') + '" title="' + dvEsc(b.on ? b.n : b.hint) + '">' + (b.on ? b.ic + ' ' + dvEsc(b.n) : '🔒 ' + dvEsc(b.hint)) + '</span>'; }).join('') + '</div></div>';
}
// z103 : bandeau « Mon niveau » (en haut de l'espace joueur) et petit résumé pour la carte Replay
function dvHasStats() { return !!(appState && appState.playerCode && appState.playerCode !== 'COACHTEST' && dvList.length); }
function dvLevelLine() { var s = dvStats(), L = DV_LEVELS[s.lvl]; return L[2] + ' ' + L[1] + ' · ' + s.pts + ' pts'; }
function dvLevelBanner() {
  if (!dvHasStats()) return '';
  var s = dvStats(), L = DV_LEVELS[s.lvl], pc = s.nxt ? Math.min(100, Math.round(100 * (s.pts - L[0]) / (s.nxt[0] - L[0]))) : 100, nb = s.badges.filter(function (b) { return b.on; }).length;
  return '<div class="dv-stats dv-banner" onclick="ejtOpen(\'devoirs\')"><div class="dv-st-top"><span class="dv-lvl">' + L[2] + ' ' + L[1] + '</span><span class="dv-pts">' + s.pts + ' pts</span>' + (s.streak ? '<span class="dv-streak">🔥 ' + s.streak + ' sem.</span>' : '') + '<span class="dv-bd-n">🏅 ' + nb + '/' + s.badges.length + '</span></div>' +
    '<div class="dv-bar"><i style="width:' + pc + '%"></i></div><div class="dv-st-nx" style="margin-bottom:0">' + (s.nxt ? 'Encore ' + (s.nxt[0] - s.pts) + ' pts pour devenir ' + s.nxt[2] + ' ' + s.nxt[1] : 'Niveau maximum, bravo !') + '</div></div>';
}
function dvUntilLabel(d) {
  var u = dvExtras(d).until; if (!u) return '';
  var t = Date.parse(u + 'T23:59:59'); if (!isFinite(t)) return '';
  var days = Math.ceil((t - Date.now()) / 86400000);
  if (days < 0) return '<span class="dv-until old">Défi terminé · tu peux encore le faire</span>';
  return '<span class="dv-until">⏳ ' + (days === 0 ? 'dernier jour !' : 'encore ' + days + ' jour' + (days > 1 ? 's' : '')) + '</span>';
}
function dvGoalHtml(d) {
  var g = dvExtras(d).goal; if (!g || !g.n) return '';
  var c = dvColl[d.id], n = c ? c.nb_finis : 0, ok = n >= g.n, pc = Math.min(100, Math.round(100 * n / g.n));
  return '<div class="dv-goal' + (ok ? ' ok' : '') + '"><div>🎯 <b>Objectif du groupe</b> : ' + g.n + ' joueur' + (g.n > 1 ? 's' : '') + (g.text ? ' → ' + dvEsc(g.text) : '') + '</div><div class="dv-bar"><i style="width:' + pc + '%"></i></div><div class="dv-st-nx">' + (ok ? '✅ Objectif atteint, bravo le groupe !' : n + ' / ' + g.n + ' : encore ' + (g.n - n) + ' pour débloquer') + '</div></div>';
}
function dvRender() {
  try { if (typeof ejtRefresh === 'function') ejtRefresh(); } catch (e) {}   // z98 : pastille « à faire » de la carte
  var el = document.getElementById('ej-c-devoirs'); if (!el) return;
  if (!dvList.length) { el.innerHTML = '<div style="text-align:center;padding:14px;color:var(--gris-texte);font-size:12px;">' + (dvOk ? 'Pas de Replay pour le moment. Reviens bientôt 👀' : 'Contenu indisponible (connexion ?).') + '</div>'; return; }
  var goalD = null; dvList.forEach(function (d) { if (!goalD && dvExtras(d).goal && dvExtras(d).goal.n) goalD = d; });
  el.innerHTML = dvStatsHtml() + '<div class="dv-grid">' + dvList.map(function (d, i) {
    var nq = dvQuestions(d), nd = dvDone(d), nc = (d.clips || []).length, fait = nq && nd >= nq;
    var state = fait ? '✔ Fait · revoir' : (nd ? 'Continuer ▶' : '▶ C\'est parti !');
    var bar = nq ? '<div class="dv-bar"><i style="width:' + Math.round(100 * nd / nq) + '%"></i></div>' : '';
    var pos = 0; (d.clips || []).forEach(function (c) { if (c.positive) pos++; });
    return '<div class="dv-card">' + dvThumbHtml(d) + '<div class="dv-card-t">' + dvEsc(d.title) + '</div><div class="dv-card-s">' + nc + ' clip' + (nc > 1 ? 's' : '') + (nq ? ' · ' + nq + ' question' + (nq > 1 ? 's' : '') : '') + (pos ? ' · ⭐ belle action' : '') + ' ' + dvUntilLabel(d) + '</div>' + bar +
      '<button type="button" class="dv-go' + (fait ? ' done' : '') + '" onclick="dvStart(' + i + ')">' + state + '</button></div>';
  }).join('') + '</div>' + (goalD ? dvGoalHtml(goalD) : '');
}

// ----- le parcours plein écran -----
function dvStart(i) {
  var d = dvList[i]; if (!d) return;
  var steps = [];
  (d.clips || []).forEach(function (c, ci) { var qs = c.questions || []; if (!qs.length) steps.push({ ci: ci, qi: -1 }); else qs.forEach(function (q, qi) { steps.push({ ci: ci, qi: qi }); }); });
  if (!steps.length) return;
  var s0 = 0; for (var k = 0; k < steps.length; k++) { var st = steps[k], q = st.qi >= 0 ? d.clips[st.ci].questions[st.qi] : null; if (q && !dvMine[d.id + '|' + q.id]) { s0 = k; break; } }
  dvRun = { d: d, steps: steps, s: s0, ci: -1, edit: false, pd: {}, iv: null, gain: 0 };
  var ov = document.getElementById('dv-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'dv-ov'; document.body.appendChild(ov); }
  ov.style.display = 'flex'; document.body.style.overflow = 'hidden';
  dvShow();
}
function dvStopIv() { if (dvRun && dvRun.iv) { clearInterval(dvRun.iv); dvRun.iv = null; } }
function dvClose() {
  dvStopIv();
  var ov = document.getElementById('dv-ov'); if (ov) { var v = document.getElementById('dv-v'); if (v) { try { v.pause(); } catch (e) {} } ov.style.display = 'none'; ov.innerHTML = ''; }
  document.body.style.overflow = ''; dvRun = null; dvRender();
}
function dvShow() {
  var R = dvRun, ov = document.getElementById('dv-ov'); if (!R || !ov) return;
  dvStopIv();
  if (R.s >= R.steps.length) { dvEnd(); return; }
  var st = R.steps[R.s], clip = R.d.clips[st.ci];
  if (R.ci !== st.ci) {
    R.ci = st.ci;
    ov.innerHTML = '<div class="dv-top"><button type="button" class="dv-x" onclick="dvClose()" aria-label="Fermer">✕</button><div class="dv-prog"><i id="dv-pg"></i></div></div>' +
      '<div class="dv-body"><div class="dv-ct">' + dvEsc(clip.title || 'Clip ' + (st.ci + 1)) + (clip.positive ? '<span class="dv-chip star">⭐ Belle action</span>' : '') + (clip.player ? '<span class="dv-chip">🎯 ' + dvEsc(clip.player) + '</span>' : '') + '</div><div id="dv-vid"></div><div id="dv-q"></div></div>';
    dvPlayerInit(clip);
  }
  var pg = document.getElementById('dv-pg'); if (pg) pg.style.width = Math.round(100 * R.s / R.steps.length) + '%';
  dvQuestionShow();
}
function dvPlayerInit(clip) {
  var box = document.getElementById('dv-vid'); if (!box) return;
  var r = dvVideoUrl(clip.url);
  if (r.error || !r.url) {
    box.innerHTML = '<div class="dv-novid">' + (r.nokey ? 'La vidéo n\'est pas encore prête (réglage manquant côté coach).' : 'Vidéo indisponible.') + (clip.url ? '<br><a href="' + dvEsc(clip.url) + '" target="_blank" rel="noopener noreferrer">Ouvrir la vidéo ↗</a>' : '') + '</div>'; return;
  }
  box.innerHTML = '<div class="dv-vw"><video id="dv-v" playsinline webkit-playsinline preload="metadata" src="' + dvEsc(r.url) + '"></video><button type="button" class="dv-big" id="dv-big" onclick="dvPlay()" aria-label="Lecture">▶</button></div>' +
    '<input type="range" id="dv-rg" min="0" max="1000" value="0" aria-label="Position dans la vidéo"><div class="dv-time"><span id="dv-t0">0:00</span><span id="dv-t1">0:00</span></div>' +
    '<div class="dv-ctl"><button type="button" onclick="dvSkip(-5)">⏪ 5 s</button><button type="button" id="dv-pp" onclick="dvPlay()">▶ Lecture</button><button type="button" onclick="dvSkip(5)">5 s ⏩</button><button type="button" id="dv-sp" onclick="dvSpeed()">×1</button></div>' +
    '<div class="dv-err" id="dv-err" style="display:none;">Je n\'arrive pas à lire la vidéo. <a href="' + dvEsc(clip.url) + '" target="_blank" rel="noopener noreferrer">Ouvrir dans Drive ↗</a></div>';
  var v = document.getElementById('dv-v'), rg = document.getElementById('dv-rg'), dragging = false;
  v.addEventListener('timeupdate', function () { if (!dragging && v.duration) rg.value = Math.round(1000 * v.currentTime / v.duration); document.getElementById('dv-t0').textContent = dvFmt(v.currentTime); });
  v.addEventListener('loadedmetadata', function () { document.getElementById('dv-t1').textContent = dvFmt(v.duration); });
  v.addEventListener('play', dvPlayUi); v.addEventListener('pause', dvPlayUi); v.addEventListener('ended', function () { dvPlayUi(); dvPauseCheck(true); });
  v.addEventListener('error', function () { var e = document.getElementById('dv-err'); if (e) e.style.display = 'block'; });
  v.addEventListener('click', dvPlay);
  rg.addEventListener('input', function () { dragging = true; if (v.duration) { v.currentTime = v.duration * rg.value / 1000; } });
  rg.addEventListener('change', function () { dragging = false; });
}
function dvPlay() { var v = document.getElementById('dv-v'); if (!v) return; if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); }
function dvPlayUi() { var v = document.getElementById('dv-v'); if (!v) return; var b = document.getElementById('dv-big'), p = document.getElementById('dv-pp'); if (b) b.style.display = v.paused ? 'flex' : 'none'; if (p) p.textContent = v.paused ? '▶ Lecture' : '⏸ Pause'; }
function dvSkip(s) { var v = document.getElementById('dv-v'); if (!v) return; v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + s)); }
function dvSpeed() { var v = document.getElementById('dv-v'); if (!v) return; var n = v.playbackRate === 1 ? 0.5 : 1; v.playbackRate = n; document.getElementById('dv-sp').textContent = n === 1 ? '×1' : '×0,5'; }

function dvCurQ() { var R = dvRun, st = R.steps[R.s]; return st.qi >= 0 ? R.d.clips[st.ci].questions[st.qi] : null; }
function dvIsRight(q, a) {
  if (!q.correct || !q.correct.length || !a || q.type === 'free') return null;
  var got = q.type === 'single' ? [a.v] : (a.v || []), want = q.correct;
  if (got.length !== want.length) return false;
  for (var i = 0; i < got.length; i++) if (want.indexOf(got[i]) < 0) return false;
  return true;
}
// « Pause & devine » : le clip s'arrête juste avant l'action, la question apparaît ensuite
function dvPauseCheck(force) {
  var R = dvRun; if (!R || R.s >= R.steps.length) return; var q = dvCurQ(), v = document.getElementById('dv-v');
  if (!q || !v || !R.waiting || R.waiting !== q.id) return;
  if (force || v.currentTime >= q.pauseAt - 0.08) { try { v.pause(); } catch (e) {} R.pd[q.id] = 1; R.waiting = null; dvStopIv(); dvQuestionShow(); }
}
function dvQuestionShow() {
  var R = dvRun, box = document.getElementById('dv-q'); if (!R || !box) return;
  var q = dvCurQ();
  if (!q) { box.innerHTML = '<button type="button" class="dv-next" onclick="dvNext()">Suivant →</button>'; return; }
  var mine = dvMine[R.d.id + '|' + q.id];
  if (mine && !R.edit) { dvFeedback(q, mine); return; }
  var v = document.getElementById('dv-v');
  if (q.pauseAt > 0 && v && !v.error && !R.pd[q.id] && !R.edit && v.currentTime < q.pauseAt - 0.08) {
    R.waiting = q.id;
    box.innerHTML = '<div class="dv-wait">👀 <b>Regarde bien !</b><br>Le clip s\'arrêtera juste avant l\'action, et tu devines la suite.</div><button type="button" class="dv-next" onclick="dvGoWait()">▶ Lancer le clip</button><button type="button" class="dv-alt" style="width:100%;" onclick="dvSkipWait()">Répondre directement</button>';
    R.iv = setInterval(dvPauseCheck, 80); return;
  }
  dvSel = (mine && q.type === 'multi' && mine.v) ? mine.v.slice() : [];
  var h = '<div class="dv-qt">' + dvEsc(q.text) + '</div>';
  if (q.type === 'free') {
    h += '<textarea id="dv-free" class="dv-free" maxlength="280" rows="3" placeholder="Écris ta réponse…">' + dvEsc(mine && mine.l ? mine.l : '') + '</textarea><button type="button" class="dv-next" onclick="dvSubmitFree()">Valider ✓</button>';
  } else {
    h += '<div class="dv-choices">' + (q.choices || []).map(function (c, i) {
      return '<button type="button" class="dv-ch' + (dvSel.indexOf(i) >= 0 ? ' on' : '') + '" id="dv-c' + i + '" style="background:' + DV_COLORS[i % 4] + '" onclick="dvPick(' + i + ')"><b>' + DV_SHAPES[i % 4] + '</b><span>' + dvEsc(c) + '</span></button>';
    }).join('') + '</div>' + (q.type === 'multi' ? '<div class="dv-hint">Plusieurs réponses possibles</div><button type="button" class="dv-next" onclick="dvSubmitMulti()">Valider ✓</button>' : '');
  }
  box.innerHTML = h;
}
function dvSkipWait() { var R = dvRun, q = dvCurQ(); if (!R || !q) return; R.pd[q.id] = 1; R.waiting = null; dvStopIv(); dvQuestionShow(); }
function dvGoWait() { var v = document.getElementById('dv-v'); if (!v) return; var q = dvCurQ(); var p = v.play(); if (p && p.catch) p.catch(function () {}); var b = document.querySelectorAll('#dv-q .dv-next, #dv-q .dv-alt'); for (var i = 0; i < b.length; i++) b[i].style.display = 'none'; }
function dvPick(i) {
  var q = dvCurQ();
  if (q.type === 'single') { dvSave(q, { t: 'single', v: i, l: q.choices[i] }); return; }
  var k = dvSel.indexOf(i); if (k >= 0) dvSel.splice(k, 1); else dvSel.push(i);
  var b = document.getElementById('dv-c' + i); if (b) b.classList.toggle('on', dvSel.indexOf(i) >= 0);
}
function dvSubmitMulti() {
  var q = dvCurQ(); if (!dvSel.length) { dvMsg('Choisis au moins une réponse.'); return; }
  var s = dvSel.slice().sort(function (a, b) { return a - b; });
  dvSave(q, { t: 'multi', v: s, l: s.map(function (i) { return q.choices[i]; }) });
}
function dvSubmitFree() {
  var q = dvCurQ(), t = String((document.getElementById('dv-free') || {}).value || '').replace(/^\s+|\s+$/g, '');
  if (t.length < 2) { dvMsg('Écris quelques mots.'); return; }
  dvSave(q, { t: 'free', v: t, l: t });
}
function dvMsg(t) { var q = document.getElementById('dv-q'); if (!q) return; var m = document.getElementById('dv-m'); if (!m) { m = document.createElement('div'); m.id = 'dv-m'; m.className = 'dv-hint'; m.style.color = '#ff8a8a'; q.appendChild(m); } m.textContent = t; }
async function dvSave(q, ans) {
  var R = dvRun; if (!R) return;
  var testCoach = !(appState && appState.playerCode) || appState.playerCode === 'COACHTEST', ok = dvIsRight(q, ans);
  ans.ok = ok;   // mémorisé avec la réponse : sert aux points et aux badges
  var first = !dvMine[R.d.id + '|' + q.id], before = dvStats();
  try {
    if (!testCoach) {
      var res = await fetch(SB_URL + '/rest/v1/rpc/joueur_devoir_repondre', { method: 'POST', headers: Object.assign({}, SB_HEADERS, { 'Content-Type': 'application/json' }), body: JSON.stringify({ p_code: appState.playerCode, p_token: dvTok(), p_devoir: R.d.id, p_question: q.id, p_answer: ans }) });
      if (!res.ok) throw new Error('x');
    }
  } catch (e) { dvMsg('Pas de réseau : ta réponse n\'est pas envoyée. Réessaie.'); return; }
  ans.at = new Date().toISOString();
  dvMine[R.d.id + '|' + q.id] = ans; R.edit = false;
  var after = dvStats(); if (R.pts0 == null) R.pts0 = before.pts;
  R.gain = Math.max(0, after.pts - R.pts0);
  var parts = [];   // z103 : détail des points gagnés sur cette réponse
  if (first) { parts.push('+10 réponse'); if (ok === true) parts.push('+10 bonne réponse'); if (ans.t === 'free') parts.push('+5 réponse libre'); if (dvDone(R.d) >= dvQuestions(R.d)) parts.push('+20 Replay terminé !'); }
  else if (ok === true && after.pts > before.pts) parts.push('+10 bonne réponse');
  R.last = { d: Math.max(0, after.pts - before.pts), parts: parts };
  var newB = []; after.badges.forEach(function (b, i) { if (b.on && !before.badges[i].on) newB.push(b); });
  R.cel = (after.lvl > before.lvl || newB.length) ? { lvl: after.lvl > before.lvl ? after.lvl : -1, badges: newB } : null;
  dvFeedback(q, ans);
  if (R.cel) dvCelebrate();
  if (q.pauseAt > 0) { var v = document.getElementById('dv-v'); if (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }   // la suite du clip repart toute seule
}
function dvFeedback(q, a) {
  var box = document.getElementById('dv-q'); if (!box) return;
  var ok = dvIsRight(q, a), lab = a.t === 'free' ? '“' + dvEsc(a.l) + '”' : dvEsc([].concat(a.l || []).join(' · '));
  var h = '<div class="dv-qt">' + dvEsc(q.text) + '</div>';
  if (ok === true) h += '<div class="dv-fb ok">' + dvPick1(DV_OK) + '</div>';
  else if (ok === false) h += '<div class="dv-fb ko">' + dvPick1(DV_KO) + ' <b>' + dvEsc(q.correct.map(function (i) { return q.choices[i]; }).join(' · ')) + '</b></div>';
  else h += '<div class="dv-fb neutral">' + dvPick1(a.t === 'free' ? DV_FREE : DV_NEUTRAL) + '</div>';
  if (dvRun && dvRun.last && dvRun.last.d > 0) h += '<div class="dv-pop">+' + dvRun.last.d + ' pts</div><div class="dv-pop-d">' + dvEsc(dvRun.last.parts.join(' · ')) + '</div>';
  h += '<div class="dv-mine">Ta réponse : ' + lab + '</div><div class="dv-row"><button type="button" class="dv-alt" onclick="dvEdit()">Modifier</button><button type="button" class="dv-next" onclick="dvNext()">Suivant →</button></div>';
  box.innerHTML = h;
}
function dvCelebrate() {
  var R = dvRun, c = R && R.cel, ov = document.getElementById('dv-ov'); if (!c || !ov) return;
  var h = '<div class="dv-cel-b"><div class="dv-cel-conf">🎉 ✨ 🎊 ✨ 🎉</div>';
  if (c.lvl >= 0) h += '<div class="dv-cel-ic">' + DV_LEVELS[c.lvl][2] + '</div><div class="dv-cel-t">Niveau supérieur !</div><div class="dv-cel-s">Tu passes <b>' + dvEsc(DV_LEVELS[c.lvl][1]) + '</b></div>';
  c.badges.forEach(function (b) { h += '<div class="dv-cel-badge">' + b.ic + ' Badge débloqué : <b>' + dvEsc(b.n) + '</b></div>'; });
  h += '<button type="button" class="dv-next" onclick="dvCelClose()">Super !</button></div>';
  var el = document.getElementById('dv-cel'); if (!el) { el = document.createElement('div'); el.id = 'dv-cel'; el.className = 'dv-cel'; ov.appendChild(el); }
  el.innerHTML = h; el.style.display = 'flex'; R.cel = null;
}
function dvCelClose() { var el = document.getElementById('dv-cel'); if (el) el.style.display = 'none'; }
function dvEdit() { dvRun.edit = true; dvQuestionShow(); }
function dvNext() { dvRun.edit = false; dvRun.s++; dvShow(); }
async function dvEnd() {
  var R = dvRun, ov = document.getElementById('dv-ov'), n = 0, tot = 0, v = document.getElementById('dv-v'); if (v) { try { v.pause(); } catch (e) {} }
  R.d.clips.forEach(function (c) { (c.questions || []).forEach(function (q) { var a = dvMine[R.d.id + '|' + q.id]; if (q.correct && q.correct.length && q.type !== 'free') { tot++; if (dvIsRight(q, a)) n++; } }); });
  R.ci = -1;
  var pos = R.d.clips.filter(function (c) { return c.positive; }), canVote = pos.length >= 2 && dvExtras(R.d).vote !== false;
  var s = dvStats(), L = DV_LEVELS[s.lvl];
  ov.innerHTML = '<div class="dv-end"><div style="font-size:54px;">🎉</div><div class="dv-end-t">Replay terminé !</div>' +
    (tot ? '<div class="dv-end-s">' + n + ' bonne' + (n > 1 ? 's' : '') + ' réponse' + (n > 1 ? 's' : '') + ' sur ' + tot + '</div>' : '<div class="dv-end-s">Merci, le coach lira tes réponses.</div>') +
    (R.gain ? '<div class="dv-gain">+' + R.gain + ' pts</div>' : '') + '<div class="dv-st-nx" style="margin-bottom:12px;">' + L[2] + ' ' + L[1] + ' · ' + s.pts + ' pts' + (s.streak ? ' · 🔥 ' + s.streak + ' sem.' : '') + '</div>' +
    (canVote ? '<div id="dv-vote"></div>' : '') + dvGoalHtml(R.d) + '<button type="button" class="dv-next" onclick="dvClose()">Fermer</button></div>';
  if (canVote) dvVoteLoad(pos);
}
async function dvVoteLoad(pos) {
  var R = dvRun, el = document.getElementById('dv-vote'); if (!R || !el) return;
  var rows = []; try { if (appState && appState.playerCode && appState.playerCode !== 'COACHTEST') rows = await sbRpc('joueur_devoir_votes', { p_code: appState.playerCode, p_token: dvTok(), p_devoir: R.d.id }) || []; } catch (e) {}
  var cnt = {}, mon = ''; rows.forEach(function (r) { cnt[r.clip_id] = r.nb; if (r.mon) mon = r.clip_id; }); if (R.myVote) mon = R.myVote;
  el = document.getElementById('dv-vote'); if (!el) return;
  el.innerHTML = '<div class="dv-vote"><div class="dv-vote-t">⭐ Action de la semaine : vote pour ta préférée !</div>' + pos.map(function (c) {
    return '<button type="button" class="dv-vb' + (mon === c.id ? ' on' : '') + '" onclick="dvVote(\'' + c.id + '\')">' + (mon === c.id ? '✔ ' : '') + dvEsc(c.title || 'Clip') + (c.player ? ' · ' + dvEsc(c.player) : '') + (mon ? ' <small>' + (cnt[c.id] || 0) + ' vote' + ((cnt[c.id] || 0) > 1 ? 's' : '') + '</small>' : '') + '</button>';
  }).join('') + '</div>';
  R.pos = pos;
}
async function dvVote(clipId) {
  var R = dvRun; if (!R) return;
  try {
    if (appState && appState.playerCode && appState.playerCode !== 'COACHTEST') {
      var res = await fetch(SB_URL + '/rest/v1/rpc/joueur_devoir_vote', { method: 'POST', headers: Object.assign({}, SB_HEADERS, { 'Content-Type': 'application/json' }), body: JSON.stringify({ p_code: appState.playerCode, p_token: dvTok(), p_devoir: R.d.id, p_clip: clipId }) });
      if (!res.ok) throw new Error('x');
    }
  } catch (e) { return; }
  R.myVote = clipId; dvVotesMine[R.d.id] = true; dvVoteLoad(R.pos || []);
}

// ============================== CÔTÉ COACH (onglet « Replay ») ==============================
var dvAdm = { list: [], ans: [], players: [], votes: [], memos: [], sel: {}, ed: null, res: null, anon: false, msg: '', loaded: false };
function dvCoachHeaders(extra) { return Object.assign({}, coachAuthHeaders(), extra || {}); }
async function dvAdminEnter() {
  var el = document.getElementById('dva-body'); if (!el) return;
  if (!dvAdm.loaded) el.innerHTML = '<div style="color:var(--gris-texte);font-size:12px;">Chargement…</div>';
  try {
    await ensureCoachSession();
    var r = await Promise.all([
      fetch(SB_URL + '/rest/v1/devoirs?select=*&order=created_at.desc&limit=100', { headers: dvCoachHeaders() }),
      fetch(SB_URL + '/rest/v1/devoir_reponses?select=*&limit=5000', { headers: dvCoachHeaders() }),
      fetch(SB_URL + '/rest/v1/players?select=code,name&claimed_at=not.is.null&order=name&limit=500', { headers: dvCoachHeaders() }),
      fetch(SB_URL + '/rest/v1/devoir_votes?select=*&limit=2000', { headers: dvCoachHeaders() }),
      fetch(SB_URL + '/rest/v1/devoir_memos?select=*&limit=2000', { headers: dvCoachHeaders() })
    ]);
    if (!r[0].ok) throw new Error('x');
    dvAdm.list = await r[0].json(); dvAdm.ans = r[1].ok ? await r[1].json() : []; dvAdm.players = r[2].ok ? await r[2].json() : []; dvAdm.votes = r[3].ok ? await r[3].json() : []; dvAdm.memos = (r[4] && r[4].ok) ? await r[4].json() : []; dvAdm.loaded = true;
  } catch (e) { el.innerHTML = '<div style="color:#e74c3c;font-size:12px;">Impossible de charger (connecte-toi en coach puis rouvre l\'onglet).</div>'; return; }
  dvAdminRender();
}
function dvAdmById(id) { for (var i = 0; i < dvAdm.list.length; i++) if (dvAdm.list[i].id === id) return dvAdm.list[i]; return null; }
function dvFinis(d) {   // joueurs ayant répondu à toutes les questions
  var nq = dvQuestions(d) || 1, by = {}; dvAdm.ans.forEach(function (a) { if (a.devoir_id === d.id) { by[a.player_code] = (by[a.player_code] || 0) + 1; } });
  var n = 0; Object.keys(by).forEach(function (k) { if (by[k] >= nq) n++; }); return n;
}
function dvAdminRender() {
  var el = document.getElementById('dva-body'); if (!el) return;
  var h = dvAdm.msg ? '<div class="dva-msg">' + dvEsc(dvAdm.msg) + '</div>' : ''; dvAdm.msg = '';
  if (dvAdm.ed) { el.innerHTML = h + dvEditorHtml(); return; }
  if (dvAdm.res) { el.innerHTML = h + dvResultsHtml(dvAdmById(dvAdm.res)); return; }
  h += '<button type="button" class="dva-btn main" onclick="dvNew()">＋ Nouveau Replay</button>';
  if (!dvAdm.list.length) h += '<div style="color:var(--gris-texte);font-size:12px;margin-top:12px;">Aucun Replay pour l\'instant. Crée-en un : 2 clips (dont une belle action ⭐) et 2 questions suffisent pour démarrer.</div>';
  dvAdm.list.forEach(function (d) {
    var codes = {}; dvAdm.ans.forEach(function (a) { if (a.devoir_id === d.id) codes[a.player_code] = 1; });
    var nb = Object.keys(codes).length, g = dvExtras(d).goal, fin = dvFinis(d);
    h += '<div class="dva-card"><div class="dva-t">' + dvEsc(d.title) + ' <small>' + (d.visible ? '🟢 Publié' : '⚪ Brouillon') + '</small></div><div class="dva-s">' + (d.clips || []).length + ' clip(s) · ' + dvQuestions(d) + ' question(s) · ' + nb + '/' + dvAdm.players.length + ' joueur(s) ont répondu · ' + fin + ' ont tout fini' + (g && g.n ? ' · 🎯 objectif ' + fin + '/' + g.n + (fin >= g.n ? ' ✅ atteint' : '') : '') + '</div>' +
      '<div class="dva-row">' + ((d.clips || []).length ? '<button type="button" class="dva-btn main" onclick="dvxOpen(\'' + d.id + '\')">🎤 Animer</button>' : '') + '<button type="button" class="dva-btn" onclick="dvEdit0(\'' + d.id + '\')">✏️ Modifier</button><button type="button" class="dva-btn" onclick="dvResults(\'' + d.id + '\')">📊 Réponses</button><button type="button" class="dva-btn" onclick="dvPublish(\'' + d.id + '\',' + (d.visible ? 'false' : 'true') + ')">' + (d.visible ? 'Retirer' : '🟢 Publier') + '</button><button type="button" class="dva-btn" onclick="dvDel(\'' + d.id + '\')">🗑</button></div></div>';
  });
  el.innerHTML = h;
}
async function dvNew() {
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/devoirs', { method: 'POST', headers: dvCoachHeaders({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify([{ title: 'Nouveau Replay', clips: [], created_by: (coachSession && coachSession.id) || null }]) });
    if (!r.ok) throw new Error('x');
    var d = (await r.json())[0]; dvAdm.list.unshift(d); dvEdit0(d.id);
  } catch (e) { alert('Erreur — réessaie.'); }
}
async function dvPublish(id, on) {
  try {
    await ensureCoachSession();
    var f = { visible: !!on }; if (on) f.published_at = new Date().toISOString();
    var r = await fetch(SB_URL + '/rest/v1/devoirs?id=eq.' + id, { method: 'PATCH', headers: dvCoachHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(f) });
    if (!r.ok) throw new Error('x');
    var d = dvAdmById(id); if (d) { d.visible = !!on; if (on) d.published_at = f.published_at; }
    dvAdm.msg = on ? '✓ Replay publié : les joueurs le voient dans leur espace.' : '✓ Replay retiré (les réponses sont conservées).';
  } catch (e) { dvAdm.msg = 'Erreur — réessaie.'; }
  dvAdminRender();
}
async function dvDel(id) {
  var d = dvAdmById(id); if (!d) return;
  if (!confirm('Supprimer « ' + d.title + ' » ET toutes les réponses et votes des joueurs ? Cette action est définitive.\n(Pour le cacher seulement, utilise « Retirer ».)')) return;
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/devoirs?id=eq.' + id, { method: 'DELETE', headers: dvCoachHeaders() });
    if (!r.ok) throw new Error('x');
    dvAdm.list = dvAdm.list.filter(function (x) { return x.id !== id; }); dvAdm.ans = dvAdm.ans.filter(function (x) { return x.devoir_id !== id; }); dvAdm.votes = dvAdm.votes.filter(function (x) { return x.devoir_id !== id; });
  } catch (e) { dvAdm.msg = 'Erreur — réessaie.'; }
  dvAdminRender();
}

// ----- éditeur -----
function dvEdit0(id) {
  var d = dvAdmById(id); if (!d) return; dvAdm.res = null; dvAdm.sel = {};
  var memos = {}; dvAdm.memos.forEach(function (m) { if (m.devoir_id === id) memos[m.clip_id] = m.memo || ''; });
  dvAdm.ed = JSON.parse(JSON.stringify({ id: d.id, title: d.title, clips: d.clips || [], extras: dvExtras(d), memos: memos })); dvAdminRender();
}
function dvEdClose() { dvAdm.ed = null; dvAdminRender(); }
function dvEdTitle(v) { dvAdm.ed.title = v; }
function dvEdX(f, v) { var x = dvAdm.ed.extras; if (f === 'goaln') { x.goal = x.goal || {}; var n = parseInt(v, 10); x.goal.n = n > 0 ? n : 0; } else if (f === 'goalt') { x.goal = x.goal || {}; x.goal.text = v; } else if (f === 'minutes') { var mm = parseInt(v, 10); x.minutes = mm > 0 ? mm : 0; } else if (f === 'until') x.until = v || ''; else if (f === 'vote') x.vote = !!v; }
function dvEdClipF(ci, f, v) { dvAdm.ed.clips[ci][f] = v; }
function dvEdPositive(ci, on) { dvAdm.ed.clips[ci].positive = !!on; dvAdminRender(); }
function dvEdAddClip() { if (dvAdm.ed.clips.length >= DV_MAXCLIPS) return; dvAdm.ed.clips.push({ id: dvUid(), title: '', url: '', player: '', positive: false, questions: [] }); dvAdminRender(); }
function dvEdDelClip(ci) { if (!confirm('Retirer ce clip et ses questions du Replay ?')) return; dvAdm.ed.clips.splice(ci, 1); dvAdminRender(); }
function dvEdMoveClip(ci, d) { var a = dvAdm.ed.clips, n = ci + d; if (n < 0 || n >= a.length) return; var t = a[ci]; a[ci] = a[n]; a[n] = t; dvAdminRender(); }
function dvEdAddQ(ci) { var c = dvAdm.ed.clips[ci]; if ((c.questions || []).length >= DV_MAXQ) return; c.questions = c.questions || []; c.questions.push({ id: dvUid(), type: 'single', text: '', choices: ['', ''], correct: [] }); dvAdm.sel[c.id] = c.questions.length - 1; dvAdminRender(); }
function dvEdDelQ(ci, qi) { if (!confirm('Supprimer cette question ?')) return; var c = dvAdm.ed.clips[ci]; c.questions.splice(qi, 1); dvAdm.sel[c.id] = Math.max(0, qi - 1); dvAdminRender(); }
function dvEdQF(ci, qi, f, v) { dvAdm.ed.clips[ci].questions[qi][f] = v; }
function dvEdPause(ci, qi, v) { var t = dvParseTime(v), q = dvAdm.ed.clips[ci].questions[qi]; if (t == null || t <= 0) delete q.pauseAt; else q.pauseAt = Math.round(t * 10) / 10; }
function dvEdQType(ci, qi, t) { var q = dvAdm.ed.clips[ci].questions[qi]; q.type = t; if (t === 'free') { delete q.choices; q.correct = []; } else { if (!q.choices) q.choices = ['', '']; if (t === 'single' && q.correct.length > 1) q.correct = [q.correct[0]]; } dvAdminRender(); }
function dvEdChoice(ci, qi, i, v) { dvAdm.ed.clips[ci].questions[qi].choices[i] = v; }
function dvEdAddChoice(ci, qi) { var q = dvAdm.ed.clips[ci].questions[qi]; if (q.choices.length >= 4) return; q.choices.push(''); dvAdminRender(); }
function dvEdDelChoice(ci, qi, i) {
  var q = dvAdm.ed.clips[ci].questions[qi]; if (q.choices.length <= 2) return; q.choices.splice(i, 1);
  q.correct = q.correct.filter(function (x) { return x !== i; }).map(function (x) { return x > i ? x - 1 : x; }); dvAdminRender();
}
function dvEdCorrect(ci, qi, i, on) {
  var q = dvAdm.ed.clips[ci].questions[qi], k = q.correct.indexOf(i);
  if (q.type === 'single') { q.correct = on ? [i] : []; dvAdminRender(); return; }
  if (on && k < 0) q.correct.push(i); if (!on && k >= 0) q.correct.splice(k, 1);
}
// ----- éditeur (z101 : format « quiz en ligne » + jauge de séance) -----
function dvNum(m) { return String(Math.round(m * 10) / 10).replace('.', ','); }
function dvSelQ(c) { var n = (c.questions || []).length, i = dvAdm.sel[c.id] || 0; return Math.max(0, Math.min(i, n - 1)); }
function dvEdSel(ci, qi) { var c = dvAdm.ed.clips[ci]; dvAdm.sel[c.id] = qi; dvAdminRender(); }
function dvEdMemo(ci, v) { var E = dvAdm.ed; E.memos = E.memos || {}; E.memos[E.clips[ci].id] = v; }
function dvEdSlot(ci, qi, i, v) {
  var q = dvAdm.ed.clips[ci].questions[qi];
  if (i >= q.choices.length) { if (!v) return; while (q.choices.length <= i) q.choices.push(''); }
  q.choices[i] = v;
}
function dvEdTick(ci, qi, i) {
  var q = dvAdm.ed.clips[ci].questions[qi]; if (i >= q.choices.length) return;
  var k = q.correct.indexOf(i);
  if (q.type === 'single') q.correct = (k >= 0) ? [] : [i]; else if (k >= 0) q.correct.splice(k, 1); else q.correct.push(i);
  dvAdminRender();
}
function dvGaugeInner(E) {
  var X = E.extras || {}, tot = X.minutes > 0 ? X.minutes : 20, used = 0, segs = '', scale;
  E.clips.forEach(function (c) { used += parseFloat(c.discuss) || 0; });
  scale = Math.max(tot, used) || 1;
  E.clips.forEach(function (c, i) { var m = parseFloat(c.discuss) || 0; if (m > 0) segs += '<div style="width:' + (m / scale * 100) + '%;background:' + DV_COLORS[i % 4] + '">' + dvNum(m) + '</div>'; });
  if (tot - used > 0) segs += '<div style="width:' + ((tot - used) / scale * 100) + '%;background:rgba(120,130,150,.35)">' + dvNum(tot - used) + '</div>';
  var over = used > tot;
  return '<div class="dk-gh"><span>⏱ Séance vidéo : ' + tot + ' min</span><span class="dk-badge' + (over ? ' over' : '') + '">' + (over ? '⚠ dépasse de ' + dvNum(used - tot) + ' min' : dvNum(used) + ' min prévues') + '</span></div><div class="dk-gauge">' + segs + '</div>' +
    '<div class="dva-hint">Chaque couleur = un clip (temps prévu : clip + questions + discussion). Gris = marge restante.</div>';
}
function dvEdGauge() { var el = document.getElementById('dvk-gauge'); if (el) el.innerHTML = dvGaugeInner(dvAdm.ed); }
function dvQHtml(ci, c) {
  var qs = c.questions || [], sel = dvSelQ(c), i, h = '<div class="dk-pills">';
  for (i = 0; i < qs.length; i++) h += '<button type="button" class="dk-pill' + (i === sel ? ' on' : '') + '" onclick="dvEdSel(' + ci + ',' + i + ')">' + (i + 1) + '</button>';
  if (qs.length < DV_MAXQ) h += '<button type="button" class="dk-pill add" onclick="dvEdAddQ(' + ci + ')" title="Ajouter une question">＋</button>';
  h += '<span class="dva-hint" style="margin:0 0 0 4px;">' + (qs.length ? DV_MAXQ + ' questions maximum par clip' : 'Aucune question : le joueur regarde juste le clip') + '</span></div>';
  if (!qs.length) return h;
  var qi = sel, q = qs[qi], types = [['single', '☑ Choix simple'], ['multi', '☑☑ Choix multiple'], ['free', '✏️ Réponse libre']];
  h += '<div class="dk-types">' + types.map(function (t) { return '<button type="button" class="dk-t' + (q.type === t[0] ? ' on' : '') + '" onclick="dvEdQType(' + ci + ',' + qi + ',\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>';
  h += '<input class="dk-q" value="' + dvEsc(q.text) + '" oninput="dvEdQF(' + ci + ',' + qi + ',\'text\',this.value)" placeholder="Écris ta question (courte)">';
  if (q.type === 'free') {
    h += '<div class="dk-free">✏️ Le joueur écrira ici une réponse courte (280 caractères).</div>';
  } else {
    h += '<div class="dk-g">';
    for (i = 0; i < 4; i++) {
      var has = i < q.choices.length, ok = q.correct.indexOf(i) >= 0;
      h += '<div class="dk-a' + (has ? '' : ' opt') + (ok ? ' ok' : '') + '" style="background:' + DV_COLORS[i] + '"><button type="button" class="dk-ck" title="Bonne réponse" onclick="dvEdTick(' + ci + ',' + qi + ',' + i + ')">' + (ok ? '✓' : '') + '</button><span class="dk-sh">' + DV_SHAPES[i] + '</span>' +
        '<input class="dk-ai" value="' + dvEsc(has ? q.choices[i] : '') + '" placeholder="Réponse ' + (i + 1) + (i > 1 ? ' (facultatif)' : '') + '" oninput="dvEdSlot(' + ci + ',' + qi + ',' + i + ',this.value)">' +
        ((has && i > 1 && i === q.choices.length - 1) ? '<button type="button" class="dk-x" title="Retirer cette réponse" onclick="dvEdDelChoice(' + ci + ',' + qi + ',' + i + ')">✕</button>' : '') + '</div>';
    }
    h += '</div><div class="dva-hint">Touche le rond ✓ d\'une réponse pour dire que c\'est la bonne. Aucune bonne réponse cochée = question d\'avis.</div>';
  }
  h += '<div class="dk-prop"><div class="dva-l" style="margin-top:0">⚙️ Propriétés</div><div class="dva-ch"><span class="dva-sh" style="background:#555">⏸</span><input class="dva-in" style="max-width:90px" value="' + (q.pauseAt ? dvFmt(q.pauseAt) : '') + '" onchange="dvEdPause(' + ci + ',' + qi + ',this.value)" placeholder="0:12"><span class="dva-hint" style="margin:0">« Pause &amp; devine » : le clip s\'arrête à ce moment, avant l\'action (facultatif)</span></div>' +
    '<button type="button" class="dva-mini" style="margin-top:8px;color:#c0392b" onclick="dvEdDelQ(' + ci + ',' + qi + ')">🗑 Supprimer cette question</button></div>';
  return h;
}
function dvEditorHtml() {
  var E = dvAdm.ed, X = E.extras || {}, g = X.goal || {}, npos = 0; E.clips.forEach(function (c) { if (c.positive) npos++; });
  var h = '<button type="button" class="dva-btn" onclick="dvEdClose()">← Retour à la liste</button><label class="dva-l">Titre du Replay</label><input class="dva-in" value="' + dvEsc(E.title) + '" oninput="dvEdTitle(this.value)" placeholder="Ex. Défense 0:6 — repli et communication">' +
    '<div class="dva-clip"><div id="dvk-gauge">' + dvGaugeInner(E) + '</div>' +
    '<label class="dva-l">Durée de la séance vidéo (minutes)</label><input type="number" min="1" class="dva-in" style="max-width:120px" value="' + (X.minutes || '') + '" oninput="dvEdX(\'minutes\',this.value);dvEdGauge()" placeholder="20"></div>' +
    '<div class="dva-clip"><b>🎮 Pour que ce soit fun</b>' +
    '<label class="dva-l">Dispo jusqu\'au (facultatif, sans obligation)</label><input type="date" class="dva-in" value="' + dvEsc(X.until || '') + '" onchange="dvEdX(\'until\',this.value)">' +
    '<label class="dva-l">Objectif du groupe : nombre de joueurs qui finissent le Replay</label><input type="number" min="0" class="dva-in" value="' + (g.n || '') + '" oninput="dvEdX(\'goaln\',this.value)" placeholder="Ex. 12 (laisse vide = pas d\'objectif)">' +
    '<label class="dva-l">Récompense si l\'objectif est atteint</label><input class="dva-in" value="' + dvEsc(g.text || '') + '" oninput="dvEdX(\'goalt\',this.value)" placeholder="Ex. Le groupe choisit le jeu de fin de séance">' +
    '<label class="dva-ok" style="margin-top:6px;"><input type="checkbox" ' + (X.vote === false ? '' : 'checked ') + 'onchange="dvEdX(\'vote\',this.checked)"> Vote « Action de la semaine » (s\'il y a au moins 2 clips ⭐)</label></div>';
  if (E.clips.length && !npos) h += '<div class="dva-hint">💡 Astuce : marque au moins un clip « ⭐ belle action » pour démarrer sur du positif.</div>';
  E.clips.forEach(function (c, ci) {
    h += '<div class="dva-clip"><div class="dva-clip-h"><b>🎬 Clip ' + (ci + 1) + '</b><span><button type="button" class="dva-mini" onclick="dvEdMoveClip(' + ci + ',-1)">↑</button><button type="button" class="dva-mini" onclick="dvEdMoveClip(' + ci + ',1)">↓</button><button type="button" class="dva-mini" onclick="dvEdDelClip(' + ci + ')">🗑</button></span></div>' +
      '<label class="dva-l">Titre du clip</label><input class="dva-in" value="' + dvEsc(c.title) + '" oninput="dvEdClipF(' + ci + ',\'title\',this.value)" placeholder="Ex. Montée de balle 2e période">' +
      '<label class="dva-l">Lien de la vidéo (Google Drive, Dropbox…)</label><input class="dva-in" value="' + dvEsc(c.url) + '" oninput="dvEdClipF(' + ci + ',\'url\',this.value)" placeholder="https://drive.google.com/file/d/…">' +
      '<label class="dva-l">Joueur concerné (facultatif)</label><input class="dva-in" value="' + dvEsc(c.player) + '" oninput="dvEdClipF(' + ci + ',\'player\',this.value)" placeholder="Ex. Hugo">' +
      '<label class="dva-ok" style="margin:4px 0 6px;"><input type="checkbox" ' + (c.positive ? 'checked ' : '') + 'onchange="dvEdPositive(' + ci + ',this.checked)"> ⭐ Belle action (à valoriser, peut être votée)</label>' +
      '<label class="dva-l">⏱ Temps prévu en séance (minutes : clip + questions + discussion)</label><input type="number" min="0" step="0.5" class="dva-in" style="max-width:120px" value="' + dvEsc(c.discuss == null ? '' : c.discuss) + '" oninput="dvEdClipF(' + ci + ',\'discuss\',this.value);dvEdGauge()" placeholder="3">' +
      '<label class="dva-l">📝 Mon mémo (jamais visible par les joueurs)</label><textarea class="dva-in" rows="2" oninput="dvEdMemo(' + ci + ',this.value)" placeholder="Ex. Montrer que le 1er relais décide de la défense.">' + dvEsc((E.memos || {})[c.id] || '') + '</textarea>' +
      dvQHtml(ci, c) + '</div>';
  });
  h += (E.clips.length < DV_MAXCLIPS ? '<button type="button" class="dva-btn" onclick="dvEdAddClip()">＋ Ajouter un clip</button>' : '<div class="dva-hint">5 clips maximum : un Replay doit rester court.</div>') +
    '<div class="dva-row" style="margin-top:14px;"><button type="button" class="dva-btn main" onclick="dvEdSave()">💾 Enregistrer</button></div>';
  return h;
}
// Mémos du coach : table à part (devoir_memos), lisible par les coachs seulement
async function dvSaveMemos(E) {
  try {
    var now = new Date().toISOString(), ids = E.clips.map(function (c) { return c.id; });
    var rows = E.clips.map(function (c) { return { devoir_id: E.id, clip_id: c.id, memo: String((E.memos || {})[c.id] || ''), updated_at: now }; });
    if (rows.length) {
      var r = await fetch(SB_URL + '/rest/v1/devoir_memos?on_conflict=devoir_id,clip_id', { method: 'POST', headers: dvCoachHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }), body: JSON.stringify(rows) });
      if (!r.ok) throw new Error('m');
    }
    var r2 = await fetch(SB_URL + '/rest/v1/devoir_memos?devoir_id=eq.' + E.id + (ids.length ? '&clip_id=not.in.(' + ids.join(',') + ')' : ''), { method: 'DELETE', headers: dvCoachHeaders() });
    if (!r2.ok) throw new Error('m');
    dvAdm.memos = dvAdm.memos.filter(function (m) { return m.devoir_id !== E.id; }).concat(rows);
    return true;
  } catch (e) { return false; }
}
async function dvEdSave() {
  var E = dvAdm.ed, title = String(E.title || '').replace(/^\s+|\s+$/g, '') || 'Replay sans titre', problems = [];
  E.clips.forEach(function (c) {   // réponses 3 et 4 facultatives : on retire celles restées vides à la fin ; temps prévu en nombre
    (c.questions || []).forEach(function (q) {
      if (q.type === 'free' || !q.choices) return;
      while (q.choices.length > 2 && !String(q.choices[q.choices.length - 1] || '').replace(/\s+/g, '')) q.choices.pop();
      q.correct = (q.correct || []).filter(function (x) { return x < q.choices.length; });
    });
    var dm = parseFloat(c.discuss); if (dm > 0) c.discuss = Math.round(dm * 10) / 10; else delete c.discuss;
  });
  E.clips.forEach(function (c, ci) {
    if (!String(c.url || '').replace(/\s+/g, '')) problems.push('Clip ' + (ci + 1) + ' : il manque le lien de la vidéo.');
    (c.questions || []).forEach(function (q, qi) {
      if (!String(q.text || '').replace(/\s+/g, '')) problems.push('Clip ' + (ci + 1) + ', question ' + (qi + 1) + ' : il manque le texte.');
      if (q.type !== 'free') { q.choices.forEach(function (x, i) { if (!String(x || '').replace(/\s+/g, '')) problems.push('Clip ' + (ci + 1) + ', question ' + (qi + 1) + ' : réponse ' + (i + 1) + ' vide.'); }); }
    });
  });
  if (problems.length) { alert(problems.slice(0, 4).join('\n')); return; }
  var X = E.extras || {}; if (X.goal && !X.goal.n) delete X.goal; if (!X.until) delete X.until; if (!(X.minutes > 0)) delete X.minutes;
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/devoirs?id=eq.' + E.id, { method: 'PATCH', headers: dvCoachHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ title: title, clips: E.clips, extras: X }) });
    if (!r.ok) throw new Error('x');
    var d = dvAdmById(E.id); if (d) { d.title = title; d.clips = JSON.parse(JSON.stringify(E.clips)); d.extras = JSON.parse(JSON.stringify(X)); }
    var memoOk = await dvSaveMemos(E);
    dvAdm.ed = null; dvAdm.msg = memoOk ? '✓ Enregistré. Pense à « Publier » pour que les joueurs le voient.' : '✓ Replay enregistré, mais les mémos n\'ont pas pu l\'être. Rouvre-le et réessaie.';
  } catch (e) { alert('Enregistrement impossible — réessaie.'); return; }
  dvAdminRender();
}

// ----- réponses -----
function dvResults(id) { dvAdm.res = id; dvAdm.ed = null; dvAdminRender(); }
function dvResBack() { dvAdm.res = null; dvAdminRender(); }
function dvAnon(on) { dvAdm.anon = !!on; dvAdminRender(); }
function dvPName(code) { for (var i = 0; i < dvAdm.players.length; i++) if (dvAdm.players[i].code === code) return dvAdm.players[i].name || code; return code; }
function dvResultsHtml(d) {
  if (!d) return '<button type="button" class="dva-btn" onclick="dvResBack()">← Retour</button>';
  var anon = dvAdm.anon, A = dvAdm.ans.filter(function (a) { return a.devoir_id === d.id; }), V = dvAdm.votes.filter(function (v) { return v.devoir_id === d.id; });
  var who = {}; A.forEach(function (a) { who[a.player_code] = 1; });
  var h = '<button type="button" class="dva-btn" onclick="dvResBack()">← Retour à la liste</button><div class="dva-t" style="margin:10px 0 4px;">' + dvEsc(d.title) + '</div>' +
    '<label class="dva-ok" style="margin-bottom:8px;display:inline-flex;gap:6px;"><input type="checkbox" ' + (anon ? 'checked ' : '') + 'onchange="dvAnon(this.checked)"> Mode projection (sans les noms)</label>' +
    '<div class="dva-s">' + Object.keys(who).length + '/' + dvAdm.players.length + ' joueur(s) ont répondu · ' + dvFinis(d) + ' ont tout fini.</div>';
  var pos = (d.clips || []).filter(function (c) { return c.positive; });
  if (pos.length >= 2) {
    h += '<div class="dva-clip"><b>⭐ Action de la semaine (' + V.length + ' vote' + (V.length > 1 ? 's' : '') + ')</b>' + pos.map(function (c) {
      var n = V.filter(function (v) { return v.clip_id === c.id; }).length, pc = V.length ? Math.round(100 * n / V.length) : 0;
      return '<div class="dva-bar"><div class="dva-bar-f" style="width:' + pc + '%;background:#D89E00"></div><span>' + dvEsc(c.title || 'Clip') + (c.player ? ' · ' + dvEsc(c.player) : '') + ' — ' + n + ' (' + pc + ' %)</span></div>';
    }).join('') + '</div>';
  }
  (d.clips || []).forEach(function (c, ci) {
    h += '<div class="dva-clip"><b>🎬 ' + dvEsc(c.title || 'Clip ' + (ci + 1)) + '</b>' + (c.positive ? ' ⭐' : '') + (c.player ? ' <small>🎯 ' + dvEsc(c.player) + '</small>' : '');
    (c.questions || []).forEach(function (q) {
      var R = A.filter(function (a) { return a.question_id === q.id; });
      h += '<div class="dva-q"><div class="dva-qt">' + dvEsc(q.text) + ' <small>(' + R.length + ' réponse' + (R.length > 1 ? 's' : '') + ')</small></div>';
      if (q.type === 'free') {
        h += R.length ? R.map(function (a) { return '<div class="dva-free">' + (anon ? '' : '<b>' + dvEsc(dvPName(a.player_code)) + ' : </b>') + dvEsc(a.answer && a.answer.l) + '</div>'; }).join('') : '<div class="dva-hint">Pas encore de réponse.</div>';
      } else {
        (q.choices || []).forEach(function (ch, i) {
          var pick = R.filter(function (a) { var v = a.answer && a.answer.v; return a.answer && a.answer.t === 'multi' ? (v || []).indexOf(i) >= 0 : v === i; });
          var pc = R.length ? Math.round(100 * pick.length / R.length) : 0, good = q.correct && q.correct.indexOf(i) >= 0;
          h += '<div class="dva-bar"><div class="dva-bar-f" style="width:' + pc + '%;background:' + DV_COLORS[i % 4] + '"></div><span>' + (good ? '✔ ' : '') + dvEsc(ch) + ' — ' + pick.length + ' (' + pc + ' %)' + (anon || !pick.length ? '' : ' · ' + pick.map(function (a) { return dvEsc(dvPName(a.player_code)); }).join(', ')) + '</span></div>';
        });
      }
      h += '</div>';
    });
    h += '</div>';
  });
  if (!anon) {
    var miss = dvAdm.players.filter(function (p) { return !who[p.code]; }).map(function (p) { return dvEsc(p.name || p.code); });
    h += '<div class="dva-hint" style="margin-top:10px;">Pas encore répondu : ' + (miss.length ? miss.join(', ') : 'personne 🎉') + '</div>';
  }
  return h;
}

// ============================== RÉGLAGES : clé Google ==============================
function dvKeyRender() {
  var el = document.getElementById('dvk-ui'); if (!el) return;
  el.innerHTML = '<label class="dva-l">Clé Google (pour lire les vidéos Drive du Replay)</label><div class="dva-row"><input id="dvk-in" class="dva-in" style="flex:1" value="' + dvEsc(dvKey()) + '" placeholder="AIza…"><button type="button" class="dva-btn main" onclick="dvKeySave()">Enregistrer</button></div>' +
    '<div class="dva-hint">C\'est un laissez-passer gratuit qui permet à l\'appli de lire tes vidéos Drive partagées « avec le lien ». Tu peux réutiliser la clé de ton outil d\'analyse vidéo (elle commence par AIza). Dans la console Google, restreins-la aux « sites web » (l\'adresse de ton appli) et à l\'API Google Drive seulement.</div><div id="dvk-msg" class="dva-hint"></div>';
}
async function dvKeySave() {
  var v = String((document.getElementById('dvk-in') || {}).value || '').replace(/\s+/g, ''), m = document.getElementById('dvk-msg');
  try {
    await ensureCoachSession();
    var r = await fetch(SB_URL + '/rest/v1/app_settings?on_conflict=key', { method: 'POST', headers: dvCoachHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }), body: JSON.stringify([{ key: 'drive_key', value: v, updated_at: new Date().toISOString() }]) });
    if (!r.ok) throw new Error('x');
    appSettings.drive_key = v; if (m) { m.style.color = 'var(--vert)'; m.textContent = '✓ Enregistrée.'; }
  } catch (e) { if (m) { m.style.color = '#ff6b6b'; m.textContent = 'Enregistrement impossible. Réessaie.'; } }
}

ejRegister({ id: 'devoirs', title: '🎬 ' + DV_NAME, desc: 'Clips à regarder + défis (quiz, points, badges)', box: 'ej-mod-devoirs', titleEl: 'ej-mod-devoirs-title' });
try { ejModulesRenderUi(); ejApplyLayout(); } catch (e) {}
