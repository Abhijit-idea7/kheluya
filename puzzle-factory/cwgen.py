"""7x7 akshara crossword builder. Every run of 2+ cells in the finished grid is a pool word."""
import os as _os
HERE = _os.path.dirname(_os.path.abspath(__file__))
import random, sys, json
sys.path.insert(0, HERE)
from pool import POOL, ak

N = 7

def build(words, seed, n=N, exclude=()):
    rnd = random.Random(seed)
    W = [(w, ak(w)) for w in words if w not in exclude and 2 <= len(ak(w)) <= n]
    g = [[None] * n for _ in range(n)]
    owner = {}  # (r,c) -> set of dirs
    placed = []
    def can(a, r, c, d):
        dr, dc = (0, 1) if d == 'A' else (1, 0)
        L = len(a)
        er, ec = r + dr * (L - 1), c + dc * (L - 1)
        if r < 0 or c < 0 or er >= n or ec >= n: return False
        br, bc = r - dr, c - dc
        if 0 <= br < n and 0 <= bc < n and g[br][bc] is not None: return False
        ar, ac = er + dr, ec + dc
        if 0 <= ar < n and 0 <= ac < n and g[ar][ac] is not None: return False
        cross = 0
        for k in range(L):
            rr, cc = r + dr * k, c + dc * k
            if g[rr][cc] is not None:
                if g[rr][cc] != a[k] or d in owner[(rr, cc)]: return False
                cross += 1
            else:
                for pr, pc in ((rr + dc, cc + dr), (rr - dc, cc - dr)):
                    if 0 <= pr < n and 0 <= pc < n and g[pr][pc] is not None: return False
        return cross
    def put(w, a, r, c, d):
        dr, dc = (0, 1) if d == 'A' else (1, 0)
        for k in range(len(a)):
            rr, cc = r + dr * k, c + dc * k
            g[rr][cc] = a[k]; owner.setdefault((rr, cc), set()).add(d)
        placed.append((w, r, c, d))
    first = rnd.choice([x for x in W if len(x[1]) >= 4])
    put(first[0], first[1], rnd.randrange(n), 0 if len(first[1]) == n else rnd.randrange(n - len(first[1]) + 1), 'A')
    used = {first[0]}
    IDX = {}
    for w, a in W:
        for k, s in enumerate(a): IDX.setdefault(s, []).append((w, a, k))
    for _ in range(400):
        cands = []; seen = set()
        for (rr, cc), ds in list(owner.items()):
            if len(ds) == 2: continue
            d = 'D' if 'A' in ds else 'A'
            for w, a, k in IDX.get(g[rr][cc], ()):
                if w in used: continue
                r, c = (rr, cc - k) if d == 'A' else (rr - k, cc)
                if (w, r, c, d) in seen: continue
                seen.add((w, r, c, d))
                x = can(a, r, c, d)
                if x: cands.append((x, len(a), w, a, r, c, d))
        if not cands: break
        cands.sort(key=lambda t: (t[0] * 2 + t[1] + rnd.random() * 3), reverse=True)
        _, _, w, a, r, c, d = cands[min(len(cands) - 1, int(rnd.random() ** 2 * 6))]
        put(w, a, r, c, d); used.add(w)
    return g, placed

def runs(g):
    n = len(g); out = []
    for d in 'AD':
        for i in range(n):
            j = 0
            while j < n:
                cell = (lambda j: g[i][j]) if d == 'A' else (lambda j: g[j][i])
                if cell(j) is None: j += 1; continue
                s = j
                while j < n and cell(j) is not None: j += 1
                if j - s >= 2:
                    out.append((d, (i, s) if d == 'A' else (s, i), [cell(k) for k in range(s, j)]))
    return out

def check(g, placed):
    want = {(d, r, c): ak(w) for w, r, c, d in placed}
    got = {(d,) + rc: a for d, rc, a in runs(g)}
    if set(want) != set(got): return False
    return all(want[k] == got[k] for k in want)

def best(exclude=(), tries=4000, target=16, seed0=0, maxlen=None):
    words = list(POOL)
    top = None
    for s in range(seed0, seed0 + tries):
        g, p = build(words, s, exclude=exclude)
        if not check(g, p): continue
        fill = sum(x is not None for row in g for x in row)
        key = (len(p), fill)
        if top is None or key > top[0]:
            top = (key, g, p, s)
            if len(p) >= target and fill >= 32: break
    return top

if __name__ == '__main__':
    t = best(target=int(sys.argv[1]) if len(sys.argv) > 1 else 16)
    print(t[0], t[3])
    for row in t[1]: print(' '.join((x or '·').ljust(3) for x in row))
    for w, r, c, d in t[2]: print(d, r, c, w)
