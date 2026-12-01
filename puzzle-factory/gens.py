"""Generators and checkers for the December set. Each function is deterministic (seeded)."""
import os as _os
HERE = _os.path.dirname(_os.path.abspath(__file__))
import random, itertools, json, sys
from collections import deque
sys.path.insert(0, HERE)
from pool import ak

# ---------------- अक्षर-सुडोकू (6x6, 2x3 boxes, first row = hidden name) ----------------
def sd_box(r, c): return (r // 2) * 2 + c // 3
def sd_solve(g, limit=2):
    g = [row[:] for row in g]; sols = []
    def ok(r, c, v):
        if v in g[r]: return False
        if any(g[i][c] == v for i in range(6)): return False
        b = sd_box(r, c)
        return not any(g[i][j] == v for i in range(6) for j in range(6) if sd_box(i, j) == b)
    def rec():
        for r in range(6):
            for c in range(6):
                if g[r][c] is None:
                    for v in range(6):
                        if ok(r, c, v):
                            g[r][c] = v; rec(); g[r][c] = None
                            if len(sols) >= limit: return
                    return
        sols.append([row[:] for row in g])
    rec(); return sols

def sudoku(seed, givens=11):
    rnd = random.Random(seed)
    while True:
        g = [list(range(6))] + [[None] * 6 for _ in range(5)]
        sols = sd_solve(g, limit=50)
        sol = rnd.choice(sols)
        cells = [(r, c) for r in range(1, 6) for c in range(6)]
        rnd.shuffle(cells)
        puz = [[None] * 6] + [row[:] for row in sol[1:]]
        for r, c in cells:
            keep = puz[r][c]; puz[r][c] = None
            if len(sd_solve(puz)) != 1: puz[r][c] = keep
        n = sum(x is not None for row in puz for x in row)
        if n <= givens: return puz, sol

# ---------------- शब्दशोध (10x10, 8 directions, each word exactly once) ----------------
DIRS = [(0, 1), (1, 0), (1, 1), (-1, 1), (0, -1), (-1, 0), (-1, -1), (1, -1)]
def wordsearch(words, seed, n=10):
    rnd = random.Random(seed)
    A = [ak(w) for w in words]
    bag = [x for a in A for x in a]
    for attempt in range(5000):
        g = [[None] * n for _ in range(n)]; place = {}
        order = sorted(range(len(A)), key=lambda i: -len(A[i]))
        okall = True
        for i in order:
            a = A[i]; spots = []
            for d in DIRS:
                for r in range(n):
                    for c in range(n):
                        er, ec = r + d[0] * (len(a) - 1), c + d[1] * (len(a) - 1)
                        if not (0 <= er < n and 0 <= ec < n): continue
                        cells = [(r + d[0] * k, c + d[1] * k) for k in range(len(a))]
                        if all(g[x][y] in (None, a[k]) for k, (x, y) in enumerate(cells)):
                            spots.append(cells)
            if not spots: okall = False; break
            # spread directions: prefer each direction roughly equally
            cells = rnd.choice(spots)
            for k, (x, y) in enumerate(cells): g[x][y] = a[k]
            place[words[i]] = [list(p) for p in cells]
        if not okall: continue
        for r in range(n):
            for c in range(n):
                if g[r][c] is None: g[r][c] = rnd.choice(bag)
        # every word exactly once (in any of 8 directions)
        def count(a):
            t = 0
            for d in DIRS:
                for r in range(n):
                    for c in range(n):
                        if all(0 <= r + d[0] * k < n and 0 <= c + d[1] * k < n and g[r + d[0] * k][c + d[1] * k] == a[k] for k in range(len(a))): t += 1
            return t
        if all(count(a) == 1 for a in A):
            dirs = {}
            for w, cells in place.items():
                d = (cells[1][0] - cells[0][0], cells[1][1] - cells[0][1]); dirs[d] = dirs.get(d, 0) + 1
            if len(dirs) >= 6: return g, place
    raise SystemExit('wordsearch failed')

# ---------------- रिक्षा कोंडी boards (6x6, vehicle = [row, col, len, horizontal]) ----------------
def rk_occ(vs, skip=-1):
    o = {}
    for i, v in enumerate(vs):
        if i == skip: continue
        for k in range(v[2]): o[(v[0], v[1] + k) if v[3] else (v[0] + k, v[1])] = i
    return o
def rk_min(vs0, cap=20):
    key = lambda vs: tuple((v[0], v[1]) for v in vs)
    start = [v[:] for v in vs0]; seen = {key(start): 0}; q = deque([start])
    while q:
        vs = q.popleft(); d = seen[key(vs)]
        if vs[0][1] == 4: return d
        if d >= cap: continue
        o = rk_occ(vs)
        for i, v in enumerate(vs):
            for s in (-1, 1):
                for k in range(1, 6):
                    nr, nc = (v[0], v[1] + s * k) if v[3] else (v[0] + s * k, v[1])
                    if nr < 0 or nc < 0 or (v[3] and nc + v[2] > 6) or (not v[3] and nr + v[2] > 6): break
                    edge = (v[0], nc if s < 0 else nc + v[2] - 1) if v[3] else ((nr if s < 0 else nr + v[2] - 1), v[1])
                    if edge in o: break
                    nv = [x[:] for x in vs]; nv[i][0], nv[i][1] = nr, nc
                    kk = key(nv)
                    if kk not in seen: seen[kk] = d + 1; q.append(nv)
    return None
def rk_board(seed, target, nveh=(8, 11)):
    rnd = random.Random(seed)
    for _ in range(200000):
        vs = [[2, rnd.randrange(0, 3), 2, True]]
        o = rk_occ(vs); n = rnd.randint(*nveh); tries = 0
        while len(vs) < n and tries < 300:
            tries += 1
            L = 3 if rnd.random() < 0.25 else 2; h = rnd.random() < 0.5
            if h and rnd.random() < 0.7 and True: pass
            r = rnd.randrange(6 if h else 7 - L); c = rnd.randrange(7 - L if h else 6)
            if h and r == 2: continue
            cells = [(r, c + k) if h else (r + k, c) for k in range(L)]
            if any(x in o for x in cells): continue
            vs.append([r, c, L, h]); o = rk_occ(vs)
        m = rk_min(vs, cap=target + 1)
        if m == target: return vs
    return None

# ---------------- काडी हलवा (seven-segment matchsticks) ----------------
SEG = {'0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg'}
OPS = {'+': 'hv', '-': 'h'}
REV = {v: k for k, v in SEG.items()}
def eq_slots(s):
    """s like '6+4=4' -> list of glyphs: ('d', set) / ('o', set) / ('=',)"""
    out = []
    for ch in s:
        if ch.isdigit(): out.append(['d', set(SEG[ch])])
        elif ch in OPS: out.append(['o', set(OPS[ch])])
        else: out.append(['=', set()])
    return out
def eq_text(gl):
    t = ''
    for k, st in gl:
        if k == 'd':
            key = ''.join(sorted(st)); m = [d for d, p in SEG.items() if ''.join(sorted(p)) == key]
            if not m: return None
            t += m[0]
        elif k == 'o':
            key = ''.join(sorted(st))
            if key == 'hv': t += '+'
            elif key == 'h': t += '-'
            else: return None
        else: t += '='
    return t
def eq_valid(t):
    if t is None or t.count('=') != 1: return False
    l, r = t.split('=')
    if not r or not l or l[0] in '+-' or l[-1] in '+-': return False
    if any(len(x) > 1 and x[0] == '0' for x in __import__('re').split('[+-]', l) + [r]): return False
    try: return eval(l) == int(r)
    except Exception: return False
def moves(gl, k):
    """all configurations reachable by moving exactly k sticks (k=1 or 2)."""
    slots = []
    for gi, (kind, st) in enumerate(gl):
        allowed = 'abcdefg' if kind == 'd' else ('hv' if kind == 'o' else '')
        for s in allowed: slots.append((gi, s))
    filled = [x for x in slots if x[1] in gl[x[0]][1]]
    empty = [x for x in slots if x[1] not in gl[x[0]][1]]
    res = set()
    for src in itertools.combinations(filled, k):
        for dst in itertools.permutations(empty, k):
            if set(src) & set(dst): continue
            g2 = [[kd, set(st)] for kd, st in gl]
            for gi, s in src: g2[gi][1].discard(s)
            for gi, s in dst: g2[gi][1].add(s)
            t = eq_text(g2)
            if eq_valid(t): res.add((t, tuple(src), tuple(dst)))
    return res
def kaadi_find(k, seed, want=6, forms=('1+1=1', '1-1=1', '11+1=11', '1+11=11', '11-1=1')):
    rnd = random.Random(seed); found = []; seen = set()
    for _ in range(40000):
        f = rnd.choice(forms)
        s = ''.join(str(rnd.randrange(10)) if ch == '1' else ch for ch in f)
        if s in seen: continue
        seen.add(s)
        if eq_valid(s): continue
        if any(len(x) > 1 and x[0] == '0' for x in __import__('re').split('[+=-]', s)): continue
        r = moves(eq_slots(s), k)
        sols = {t for t, *_ in r}
        if len(sols) == 1:
            # also no solution with fewer moves
            if k == 2 and moves(eq_slots(s), 1): continue
            t, src, dst = next(iter(r)) if len(r) == 1 else sorted(r)[0]
            found.append({'start': s, 'goal': t, 'src': [list(x) for x in src], 'dst': [list(x) for x in dst], 'ways': len(r)})
            if len(found) >= want: break
    return found

# ---------------- तर्क-तक्ता uniqueness ----------------
def tarka_solutions(people, cats, test):
    sols = []
    perms = [list(itertools.permutations(range(len(people)))) for _ in cats]
    for combo in itertools.product(*perms):
        # combo[ci][pi] = option index for person pi in cat ci
        A = {p: tuple(combo[ci][pi] for ci in range(len(cats))) for pi, p in enumerate(people)}
        if test(A): sols.append(A)
    return sols

# ---------------- नदी पार (BFS) ----------------
def river_min(kind):
    if kind == 'ftgg':  # farmer, tiger, goat, grass
        start = (0, 0, 0, 0); goal = (1, 1, 1, 1)
        def safe(s):
            f, t, g, gr = s
            if t == g != f: return False
            if g == gr != f: return False
            return True
        def nexts(s):
            f = s[0]
            for x in (None, 1, 2, 3):
                if x is not None and s[x] != f: continue
                n = list(s); n[0] = 1 - f
                if x is not None: n[x] = 1 - f
                n = tuple(n)
                if safe(n): yield n
    else:  # 3 sadhu (S) 3 chor (C); state = (S_left, C_left, boat_left)
        start = (3, 3, 1); goal = (0, 0, 0)
        def ok(sl, cl):
            sr, cr = 3 - sl, 3 - cl
            return (sl == 0 or sl >= cl) and (sr == 0 or sr >= cr)
        def nexts(st):
            sl, cl, b = st
            for ds, dc in ((1, 0), (2, 0), (0, 1), (0, 2), (1, 1)):
                if b: n = (sl - ds, cl - dc, 0)
                else: n = (sl + ds, cl + dc, 1)
                if 0 <= n[0] <= 3 and 0 <= n[1] <= 3 and ok(n[0], n[1]): yield n
    seen = {start: 0}; q = deque([start])
    while q:
        s = q.popleft()
        if s == goal: return seen[s]
        for n in nexts(s):
            if n not in seen: seen[n] = seen[s] + 1; q.append(n)

if __name__ == '__main__':
    print('river', river_min('ftgg'), river_min('sc'))
