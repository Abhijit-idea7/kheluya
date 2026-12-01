# -*- coding: utf-8 -*-
"""चला खेळूया puzzle factory: builds dated puzzle files from the live templates.
Usage: python3 build.py   -> writes out/2026-12-DD-<type>.html for 8–31 Dec 2026"""
import os as _os
HERE = _os.path.dirname(_os.path.abspath(__file__))
import json, re, random, zlib, base64, sys, os
from collections import deque
sys.path.insert(0, HERE)
from pool import POOL, ak
import content as C

TPL = HERE + '/templates'
ENG = HERE + '/engines'
OUT = HERE + '/out'
os.makedirs(OUT, exist_ok=True)
J = lambda o: json.dumps(o, ensure_ascii=False)
MRD = str.maketrans('0123456789', '०१२३४५६७८९')
mr = lambda x: str(x).translate(MRD)
LEVEL = {'easy': ('सोपे', '३–५ मिनिटे', '3–5 min'), 'medium': ('मध्यम', '५–८ मिनिटे', '5–8 min'), 'hard': ('अवघड', '८–१२ मिनिटे', '8–12 min')}

def sub1(t, old, new, n=1):
    c = t.count(old)
    assert c == n, ('expected %d, found %d: %r' % (n, c, old[:80]))
    return t.replace(old, new)
def subre(t, pat, new, flags=re.S | re.M):
    m = list(re.finditer(pat, t, flags))
    assert len(m) == 1, ('regex %d matches: %r' % (len(m), pat[:60]))
    return t[:m[0].start()] + new + t[m[0].end():]
def line(t, prefix, new):
    return subre(t, r'^' + re.escape(prefix) + r'.*$', new, flags=re.M)
def shuffled(xs, seed, avoid=None):
    rnd = random.Random(seed); xs = list(xs)
    for _ in range(50):
        rnd.shuffle(xs)
        if avoid is None or xs[:len(avoid)] != avoid: break
    return xs

def meta(t, slug, date, level, names=None, about=None, keywords=None):
    lv, tmr, ten = LEVEL[level]
    m = re.search(r'<script type="application/json" id="ck-meta">\s*(\{.*?\})\s*</script>', t, re.S)
    if m:
        d = json.loads(m.group(1))
    else:
        d = dict(names or {})
    d.update({'type': slug, 'difficulty': level, 'time_mr': tmr, 'time_en': ten, 'live_date': date})
    if about: d['about_mr'], d['about_en'] = about
    if keywords: d['keywords'] = keywords
    order = ['type', 'name_mr', 'name_en', 'about_mr', 'about_en', 'difficulty', 'time_mr', 'time_en', 'keywords', 'live_date']
    d = {k: d[k] for k in order if k in d}
    blk = '<script type="application/json" id="ck-meta">\n' + json.dumps(d, ensure_ascii=False, indent=2) + '\n</script>'
    if m: t = t[:m.start()] + blk + t[m.end():]
    else: t = sub1(t, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' + blk)
    # level chip
    lab = lv
    if re.search(r'<span class="chips"><span class="chip">(सोपे|मध्यम|अवघड)</span>', t):
        t = re.sub(r'(<span class="chips"><span class="chip">)(सोपे|मध्यम|अवघड)(</span>)', r'\g<1>' + lab + r'\3', t, count=1)
    elif '<div class="statrow"><span class="chips"></span>' in t:
        t = sub1(t, '<div class="statrow"><span class="chips"></span>', '<div class="statrow"><span class="chips"><span class="chip">' + lab + '</span></span>')
    return t

def rekey(t, old, slug, date):
    new = 'ck-%s-%s' % (slug, date.replace('-', ''))
    assert old in t, old
    return t.replace('"' + old + '"', '"' + new + '"').replace("'" + old + "'", "'" + new + "'")

def tpl(name): return open(os.path.join(TPL, name + '.html'), encoding='utf-8').read()

# ------------------------------------------------------------------ repeat types
def b_olkha(date, level):
    t = tpl('olkha-pahu')
    rows = []
    for r in C.OLKHA:
        o = {'level': r['level'], 'cat': r['cat'], 'a': r['a'], 'd': r['d'], 'clue': r['clue'], 'fact': r['fact']}
        if r.get('words'): o['words'] = True
        rows.append('  ' + J(o))
    t = subre(t, r'^const ROUNDS = \[\n.*?\n\];$', 'const ROUNDS = [\n' + ',\n'.join(rows) + '\n];')
    t = sub1(t, 'result: () => ({', 'result: () => ({ hints: S.hintsUsed || 0,')
    t = rekey(t, 'ck-olkha', 'olkha-pahu', date)
    return meta(t, 'olkha-pahu', date, level, {'name_mr': 'ओळखा पाहू', 'name_en': 'Olkha Pahu', 'about_mr': 'गोंधळलेली अक्षरे जुळवून शब्द ओळखा.', 'about_en': 'Unscramble the letters to find the word.'}, keywords='unscramble olkha pahu words')

def b_matra(date, level):
    t = tpl('matra-sakhali')
    t = subre(t, r'^const LADDERS = \[\n.*?\n\];$', 'const LADDERS = ' + J(C.LADDERS) + ';')
    t = sub1(t, 'result: () => { const h = 3 - S.hints; return {', 'result: () => { const h = 3 - S.hints; return { hints: h,')
    t = rekey(t, 'ck-ladder', 'matra-sakhali', date)
    return meta(t, 'matra-sakhali', date, level, {'name_mr': 'मात्रा-साखळी', 'name_en': 'Matra Chain', 'about_mr': 'दर पायरीला एक अक्षर बदलून शब्दांची साखळी पूर्ण करा.', 'about_en': 'Change one letter per step to build a word chain.'}, keywords='word ladder matra sakhali')

def cw_from(path):
    d = json.load(open(path)); g, p = d['g'], d['p']
    return g, p

def b_shabdakode(date, level, path):
    t = tpl('shabdakode')
    g, p = cw_from(path)
    rows = ',\n'.join('  [' + ','.join("'" + x + "'" if x else 'null' for x in row) + ']' for row in g)
    t = subre(t, r'^const G = \[\n.*?\n\];$', 'const G = [\n' + rows + '\n];')
    clue = {}
    for w, r, c, dd in p: clue['%s%d,%d' % (dd, r, c)] = POOL[w]
    t = subre(t, r'^const CLUE = \{\n.*?\n\};$', 'const CLUE = {\n' + ',\n'.join("  '%s': %s" % (k, J(v)) for k, v in clue.items()) + '\n};')
    total = sum(x is not None for row in g for x in row)
    t = re.sub(r'(id="cwFill">)[०-९]+ / [०-९]+(<)', r'\g<1>० / ' + mr(total) + r'\2', t)
    t = rekey(t, re.search(r"store\.set\('(ck-cw-\d+)'", t).group(1), 'shabdakode', date)
    return meta(t, 'shabdakode', date, level)

def b_tarka(date, level):
    t = tpl('tarka-takta')
    t = line(t, 'const PUZ = ', 'const PUZ = ' + J(C.TARKA) + ', HINTS = 3;')
    t = rekey(t, 'ck-tarka-takta-20261126', 'tarka-takta', date)
    return meta(t, 'tarka-takta', date, level)

def b_mhaniche(date, level):
    t = tpl('mhaniche-aakde')
    t = line(t, 'const ITEMS = ', 'const ITEMS = ' + J(C.MHANICHE) + ';')
    t = subre(t, r'^const TRAY = \[[^\]]*\]', 'const TRAY = ' + J(C.MHANICHE_TRAY), flags=re.M)
    t = rekey(t, 'ck-mhaniche-aakde-20261120h', 'mhaniche-aakde', date)
    return meta(t, 'mhaniche-aakde', date, level)

def b_haravlele(date, level):
    t = tpl('haravlele-akshar')
    rows = [{'words': r['words'], 'ans': r['ans'], 'opts': r['opts'], 'a': r['opts'].index(r['ans'])} for r in C.HARAVLELE]
    t = line(t, 'const ROUNDS = ', 'const ROUNDS = ' + J(rows) + ';')
    t = sub1(t, "const ASK = 'तिन्ही शब्दांत कोणते एकच अक्षर हरवले आहे?';", "const ASK = 'चारही शब्दांत कोणते एकच अक्षर हरवले आहे?';")
    t = sub1(t, 'प्रत्येक फेरीत तीन शब्द आहेत. तिन्ही शब्दांतून एकच अक्षर गायब आहे.', 'प्रत्येक फेरीत चार शब्द आहेत. चारही शब्दांतून एकच अक्षर गायब आहे.')
    t = sub1(t, 'खालच्या सहा अक्षरांतून ते अक्षर टॅप करा.', 'खालच्या आठ अक्षरांतून ते अक्षर टॅप करा.')
    t = sub1(t, 'तेच अक्षर तिन्ही रिकाम्या जागी बसले, तरच उत्तर बरोबर.', 'तेच अक्षर चारही रिकाम्या जागी बसले, तरच उत्तर बरोबर.')
    t = rekey(t, 'ck-haravlele-akshar-20261116h', 'haravlele-akshar', date)
    return meta(t, 'haravlele-akshar', date, level)

def tiles_rounds(items, seed):
    out = []
    for i, it in enumerate(items):
        a, pool = it['a'], it['a'] + it['d']
        out.append(dict(it['extra'], a=a, pool=shuffled(pool, seed + i, avoid=a)))
    return out

def b_madhla(date, level):
    t = tpl('madhla-shabd')
    rows = tiles_rounds([{'a': a, 'd': d, 'extra': {'L': L, 'R': R, 'why': L + ''.join(a) + ' · ' + ''.join(a) + R}} for L, a, R, d in C.MADHLA], 1601)
    rows = [{'L': r['L'], 'R': r['R'], 'a': r['a'], 'pool': r['pool'], 'why': r['why']} for r in rows]
    t = line(t, 'const ROUNDS = ', 'const ROUNDS = ' + J(rows) + ';')
    t = rekey(t, 'ck-madhla-shabd-20261121h', 'madhla-shabd', date)
    return meta(t, 'madhla-shabd', date, level)

def b_riksha(date, level):
    t = tpl('riksha-kondi')
    B = json.load(open(HERE + '/data/rk.json'))
    t = line(t, 'const BOARDS = ', 'const BOARDS = ' + J(B) + ';')
    tot = sum(b['min'] for b in B)
    t = t.replace('mr(40)', 'mr(%d)' % tot)
    t = rekey(t, 'ck-riksha-kondi-20261123', 'riksha-kondi', date)
    return meta(t, 'riksha-kondi', date, level)

def b_perni(date, level, path):
    t = tpl('shabd-perni')
    g, p = cw_from(path)
    slots = [{'r': r, 'c': c, 'd': d, 'a': ak(w)} for w, r, c, d in p]
    longest = max(range(len(slots)), key=lambda i: (len(slots[i]['a']), -i))
    order = list(range(len(slots))); random.Random(zlib.crc32(date.encode())).shuffle(order)
    grid = [[1 if x else 0 for x in row] for row in g]
    t = line(t, 'const GRID = ', 'const GRID = %s, SLOTS = %s, GIVEN = %s, ORDER = %s, HINTS = 3;' % (J(grid), J(slots), J([longest]), J(order)))
    t = rekey(t, 'ck-shabd-perni-20261128', 'shabd-perni', date)
    return meta(t, 'shabd-perni', date, level)

def b_shodh(date, level):
    t = tpl('shabdashodh')
    d = json.load(open(HERE + '/data/gen1.json'))['ws']
    words = list(d['place'].keys())
    t = line(t, 'const GRID = ', 'const GRID = %s, WORDS = %s, PLACE = %s;' % (J(d['g']), J([ak(w) for w in words]), J(d['place'])))
    t = line(t, 'const THEME = ', 'const THEME = "भाज्या", HINTS = 3;')
    t = sub1(t, 'चौकटीत खालच्या यादीतले शब्द लपलेले आहेत: आडवे, उभे किंवा तिरके.', 'चौकटीत खालच्या यादीतले शब्द लपलेले आहेत: आडवे, उभे किंवा तिरके; सरळ किंवा उलटेही.')
    t = rekey(t, 'ck-shabdashodh-20261205', 'shabdashodh', date)
    return meta(t, 'shabdashodh', date, level)

def b_mhan(date, level):
    t = tpl('mhan-julva')
    rows = tiles_rounds([{'a': r['a'], 'd': r['d'], 'extra': {'mean': r['mean'], 'why': ' '.join(r['a'])}} for r in C.MHAN], 2001)
    rows = [{'mean': r['mean'], 'a': r['a'], 'pool': r['pool'], 'why': r['why']} for r in rows]
    t = line(t, 'const ROUNDS = ', 'const ROUNDS = ' + J(rows) + ';')
    t = rekey(t, 'ck-mhan-julva-20261206', 'mhan-julva', date)
    return meta(t, 'mhan-julva', date, level)

def b_vegla(date, level):
    t = tpl('vegla-shabd')
    rows = [{'opts': o, 'a': a, 'why': w} for o, a, w in C.VEGLA]
    t = line(t, 'const ROUNDS = ', 'const ROUNDS = ' + J(rows) + ';')
    t = sub1(t, 'प्रत्येक फेरीत चार शब्द आहेत. त्यांतले तीन एका गटात बसतात, एक बसत नाही.', 'प्रत्येक फेरीत पाच शब्द आहेत. त्यांतले चार एका गटात बसतात, एक बसत नाही.')
    t = rekey(t, 'ck-vegla-shabd-20261117h', 'vegla-shabd', date)
    return meta(t, 'vegla-shabd', date, level)

def b_chargat(date, level):
    t = tpl('char-gat')
    rows = ',\n'.join("  { name: %s, w: %s }" % (J(g['name']), J(g['w'])) for g in C.CHARGAT)
    t = subre(t, r'^const GROUPS = \[\n.*?\n\];$', 'const GROUPS = [\n' + rows + '\n];')
    t = sub1(t, 'आज सगळे शब्द पंढरीच्या वारीशी जोडलेले आहेत. नीट पहा: काही नावे व्यक्तीसारखी वाटतात, पण ती नद्यांची आहेत!',
             'आज दत्तजयंती: सगळे शब्द श्री दत्तात्रेयांशी जोडलेले आहेत. नीट पहा: काही ठिकाणांची नावे संतांच्या नावांसारखी वाटतात!')
    t = rekey(t, 'ck-groups-20261127', 'char-gat', date)
    return meta(t, 'char-gat', date, level)

def b_sudoku(date, level):
    t = tpl('akshar-sudoku')
    SYM = ['सु', 'धी', 'र', 'फ', 'ड', 'के']
    from gens import sd_solve
    d = json.load(open(HERE + '/data/sudoku.json'))
    t = line(t, 'const SYM = ', 'const SYM = ' + J(SYM) + ';')
    t = line(t, 'const TRAY = ', 'const TRAY = ' + J(shuffled(range(6), 77)) + ';')
    t = line(t, 'const PUZ = ', 'const PUZ = ' + json.dumps(d['puz']) + ';')
    t = line(t, 'const SOL = ', 'const SOL = ' + json.dumps(d['sol']) + ';')
    n = sum(x is not None for r in d['puz'] for x in r)
    t = sub1(t, 'हा सुडोकूच आहे, पण अंकांऐवजी सहा अक्षरे: पु, ल, दे, श, पां, डे.', 'हा सुडोकूच आहे, पण अंकांऐवजी सहा अक्षरे: ' + ', '.join(SYM) + '.')
    t = sub1(t, '<h3>पु. ल. देशपांडे!</h3>', '<h3>सुधीर फडके!</h3>')
    t = sub1(t, '<p>‘व्यक्ती आणि वल्ली’ आणि ‘बटाट्याची चाळ’ लिहिणारे महाराष्ट्राचे लाडके ‘भाई’ (१९१९–२०००).</p>', '<p>‘गीतरामायण’ संगीतबद्ध करून गाणारे महाराष्ट्राचे लाडके ‘बाबूजी’ (१९१९–२००२).</p>')
    t = sub1(t, "sub: 'लपलेले नाव: <b>पु. ल. देशपांडे</b><br>‘व्यक्ती आणि वल्ली’, ‘बटाट्याची चाळ’ लिहिणारे महाराष्ट्राचे लाडके ‘भाई’ (१९१९–२०००).',",
             "sub: 'लपलेले नाव: <b>सुधीर फडके</b><br>‘गीतरामायण’ संगीतबद्ध करून गाणारे महाराष्ट्राचे लाडके ‘बाबूजी’ (१९१९–२००२).',")
    t = sub1(t, '<span class="chip" id="sdFill">१२ / ३६</span>', '<span class="chip" id="sdFill">' + mr(n) + ' / ३६</span>')
    t = sub1(t, '<div class="meta"><span>मध्यम</span>', '<div class="meta"><span>' + LEVEL[level][0] + '</span>')
    t = sub1(t, 'isDone: () => !!SD.done, save: () => save(), render: () => render(),', 'isDone: () => !!SD.done, ck: () => ({ mistakes: SD.clashCount || 0, hints: 0 }), save: () => save(), render: () => render(),')
    t = sub1(t, "head: 'अक्षर-सुडोकू सुटला!', time: true,", "mistakes: SD.clashCount || 0, hints: 0, head: 'अक्षर-सुडोकू सुटला!', time: true,")
    t = rekey(t, 'ck-sd', 'akshar-sudoku', date)
    return meta(t, 'akshar-sudoku', date, level, {'name_mr': 'अक्षर-सुडोकू', 'name_en': 'Akshar Sudoku', 'about_mr': 'अक्षरांचे सुडोकू सोडवा आणि लपलेले नाव शोधा.', 'about_en': 'Solve a letter sudoku and reveal a hidden name.'}, keywords='sudoku akshar letters')

def b_madhukosh(date, level):
    t = tpl('madhukosh')
    M = C.MADHUKOSH
    t = line(t, 'const CENTER = ', 'const CENTER = ' + J(M['center']).replace('"', "'") + ';')
    t = line(t, 'const OUTER = ', 'const OUTER = ' + J(M['outer']).replace('"', "'") + ';')
    t = line(t, 'const WORDS = ', 'const WORDS = ' + J(M['words']).replace('"', "'") + ';')
    t = line(t, 'const EXTRA = ', 'const EXTRA = ' + J(M['extra']).replace('"', "'") + ';')
    allw = M['words'] + M['extra']
    for w in allw: assert all(x in M['outer'] + [M['center']] for x in ak(w)) and M['center'] in ak(w), w
    t = line(t, 'const SPLIT = ', 'const SPLIT = { ' + ', '.join("'%s':%s" % (w, J(ak(w)).replace('"', "'")) for w in allw) + ' };')
    t = rekey(t, 'ck-hive-20261129', 'madhukosh', date)
    return meta(t, 'madhukosh', date, level)

def b_sarakte(date, level):
    t = tpl('sarakte-chitra')
    GOAL = (1, 2, 3, 4, 5, 6, 7, 8, 0)
    dist = {GOAL: 0}; q = deque([GOAL])
    while q:
        s = q.popleft(); z = s.index(0); zr, zc = divmod(z, 3)
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = zr + dr, zc + dc
            if 0 <= nr < 3 and 0 <= nc < 3:
                b = list(s); j = nr * 3 + nc; b[z], b[j] = b[j], b[z]; b = tuple(b)
                if b not in dist: dist[b] = dist[s] + 1; q.append(b)
    rounds = []
    for k, (img, mn) in enumerate((('p1', 10), ('p2', 14))):
        cands = sorted(s for s, d in dist.items() if d == mn and s[8] != 0 and sum(s[i] == GOAL[i] for i in range(9)) <= 2)
        st = random.Random(31 + k).choice(cands)
        data = base64.b64encode(open(HERE + '/pics/%s.webp' % img, 'rb').read()).decode()
        rounds.append({'img': 'data:image/webp;base64,' + data, 'start': list(st), 'min': mn})
    t = line(t, 'const ROUNDS = ', 'const ROUNDS = ' + J(rounds) + ';')
    tot = sum(r['min'] for r in rounds)
    t = sub1(t, 'mr(34)', 'mr(%d)' % tot, n=2)
    t = sub1(t, "'किमान ३४ · मदत: '", "'किमान " + mr(tot) + " · मदत: '")
    t = rekey(t, 'ck-sarakte-chitra-20261202', 'sarakte-chitra', date)
    return meta(t, 'sarakte-chitra', date, level, about=('तुकडे सरकवून चित्र पुन्हा जुळवा: गावातले घर आणि संक्रांतीचे पतंग.', 'Slide the pieces to put the picture back together.'))

def b_bajar(date, level):
    t = tpl('bajar-hishob')
    t = line(t, 'const ROUNDS = ', 'const ROUNDS = ' + J(C.BAJAR) + ';')
    t = rekey(t, 'ck-bajar-hishob-20261204', 'bajar-hishob', date)
    return meta(t, 'bajar-hishob', date, level)

def b_mikon(date, level):
    t = tpl('mi-kon')
    rows = tiles_rounds([{'a': a, 'd': d, 'extra': {'q': q, 'why': w}} for q, a, d, w in C.MIKON], 3001)
    rows = [{'q': r['q'], 'a': r['a'], 'pool': r['pool'], 'why': r['why']} for r in rows]
    t = line(t, 'const ROUNDS = ', 'const ROUNDS = ' + J(rows) + ';')
    t = rekey(t, 'ck-mi-kon-20261207', 'mi-kon', date)
    return meta(t, 'mi-kon', date, level)

def b_pudhe(date, level):
    t = tpl('pudhe-kay')
    rows = [{'seq': s, 'opts': o, 'a': a, 'why': w} for s, o, a, w in C.PUDHE]
    t = line(t, 'const ROUNDS = ', 'const ROUNDS = ' + J(rows) + ';')
    t = rekey(t, 'ck-pudhe-kay-20261130', 'pudhe-kay', date)
    return meta(t, 'pudhe-kay', date, level)

# ------------------------------------------------------------------ new types on the shell
NEW = {
 'kaadi-halva': dict(name='काडी हलवा', en='Move the Matchstick', about=('एक-दोन काड्या हलवा आणि काड्यांनी लिहिलेले चुकीचे गणित बरोबर करा.', 'Move one or two matchsticks to make the matchstick sum correct.'),
   tag='काड्या हलवून गणित बरोबर करा. तुम्हीही खेळून पहा!', kw='matchstick puzzle kaadi halva maths',
   how=['काड्यांनी लिहिलेले एक चुकीचे गणित दिसेल. वर किती काड्या हलवायच्या ते लिहिलेले असते.', 'हलवायच्या काडीवर टॅप करा; ती उचलली जाते. मग फिकट दिसणाऱ्या रिकाम्या जागेवर टॅप करून ती ठेवा.', 'सांगितलेल्याच काड्या हलवून गणित बरोबर झाले की पुढचे कोडे.', 'अडलात तर "मदत" कोणती काडी हलवायची ते दाखवते. "पुन्हा सुरुवात" ने कोडे पहिल्यासारखे होते.']),
 'nadi-paar': dict(name='नदी पार', en='River Crossing', about=('नियम पाळत सगळ्यांना नावेतून नदीच्या पलीकडे न्या.', 'Ferry everyone across the river without breaking the rules.'),
   tag='नियम पाळत सगळ्यांना नदीपार न्या. तुम्हीही खेळून पहा!', kw='river crossing logic nadi paar',
   how=['सगळ्यांना नावेतून नदीच्या पलीकडच्या काठावर न्यायचे आहे. प्रत्येक कोड्याचे नियम वर दिलेले असतात.', 'काठावरच्या व्यक्तीवर किंवा प्राण्यावर टॅप करून नावेत बसवा; परत टॅप केले की उतरतो.', '"नाव सोडा" दाबले की नाव पलीकडे जाते. नाव कधीच रिकामी जात नाही.', 'नियम मोडला तर ती चाल मागे घेतली जाते. अडलात तर "मदत" पुढची चाल दाखवते.']),
 'ghadyal': dict(name='घड्याळाचे कोडे', en='Clock Puzzle', about=('गोष्ट वाचा, वेळेचा हिशोब करा आणि घड्याळात योग्य वेळ लावा.', 'Read the little story, work out the time and set it on the clock.'),
   tag='वेळेचा हिशोब करा आणि घड्याळ लावा. तुम्हीही खेळून पहा!', kw='clock time maths ghadyal',
   how=['प्रत्येक फेरीत एक छोटी गोष्ट आहे: गाडी कधी सुटली, प्रवास किती वेळाचा, वगैरे.', 'मनात वेळेचा हिशोब करा.', 'तास आणि मिनिटांची बटणे दाबून घड्याळाचे काटे फिरवा, मग "तपासा" दाबा.', 'अडलात तर "मदत" हिशोबाची पहिली पायरी दाखवते.']),
 'khota-nana': dict(name='खोटं नाणं', en='Find the Fake Coin', about=('तराजूत नाणी तोला आणि मोजक्या वजनांत खोटे (जड) नाणे ओळखा.', 'Weigh coins on the balance and find the heavier fake in a few weighings.'),
   tag='तराजूने खोटे नाणे शोधा. तुम्हीही खेळून पहा!', kw='fake coin balance logic khota nana',
   how=['नाण्यांपैकी एक नाणे खोटे आहे: ते बाकीच्यांपेक्षा थोडे जड आहे.', 'नाण्यावर टॅप करून ते डाव्या किंवा उजव्या पारड्यात ठेवा (एक टॅप डावीकडे, दुसरा उजवीकडे, तिसरा परत खाली), मग "तोला" दाबा.', 'वर दिलेल्या वजनांतच (उदा. नऊ नाणी, दोन वेळा) खोटे नाणे शोधा.', 'सापडले असे वाटले की "हेच खोटे" दाबून त्या नाण्यावर टॅप करा.']),
}
SHELL_TAIL = '''
function save() { store.set("%s", S); }
BR.save = () => save(); BR.render = () => render();
BR.state = () => S;
function finishAll(anim) { if (S.done) return; S.done = true; save(); brandFinish({ delay: 2300, anim }); }
function start(saved) {
  const st = store.get("%s");
  S = (saved && saved.S && saved.S.v === 1) ? saved.S : (st && st.v === 1 ? st : fresh());
  TIMER.attach(S, $('ckTime'), save);
  if (S.done) { TIMER.lock(); brandFill(); }
  render(); brandView();
}
'''
def b_new(slug, date, level, data):
    N = NEW[slug]; t = tpl('riksha-kondi')
    rd = lambda ext: open(os.path.join(ENG, slug + ext), encoding='utf-8').read()
    t = t.replace('रिक्षा कोंडी', N['name'])
    t = sub1(t, 'अडकलेल्या रिक्षाला वाट करून द्या. तुम्हीही खेळून पहा!', N['tag'], n=2)
    t = subre(t, r'^#game \{ width: 100%; \}\n.*?^\.rk-stat \{[^\n]*\}\n', rd('.css'))
    t = subre(t, r'<div class="how" id="howBox" hidden><b>कसे खेळायचे\?</b><ul>.*?</ul></div>', '<div class="how" id="howBox" hidden><b>कसे खेळायचे?</b><ul>' + ''.join('<li>' + h + '</li>' for h in N['how']) + '</ul></div>')
    t = subre(t, r'(<button class="btn ghost" id="backDone" hidden>← निकालाकडे परत</button>\n).*?(\n  </section>\n</div>)', lambda m: None) if False else t
    m = re.search(r'(<button class="btn ghost" id="backDone" hidden>← निकालाकडे परत</button>\n)(.*?)(  </section>\n</div>)', t, re.S)
    t = t[:m.end(1)] + rd('.body.html') + t[m.start(3):]
    key = 'ck-%s-%s' % (slug, date.replace('-', ''))
    js = rd('.js').replace('/*DATA*/', 'const PUZ = ' + J(data) + ';') + SHELL_TAIL % (key, key)
    m = re.search(r'^const BOARDS = .*?(?=^window\.claude\?\.hot\?\.snapshot)', t, re.S | re.M)
    t = t[:m.start()] + js + '\n' + t[m.end():]
    d = {'name_mr': N['name'], 'name_en': N['en'], 'about_mr': N['about'][0], 'about_en': N['about'][1]}
    t = re.sub(r'<script type="application/json" id="ck-meta">.*?</script>', lambda m: '<script type="application/json" id="ck-meta">\n' + json.dumps(dict(type=slug, **d), ensure_ascii=False) + '\n</script>', t, count=1, flags=re.S)
    return meta(t, slug, date, level, keywords=N['kw'])

def kaadi_data():
    d = json.load(open(HERE + '/data/gen1.json'))
    pick1 = ['8+1=6', '5+0=6', '9-2=6', '74+2=70']; pick2 = ['3+6=1', '1+6=3']
    byk = {x['start']: x for x in d['k1'] + d['k2']}
    out = []
    for s in pick1 + pick2:
        x = byk[s]; out.append({'start': s, 'goal': x['goal'], 'k': 1 if s in pick1 else 2, 'src': x['src'], 'dst': x['dst']})
    return out

PLAN = [
 ('2026-12-08', 'kaadi-halva', 'medium'), ('2026-12-09', 'olkha-pahu', 'medium'), ('2026-12-10', 'matra-sakhali', 'medium'),
 ('2026-12-11', 'shabdakode', 'medium'), ('2026-12-12', 'tarka-takta', 'hard'), ('2026-12-13', 'mhaniche-aakde', 'hard'),
 ('2026-12-14', 'haravlele-akshar', 'easy'), ('2026-12-15', 'nadi-paar', 'medium'), ('2026-12-16', 'madhla-shabd', 'medium'),
 ('2026-12-17', 'riksha-kondi', 'medium'), ('2026-12-18', 'shabd-perni', 'medium'), ('2026-12-19', 'shabdashodh', 'hard'),
 ('2026-12-20', 'mhan-julva', 'hard'), ('2026-12-21', 'ghadyal', 'easy'), ('2026-12-22', 'vegla-shabd', 'medium'),
 ('2026-12-23', 'char-gat', 'medium'), ('2026-12-24', 'shabdakode', 'medium'), ('2026-12-25', 'khota-nana', 'medium'),
 ('2026-12-26', 'akshar-sudoku', 'hard'), ('2026-12-27', 'madhukosh', 'hard'), ('2026-12-28', 'sarakte-chitra', 'easy'),
 ('2026-12-29', 'bajar-hishob', 'medium'), ('2026-12-30', 'mi-kon', 'medium'), ('2026-12-31', 'pudhe-kay', 'medium'),
]
def build(date, slug, level):
    f = {
      'olkha-pahu': b_olkha, 'matra-sakhali': b_matra, 'tarka-takta': b_tarka, 'mhaniche-aakde': b_mhaniche,
      'haravlele-akshar': b_haravlele, 'madhla-shabd': b_madhla, 'riksha-kondi': b_riksha, 'shabdashodh': b_shodh,
      'mhan-julva': b_mhan, 'vegla-shabd': b_vegla, 'char-gat': b_chargat, 'akshar-sudoku': b_sudoku, 'madhukosh': b_madhukosh,
      'sarakte-chitra': b_sarakte, 'bajar-hishob': b_bajar, 'mi-kon': b_mikon, 'pudhe-kay': b_pudhe}
    if slug == 'shabdakode': return b_shabdakode(date, level, HERE + '/data/cw1.json' if date == '2026-12-11' else HERE + '/data/cw2.json')
    if slug == 'shabd-perni': return b_perni(date, level, HERE + '/data/pe1.json')
    if slug == 'kaadi-halva': return b_new(slug, date, level, kaadi_data())
    if slug == 'nadi-paar': return b_new(slug, date, level, C.NADI)
    if slug == 'ghadyal': return b_new(slug, date, level, C.GHADYAL)
    if slug == 'khota-nana': return b_new(slug, date, level, C.KHOTA)
    return f[slug](date, level)

if __name__ == '__main__':
    only = sys.argv[1:]
    for date, slug, level in PLAN:
        if only and slug not in only and date not in only: continue
        t = build(date, slug, level)
        p = os.path.join(OUT, '%s-%s.html' % (date, slug))
        open(p, 'w', encoding='utf-8').write(t)
        print('ok', os.path.basename(p), len(t))
