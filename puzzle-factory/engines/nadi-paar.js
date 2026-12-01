/*DATA*/
const TOK = {
  ftgg: [{ id: 'f', ic: '👨‍🌾', l: 'शेतकरी' }, { id: 't', ic: '🐅', l: 'वाघ' }, { id: 'g', ic: '🐐', l: 'बकरी' }, { id: 'h', ic: '🌾', l: 'गवत' }],
  sc: [{ id: 's1', ic: '🙏', l: 'साधू' }, { id: 's2', ic: '🙏', l: 'साधू' }, { id: 's3', ic: '🙏', l: 'साधू' }, { id: 'c1', ic: '🦹', l: 'चोर' }, { id: 'c2', ic: '🦹', l: 'चोर' }, { id: 'c3', ic: '🦹', l: 'चोर' }]
};
const NR = PUZ.length; let S;
function freshRound(p) { const side = {}; TOK[p.kind].forEach(t => side[t.id] = 0); return { side, boat: 0, inb: [], cross: 0 }; }
function fresh() { return { v: 1, r: 0, R: PUZ.map(freshRound), ok: PUZ.map(() => false), hint: null, done: false, miss: 0, hints: 0 }; }
const cur = () => S.R[S.r], P = () => PUZ[S.r];
function unsafe(kind, side) {
  if (kind === 'ftgg') {
    for (const b of [0, 1]) { if (side.f === b) continue;
      if (side.t === b && side.g === b) return 'शेतकरी नसताना वाघाने बकरीवर झडप घातली!';
      if (side.g === b && side.h === b) return 'शेतकरी नसताना बकरीने गवत खाल्ले!'; }
    return null;
  }
  for (const b of [0, 1]) { let s = 0, c = 0; for (const id in side) if (side[id] === b) { if (id[0] === 's') s++; else c++; }
    if (s > 0 && c > s) return (b ? 'पलीकडच्या' : 'अलीकडच्या') + ' काठावर चोर साधूंपेक्षा जास्त झाले; त्यांनी साधूंना लुटले!'; }
  return null;
}
function render() {
  if (!S.done && S.ok[S.r] && !winning) { while (S.r < NR - 1 && S.ok[S.r]) S.r++; }
  const r = Math.min(S.r, NR - 1), p = PUZ[r], R = S.R[r], solved = S.ok[r];
  $('npStep').textContent = 'कोडे ' + mr(r + 1) + '/' + mr(NR); $('npDots').innerHTML = dotsHTML(NR, r, S.ok);
  $('npTitle').textContent = p.title;
  $('npRules').innerHTML = p.rules.map(x => '<li>' + x + '</li>').join('');
  $('npMoves').textContent = 'फेऱ्या: ' + mr(R.cross); $('npMin').textContent = 'किमान: ' + mr(p.min);
  const tok = t => '<button class="np-t' + (S.hint && S.hint.includes(t.id) ? ' hint' : '') + '" data-id="' + t.id + '" aria-label="' + t.l + '"><span class="ic">' + t.ic + '</span><span class="lb">' + t.l + '</span></button>';
  const T = TOK[p.kind];
  $('npL').innerHTML = T.filter(t => R.side[t.id] === 0 && !R.inb.includes(t.id)).map(tok).join('');
  $('npR').innerHTML = T.filter(t => R.side[t.id] === 1 && !R.inb.includes(t.id)).map(tok).join('');
  $('npBoat').innerHTML = R.inb.map(id => tok(T.find(t => t.id === id))).join('') || '<span class="np-empty">नाव रिकामी</span>';
  $('npBoatWrap').classList.toggle('right', R.boat === 1);
  $('npGo').textContent = R.boat === 0 ? 'नाव सोडा ➜' : '⬅ नाव सोडा';
  $('npGo').disabled = solved || !R.inb.length;
  $('npTools').hidden = solved; $('npGo').hidden = solved;
  save();
}
let winning = false;
function say(t, c) { $('npMsg').textContent = t; $('npMsg').className = 'msg' + (c ? ' ' + c : ''); }
$('npScene').addEventListener('click', e => {
  const b = e.target.closest('[data-id]'); if (!b || S.done || S.ok[S.r]) return;
  const R = cur(), id = b.dataset.id; TIMER.begin(); S.hint = null;
  if (R.inb.includes(id)) { R.inb = R.inb.filter(x => x !== id); SFX.play('tap'); say(''); render(); return; }
  if (R.side[id] !== R.boat) { SFX.play('erase'); say('नाव दुसऱ्या काठावर आहे. आधी नाव इकडे आणा.'); return; }
  if (R.inb.length >= 2) { SFX.play('erase'); say('नावेत दोघांपेक्षा जास्त जण बसत नाहीत.'); return; }
  R.inb.push(id); SFX.play('key'); say(''); render();
});
$('npGo').addEventListener('click', () => {
  if (S.done || S.ok[S.r]) return; const R = cur(), p = P(); TIMER.begin();
  if (!R.inb.length) return;
  if (p.kind === 'ftgg' && !R.inb.includes('f')) { SFX.play('erase'); say('नाव फक्त शेतकरीच चालवतो. शेतकऱ्याला नावेत बसवा.'); return; }
  const before = JSON.stringify(R);
  R.boat = 1 - R.boat; R.inb.forEach(id => R.side[id] = R.boat); R.cross++;
  const bad = unsafe(p.kind, R.side);
  if (bad) { Object.assign(R, JSON.parse(before)); SFX.play('wrong'); say(bad + ' ही फेरी रद्द; दुसरा विचार करा.', 'bad'); render(); return; }
  R.inb = []; S.hint = null; SFX.play('tap');
  if (Object.values(R.side).every(v => v === 1)) { win(); return; }
  say(''); render();
});
function win() {
  S.ok[S.r] = true; S.hint = null; winning = true; render();
  say('सगळे सुखरूप पलीकडे पोहोचले!', 'good');
  if (S.ok.every(Boolean)) { winning = false; finishAll(); return; }
  SFX.play('word');
  const was = S.r; setTimeout(() => { winning = false; if (S.r !== was || S.done) return; S.r = Math.min(S.r + 1, NR - 1); say('पुढचे कोडे'); render(); scrollTo({ top: 0, behavior: 'smooth' }); }, 1600);
}
$('npReset').addEventListener('click', () => { if (S.done || S.ok[S.r]) return; S.R[S.r] = freshRound(P()); S.hint = null; SFX.play('erase'); say(''); render(); });
function plan(kind, side, boat) {
  // breadth-first search from the current state (boat empty); returns passengers of the next crossing
  const T = TOK[kind].map(t => t.id), key = (sd, b) => T.map(id => sd[id]).join('') + b;
  const start = { sd: Object.assign({}, side), b: boat }, seen = new Map([[key(side, boat), null]]), q = [start];
  const groups = sd => { const here = T.filter(id => sd.sd[id] === sd.b), out = [];
    for (let i = 0; i < here.length; i++) { out.push([here[i]]); for (let j = i + 1; j < here.length; j++) out.push([here[i], here[j]]); } return out; };
  while (q.length) {
    const s = q.shift();
    if (T.every(id => s.sd[id] === 1)) { let k = key(s.sd, s.b), first = null; while (seen.get(k)) { first = seen.get(k).g; k = seen.get(k).k; } return first; }
    for (const g of groups(s)) {
      if (kind === 'ftgg' && !g.includes('f')) continue;
      const sd = Object.assign({}, s.sd); g.forEach(id => sd[id] = 1 - s.b);
      if (unsafe(kind, sd)) continue;
      const k = key(sd, 1 - s.b); if (seen.has(k)) continue;
      seen.set(k, { k: key(s.sd, s.b), g }); q.push({ sd, b: 1 - s.b });
    }
  }
  return null;
}
$('npHint').addEventListener('click', () => {
  if (S.done || S.ok[S.r]) return; const R = cur(); R.inb = [];
  const g = plan(P().kind, R.side, R.boat); if (!g) return;
  S.hint = g; S.hints++; TIMER.begin(); SFX.play('ok');
  say('पिवळ्या कडेच्या ' + (g.length === 1 ? 'व्यक्तीला' : 'दोघांना') + ' नावेत बसवा आणि नाव सोडा.'); render();
});
function dotsHTML(n, cur, ok) { let h = '<span class="nx-dots" aria-hidden="true">'; for (let i = 0; i < n; i++) h += '<i class="' + (ok[i] ? 'ok' : (i === cur ? 'cur' : '')) + '"></i>'; return h + '</span>'; }
const BR = { isDone: () => !!S.done, ck: () => ({ mistakes: S.miss || 0, hints: S.hints || 0 }), result: () => RESULT() };
function RESULT() { const m = S.R.reduce((a, R) => a + R.cross, 0), mn = PUZ.reduce((a, p) => a + p.min, 0); return { head: 'सगळे सुखरूप पलीकडे!', time: true,
  sub: 'तुम्ही ' + mr(m) + ' फेऱ्यांमध्ये दोन्ही कोडी सोडवली. कमीत कमी ' + mr(mn) + ' फेऱ्या लागतात.',
  stats: [[mr(m), 'फेऱ्या'], [mr(S.miss || 0), 'चुका'], [mr(S.hints || 0), 'मदत घेतली']],
  text: '⛵ मी आजचे *नदी पार* सोडवले!\n' + '🚣 ' + mr(m) + ' फेऱ्यांमध्ये सगळ्यांना सुखरूप पलीकडे नेले (किमान ' + mr(mn) + ')' + '\n⏱ वेळ: ' + TIMER.words(TIMER.total()) + shareTail + SHARE.url() + shareEnd,
  card: { title: 'नदी पार', big: mr(m) + ' फेऱ्या', line: 'किमान ' + mr(mn) + ' · चुका: ' + mr(S.miss || 0) } }; }
