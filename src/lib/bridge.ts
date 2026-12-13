/**
 * The small script placed at the top of every puzzle the site shows.
 * It gives the puzzle a `window.CK` object and reports back to the site:
 *   CK.started()                              first tap (also detected automatically)
 *   CK.completed({ time_ms, mistakes, hints }) solved (also detected from brandFinish())
 *   CK.shared('whatsapp' | 'facebook' | 'instagram' | 'copy' | 'native')
 *   CK.link                                   the short link to put in share messages
 * Share buttons are also detected automatically from WhatsApp / Facebook / Instagram links.
 */
/** Saved-progress keys shared by every puzzle (player settings), never prefixed. */
export const SHARED_STORAGE_KEYS = ['ck-sound', 'sk-big'];

export function bridgeScript(shortLink: string, storagePrefix = ''): string {
  const js = `(function(){
  if (window.CK) return;
  // Each puzzle gets its own saved-progress space (e.g. "p12:sk-cw"), so next week's edition of a
  // puzzle type never opens with last week's progress. Settings in SHARED stay common to all puzzles.
  (function(prefix, shared){
    if (!prefix) return;
    try {
      var P = Storage.prototype, g = P.getItem, st = P.setItem, rm = P.removeItem;
      var k = function(key){ key = String(key); return shared.indexOf(key) >= 0 ? key : prefix + key; };
      P.getItem = function(key){ return g.call(this, k(key)); };
      P.setItem = function(key, value){ return st.call(this, k(key), value); };
      P.removeItem = function(key){ return rm.call(this, k(key)); };
      P.clear = function(){ var own = [];
        for (var i = 0; i < this.length; i++) { var x = this.key(i); if (x && x.indexOf(prefix) === 0) own.push(x); }
        for (var j = 0; j < own.length; j++) rm.call(this, own[j]); };
    } catch(e) {}
  })(${JSON.stringify(storagePrefix)}, ${JSON.stringify(SHARED_STORAGE_KEYS)});
  var post = function(m){ m.__ck = 1; try { parent.postMessage(m, '*'); } catch(e) {} };
  var started = false, done = false, explicitShareAt = 0;
  function start(){ if (started) return; started = true; post({ type: 'started' }); }
  function chan(u){ u = String(u || '');
    if (/wa\\.me|whatsapp/i.test(u)) return 'whatsapp';
    if (/facebook\\.com|fb\\.me/i.test(u)) return 'facebook';
    if (/instagram/i.test(u)) return 'instagram';
    return null; }
  var lastShareAt = 0;
  function autoShare(c){ var now = Date.now();
    if (!c || now - explicitShareAt < 1500 || now - lastShareAt < 1500) return;
    lastShareAt = now; post({ type: 'shared', channel: c }); }
  function later(c){ setTimeout(function(){ autoShare(c); }, 0); }
  function readStats(){ var o = {};
    try { if (typeof TIMER !== 'undefined' && TIMER && TIMER.total) o.time_ms = Math.round(TIMER.total()); } catch(e) {}
    try { if (typeof BR !== 'undefined' && BR && BR.result) { var r = BR.result() || {};
      if (o.time_ms == null && typeof r.time_ms === 'number') o.time_ms = r.time_ms;
      if (typeof r.mistakes === 'number') o.mistakes = r.mistakes;
      if (typeof r.hints === 'number') o.hints = r.hints; } } catch(e) {}
    return o; }
  window.CK = {
    link: ${JSON.stringify(shortLink)},
    started: start,
    completed: function(d){ if (done) return; done = true; d = d || {}; var s = readStats();
      post({ type: 'completed', time_ms: d.time_ms != null ? d.time_ms : s.time_ms,
             mistakes: d.mistakes != null ? d.mistakes : s.mistakes, hints: d.hints != null ? d.hints : s.hints }); },
    shared: function(c){ explicitShareAt = Date.now(); post({ type: 'shared', channel: c || 'other' }); }
  };
  // "पुढचे कोडे" card from the site: placed under the puzzle's share block (or pinned at the bottom).
  function go(to){ try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch(e) {}
    post({ type: 'navigate', to: to }); }
  // After finishing: one big "आणखी खेळा" (a random unplayed puzzle), a small "सर्व कोडी" link and the
  // WhatsApp community. Placed right under the result, above the (smaller) share buttons. No countdown.
  window.addEventListener('message', function(e){
    var d = e.data; if (e.source !== parent || !d || d.__ckHost !== 1 || (d.type !== 'next' && d.type !== 'join')) return;
    if (!document.getElementById('ck-next-css')) {
      var st = document.createElement('style'); st.id = 'ck-next-css';
      st.textContent = '.ck-next{box-sizing:border-box;width:100%;margin:14px 0 10px;padding:14px;background:#FFFAF0;color:#10233F;border:2px solid #10233F;border-radius:18px;box-shadow:0 4px 0 #10233F;font-family:Mukta,"Baloo 2",system-ui,sans-serif;text-align:center}' +
        '.ck-next.pin{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);width:min(94vw,440px);z-index:2147483646}' +
        '.ck-next-k{font-weight:700;font-size:18px;line-height:1.3;margin:0 0 10px;display:flex;justify-content:center;align-items:center;gap:8px}' +
        '.ck-next-go{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:68px;border:3px solid #10233F;border-radius:18px;background:#F39200;color:#10233F;box-shadow:0 4px 0 #10233F;font:800 26px Mukta,"Baloo 2",sans-serif;cursor:pointer}' +
        '.ck-next-go:active{transform:translateY(2px);box-shadow:0 2px 0 #10233F}' +
        '.ck-next-more{display:block;margin:10px auto 0;min-height:44px;background:none;border:0;color:#10233F;font:700 18px Mukta,sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
        '.ck-join{margin-top:10px;padding-top:10px;border-top:2px dashed #D9D0BB}.ck-join.only{margin-top:0;padding-top:0;border-top:0}' +
        '.ck-join-go{display:flex;align-items:center;justify-content:center;gap:8px;min-height:46px;border:2px solid #10233F;border-radius:14px;background:#1DA851;color:#fff;box-shadow:0 2px 0 #10233F;font:700 17px Mukta,"Baloo 2",sans-serif;text-decoration:none}' +
        '.ck-shop{margin-top:10px;padding:10px 10px 8px;border-top:2px dashed #D9D0BB;display:flex;align-items:center;gap:10px;text-align:left}' +
        '.ck-shop img{width:44px;height:58px;object-fit:contain;border-radius:6px;background:#F3ECDD;flex:none}' +
        '.ck-shop-t{flex:1;min-width:0;font:600 16px/1.3 Mukta,sans-serif;color:#10233F}' +
        '.ck-shop-go{flex:none;min-height:42px;padding:0 12px;border:2px solid #10233F;border-radius:12px;background:#fff;color:#10233F;font:700 16px Mukta,sans-serif;cursor:pointer}' +
        '.ck-shop-no{display:block;margin:2px auto 0;min-height:32px;background:none;border:0;color:#10233F;opacity:.6;font:600 14px Mukta,sans-serif;text-decoration:underline;cursor:pointer}' +
        '.ck-next-x{width:36px;height:36px;border-radius:10px;border:2px solid #10233F;background:#fff;color:#10233F;font-weight:800;cursor:pointer}' +
        // The puzzle's own share buttons: smaller, so "आणखी खेळा" stands out
        '.cks{min-height:44px!important;padding:5px 4px!important;font-size:13px!important;gap:2px!important;box-shadow:0 2px 0 #10233f!important}.cks svg{width:19px!important;height:19px!important}' +
        '.cks-h{font-size:15px!important}.cks-link{min-height:38px!important;font-size:14px!important}';
      document.head.appendChild(st);
    }
    var old = document.getElementById('ck-next'); if (old) old.remove();
    var box = document.createElement('div'); box.id = 'ck-next'; box.className = 'ck-next';
    var k = document.createElement('div'); k.className = 'ck-next-k'; var kt = document.createElement('span'); kt.textContent = String(d.kicker || ''); k.appendChild(kt);
    if (d.kicker) box.appendChild(k);
    if (d.type === 'next') {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ck-next-go'; b.textContent = '▶ ' + String(d.cta || '');
      b.onclick = function(){ go(String(d.to)); }; box.appendChild(b);
      if (d.more) { var m = document.createElement('button'); m.type = 'button'; m.className = 'ck-next-more'; m.textContent = String(d.more);
        m.onclick = function(){ go('/kodi'); }; box.appendChild(m); }
    }
    if (d.shop && String(d.shop.to).indexOf('/dukan/') === 0) {
      var sw = document.createElement('div');
      var sr = document.createElement('div'); sr.className = 'ck-shop';
      if (d.shop.img) { var si = document.createElement('img'); si.src = String(d.shop.img); si.alt = ''; si.loading = 'lazy'; sr.appendChild(si); }
      var stt = document.createElement('div'); stt.className = 'ck-shop-t'; stt.textContent = String(d.shop.text || ''); sr.appendChild(stt);
      var sg = document.createElement('button'); sg.type = 'button'; sg.className = 'ck-shop-go'; sg.textContent = String(d.shop.cta || '');
      sg.onclick = function(){ go(String(d.shop.to)); }; sr.appendChild(sg); sw.appendChild(sr);
      var sn = document.createElement('button'); sn.type = 'button'; sn.className = 'ck-shop-no'; sn.textContent = String(d.shop.no || '');
      sn.onclick = function(){ post({ type: 'shopNo' }); sw.remove(); }; sw.appendChild(sn);
      box.appendChild(sw);
    }
    if (d.join && String(d.join.href).indexOf('https://chat.whatsapp.com/') === 0) {
      var j = document.createElement('div'); j.className = 'ck-join' + (d.type === 'join' && !d.kicker ? ' only' : '');
      var ja = document.createElement('a'); ja.className = 'ck-join-go'; ja.href = String(d.join.href); ja.target = '_blank'; ja.rel = 'noopener';
      ja.textContent = String(d.join.cta || ''); j.appendChild(ja); box.appendChild(j);
    }
    var share = document.getElementById('dShareBox');
    var anchor = document.getElementById('dNote');
    if (share && share.parentNode) share.parentNode.insertBefore(box, share);
    else if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
    else {
      box.className += ' pin';
      var x = document.createElement('button'); x.type = 'button'; x.className = 'ck-next-x'; x.textContent = '✕'; x.setAttribute('aria-label', String(d.close || 'Close'));
      x.onclick = function(){ box.remove(); }; k.appendChild(x); if (!d.kicker) box.insertBefore(k, box.firstChild);
      (document.body || document.documentElement).appendChild(box);
    }
  });
  // Messages from the site, shown inside the puzzle so they are visible in full screen too.
  window.addEventListener('message', function(e){
    var d = e.data; if (e.source !== parent || !d || d.__ckHost !== 1 || d.type !== 'toast') return;
    var old = document.getElementById('ck-toast'); if (old) old.remove();
    var box = document.createElement('div'); box.id = 'ck-toast'; box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483647;width:min(92vw,440px);box-sizing:border-box;display:flex;align-items:center;gap:12px;padding:12px 12px 12px 16px;background:#DDF0DA;color:#10233F;border:3px solid #10233F;border-radius:18px;box-shadow:0 5px 0 #10233F;font-family:Mukta,"Baloo 2",sans-serif;line-height:1.3;text-align:left';
    var txt = document.createElement('div'); txt.style.cssText = 'flex:1;min-width:0';
    var t1 = document.createElement('div'); t1.style.cssText = 'font-weight:800;font-size:20px'; t1.textContent = String(d.title || '');
    txt.appendChild(t1);
    if (d.sub) { var t2 = document.createElement('div'); t2.style.cssText = 'font-size:17px;margin-top:2px'; t2.textContent = String(d.sub); txt.appendChild(t2); }
    var x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', String(d.close || 'Close')); x.textContent = '\u2715';
    x.style.cssText = 'flex:none;width:44px;height:44px;border-radius:12px;border:3px solid #10233F;background:#FFFAF0;color:#10233F;font-size:20px;font-weight:800;cursor:pointer';
    x.onclick = function(){ box.remove(); };
    box.appendChild(txt); box.appendChild(x);
    (document.body || document.documentElement).appendChild(box);
  });
  document.addEventListener('pointerdown', start, true);
  document.addEventListener('keydown', start, true);
  function hookFinish(){ var f = window.brandFinish;
    if (typeof f === 'function' && !f.__ck) {
      var w = function(){ var r = f.apply(this, arguments); setTimeout(function(){ window.CK.completed(); }, 60); return r; };
      w.__ck = 1; window.brandFinish = w; } }
  document.addEventListener('DOMContentLoaded', hookFinish);
  window.addEventListener('load', hookFinish);
  // A puzzle finished earlier and reopened redraws its end screen without brandFinish(): ask it directly.
  function checkRestored(){ try { if (done) return;
      if (typeof BR !== 'undefined' && BR && typeof BR.isDone === 'function' && BR.isDone()) { done = true; post({ type: 'completed', restored: true }); } } catch(e) {} }
  window.addEventListener('load', function(){ setTimeout(checkRestored, 400); });
  var wo = window.open;
  window.open = function(u){ later(chan(u)); return wo.apply(window, arguments); };
  // Runs after the puzzle's own click handlers (which may fill in the link at tap time).
  window.addEventListener('click', function(e){
    var el = e.target && e.target.closest ? e.target.closest('a,button,[role=button]') : null; if (!el) return;
    var h = el.tagName === 'A' ? (el.getAttribute('href') || '') : '';
    var external = /^(https?:|whatsapp:|intent:|fb:|instagram:)/i.test(h);
    var c = /ck-join-go/.test(String(el.className)) ? null : // joining the community is not a share
      (chan(h) || chan(el.textContent) || chan(el.getAttribute('aria-label')) || chan(el.id) || chan(el.className));
    if (external && !e.defaultPrevented) { e.preventDefault(); wo.call(window, el.href, '_blank', 'noopener'); }
    if (c) autoShare(c);
  });
  // WhatsApp button at the end: share the result picture (made by the site) with the message.
  var cardFile = null, cardText = '', getText = null, hostCanShare = false;
  function note(t){ diag.last = t;
    // written straight into the site page's storage, so it survives the page reloading after WhatsApp
    try { var L = parent.localStorage, log = JSON.parse(L.getItem('ck-diag-log') || '[]');
      log.push(new Date().toTimeString().slice(0, 8) + ' frame: ' + t); L.setItem('ck-diag-log', JSON.stringify(log.slice(-8))); } catch(e) {} }
  var diag = window.__ckDiag = { host: null, hooked: false, mountSeen: false, cardAsked: false, cardReady: false, coarse: null, canShare: null, last: '' };
  function hookShare(){ try { if (typeof SHARE === 'undefined' || !SHARE || SHARE.__ck) return;
      var mk = SHARE.makeCard, mt = SHARE.mount;
      if (typeof mk === 'function') SHARE.makeCard = function(o){ o = o || {};
        diag.cardAsked = true;
        try { post({ type: 'card', o: { title: String(o.title || ''), time: String(o.time || ''), big: String(o.big || ''), line: String(o.line || '') } }); } catch(e) {}
        return mk.apply(this, arguments); };
      if (typeof mt === 'function') SHARE.mount = function(box, gt){ diag.mountSeen = true; if (typeof gt === 'function') getText = gt; return mt.apply(this, arguments); };
      SHARE.__ck = 1; diag.hooked = true; } catch(e) { diag.last = 'hook error: ' + e; } }
  document.addEventListener('DOMContentLoaded', hookShare);
  window.addEventListener('load', hookShare);
  window.addEventListener('message', function(e){
    var d = e.data; if (e.source !== parent || !d || d.__ckHost !== 1) return;
    if (d.type === 'hostShare') { hostCanShare = !!d.ok; diag.host = hostCanShare; return; }
    if (d.type !== 'card') return;
    try { cardFile = new File([d.blob], 'chala-kheluya.png', { type: 'image/png' }); cardText = String(d.text || ''); diag.cardReady = true; } catch(err) { cardFile = null; diag.last = 'file error: ' + err; } });
  function waText(){ var t = ''; try { if (getText) t = String(getText() || ''); } catch(e) {} if (!t) t = cardText;
    var l = window.CK.link, tg = l + (l.indexOf('?') >= 0 ? '&' : '?') + 's=wa';
    return t.indexOf(l) >= 0 ? t.split(l).join(tg) : t + '\\n' + tg; }
  document.addEventListener('click', function(e){
    var el = e.target && e.target.closest ? e.target.closest('.cks.wa') : null; if (!el) return;
    note('tap seen: card ' + (cardFile ? 'ready' : 'missing') + ', site can share ' + hostCanShare);
    var coarse = false; try { coarse = matchMedia('(pointer: coarse)').matches; } catch(x) {}
    diag.coarse = coarse;
    if (!coarse) { note('tap: computer, plain link'); return; } // computers keep the plain WhatsApp link
    var text = waText();
    var here = false;
    try { here = !!cardFile && !!navigator.canShare && navigator.canShare({ files: [cardFile] }); } catch(x) {}
    diag.canShare = here;
    if (!here && !hostCanShare) { note('tap: plain link (no picture sharing)'); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    window.CK.shared('whatsapp');
    // Ask the site page to share (it makes the picture itself if the puzzle did not)
    function viaSite(why){ note('tap: site shares (' + why + ')'); post({ type: 'waShare', text: text }); }
    if (!here) { viaSite('frame cannot'); return; }
    note('tap: sharing picture');
    navigator.share({ files: [cardFile], text: text }).then(function(){ note('frame: shared picture'); }).catch(function(err){
      if (err && err.name === 'AbortError') { note('share closed'); return; }
      if (hostCanShare) { viaSite('frame failed: ' + (err && err.name)); return; }
      note('share failed: ' + (err && err.name));
      try { wo.call(window, 'https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); } catch(x) {}
    });
  }, true);
  try { if (navigator.share) { var ns = navigator.share.bind(navigator);
    navigator.share = function(d){ later('native'); return ns(d); }; } } catch(e) {}
  try { if (navigator.clipboard && navigator.clipboard.writeText) { var cw = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = function(t){ later('copy'); return cw(t); }; } } catch(e) {}
})();`;
  return `<script>${js}</script>`;
}

/** Put <base> (so sounds/images load from the puzzle's folder) and the bridge at the top of <head>. */
export function preparePuzzleHtml(html: string, folderUrl: string, shortLink: string, storagePrefix = ''): string {
  // Puzzles built to the Puzzle Standard v1 read SHARE_URL; inside the site they cannot see their own
  // address, so hand them the puzzle's short link.
  html = html.replace(/const SHARE_URL = (['"])\1;/, "const SHARE_URL = (window.CK && window.CK.link) || '';");
  const head = `<base href="${folderUrl.replace(/"/g, '%22')}/">${bridgeScript(shortLink, storagePrefix)}`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => `${m}${head}`);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${head}</head>`);
  return `<!doctype html><html><head>${head}</head><body>${html}</body></html>`;
}
