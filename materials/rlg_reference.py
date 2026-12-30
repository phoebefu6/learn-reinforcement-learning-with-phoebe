"""Independent Python reference for the numbers the pages quote. By Phoebe Fu.

    python3 -I materials/rlg_reference.py > canon-python.json

Written from the rules, not translated line by line: it uses coordinates and dictionaries where the
browser engine uses flat arrays. Standard library only.
"""
import json
import math

FLOOR = ["....FB", "OS.S..", "..R.C.", ".S.S.."]
ROWS, COLS = 4, 6
TILE = {(r, c): FLOOR[r][c] for r in range(ROWS) for c in range(COLS)}
START = next(k for k, v in TILE.items() if v == "R")
BENCH = next(k for k, v in TILE.items() if v == "B")
MOVES = [(-1, 0), (0, 1), (1, 0), (0, -1)]
LIMIT, SLIP = 60, 0.1
M32 = 0xFFFFFFFF


def draws(seed):
    """mulberry32 as a generator of floats in [0, 1)."""
    a = seed & M32
    while True:
        a = (a + 0x6D2B79F5) & M32
        t = ((a ^ (a >> 15)) * (1 | a)) & M32
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & M32)) & M32) ^ t
        yield ((t ^ (t >> 14)) & M32) / 4294967296


def go(at, a):
    to = (at[0] + MOVES[a][0], at[1] + MOVES[a][1])
    return to if TILE.get(to, "S") != "S" else at


def distances():
    d, edge = {BENCH: 0}, [BENCH]
    while edge:
        new = []
        for at in edge:
            for a in range(4):
                to = go(at, a)
                if to not in d:
                    d[to] = d[at] + 1
                    new.append(to)
        edge = new
    return d


DIST = distances()
FAR = max(DIST.values())
BASE = dict(eps=1, fade=True, alpha=0.2, gamma=0.95, episodes=600, design="plain", pay=10, seed=7)


def cfg(**kw):
    return {**BASE, **kw}


def points(o, at, to):
    tile, end = TILE[to], TILE[to] in "BO"
    r = {"B": o["pay"], "O": 2}.get(tile, 0)
    if tile == "F" and to != at:
        r = -5
    kind = o["design"]
    if kind == "time":
        r -= 0.2
    elif kind == "closer" and DIST[to] < DIST[at]:
        r += 2
    elif kind == "gate" and tile == "C" and to != at:
        r += 3
    elif kind == "shaped":
        later = 0 if end else o["gamma"] * 0.5 * (FAR - DIST[to])
        r += later - 0.5 * (FAR - DIST[at])
    return r


def tops(row):
    m = max(row)
    return [i for i, v in enumerate(row) if v == m]


def learn(o):
    u = draws(o["seed"])
    q = {k: [0.0] * 4 for k, v in TILE.items() if v != "S"}
    got = dict(delivered=0, shelf=0, late=0, broke=0, updates=0)
    tail = []
    floor_eps = min(o["eps"], 0.05)
    for ep in range(o["episodes"]):
        e = o["eps"]
        if o["fade"]:
            e = max(floor_eps, o["eps"] + (floor_eps - o["eps"]) * ep / (o["episodes"] * 0.6))
        at, total, out = START, 0, "late"
        for _ in range(LIMIT):
            if next(u) < e:
                a = int(next(u) * 4)
            else:
                b = tops(q[at])
                a = b[int(next(u) * len(b))] if len(b) > 1 else b[0]
            real = a
            if next(u) < SLIP:
                real = (a + 1) % 4 if next(u) < 0.5 else (a + 3) % 4
            to = go(at, real)
            r = points(o, at, to)
            end = TILE[to] in "BO"
            goal = r + o["gamma"] * (0 if end else max(q[to]))
            q[at][a] = q[at][a] + o["alpha"] * (goal - q[at][a])
            total += r
            got["updates"] += 1
            if TILE[to] == "F" and to != at:
                got["broke"] += 1
            at = to
            if end:
                out = "delivered" if TILE[to] == "B" else "shelf"
                break
        got[out] += 1
        tail.append((out, total))
    tail = tail[-50:]
    got["last50"] = sum(1 for x in tail if x[0] == "delivered")
    got["last50reward"] = sum(x[1] for x in tail) / len(tail)
    return q, got


def outcomes(a):
    return ((a, 1 - SLIP), ((a + 1) % 4, SLIP / 2), ((a + 3) % 4, SLIP / 2))


def test(q, o):
    here = {START: 1.0}
    res = dict(bench=0.0, shelf=0.0, reward=0.0, broke=0.0, moves=0.0)
    visits = {k: 0.0 for k in TILE}
    for _ in range(LIMIT):
        nxt = {}
        for at, p in here.items():
            res["moves"] += p
            visits[at] += p
            b = tops(q[at])
            for a in b:
                for real, chance in outcomes(a):
                    y = p / len(b) * chance
                    to = go(at, real)
                    res["reward"] += y * points(o, at, to)
                    if TILE[to] == "F" and to != at:
                        res["broke"] += y
                    if TILE[to] == "B":
                        res["bench"] += y
                    elif TILE[to] == "O":
                        res["shelf"] += y
                    else:
                        nxt[to] = nxt.get(to, 0.0) + y
        here = nxt
    res["late"] = max(0, 1 - res["bench"] - res["shelf"])
    res["visits"] = [visits[(r, c)] for r in range(ROWS) for c in range(COLS)]
    return res


def perfect(o):
    q = {k: [0.0] * 4 for k, v in TILE.items() if v != "S"}
    for _ in range(2000):
        q = {at: [0.0] * 4 if TILE[at] in "BO" else [
            sum(ch * (points(o, at, go(at, x)) + (0 if TILE[go(at, x)] in "BO" else o["gamma"] * max(q[go(at, x)])))
                for x, ch in outcomes(a)) for a in range(4)] for at in q}
    return q


def many(o, n):
    good = bench = delivered = broke = reward = 0
    for s in range(1, n + 1):
        p = {**o, "seed": s}
        q, got = learn(p)
        t = test(q, p)
        good += t["bench"] > 0.5
        bench += t["bench"]
        reward += t["reward"]
        delivered += got["delivered"]
        broke += got["broke"]
    return dict(good=good, bench=bench / n, reward=reward / n, delivered=delivered / n, broke=broke / n)


PRESETS = {
    "good": {}, "none": dict(eps=0, fade=False), "little": dict(eps=0.2, fade=False),
    "always": dict(eps=1, fade=False), "impatient": dict(gamma=0.3), "slow": dict(alpha=0.02),
    "closer": dict(design="closer"), "gate": dict(design="gate"),
}


# ---------- offers ----------
def bell(u):
    a = 1 - next(u)
    b = next(u)
    return math.sqrt(-2 * math.log(a)) * math.cos(2 * math.pi * b)


def gamma_draw(u, k):
    d = k - 1 / 3
    c = 1 / math.sqrt(9 * d)
    while True:
        x = bell(u)
        v = (1 + c * x) ** 1
        if v <= 0:
            continue
        v = v * v * v
        if math.log(1 - next(u)) < 0.5 * x * x + d - d * v + d * math.log(v):
            return d * v


def beta_draw(u, a, b):
    x = gamma_draw(u, a)
    y = gamma_draw(u, b)
    return x / (x + y)


WORLDS = {
    "clear": [[0.05, 0.06, 0.07, 0.11]], "close": [[0.080, 0.085, 0.090, 0.095]],
    "turn": [[0.05, 0.06, 0.07, 0.11], [0.05, 0.11, 0.07, 0.06]],
}


def pick(scores, u):
    b = tops(scores)
    return b[int(next(u) * len(b))] if len(b) > 1 else b[0]


def launch(rates, rule, seed, visitors=4000):
    u = draws(seed)
    shown, sold, lost, kept, marks = [0] * 4, [0] * 4, 0.0, None, []
    for t in range(visitors):
        p = rates[-1] if len(rates) > 1 and t >= visitors / 2 else rates[0]
        if rule == "split" or (rule == "pick" and t < 1000):
            a = t % 4
        elif rule == "pick":
            if kept is None:
                kept = pick([sold[i] / shown[i] for i in range(4)], u)
            a = kept
        elif rule == "ts":
            a = pick([beta_draw(u, 1 + sold[i], 1 + shown[i] - sold[i]) for i in range(4)], u)
        elif t < 4:
            a = t
        elif rule == "eps":
            a = int(next(u) * 4) if next(u) < 0.1 else pick([sold[i] / shown[i] for i in range(4)], u)
        else:
            a = pick([sold[i] / shown[i] + math.sqrt(2 * math.log(t) / shown[i]) for i in range(4)], u)
        shown[a] += 1
        sold[a] += next(u) < p[a]
        lost += max(p) - p[a]
        if (t + 1) % 200 == 0:
            marks.append(lost)
    return lost, shown, marks


def launches(rates, rule, n):
    rs = [launch(rates, rule, s) for s in range(1, n + 1)]
    lost = sorted(r[0] for r in rs)
    return dict(mean=sum(lost) / n, lo=lost[int(n * 0.1)], hi=lost[int(n * 0.9)],
                share=[sum(r[1][i] for r in rs) / n / 4000 for i in range(4)],
                curve=[sum(r[2][j] for r in rs) / n for j in range(20)])


# ---------- corridors ----------
def day(seed):
    u = draws(seed)
    kinds = [(6, 12), (4, 12), (5, 9)]
    for i in (2, 1):
        j = int(next(u) * (i + 1))
        kinds[i], kinds[j] = kinds[j], kinds[i]
    return [[lo + int(next(u) * (hi - lo + 1)) for lo, hi in kinds] for _ in range(20)]


def habit(times, m):
    total, first = 0, [0, 0, 0]
    for i, row in enumerate(times):
        if i < 3 * m:
            a = i % 3
            first[a] += row[a]
        else:
            a = first.index(min(first)) if m else 0
        total += row[a]
    return total


def fit(choice, answers, measure, volume, safe, chain, sim):
    if not choice: return "predict"
    if answers: return "supervised"
    if not measure: return "measure"
    if not volume: return "rule"
    if chain and sim: return "simrl"
    if not safe: return "rule"
    return "smallrl" if chain else "bandit"


def main():
    out = {"presets": {}, "designs": {}, "honest": {}, "perfect": {}, "offers": {}}
    for k, kw in PRESETS.items():
        q, got = learn(cfg(**kw))
        out["presets"][k] = dict(train=got, test=test(q, cfg(**kw)), seeds=many(cfg(**kw), 30),
                                 q=[q.get((r, c), [0.0] * 4) for r in range(ROWS) for c in range(COLS)])
    plain = learn(cfg())[0]
    for d in ("plain", "time", "closer", "gate", "shaped"):
        for pay in (10, 20, 40):
            o = cfg(design=d, pay=pay)
            out["designs"][f"{d}{pay}"] = dict(test=test(learn(o)[0], o), seeds=many(o, 30))
            out["honest"][f"{d}{pay}"] = test(plain, o)["reward"]
        out["perfect"][d] = test(perfect(cfg(design=d)), cfg(design=d))
    out["perfect"]["impatient"] = test(perfect(cfg(gamma=0.3)), cfg(gamma=0.3))
    for w, rates in WORLDS.items():
        out["offers"][w] = {r: launches(rates, r, 100) for r in ("split", "pick", "eps", "ucb", "ts")}
    out["habits"] = [sum(habit(day(s), m) for s in range(1, 1001)) / 1000 for m in range(7)]
    out["day1"] = [habit(day(1), m) for m in range(7)]
    counts = {}
    for i in range(128):
        k = fit(*[(i >> b) & 1 for b in range(7)])
        counts[k] = counts.get(k, 0) + 1
    out["fit"] = counts
    print(json.dumps(out))


if __name__ == "__main__":
    main()
