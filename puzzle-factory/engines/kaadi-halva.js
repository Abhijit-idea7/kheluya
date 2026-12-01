/*DATA*/
const SEGS = { d: 'abcdefg', o: 'hv' };
const PAT = { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
const OPS = { '+': 'hv', '-': 'h' };
const NR = PUZ.length; let S;
const kindOf = ch => /\d/.test(ch) ? 'd' : (ch === '=' ? 'e' : 'o');
function glyphs(s) { return [...s].map(ch => kindOf(ch) === 'd' ? PAT[ch] : (kindOf(ch) === 'o' ? OPS[ch] : '')); }
const KINDS = PUZ.map(p => [...p.start].map(kindOf));
function fresh() { return { v: 1, r: 0, g: PUZ.map(p => glyphs(p.start)), ok: PUZ.map(() => false), pick: null, hint: null, done: false, miss: 0, hints: 0, mv: PUZ.map(() => 0) }; }
const srt = s => [...s].sort().join('');
function text(r, g) {
  let t = '';
  for (let i = 0; i < g.length; i++) {
    const k = KINDS[r][i], s = srt(g[i]);
    if (k === 'd') { const d = Object.keys(PAT).find(x => PAT[x] === s); if (d === undefined) return null; t += d; }
    else if (k === 'o') { if (s === 'hv') t += '+'; else if (s === 'h') t += '-'; else return null; }
    else t += '=';
  }
  return t;
}
function valid(t) {
  if (!t) return false; const m = t.match(/^(\d+)([+-])(\d+)=(\d+)$/); if (!m) return false;
  if ([m[1], m[3], m[4]].some(x => x.length > 1 && x[0] === '0')) return false;
  return (m[2] === '+' ? +m[1] + +m[3] : +m[1] - +m[3]) === +m[4];
}
function displaced(r) { const o = glyphs(PUZ[r].start); let n = 0; o.forEach((s, i) => { for (const c of s) if (!S.g[r][i].includes(c)) n++; }); return n; }
const W = { d: 64, o: 56, e: 56 };
function segLine(k, s) {
  if (k === 'd') return { a: [10, 6, 50, 6], b: [54, 10, 54, 50], c: [54, 56, 54, 96], d: [10, 100, 50, 100], e: [6, 56, 6, 96], f: [6, 10, 6, 50], g: [10, 53, 50, 53] }[s];
  return { h: [8, 53, 46, 53], v: [27, 34, 27, 72] }[s];
}
function stick(x1, y1, x2, y2, cls, attrs) {
  return '<g class="kh-s ' + cls + '" ' + attrs + '><line class="hit" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>' +
    '<line class="wood" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/><circle class="head" cx="' + x2 + '" cy="' + y2 + '" r="5.5"/></g>';
}
function render() {
  if (!S.done && S.ok[S.r] && !winning) { while (S.r < NR - 1 && S.ok[S.r]) S.r++; }
  const r = Math.min(S.r, NR - 1), g = S.g[r], solved = S.ok[r], K = KINDS[r];
  $('khStep').textContent = 'गणित ' + mr(r + 1) + '/' + mr(NR); $('khDots').innerHTML = dotsHTML(NR, r, S.ok);
  $('khRule').textContent = PUZ[r].k === 1 ? 'फक्त एक काडी हलवून गणित बरोबर करा.' : 'दोन काड्या हलवून गणित बरोबर करा.';
  let x = 6, h = '';
  K.forEach((k, i) => {
    if (k === 'e') { h += '<g transform="translate(' + x + ',0)">' + stick(10, 44, 46, 44, 'fixed', '') + stick(10, 62, 46, 62, 'fixed', '') + '</g>'; x += W.e; return; }
    h += '<g transform="translate(' + x + ',0)">';
    for (const s of SEGS[k]) {
      const [x1, y1, x2, y2] = segLine(k, s), on = g[i].includes(s);
      const isPick = S.pick && S.pick[0] === i && S.pick[1] === s;
      const hs = S.hint && ((S.hint[0][0] === i && S.hint[0][1] === s) ? ' hsrc' : (S.hint[1][0] === i && S.hint[1][1] === s ? ' hdst' : ''));
      h += stick(x1, y1, x2, y2, (on ? 'on' : 'off') + (isPick ? ' pick' : '') + (hs || '') + (S.pick && !on ? ' can' : ''), 'data-g="' + i + '" data-s="' + s + '"');
    }
    h += '</g>'; x += W[k];
  });
  $('khBoard').setAttribute('viewBox', '0 -4 ' + (x + 6) + ' 112');
  $('khBoard').innerHTML = h;
  $('khBoard').classList.toggle('solved', solved);
  $('khTools').hidden = solved;
  save();
}
let winning = false;
function say(t, c) { $('khMsg').textContent = t; $('khMsg').className = 'msg' + (c ? ' ' + c : ''); }
$('khBoard').addEventListener('click', e => {
  const el = e.target.closest('[data-g]'); if (!el || S.done || S.ok[S.r]) return;
  const r = S.r, i = +el.dataset.g, s = el.dataset.s, on = S.g[r][i].includes(s);
  TIMER.begin();
  if (on) { S.pick = (S.pick && S.pick[0] === i && S.pick[1] === s) ? null : [i, s]; SFX.play('tap'); say(S.pick ? 'आता ही काडी जिथे ठेवायची त्या फिकट जागेवर टॅप करा.' : ''); render(); return; }
  if (!S.pick) { SFX.play('erase'); say('आधी हलवायची काडी टॅप करा.'); return; }
  const [pi, ps] = S.pick;
  S.g[r][pi] = S.g[r][pi].replace(ps, ''); S.g[r][i] += s;
  if (displaced(r) > PUZ[r].k) { S.g[r][i] = S.g[r][i].replace(s, ''); S.g[r][pi] += ps; SFX.play('erase');
    say(PUZ[r].k === 1 ? 'फक्त एकच काडी हलवायची आहे. आधी हलवलेली काडी तिच्या जागी परत ठेवा.' : 'फक्त दोनच काड्या हलवायच्या आहेत. आधी एखादी काडी परत ठेवा.'); render(); return; }
  S.pick = null; S.hint = null; S.mv[r]++; SFX.play('key');
  if (displaced(r) === PUZ[r].k) {
    const t = text(r, S.g[r]);
    if (valid(t)) { win(t); return; }
    SFX.play('wrong'); say('गणित अजून बरोबर नाही. काडी परत ठेवून दुसरा विचार करा.', 'bad');
  } else say('');
  render();
});
function win(t) {
  S.ok[S.r] = true; S.pick = null; S.hint = null; winning = true; render();
  say('बरोबर! ' + mr(t.replace(/-/g, ' − ').replace(/\+/g, ' + ').replace('=', ' = ')), 'good');
  if (S.ok.every(Boolean)) { winning = false; finishAll(); return; }
  SFX.play(S.ok.filter(Boolean).length === Math.ceil(NR / 2) ? 'half' : 'word');
  const was = S.r; setTimeout(() => { winning = false; if (S.r !== was || S.done) return; S.r = Math.min(S.r + 1, NR - 1); say(''); render(); }, 1600);
}
$('khReset').addEventListener('click', () => { if (S.done || S.ok[S.r]) return; S.g[S.r] = glyphs(PUZ[S.r].start); S.pick = null; S.hint = null; SFX.play('erase'); say(''); render(); });
$('khHint').addEventListener('click', () => {
  if (S.done || S.ok[S.r]) return; const r = S.r, P = PUZ[r];
  const good = (gi, s, present) => S.g[r][gi].includes(s) === present;
  // any stick moved that is not part of the answer? start over first
  const o = glyphs(P.start), srcs = P.src.map(x => x.join()), dsts = P.dst.map(x => x.join());
  let off = false; o.forEach((s0, i) => { for (const c of 'abcdefghv') { const was = s0.includes(c), now = S.g[r][i].includes(c);
    if (was && !now && !srcs.includes(i + ',' + c)) off = true; if (!was && now && !dsts.includes(i + ',' + c)) off = true; } });
  if (off) S.g[r] = glyphs(P.start);
  let k = 0; while (k < P.src.length && !good(P.src[k][0], P.src[k][1], true) && good(P.dst[k][0], P.dst[k][1], true)) k++;
  if (k >= P.src.length) return;
  S.hint = [P.src[k], P.dst[k]]; S.pick = null; S.hints++; TIMER.begin(); SFX.play('ok');
  say((off ? 'गणित पहिल्यासारखे केले. ' : '') + 'लाल कडेची काडी उचलून पिवळ्या जागी ठेवा.'); render();
});
function dotsHTML(n, cur, ok) { let h = '<span class="nx-dots" aria-hidden="true">'; for (let i = 0; i < n; i++) h += '<i class="' + (ok[i] ? 'ok' : (i === cur ? 'cur' : '')) + '"></i>'; return h + '</span>'; }
const BR = { isDone: () => !!S.done, ck: () => ({ mistakes: S.miss || 0, hints: S.hints || 0 }), result: () => RESULT() };
function RESULT() { return { head: 'सगळी गणिते बरोबर!', time: true,
  sub: 'काड्या हलवून ' + mr(NR) + ' गणिते दुरुस्त केली.<br>' + PUZ.map(p => mr(p.goal.replace(/-/g, ' − ').replace(/\+/g, ' + ').replace('=', ' = '))).join(' · '),
  stats: [[mr(NR) + '/' + mr(NR), 'गणिते'], [mr(S.miss || 0), 'चुकीचे प्रयत्न'], [mr(S.hints || 0), 'मदत घेतली']],
  text: '🔥 मी आजचे *काडी हलवा* सोडवले!\n' + '🧮 ' + mr(NR) + ' गणिते काड्या हलवून बरोबर केली · मदत: ' + mr(S.hints || 0) + '\n⏱ वेळ: ' + TIMER.words(TIMER.total()) + shareTail + SHARE.url() + shareEnd,
  card: { title: 'काडी हलवा', big: mr(NR) + '/' + mr(NR), line: 'चुका: ' + mr(S.miss || 0) + ' · मदत: ' + mr(S.hints || 0) } }; }
