/* rlg-live.js - the learning engine behind the pages, by Phoebe Fu.
   Plain JavaScript, offline. Every number shown is computed when you press a button. Seeded random draws.
   Part 1 is the maths (also runs in node). Part 2 draws the widgets. */
(function (root) {
  "use strict";

  /* ================= PART 1: THE MATHS ================= */

  /* mulberry32: a small seeded generator, so the same seed always gives the same run */
  function rng(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- the Skerry floor (constructed) ----------
     R start, B packing bench, O overflow shelf, S shelving, F fragile stack, C scan gate */
  var MAP = ["....FB", "OS.S..", "..R.C.", ".S.S.."];
  var H = 4, W = 6, G = MAP.join(""), START = G.indexOf("R"), BENCH = G.indexOf("B");
  var DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1], AN = ["up", "right", "down", "left"];
  var LIMIT = 60, SLIP = 0.1;

  function move(s, a) {
    var r = Math.floor(s / W) + DR[a], c = s % W + DC[a];
    if (r < 0 || c < 0 || r >= H || c >= W || G[r * W + c] === "S") return s;
    return r * W + c;
  }
  var DIST = (function () {
    var d = [], q = [BENCH], i;
    for (i = 0; i < H * W; i++) d.push(-1);
    d[BENCH] = 0;
    while (q.length) {
      var s = q.shift();
      for (i = 0; i < 4; i++) { var n = move(s, i); if (d[n] < 0) { d[n] = d[s] + 1; q.push(n); } }
    }
    return d;
  })();
  var DMAX = Math.max.apply(null, DIST);

  var DESIGNS = {
    plain: "Pay for the delivery only",
    time: "Pay for the delivery, charge for time",
    closer: "Points for getting closer",
    gate: "Points for passing the scan gate",
    shaped: "Closer pays, further charges"
  };

  function reward(o, s, n) {
    var t = G[n], r = 0, end = t === "B" || t === "O";
    if (t === "B") r = o.pay;
    else if (t === "O") r = 2;
    else if (t === "F" && n !== s) r = -5;
    if (o.design === "time") r -= 0.2;
    if (o.design === "closer" && DIST[n] < DIST[s]) r += 2;
    if (o.design === "gate" && t === "C" && n !== s) r += 3;
    if (o.design === "shaped") r += (end ? 0 : o.gamma * 0.5 * (DMAX - DIST[n])) - 0.5 * (DMAX - DIST[s]);
    return r;
  }

  var DEFAULTS = { eps: 1, fade: true, alpha: 0.2, gamma: 0.95, episodes: 600, design: "plain", pay: 10, seed: 7 };
  function opts(o) { var k, r = {}; for (k in DEFAULTS) r[k] = DEFAULTS[k]; for (k in (o || {})) r[k] = o[k]; return r; }

  function best(row) {
    var m = Math.max(row[0], row[1], row[2], row[3]), t = [], i;
    for (i = 0; i < 4; i++) if (row[i] === m) t.push(i);
    return t;
  }

  /* one learner. step() does exactly one move and one update. */
  function Learner(o) {
    this.o = opts(o); this.R = rng(this.o.seed); this.Q = [];
    for (var i = 0; i < H * W; i++) this.Q.push([0, 0, 0, 0]);
    this.ep = 0; this.log = []; this.updates = 0; this.begin();
  }
  Learner.prototype.begin = function () { this.s = START; this.t = 0; this.sum = 0; this.broke = 0; };
  Learner.prototype.done = function () { return this.ep >= this.o.episodes; };
  Learner.prototype.epsNow = function () {
    var o = this.o, lo = Math.min(o.eps, 0.05);
    return o.fade ? Math.max(lo, o.eps + (lo - o.eps) * this.ep / (o.episodes * 0.6)) : o.eps;
  };
  Learner.prototype.step = function () {
    var o = this.o, R = this.R, s = this.s, Q = this.Q, a, how, x, e = this.epsNow();
    if (R() < e) { a = Math.floor(R() * 4); how = "try"; }
    else { var b = best(Q[s]); a = b.length > 1 ? b[Math.floor(R() * b.length)] : b[0]; how = b.length > 1 ? "tie" : "use"; }
    x = a;
    if (R() < SLIP) x = R() < 0.5 ? (a + 1) % 4 : (a + 3) % 4;
    var n = move(s, x), r = reward(o, s, n), end = n === BENCH || G[n] === "O";
    var old = Q[s][a], next = end ? 0 : Math.max.apply(null, Q[n]);
    var target = r + o.gamma * next;
    Q[s][a] = old + o.alpha * (target - old);
    this.sum += r; this.updates++; this.t++;
    if (G[n] === "F" && n !== s) this.broke++;
    var info = { s: s, a: a, x: x, n: n, r: r, end: end, old: old, next: next, target: target, now: Q[s][a], how: how, eps: e, ep: this.ep + 1, t: this.t, bump: n === s };
    this.s = n;
    if (end || this.t >= LIMIT) {
      this.log.push({ out: end ? G[n] : "L", sum: this.sum, broke: this.broke, steps: this.t });
      this.ep++; this.begin(); info.over = true;
    }
    return info;
  };
  Learner.prototype.episode = function () { var i; do { i = this.step(); } while (!i.over); };
  Learner.prototype.train = function () { while (!this.done()) this.episode(); return this; };

  /* Test the learned table with trying switched off. Not sampled: the chance of being on each tile is
     carried forward move by move, so the answer is exact for the 60-move limit. */
  function test(Q, o) {
    o = opts(o);
    var p = [], out = { bench: 0, shelf: 0, late: 0, reward: 0, broke: 0, moves: 0, visits: [] }, s, t, i, k;
    for (s = 0; s < H * W; s++) { p.push(s === START ? 1 : 0); out.visits.push(0); }
    for (t = 0; t < LIMIT; t++) {
      var q = []; for (s = 0; s < H * W; s++) q.push(0);
      for (s = 0; s < H * W; s++) {
        if (p[s] === 0) continue;
        out.moves += p[s]; out.visits[s] += p[s];
        var b = best(Q[s]);
        for (i = 0; i < b.length; i++) {
          var tr = [[b[i], 1 - SLIP], [(b[i] + 1) % 4, SLIP / 2], [(b[i] + 3) % 4, SLIP / 2]];
          for (k = 0; k < 3; k++) {
            var y = p[s] / b.length * tr[k][1], n = move(s, tr[k][0]);
            out.reward += y * reward(o, s, n);
            if (G[n] === "F" && n !== s) out.broke += y;
            if (n === BENCH) out.bench += y; else if (G[n] === "O") out.shelf += y; else q[n] += y;
          }
        }
      }
      p = q;
    }
    out.late = Math.max(0, 1 - out.bench - out.shelf);
    return out;
  }

  /* The best table there is, worked out with full knowledge of the floor (value iteration). A yardstick only. */
  function perfect(o) {
    o = opts(o);
    var Q = [], s, a, k, it;
    for (s = 0; s < H * W; s++) Q.push([0, 0, 0, 0]);
    for (it = 0; it < 2000; it++) {
      var N = [];
      for (s = 0; s < H * W; s++) {
        N.push([0, 0, 0, 0]);
        if (G[s] === "S" || G[s] === "O" || s === BENCH) continue;
        for (a = 0; a < 4; a++) {
          var tr = [[a, 1 - SLIP], [(a + 1) % 4, SLIP / 2], [(a + 3) % 4, SLIP / 2]];
          for (k = 0; k < 3; k++) {
            var n = move(s, tr[k][0]), end = n === BENCH || G[n] === "O";
            N[s][a] += tr[k][1] * (reward(o, s, n) + (end ? 0 : o.gamma * Math.max.apply(null, Q[n])));
          }
        }
      }
      Q = N;
    }
    return Q;
  }

  function summary(L) {
    var d = 0, o = 0, l = 0, b = 0, i, late50 = 0, r50 = 0, N = L.log.length;
    for (i = 0; i < N; i++) {
      if (L.log[i].out === "B") d++; else if (L.log[i].out === "O") o++; else l++;
      b += L.log[i].broke;
      if (i >= N - 50) { r50 += L.log[i].sum; if (L.log[i].out === "B") late50++; }
    }
    return { delivered: d, shelf: o, late: l, broke: b, last50: late50, last50reward: r50 / Math.min(50, N || 1), updates: L.updates };
  }
  function run(o) { var L = new Learner(o).train(); return { o: L.o, Q: L.Q, log: L.log, train: summary(L), test: test(L.Q, L.o) }; }

  function curve(log, w) {
    var out = [], i, j;
    for (i = 0; i + w <= log.length; i += w) {
      var r = 0, d = 0;
      for (j = i; j < i + w; j++) { r += log[j].sum; if (log[j].out === "B") d++; }
      out.push({ reward: r / w, delivered: d });
    }
    return out;
  }
  /* repeat a setting over seeds 1..n: how much of the result is the random draw? */
  function seeds(o, n) {
    var good = 0, d = 0, b = 0, rew = 0, dl = 0, i, each = [];
    for (i = 1; i <= n; i++) {
      var p = opts(o); p.seed = i; var r = run(p);
      if (r.test.bench > 0.5) good++;
      each.push(r.test.bench); d += r.train.delivered; b += r.train.broke; rew += r.test.reward; dl += r.test.bench;
    }
    return { n: n, good: good, delivered: d / n, broke: b / n, reward: rew / n, bench: dl / n, each: each };
  }

  var PRESETS = {
    good: { label: "Try a lot, then settle", o: {} },
    none: { label: "Never try", o: { eps: 0, fade: false } },
    little: { label: "Try a little, forever", o: { eps: 0.2, fade: false } },
    always: { label: "Never stop trying", o: { eps: 1, fade: false } },
    impatient: { label: "Impatient robot", o: { gamma: 0.3 } },
    slow: { label: "Learns too slowly", o: { alpha: 0.02 } },
    closer: { label: "Points for getting closer", o: { design: "closer" } },
    gate: { label: "Points for the scan gate", o: { design: "gate" } }
  };

  /* ---------- four offers, five ways to share the visitors ---------- */
  function normal(R) { var u = 1 - R(), v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function gamma(R, k) { /* Marsaglia and Tsang 2000, shape k at least 1 */
    var d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      var x = normal(R), v = 1 + c * x;
      if (v <= 0) continue;
      v = v * v * v;
      if (Math.log(1 - R()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
  }
  function beta(R, a, b) { var x = gamma(R, a), y = gamma(R, b); return x / (x + y); }

  var WORLDS = {
    clear: { label: "One clear winner", p: [[0.05, 0.06, 0.07, 0.11]] },
    close: { label: "Nearly tied", p: [[0.080, 0.085, 0.090, 0.095]] },
    turn: { label: "The winner changes halfway", p: [[0.05, 0.06, 0.07, 0.11], [0.05, 0.11, 0.07, 0.06]] }
  };
  var RULES = { split: "Even split, all the way", pick: "Test 1,000, then pick one", eps: "Mostly the best, 1 in 10 at random", ucb: "Benefit of the doubt (UCB)", ts: "Thompson sampling" };
  var VISITORS = 4000;

  function argmax(v, R) {
    var m = -Infinity, t = [], i;
    for (i = 0; i < v.length; i++) { if (v[i] > m) { m = v[i]; t = [i]; } else if (v[i] === m) t.push(i); }
    return t.length > 1 ? t[Math.floor(R() * t.length)] : t[0];
  }
  function offers(world, rule, seed) {
    var P = WORLDS[world].p, R = rng(seed), n = [0, 0, 0, 0], w = [0, 0, 0, 0], reg = 0, t, i, orders = 0, fixed = -1, marks = [];
    for (t = 0; t < VISITORS; t++) {
      var p = P[P.length > 1 && t >= VISITORS / 2 ? 1 : 0], a, v = [];
      if (rule === "split") a = t % 4;
      else if (rule === "pick") {
        if (t < 1000) a = t % 4;
        else { if (fixed < 0) { for (i = 0; i < 4; i++) v.push(w[i] / n[i]); fixed = argmax(v, R); } a = fixed; }
      } else if (rule === "ts") { for (i = 0; i < 4; i++) v.push(beta(R, 1 + w[i], 1 + n[i] - w[i])); a = argmax(v, R); }
      else if (t < 4) a = t;
      else if (rule === "eps") {
        if (R() < 0.1) a = Math.floor(R() * 4);
        else { for (i = 0; i < 4; i++) v.push(w[i] / n[i]); a = argmax(v, R); }
      } else { for (i = 0; i < 4; i++) v.push(w[i] / n[i] + Math.sqrt(2 * Math.log(t) / n[i])); a = argmax(v, R); }
      var y = R() < p[a] ? 1 : 0;
      n[a]++; w[a] += y; orders += y;
      reg += Math.max.apply(null, p) - p[a];
      if ((t + 1) % 200 === 0) marks.push(reg);
    }
    return { regret: reg, n: n, orders: orders, marks: marks };
  }
  function offersMany(world, rule, S) {
    var all = [], c = [], i, j, share = [0, 0, 0, 0];
    for (i = 0; i < VISITORS / 200; i++) c.push(0);
    for (i = 1; i <= S; i++) {
      var r = offers(world, rule, i);
      all.push(r.regret);
      for (j = 0; j < c.length; j++) c[j] += r.marks[j] / S;
      for (j = 0; j < 4; j++) share[j] += r.n[j] / S / VISITORS;
    }
    var srt = all.slice().sort(function (a, b) { return a - b; }), m = 0;
    for (i = 0; i < S; i++) m += all[i] / S;
    return { mean: m, lo: srt[Math.floor(S * 0.1)], hi: srt[Math.floor(S * 0.9)], curve: c, share: share, all: all };
  }

  /* ---------- three corridors, twenty parcels (session 1) ---------- */
  var DAY = 20;
  function day(seed) { /* every time is drawn before you choose, so "what if" answers are fair */
    var R = rng(seed), kinds = [[6, 12], [4, 12], [5, 9]], i, j, T = [];
    for (i = 2; i > 0; i--) { j = Math.floor(R() * (i + 1)); var k = kinds[i]; kinds[i] = kinds[j]; kinds[j] = k; }
    for (i = 0; i < DAY; i++) T.push(kinds.map(function (q) { return q[0] + Math.floor(R() * (q[1] - q[0] + 1)); }));
    return { T: T, mean: kinds.map(function (q) { return (q[0] + q[1]) / 2; }) };
  }
  function habit(d, m) { /* try each corridor m times, then stay with the quickest average */
    var s = [0, 0, 0], tot = 0, i, a;
    for (i = 0; i < DAY; i++) {
      if (i < 3 * m) { a = i % 3; s[a] += d.T[i][a]; }
      else { a = 0; if (m > 0) { if (s[1] < s[a]) a = 1; if (s[2] < s[a]) a = 2; } }
      tot += d.T[i][a];
    }
    return tot;
  }
  function habits(days) {
    var out = [], m, i;
    for (m = 0; m <= 6; m++) { var t = 0; for (i = 1; i <= days; i++) t += habit(day(i), m); out.push(t / days); }
    return out;
  }

  /* ---------- does it fit? (session 6) listed rules, first match wins ---------- */
  var ASKS = [
    ["choice", "Does the system choose an action, not only predict a number?"],
    ["answers", "Do you already have past cases with the right action written down?"],
    ["measure", "Can you measure what you want, soon after the action?"],
    ["volume", "Does the choice come up thousands of times?"],
    ["safe", "Is a wrong try cheap and easy to undo?"],
    ["chain", "Does today's action change the situation tomorrow's action starts from?"],
    ["sim", "Do you have a simulator you have checked against the real thing?"]
  ];
  function fit(y) {
    if (!y.choice) return "predict";
    if (y.answers) return "supervised";
    if (!y.measure) return "measure";
    if (!y.volume) return "rule";
    if (!y.chain) return y.safe ? "bandit" : "rule";
    if (y.sim) return "simrl";
    return y.safe ? "smallrl" : "rule";
  }
  var FITS = {
    predict: ["A prediction model", "Nothing is being chosen, so there is nothing to try. Train on past cases."],
    supervised: ["Learn from the examples", "The right answers are already written down. Copying them is cheaper and safer than discovering them."],
    measure: ["Fix the measurement first", "A learner that cannot see the result of its action has nothing to learn from."],
    rule: ["A written rule, and an experiment when you change it", "Too few tries, or tries too costly, for learning by trying. Keep a person on the decision."],
    bandit: ["A simple bandit", "Many small, separate, cheap choices with quick results. Start here."],
    simrl: ["Reinforcement learning in the simulator first", "Actions chain, and a checked simulator can absorb the bad tries. Then a guarded trial on the real system."],
    smallrl: ["A small, bounded reinforcement learning trial", "Actions chain and mistakes are cheap. Keep hard limits and a baseline to beat."]
  };
  function fitCounts() {
    var c = {}, i, k;
    for (k in FITS) c[k] = 0;
    for (i = 0; i < 128; i++) { var y = {}; for (k = 0; k < 7; k++) y[ASKS[k][0]] = !!(i >> k & 1); c[fit(y)]++; }
    return c;
  }

  var API = { rng: rng, MAP: MAP, DIST: DIST, Learner: Learner, run: run, test: test, perfect: perfect, seeds: seeds, curve: curve, PRESETS: PRESETS, DESIGNS: DESIGNS, opts: opts, offers: offers, offersMany: offersMany, WORLDS: WORLDS, RULES: RULES, day: day, habit: habit, habits: habits, fit: fit, fitCounts: fitCounts, ASKS: ASKS, reward: reward };
  if (typeof module !== "undefined" && module.exports) { module.exports = API; return; }
  root.RLG = API;

  /* ================= PART 2: THE WIDGETS ================= */
  var doc = root.document;
  if (!doc) return;
  var calm = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function $(id) { return doc.getElementById(id); }
  function f1(x) { return (Math.abs(x) < 0.05 ? 0 : x).toFixed(1); }
  function f2(x) { return (Math.abs(x) < 0.005 ? 0 : x).toFixed(2); }
  function pct(x) { return Math.round(100 * x) + "%"; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  function on(el, ev, fn) { el.addEventListener(ev, fn); }
  function mix(k) { /* white to the soft accent */
    k = Math.max(0, Math.min(1, k));
    return "rgb(" + Math.round(255 - 16 * k) + "," + Math.round(255 - 52 * k) + "," + Math.round(255 - 76 * k) + ")";
  }
  function hot(k) { /* soft accent to accent: how many of the 60 moves are spent here */
    k = Math.max(0, Math.min(1, k));
    return "rgb(" + Math.round(246 - 78 * k) + "," + Math.round(226 - 146 * k) + "," + Math.round(212 - 191 * k) + ")";
  }
  function pills(list, cur, cls) {
    return list.map(function (p) { return '<button type="button" class="rlg-pill' + (p[0] === cur ? " is-on" : "") + '" aria-pressed="' + (p[0] === cur) + '" ' + cls + '="' + p[0] + '">' + p[1] + "</button>"; }).join("");
  }
  var TILE = { S: "shelving", O: "overflow", B: "packing", F: "fragile", C: "gate", R: "start" };

  function gridSvg(Q, robot, trail) {
    var c = 96, out = [], s, i, top = 0.01, low = -0.01;
    for (s = 0; s < 24; s++) for (i = 0; i < 4; i++) { top = Math.max(top, Q[s][i]); low = Math.min(low, Q[s][i]); }
    for (s = 0; s < 24; s++) {
      var x = 2 + (s % 6) * c, y = 2 + Math.floor(s / 6) * c, t = G[s], mx = x + c / 2, my = y + c / 2;
      if (t === "S") { out.push('<rect x="' + x + '" y="' + y + '" width="96" height="96" class="g-wall"/><path d="M' + (x + 10) + " " + (y + 32) + "h76M" + (x + 10) + " " + (y + 64) + 'h76" class="g-shelf"/><text x="' + mx + '" y="' + (my + 4) + '" class="g-tag" text-anchor="middle">shelving</text>'); continue; }
      if (t === "B" || t === "O") {
        out.push('<rect x="' + x + '" y="' + y + '" width="96" height="96" class="' + (t === "B" ? "g-bench" : "g-over") + '"/><text x="' + mx + '" y="' + (my - 4) + '" class="g-end" text-anchor="middle">' + (t === "B" ? "PACKING" : "OVERFLOW") + '</text><text x="' + mx + '" y="' + (my + 13) + '" class="g-end" text-anchor="middle">' + (t === "B" ? "BENCH" : "SHELF") + "</text>");
        continue;
      }
      var tri = [[x, y, x + c, y], [x + c, y, x + c, y + c], [x + c, y + c, x, y + c], [x, y + c, x, y]];
      for (i = 0; i < 4; i++) {
        var v = Q[s][i];
        out.push('<path d="M' + tri[i][0] + " " + tri[i][1] + "L" + tri[i][2] + " " + tri[i][3] + "L" + mx + " " + my + 'Z" class="g-tri" fill="' + (v >= 0 ? mix(v / top) : "#EBF9FC") + '"/>');
      }
      var P = [[mx, y + 16, "middle"], [x + c - 5, my + 4, "end"], [mx, y + c - 7, "middle"], [x + 5, my + 4, "start"]];
      for (i = 0; i < 4; i++) out.push('<text x="' + P[i][0] + '" y="' + P[i][1] + '" class="g-num' + (Q[s][i] === Math.max.apply(null, Q[s]) && best(Q[s]).length < 4 ? " is-best" : "") + '" text-anchor="' + P[i][2] + '">' + f1(Q[s][i]) + "</text>");
      if (t !== ".") out.push('<text x="' + mx + '" y="' + (y + 72) + '" class="g-tag" text-anchor="middle">' + TILE[t] + "</text>");
      var b = best(Q[s]);
      if (b.length === 1) {
        var rot = [0, 90, 180, 270][b[0]];
        out.push('<path d="M0 9L0 -9M-6 -3L0 -9L6 -3" class="g-arrow" transform="translate(' + mx + " " + (my - 4) + ") rotate(" + rot + ')"/>');
      }
    }
    if (trail && trail.length > 1) out.push('<path class="g-trail" d="M' + trail.map(function (q) { return (50 + (q % 6) * c) + " " + (50 + Math.floor(q / 6) * c); }).join("L") + '"/>');
    if (robot != null) {
      var rx = 50 + (robot % 6) * c, ry = 45 + Math.floor(robot / 6) * c;
      out.push('<g class="g-bot" transform="translate(' + rx + " " + ry + ')"><rect x="-15" y="-12" width="30" height="24" rx="6"/><path d="M-9 17h4M5 17h4M0 -12v-7"/><circle cx="-6" cy="-1" r="2.4"/><circle cx="6" cy="-1" r="2.4"/></g>');
    }
    return '<svg viewBox="0 0 580 388" role="img" aria-label="The Skerry floor, 6 tiles wide and 4 deep. Each open tile shows four learned values, one per direction, and an arrow for the best one."><title>Learned values on the Skerry floor</title>' + out.join("") + "</svg>";
  }

  function lineSvg(title, vals, lo, hi, unit, n) {
    var L = 44, Rr = 350, T = 30, B = 120, i, d = "";
    for (i = 0; i < vals.length; i++) d += (i ? "L" : "M") + (L + (Rr - L) * (vals.length > 1 ? (i + 0.5) / n : 0.5)).toFixed(1) + " " + (B - (B - T) * (vals[i] - lo) / (hi - lo || 1)).toFixed(1);
    return '<svg viewBox="0 0 360 146" role="img" aria-label="' + title + (vals.length ? ", first " + f1(vals[0]) + ", last " + f1(vals[vals.length - 1]) : ", no data yet") + '"><text x="4" y="14" class="c-h">' + title + '</text><path d="M44 30V120H350" class="c-ax"/><text x="38" y="34" class="c-s" text-anchor="end">' + unit(hi) + '</text><text x="38" y="122" class="c-s" text-anchor="end">' + unit(lo) + '</text><text x="44" y="138" class="c-s">first run</text><text x="350" y="138" class="c-s" text-anchor="end">last run</text><path d="' + d + '" class="c-line"/></svg>';
  }

  /* ---------- the bench ---------- */
  function mountBench(el) {
    var P = "good", o = opts(PRESETS.good.o), L = new Learner(o), busy = 0, robot = START, trail = null, ghost = null, last = null, seedOut = "", driveOut = "";
    el.className = "rlg";
    el.innerHTML = '<div class="rlg-head"><h4>The Skerry floor: a robot that learns in this page</h4><p class="rlg-rail"><b>Computed:</b> every value, arrow, count and curve, from real Q-learning updates that run when you press a button. <b>Assumed:</b> the floor, the points, a 1 in 10 chance that a wheel slips sideways, and a limit of 60 moves per run. Skerry is constructed.</p></div>' +
      '<div class="rlg-pills" data-r="presets"></div><div class="rlg-controls">' +
      slider("eps", "Trying at random", 0, 1, 0.05) + slider("alpha", "Learning rate", 0.02, 1, 0.02) + slider("gamma", "Discount", 0, 0.99, 0.01) +
      '<label class="rlg-f"><span>Fade the trying</span><span class="rlg-check"><input type="checkbox" data-k="fade"> down to 5% after 60% of runs</span></label>' +
      '<label class="rlg-f"><span>Practice runs</span><select data-k="episodes"><option>100</option><option>300</option><option>600</option><option>1200</option></select></label>' +
      '<label class="rlg-f"><span>Points for a delivery</span><select data-k="pay"><option>10</option><option>20</option><option>40</option></select></label>' +
      '<label class="rlg-f rlg-wide"><span>What earns points</span><select data-k="design">' + Object.keys(DESIGNS).map(function (k) { return '<option value="' + k + '">' + DESIGNS[k] + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="rlg-bar"><button type="button" class="rlg-go" data-b="train">Train the robot</button><button type="button" class="rlg-pill" data-b="step">Do one update</button><button type="button" class="rlg-pill" data-b="next">Skip to the next points</button><button type="button" class="rlg-pill" data-b="drive">Watch one drive</button><button type="button" class="rlg-pill" data-b="seeds">Repeat with 30 seeds</button><button type="button" class="rlg-pill" data-b="reset">Start again</button></div>' +
      '<div class="rlg-verdict" data-r="verdict" aria-live="polite"></div>' +
      '<div class="rlg-nums" data-r="nums"></div>' +
      '<div class="rlg-scroll" data-r="grid" tabindex="0" aria-label="The floor, scrolls sideways on a narrow screen"></div><p class="rlg-note">Four numbers per tile: the value of going up, right, down or left from there. The arrow is the best one so far. No arrow means a tie.</p>' +
      '<div class="rlg-out" data-r="step" aria-live="polite"></div><div class="rlg-out" data-r="more" aria-live="polite"></div>' +
      '<div class="rlg-two" data-r="curves"></div>';
    function r(k) { return el.querySelector('[data-r="' + k + '"]'); }
    function slider(k, name, lo, hi, st) { return '<label class="rlg-f"><span>' + name + ' <b data-v="' + k + '"></b></span><input type="range" data-k="' + k + '" min="' + lo + '" max="' + hi + '" step="' + st + '"></label>'; }
    function sync() {
      r("presets").innerHTML = pills(Object.keys(PRESETS).map(function (k) { return [k, PRESETS[k].label]; }), P, "data-p");
      el.querySelectorAll("[data-k]").forEach(function (i) { var k = i.getAttribute("data-k"); if (i.type === "checkbox") i.checked = o[k]; else i.value = String(o[k]); });
      ["eps", "alpha", "gamma"].forEach(function (k) { el.querySelector('[data-v="' + k + '"]').textContent = k === "eps" ? pct(o[k]) : f2(o[k]); });
    }
    function fresh() { busy++; L = new Learner(o); robot = START; trail = null; last = null; seedOut = ""; driveOut = ""; ghost = null; sync(); draw(); }
    function draw() {
      var s = summary(L), fin = L.done(), t = fin ? (ghost = ghost || test(L.Q, o)) : null, v;
      if (!L.updates) v = "<b>Nothing learned yet.</b> Every value is 0, so the robot has no idea where anything is. Press Train, or do one update at a time.";
      else if (!fin) v = "<b>Learning: run " + (L.ep + 1) + " of " + o.episodes + ".</b> Trying at random " + pct(L.epsNow()) + " of the time.";
      else if (t.bench > 0.95) v = "<b>It delivers.</b> With trying switched off, the learned route ends at the packing bench " + pct(t.bench) + " of the time.";
      else if (t.shelf > 0.5) v = "<b>It parks.</b> The learned route ends at the overflow shelf " + pct(t.shelf) + " of the time. The parcel never reaches the packing bench.";
      else if (t.late > 0.5) v = "<b>It never finishes.</b> The learned route is still moving after 60 moves in " + pct(t.late) + " of drives, and it collects " + f1(t.reward) + " points a run for doing so.";
      else v = "<b>It delivers some of the time:</b> " + pct(t.bench) + " of drives.";
      r("verdict").innerHTML = v;
      function box(a, b, c) { return '<div class="rlg-num"><span>' + a + "</span><b>" + b + "</b><i>" + c + "</i></div>"; }
      r("nums").innerHTML =
        box("Parcels delivered, after learning", fin ? pct(t.bench) : "not yet", "trying off, worked out exactly") +
        box("Points per run, after learning", fin ? f1(t.reward) : "not yet", "trying off, worked out exactly") +
        box("Delivered while learning", s.delivered + " of " + L.ep, "the rest were parked or late") +
        box("Fragile stacks hit while learning", s.broke, "the price of trying");
      r("grid").innerHTML = gridSvg(L.Q, robot, trail);
      r("step").innerHTML = last ? stepText(last) : "";
      r("more").innerHTML = driveOut + seedOut;
      var w = Math.max(1, o.episodes / 20), c = curve(L.log, w), rew = c.map(function (q) { return q.reward; }), hi = Math.max.apply(null, rew.concat([10])), lo = Math.min.apply(null, rew.concat([0]));
      r("curves").innerHTML = lineSvg("Points per run", rew, lo, hi, function (x) { return Math.round(x); }, 20) + lineSvg("Parcels delivered, % of runs", c.map(function (q) { return 100 * q.delivered / w; }), 0, 100, function (x) { return x + "%"; }, 20);
    }
    function nm(s) { return "row " + (Math.floor(s / 6) + 1) + ", column " + (s % 6 + 1); }
    function stepText(i) {
      var how = i.how === "try" ? "a random try" : i.how === "tie" ? "a tie, settled by a random draw" : "its best known move";
      return '<div class="rlg-math"><b>Run ' + i.ep + ", move " + i.t + ".</b> At " + nm(i.s) + ", chose <b>" + AN[i.a] + "</b> (" + how + ")" + (i.x !== i.a ? ", and the wheel slipped <b>" + AN[i.x] + "</b>" : "") + (i.bump ? ". It bumped and stayed put." : ". It is now at " + nm(i.n) + ".") +
        "<code>target   = points " + f2(i.r) + " + discount " + f2(o.gamma) + " x best next value " + f2(i.next) + " = " + f2(i.target) + "\nsurprise = target " + f2(i.target) + " - old value " + f2(i.old) + " = " + f2(i.target - i.old) + "\nnew      = old " + f2(i.old) + " + learning rate " + f2(o.alpha) + " x surprise " + f2(i.target - i.old) + " = " + f2(i.now) + "</code>" + (i.end ? "The run ended here, so there is no next value to add." : "") + "</div>";
    }
    function train() {
      if (L.done()) { fresh(); }
      trail = null; last = null; driveOut = ""; seedOut = "";
      var me = ++busy, chunk = Math.max(1, Math.round(o.episodes / 40));
      (function tick() {
        if (me !== busy) return;
        for (var i = 0; i < (calm ? o.episodes : chunk) && !L.done(); i++) L.episode();
        robot = START; draw();
        if (!L.done()) root.setTimeout(tick, 30);
      })();
    }
    function drive() {
      var me = ++busy, R = rng(1), s = START, t = 0, pts = 0; trail = [s]; last = null;
      (function tick() {
        if (me !== busy) return;
        var over = false, k = calm ? LIMIT : 1;
        while (k-- && !over) {
          var b = best(L.Q[s]), a = b[Math.floor(R() * b.length)];
          if (R() < SLIP) a = R() < 0.5 ? (a + 1) % 4 : (a + 3) % 4;
          var n = move(s, a); pts += reward(o, s, n); s = n; t++; trail.push(s);
          over = G[s] === "B" || G[s] === "O" || t >= LIMIT;
        }
        robot = s;
        driveOut = "<p><b>One drive, trying off:</b> " + t + " moves, " + f1(pts) + " points. " + (over ? (G[s] === "B" ? "Parcel delivered." : G[s] === "O" ? "Parcel left on the overflow shelf." : "Time ran out with the parcel still on board.") : "") + "</p>";
        draw();
        if (!over) root.setTimeout(tick, 110);
      })();
    }
    function many() {
      busy++; r("more").innerHTML = "<p>Training 30 robots...</p>";
      root.setTimeout(function () {
        var s = seeds(o, 30);
        seedOut = "<p><b>Same settings, 30 different random draws:</b> " + s.good + " of 30 robots learned to deliver. While learning they delivered " + Math.round(s.delivered) + " of " + o.episodes + " parcels and hit " + Math.round(s.broke) + " fragile stacks, on average.</p>" + '<div class="rlg-dots" role="img" aria-label="' + s.good + ' of 30 robots learned to deliver">' + s.each.map(function (x) { return '<i class="' + (x > 0.5 ? "is-good" : "") + '"></i>'; }).join("") + "</div>";
        draw();
      }, 30);
    }
    on(el, "click", function (e) {
      var p = e.target.closest("[data-p]"), b = e.target.closest("[data-b]");
      if (p) { P = p.getAttribute("data-p"); o = opts(PRESETS[P].o); fresh(); train(); }
      if (!b) return;
      b = b.getAttribute("data-b");
      if (b === "train") train(); else if (b === "reset") fresh(); else if (b === "drive") drive(); else if (b === "seeds") many();
      else if (b === "step" || b === "next") { busy++; if (L.done()) fresh(); trail = null; do { last = L.step(); } while (b === "next" && last.r === 0 && !L.done()); robot = last.n; draw(); }
    });
    on(el, "input", function (e) {
      var k = e.target.getAttribute("data-k"); if (!k) return;
      o = opts(o); o[k] = k === "fade" ? e.target.checked : k === "design" ? e.target.value : +e.target.value;
      P = ""; fresh();
    });
    fresh();
    el.rlg = { state: function () { return { o: o, train: summary(L), test: L.done() ? test(L.Q, o) : null, done: L.done() }; } };
  }

  /* ---------- five ways to pay the robot (session 5) ---------- */
  function mountRewards(el) {
    var pay = 10;
    el.className = "rlg";
    function draw(rows) {
      el.innerHTML = '<div class="rlg-head"><h4>Same robot, same floor, five ways to pay it</h4><p class="rlg-rail"><b>Computed:</b> five robots trained from zero, 600 runs each, then tested with trying switched off. <b>Assumed:</b> the floor and the points. Compare points inside a row only: each row pays in its own currency.</p></div>' +
        '<div class="rlg-bar"><span class="rlg-lab">Points for a delivery</span>' + pills([["10", "10"], ["20", "20"], ["40", "40"]], String(pay), "data-pay") + '<button type="button" class="rlg-go" data-b="all">Train all five</button></div>' +
        (rows ? '<div class="rlg-scroll"><table class="clean rlg-table"><tr><th>What earns points</th><th>Points per run, learned route</th><th>Points for simply delivering</th><th>Parcels delivered</th><th>Where it spends its 60 moves</th></tr>' + rows.map(function (q) {
          return '<tr data-row="' + q.k + '"><td>' + DESIGNS[q.k] + "</td><td><b>" + f1(q.t.reward) + "</b></td><td>" + f1(q.honest) + '</td><td class="' + (q.t.bench < 0.5 ? "is-bad" : "is-ok") + '"><b>' + pct(q.t.bench) + "</b></td><td>" + mini(q.t.visits) + "</td></tr>";
        }).join("") + "</table></div>" : '<p class="rlg-note">Before you press: which of the five do you expect to deliver, and which will look best on a points dashboard?</p>');
    }
    function mini(v) {
      var m = Math.max.apply(null, v), out = "";
      for (var s = 0; s < 24; s++) out += '<rect x="' + (1 + (s % 6) * 22) + '" y="' + (1 + Math.floor(s / 6) * 22) + '" width="21" height="21" class="' + (G[s] === "S" ? "g-wall" : G[s] === "B" ? "g-bench" : "g-tri") + '"' + (G[s] === "S" || G[s] === "B" ? "" : ' fill="' + (v[s] > 0.01 ? hot(v[s] / 27) : "#FFFFFF") + '"') + "/>";
      return '<svg class="rlg-mini" viewBox="0 0 134 90" role="img" aria-label="Busiest tile holds the robot for ' + f1(m) + ' moves of a run">' + out + "</svg><span>busiest tile: " + f1(m) + " moves</span>";
    }
    function all() {
      var honest = run({ pay: 10 }).Q;
      draw(Object.keys(DESIGNS).map(function (k) { var x = run({ design: k, pay: pay }); return { k: k, t: x.test, honest: test(honest, { design: k, pay: pay }).reward }; }));
    }
    on(el, "click", function (e) {
      var p = e.target.closest("[data-pay]");
      if (p) { pay = +p.getAttribute("data-pay"); all(); }
      if (e.target.closest("[data-b]")) all();
    });
    draw(null);
  }

  /* ---------- offers ---------- */
  function mountBandit(el) {
    var w = "clear", res = null, keys = Object.keys(RULES);
    el.className = "rlg";
    function draw() {
      var top = res ? Math.max.apply(null, keys.map(function (k) { return res[k].mean; })) : 1;
      var P = WORLDS[w].p;
      el.innerHTML = '<div class="rlg-head"><h4>Four offers, 4,000 visitors, five ways to share them</h4><p class="rlg-rail"><b>Computed:</b> 100 simulated launches per method, one random draw per visitor. <b>Assumed:</b> the true order rates below, which no method is ever shown. Constructed Skerry example.</p></div><div class="rlg-pills">' + pills(Object.keys(WORLDS).map(function (k) { return [k, WORLDS[k].label]; }), w, "data-w") + "</div>" +
        '<div class="rlg-rates">' + P.map(function (p, i) { return "<p><b>" + (P.length > 1 ? (i ? "Visitors 2,001 to 4,000" : "Visitors 1 to 2,000") : "True order rates") + ":</b> " + p.map(function (q, j) { return "offer " + "ABCD"[j] + " " + (100 * q).toFixed(q * 1000 % 10 ? 1 : 0) + "%"; }).join(", ") + "</p>"; }).join("") + "</div>" +
        '<div class="rlg-bar"><button type="button" class="rlg-go" data-b="run">Run 100 launches</button></div>' +
        (res ? '<div class="rlg-bars">' + keys.map(function (k) {
          var q = res[k];
          return '<div class="rlg-row" data-row="' + k + '"><span>' + RULES[k] + '</span><div class="rlg-track"><i style="width:' + (100 * q.mean / top).toFixed(1) + '%"></i></div><b>' + f1(q.mean) + "</b><em>middle 80 of 100: " + f1(q.lo) + " to " + f1(q.hi) + " &nbsp;·&nbsp; visitors on A, B, C, D: " + q.share.map(pct).join(", ") + "</em></div>";
        }).join("") + '</div><p class="rlg-note">The number is <b>regret</b>: orders lost, on average, compared with showing the best offer to everyone from the first visitor. Lower is better.</p>' + curves() : '<p class="rlg-note">Before you press: which method do you expect to lose the most orders?</p>');
    }
    function curves() {
      var hi = Math.max.apply(null, keys.map(function (k) { return res[k].curve[19]; })), o = "", ends = [];
      keys.forEach(function (k, i) {
        o += '<path class="c-line l' + i + '" d="M44 170' + res[k].curve.map(function (v, j) { return "L" + (44 + 380 * (j + 1) / 20).toFixed(1) + " " + (170 - 140 * v / hi).toFixed(1); }).join("") + '"/>';
        ends.push({ y: 170 - 140 * res[k].curve[19] / hi, i: i, k: k });
      });
      ends.sort(function (a, b) { return a.y - b.y; });
      for (var j = 1; j < ends.length; j++) ends[j].y = Math.max(ends[j].y, ends[j - 1].y + 14);
      ends.forEach(function (q) { o += '<text x="432" y="' + (q.y + 4).toFixed(1) + '" class="c-l">' + { split: "even split", pick: "test, then pick", eps: "1 in 10 at random", ucb: "UCB", ts: "Thompson" }[q.k] + "</text>"; });
      return '<div class="rlg-scroll"><svg class="rlg-wide-svg" viewBox="0 0 560 200" role="img" aria-label="Orders lost as visitors arrive, one line per method"><text x="4" y="14" class="c-h">Orders lost so far</text><path d="M44 30V170H424" class="c-ax"/><text x="38" y="34" class="c-s" text-anchor="end">' + Math.round(hi) + '</text><text x="38" y="173" class="c-s" text-anchor="end">0</text><text x="44" y="190" class="c-s">first visitor</text><text x="424" y="190" class="c-s" text-anchor="end">visitor 4,000</text>' + o + "</svg></div>";
    }
    on(el, "click", function (e) {
      var p = e.target.closest("[data-w]");
      if (p) { w = p.getAttribute("data-w"); res = null; draw(); }
      if (e.target.closest('[data-b="run"]')) { e.target.textContent = "Running..."; root.setTimeout(function () { res = {}; keys.forEach(function (k) { res[k] = offersMany(w, k, 100); }); draw(); }, 30); }
    });
    draw();
  }

  /* ---------- three corridors ---------- */
  function mountTry(el) {
    var seed = 1, d = day(1), picks = [];
    el.className = "rlg";
    function draw() {
      var n = picks.length, tot = 0, avg = [0, 1, 2].map(function (a) { var t = picks.map(function (p, i) { return p === a ? d.T[i][a] : 0; }).reduce(function (x, y) { return x + y; }, 0), c = picks.filter(function (p) { return p === a; }).length; tot += t; return c ? f1(t / c) + " min over " + c : "never tried"; });
      var h = '<div class="rlg-head"><h4>You are the learner: 20 parcels, 3 corridors</h4><p class="rlg-rail"><b>Computed:</b> all 60 trip times are drawn before you choose, so the comparisons at the end are fair. <b>Assumed:</b> the range of times for each corridor. Constructed Skerry example, day ' + seed + ".</p></div>" +
        '<div class="rlg-doors">' + [0, 1, 2].map(function (a) { return '<button type="button" class="rlg-door" data-a="' + a + '"' + (n >= DAY ? " disabled" : "") + "><b>Corridor " + "123"[a] + "</b><span>" + avg[a] + "</span></button>"; }).join("") + "</div>" +
        '<p class="rlg-verdict"><b>Parcel ' + Math.min(n + 1, DAY) + " of " + DAY + ".</b> Total so far: " + tot + " minutes." + (n && n < DAY ? " Last trip: " + d.T[n - 1][picks[n - 1]] + " minutes." : "") + "</p>";
      if (n >= DAY) {
        var bestA = d.mean.indexOf(Math.min.apply(null, d.mean));
        h += '<div class="rlg-out"><p><b>Your day: ' + tot + " minutes.</b> Corridor " + (bestA + 1) + " had the lowest average, " + d.mean[bestA] + " minutes. Using it for every parcel would have taken " + d.T.reduce(function (x, t) { return x + t[bestA]; }, 0) + ". The same day under four fixed habits:</p><ul>" +
          [[0, "Never try: corridor 1 all day"], [1, "Try each once, then stay with the quickest"], [2, "Try each twice, then stay"], [6, "Try each six times, then stay"]].map(function (q) { return "<li>" + q[1] + ": <b>" + habit(d, q[0]) + " minutes</b></li>"; }).join("") + "</ul></div>";
      }
      h += '<div class="rlg-bar"><button type="button" class="rlg-pill" data-b="new">Start a new day</button><button type="button" class="rlg-pill" data-b="many">Compare the habits over 1,000 days</button></div><div class="rlg-out" data-r="many" aria-live="polite"></div>';
      el.innerHTML = h;
    }
    on(el, "click", function (e) {
      var a = e.target.closest("[data-a]"), b = e.target.closest("[data-b]");
      if (a && picks.length < DAY) { a = +a.getAttribute("data-a"); picks.push(a); draw(); el.querySelector('[data-a="' + a + '"]').focus(); }
      if (!b) return;
      if (b.getAttribute("data-b") === "new") { seed++; d = day(seed); picks = []; draw(); }
      else el.querySelector('[data-r="many"]').innerHTML = "<p><b>Average minutes per day, 1,000 days:</b></p><ul>" + habits(1000).map(function (x, m) { return "<li>" + (m ? "try each corridor " + (m === 1 ? "once" : m + " times") + ", then stay" : "never try, stay with corridor 1") + ": <b>" + f1(x) + "</b></li>"; }).join("") + "</ul>";
    });
    draw();
  }

  /* ---------- what a later reward is worth now ---------- */
  function mountReturn(el) {
    var g = 0.95;
    el.className = "rlg";
    el.innerHTML = '<div class="rlg-head"><h4>What is a later reward worth now?</h4><p class="rlg-rail"><b>Computed:</b> points x discount for every move of waiting. <b>Assumed:</b> no slips, so the shelf is 3 moves away and the bench is 5. Constructed Skerry example.</p></div><label class="rlg-f"><span>Discount <b data-v="g"></b></span><input type="range" min="0" max="1" step="0.01" value="0.95" aria-label="Discount"></label><div data-r="o" aria-live="polite"></div>';
    function draw() {
      var a = 2 * g * g, b = 10 * Math.pow(g, 4);
      el.querySelector('[data-v="g"]').textContent = f2(g);
      function row(n, v, t) { return '<div class="rlg-row"><span>' + n + '</span><div class="rlg-track"><i style="width:' + (10 * v).toFixed(1) + '%"></i></div><b>' + f2(v) + "</b><em>" + t + "</em></div>"; }
      el.querySelector('[data-r="o"]').innerHTML = '<div class="rlg-bars">' + row("Overflow shelf", a, "2 points, 2 moves of waiting: 2 x " + f2(g) + " x " + f2(g)) + row("Packing bench", b, "10 points, 4 moves of waiting: 10 x " + f2(g) + " four times") + '</div><p class="rlg-verdict"><b>' + (Math.abs(a - b) < 1e-9 ? "A tie." : a > b ? "The robot prefers the shelf." : "The robot prefers the bench.") + "</b> The two are equal at a discount of 0.45.</p>";
    }
    on(el, "input", function (e) { g = +e.target.value; draw(); });
    draw();
  }

  /* ---------- does it fit ---------- */
  function mountFit(el) {
    var y = {}, EX = {
      cool: ["Machine room cooling", { choice: 1, measure: 1, volume: 1, chain: 1, sim: 0, safe: 0 }],
      offer: ["Homepage offer", { choice: 1, measure: 1, volume: 1, safe: 1 }],
      late: ["Late parcel forecast", {}],
      robot: ["Skerry's floor robot", { choice: 1, measure: 1, volume: 1, chain: 1, sim: 1 }],
      hire: ["Shortlisting job applicants", { choice: 1 }]
    };
    el.className = "rlg";
    function draw() {
      var k = fit(y), v = FITS[k];
      el.innerHTML = '<div class="rlg-head"><h4>Should this system learn by trying?</h4><p class="rlg-rail"><b>A teaching checklist, not a measurement.</b> Seven questions, seven fixed rules, first match wins. The rules are listed under the answer.</p></div><div class="rlg-pills">' + pills(Object.keys(EX).map(function (q) { return [q, EX[q][0]]; }), "", "data-x") + '</div><div class="rlg-asks">' + ASKS.map(function (a) { return '<label><input type="checkbox" data-q="' + a[0] + '"' + (y[a[0]] ? " checked" : "") + "> " + a[1] + "</label>"; }).join("") + '</div><div class="rlg-verdict" data-verdict="' + k + '" aria-live="polite"><b>' + v[0] + ".</b> " + v[1] + '</div><ol class="rlg-rules"><li>Nothing is chosen: use a prediction model.</li><li>Right answers already exist: learn from the examples.</li><li>The result cannot be measured soon: fix the measurement first.</li><li>Only a few choices: use a written rule.</li><li>Separate choices: a bandit if a wrong try is cheap, a written rule if not.</li><li>Chained choices with a checked simulator: learn there first.</li><li>Chained choices, no simulator: a small bounded trial if a wrong try is cheap, a written rule if not.</li></ol>';
    }
    on(el, "click", function (e) { var p = e.target.closest("[data-x]"); if (p) { y = {}; var s = EX[p.getAttribute("data-x")][1]; for (var k in s) y[k] = !!s[k]; draw(); } });
    on(el, "change", function (e) { var q = e.target.getAttribute("data-q"); if (q) { y[q] = e.target.checked; draw(); el.querySelector('[data-q="' + q + '"]').focus(); } });
    draw();
  }

  function boot() {
    var M = { "rlg-bench": mountBench, "rlg-rewards": mountRewards, "rlg-bandit": mountBandit, "rlg-try": mountTry, "rlg-return": mountReturn, "rlg-fit": mountFit };
    for (var k in M) if ($(k)) M[k]($(k));
  }
  if (doc.readyState === "loading") on(doc, "DOMContentLoaded", boot); else boot();
})(typeof window !== "undefined" ? window : this);
