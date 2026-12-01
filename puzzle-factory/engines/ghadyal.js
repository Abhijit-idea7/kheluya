/*DATA*/
const NR = PUZ.length; let S;
function fresh() { return { v: 1, r: 0, t: PUZ.map(() => [12, 0]), ok: PUZ.map(() => false), shown: PUZ.map(() => false), done: false, miss: 0, hints: 0 }; }
const two = n => String(n).padStart(2, '0');
function face() {
  let h = '<circle cx="100" cy="100" r="94" class="gd-rim"/><circle cx="100" cy="100" r="86" class="gd-face"/>';
  for (let i = 0; i < 60; i++) { const a = i * 6 * Math.PI / 180, r1 = i % 5 ? 80 : 75, r2 = 85;
    h += '<line x1="' + (100 + r1 * Math.sin(a)).toFixed(1) + '" y1="' + (100 - r1 * Math.cos(a)).toFixed(1) + '" x2="' + (100 + r2 * Math.sin(a)).toFixed(1) + '" y2="' + (100 - r2 * Math.cos(a)).toFixed(1) + '" class="' + (i % 5 ? 'gd-tk' : 'gd-tk5') + '"/>'; }
  for (let n = 1; n <= 12; n++) { const a = n * 30 * Math.PI / 180;
    h += '<text x="' + (100 + 63 * Math.sin(a)).toFixed(1) + '" y="' + (100 - 63 * Math.cos(a) + 7).toFixed(1) + '" class="gd-n">' + mr(n) + '</text>'; }
  return h;
}
const FACE = face();
function render() {
  if (!S.done && S.ok[S.r] && !winning) { while (S.r < NR - 1 && S.ok[S.r]) S.r++; }
  const r = Math.min(S.r, NR - 1), [hh, mm] = S.t[r], solved = S.ok[r];
  $('gdStep').textContent = 'प्रश्न ' + mr(r + 1) + '/' + mr(NR); $('gdDots').innerHTML = dotsHTML(NR, r, S.ok);
  $('gdQ').textContent = PUZ[r].q;
  const ha = ((hh % 12) * 30 + mm * 0.5), ma = mm * 6;
  $('gdClock').innerHTML = FACE +
    '<line x1="100" y1="100" x2="100" y2="52" class="gd-h" transform="rotate(' + ha + ' 100 100)"/>' +
    '<line x1="100" y1="100" x2="100" y2="26" class="gd-m" transform="rotate(' + ma + ' 100 100)"/><circle cx="100" cy="100" r="6" class="gd-pin"/>';
  $('gdTime').textContent = mr(hh + ':' + two(mm));
  $('gdClock').classList.toggle('solved', solved);
  $('gdStepTxt').hidden = !S.shown[r]; $('gdStepTxt').textContent = '💡 ' + PUZ[r].step;
  $('gdCtl').hidden = solved; $('gdTools').hidden = solved;
  save();
}
let winning = false;
function say(t, c) { $('gdMsg').textContent = t; $('gdMsg').className = 'msg' + (c ? ' ' + c : ''); }
function setT(dh, dm) {
  if (S.done || S.ok[S.r]) return; TIMER.begin();
  let [h, m] = S.t[S.r];
  if (dm) { m += dm; if (m >= 60) { m -= 60; h = h % 12 + 1; } if (m < 0) { m += 60; h = h === 1 ? 12 : h - 1; } }
  if (dh) { h += dh; if (h > 12) h = 1; if (h < 1) h = 12; }
  S.t[S.r] = [h, m]; SFX.play('key'); say(''); render();
}
$('gdHp').addEventListener('click', () => setT(1, 0)); $('gdHm').addEventListener('click', () => setT(-1, 0));
$('gdMp').addEventListener('click', () => setT(0, 5)); $('gdMm').addEventListener('click', () => setT(0, -5));
$('gdCheck').addEventListener('click', () => {
  if (S.done || S.ok[S.r]) return; TIMER.begin();
  const [h, m] = S.t[S.r], p = PUZ[S.r];
  if (h === p.h && m === p.m) {
    S.ok[S.r] = true; winning = true; render(); say('बरोबर! ' + mr(p.h + ':' + two(p.m)), 'good');
    if (S.ok.every(Boolean)) { winning = false; finishAll(); return; }
    SFX.play(S.ok.filter(Boolean).length === Math.ceil(NR / 2) ? 'half' : 'word');
    const was = S.r; setTimeout(() => { winning = false; if (S.r !== was || S.done) return; S.r = Math.min(S.r + 1, NR - 1); say(''); render(); scrollTo({ top: 0, behavior: 'smooth' }); }, 1500);
    return;
  }
  SFX.play('wrong'); say('ही वेळ बरोबर नाही. पुन्हा हिशोब करून पाहा.', 'bad');
});
$('gdHint').addEventListener('click', () => {
  if (S.done || S.ok[S.r] || S.shown[S.r]) return;
  S.shown[S.r] = true; S.hints++; TIMER.begin(); SFX.play('ok'); render();
});
function dotsHTML(n, cur, ok) { let h = '<span class="nx-dots" aria-hidden="true">'; for (let i = 0; i < n; i++) h += '<i class="' + (ok[i] ? 'ok' : (i === cur ? 'cur' : '')) + '"></i>'; return h + '</span>'; }
const BR = { isDone: () => !!S.done, ck: () => ({ mistakes: S.miss || 0, hints: S.hints || 0 }), result: () => RESULT() };
function RESULT() { return { head: 'वेळेचा हिशोब पक्का!', time: true,
  sub: 'सगळ्या ' + mr(NR) + ' प्रश्नांची वेळ घड्याळात अचूक लावली.',
  stats: [[mr(NR) + '/' + mr(NR), 'प्रश्न'], [mr(S.miss || 0), 'चुका'], [mr(S.hints || 0), 'मदत घेतली']],
  text: '🕰️ मी आजचे *घड्याळाचे कोडे* सोडवले!\n' + '⏰ ' + mr(NR) + ' प्रश्नांची वेळ अचूक लावली · चुका: ' + mr(S.miss || 0) + '\n⏱ वेळ: ' + TIMER.words(TIMER.total()) + shareTail + SHARE.url() + shareEnd,
  card: { title: 'घड्याळाचे कोडे', big: mr(NR) + '/' + mr(NR), line: 'चुका: ' + mr(S.miss || 0) + ' · मदत: ' + mr(S.hints || 0) } }; }
