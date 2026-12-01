/*DATA*/
const NR = PUZ.length; let S;
function freshRound(p) { return { loc: Array(p.n).fill(0), cand: [...Array(p.n).keys()], used: 0, log: [], tilt: 0 }; }
function fresh() { return { v: 1, r: 0, R: PUZ.map(freshRound), ok: PUZ.map(() => false), pickMode: false, hint: null, found: PUZ.map(() => -1), done: false, miss: 0, hints: 0 }; }
const cur = () => S.R[S.r];
function coin(i, extra) { return '<button class="kn-c' + (extra || '') + (S.hint && S.hint.includes(i) ? ' hint' : '') + '" data-i="' + i + '" aria-label="नाणे ' + mr(i + 1) + '">' + mr(i + 1) + '</button>'; }
function render() {
  if (!S.done && S.ok[S.r] && !winning) { while (S.r < NR - 1 && S.ok[S.r]) S.r++; }
  const r = Math.min(S.r, NR - 1), p = PUZ[r], R = S.R[r], solved = S.ok[r];
  $('knStep').textContent = 'फेरी ' + mr(r + 1) + '/' + mr(NR); $('knDots').innerHTML = dotsHTML(NR, r, S.ok);
  $('knTask').innerHTML = '<b>' + mr(p.n) + ' नाणी</b>, त्यांतले एक खोटे (जड). फक्त <b>' + mr(p.w) + '</b> वेळा तोलून ते शोधा.';
  $('knLeft').textContent = 'तोलण्याच्या संधी: ' + mr(p.w - R.used) + '/' + mr(p.w);
  const at = k => R.loc.map((l, i) => l === k ? i : -1).filter(i => i >= 0);
  $('knPanL').innerHTML = at(1).map(i => coin(i)).join('');
  $('knPanR').innerHTML = at(2).map(i => coin(i)).join('');
  $('knTray').innerHTML = R.loc.map((l, i) => l === 0 ? coin(i, solved && S.found[r] === i ? ' fake' : '') : '<span class="kn-gap"></span>').join('');
  $('knBal').dataset.tilt = R.tilt;
  $('knLog').innerHTML = R.log.map((x, k) => '<li><b>' + mr(k + 1) + ')</b> ' + x.L.map(i => mr(i + 1)).join(', ') + ' <span>⚖</span> ' + x.R.map(i => mr(i + 1)).join(', ') + ' → <b>' +
    (x.res === 'L' ? 'डावे पारडे जड' : x.res === 'R' ? 'उजवे पारडे जड' : 'तोल बरोबर') + '</b></li>').join('');
  $('knLog').hidden = !R.log.length;
  $('knPick').textContent = S.pickMode ? '✕ निवड रद्द करा' : '🪙 हेच खोटे';
  $('knPick').classList.toggle('on', S.pickMode);
  $('game').classList.toggle('kn-picking', S.pickMode);
  $('knWeigh').disabled = solved || R.used >= p.w;
  $('knCtl').hidden = solved; $('knTools').hidden = solved;
  save();
}
let winning = false;
function say(t, c) { $('knMsg').textContent = t; $('knMsg').className = 'msg' + (c ? ' ' + c : ''); }
$('game').addEventListener('click', e => {
  const b = e.target.closest('.kn-c'); if (!b || S.done || S.ok[S.r]) return;
  const R = cur(), i = +b.dataset.i; TIMER.begin(); S.hint = null;
  if (S.pickMode) { declare(i); return; }
  R.loc[i] = (R.loc[i] + 1) % 3; R.tilt = 0; SFX.play('tap'); say(R.loc[i] === 1 ? 'नाणे डाव्या पारड्यात.' : R.loc[i] === 2 ? 'नाणे उजव्या पारड्यात.' : 'नाणे परत खाली.'); render();
});
$('knWeigh').addEventListener('click', () => {
  if (S.done || S.ok[S.r]) return; const R = cur(), p = PUZ[S.r]; TIMER.begin();
  const L = R.loc.map((l, i) => l === 1 ? i : -1).filter(i => i >= 0), Rt = R.loc.map((l, i) => l === 2 ? i : -1).filter(i => i >= 0);
  if (R.used >= p.w) { say('तोलण्याच्या संधी संपल्या. आता “हेच खोटे” दाबून नाणे निवडा.'); return; }
  if (!L.length || !Rt.length) { SFX.play('erase'); say('दोन्ही पारड्यांत नाणी ठेवा: नाण्यावर एकदा टॅप केले की डावीकडे, दोनदा केले की उजवीकडे.'); return; }
  if (L.length !== Rt.length) { SFX.play('erase'); say('दोन्ही पारड्यांत सारख्याच संख्येने नाणी ठेवा; नाहीतर तोलून काही कळणार नाही.'); return; }
  const cL = R.cand.filter(i => L.includes(i)), cR = R.cand.filter(i => Rt.includes(i)), cO = R.cand.filter(i => !L.includes(i) && !Rt.includes(i));
  let res = '=', next = cO;
  if (cL.length > next.length) { res = 'L'; next = cL; }
  if (cR.length > next.length) { res = 'R'; next = cR; }
  R.cand = next; R.used++; R.log.push({ L, R: Rt, res }); R.tilt = res === 'L' ? -1 : res === 'R' ? 1 : 0;
  SFX.play('ok'); say(res === '=' ? 'तोल बरोबर: दोन्ही पारड्यांतली सगळी नाणी खरी.' : (res === 'L' ? 'डावे पारडे खाली गेले.' : 'उजवे पारडे खाली गेले.')); render();
});
$('knBack').addEventListener('click', () => { if (S.done || S.ok[S.r]) return; const R = cur(); R.loc = R.loc.map(() => 0); R.tilt = 0; S.hint = null; SFX.play('erase'); say(''); render(); });
$('knPick').addEventListener('click', () => { if (S.done || S.ok[S.r]) return; S.pickMode = !S.pickMode; S.hint = null; SFX.play('tap'); say(S.pickMode ? 'खोटे वाटणाऱ्या नाण्यावर टॅप करा.' : ''); render(); });
function declare(i) {
  const R = cur(), p = PUZ[S.r]; S.pickMode = false;
  if (R.cand.length === 1 && R.cand[0] === i) { S.found[S.r] = i; R.loc = R.loc.map(() => 0); win(i); return; }
  SFX.play('wrong');
  say(R.cand.includes(i) ? 'हे नाणे खरे निघाले! तोलून खात्री केली नव्हती. फेरी पुन्हा सुरू करा.' : 'हे नाणे खरे आहे; तोलण्यातून ते आधीच कळले होते. फेरी पुन्हा सुरू करा.', 'bad');
  S.R[S.r] = freshRound(p); render();
}
function win(i) {
  S.ok[S.r] = true; winning = true; render(); say('बरोबर! नाणे क्रमांक ' + mr(i + 1) + ' खोटे आहे.', 'good');
  if (S.ok.every(Boolean)) { winning = false; finishAll(); return; }
  SFX.play('word');
  const was = S.r; setTimeout(() => { winning = false; if (S.r !== was || S.done) return; S.r = Math.min(S.r + 1, NR - 1); say(''); render(); scrollTo({ top: 0, behavior: 'smooth' }); }, 1600);
}
$('knHint').addEventListener('click', () => {
  if (S.done || S.ok[S.r]) return; const R = cur(); S.pickMode = false;
  S.hints++; TIMER.begin(); SFX.play('ok');
  if (R.cand.length === 1) { S.hint = R.cand.slice(); say('आता खोटे नाणे नक्की कळले आहे: पिवळ्या कडेचे. “हेच खोटे” दाबून ते निवडा.'); render(); return; }
  const k = Math.ceil(R.cand.length / 3), L = R.cand.slice(0, k), Rt = R.cand.slice(k, 2 * k);
  R.loc = R.loc.map((_, i) => L.includes(i) ? 1 : Rt.includes(i) ? 2 : 0); R.tilt = 0;
  say('संशयित नाण्यांचे तीन सारखे भाग करा: दोन भाग पारड्यांत, एक खाली. आता “तोला” दाबा.'); render();
});
function dotsHTML(n, cur, ok) { let h = '<span class="nx-dots" aria-hidden="true">'; for (let i = 0; i < n; i++) h += '<i class="' + (ok[i] ? 'ok' : (i === cur ? 'cur' : '')) + '"></i>'; return h + '</span>'; }
const BR = { isDone: () => !!S.done, ck: () => ({ mistakes: S.miss || 0, hints: S.hints || 0 }), result: () => RESULT() };
function RESULT() { const u = S.R.reduce((a, R) => a + R.used, 0); return { head: 'खोटी नाणी सापडली!', time: true,
  sub: 'तिन्ही फेऱ्यांत तराजूने खोटे नाणे शोधले. एकूण ' + mr(u) + ' वेळा तोलले.',
  stats: [[mr(NR) + '/' + mr(NR), 'फेऱ्या'], [mr(S.miss || 0), 'चुका'], [mr(S.hints || 0), 'मदत घेतली']],
  text: '⚖️ मी आजचे *खोटं नाणं* सोडवले!\n' + '🪙 तिन्ही फेऱ्यांत तराजूने खोटे नाणे शोधले · चुका: ' + mr(S.miss || 0) + '\n⏱ वेळ: ' + TIMER.words(TIMER.total()) + shareTail + SHARE.url() + shareEnd,
  card: { title: 'खोटं नाणं', big: mr(NR) + '/' + mr(NR), line: 'चुका: ' + mr(S.miss || 0) + ' · मदत: ' + mr(S.hints || 0) } }; }
