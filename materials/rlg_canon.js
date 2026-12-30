/* The same canon from the browser engine: node materials/rlg_canon.js > canon-node.json */
const r = require("../assets/rlg-live.js");
const seeds = (o) => { const s = r.seeds(o, 30); return { good: s.good, bench: s.bench, reward: s.reward, delivered: s.delivered, broke: s.broke }; };
const out = { presets: {}, designs: {}, honest: {}, perfect: {}, offers: {} };
for (const k in r.PRESETS) { const x = r.run(r.PRESETS[k].o); out.presets[k] = { train: x.train, test: x.test, seeds: seeds(r.PRESETS[k].o), q: x.Q }; }
const plain = r.run({}).Q;
for (const d in r.DESIGNS) {
  for (const pay of [10, 20, 40]) { const o = { design: d, pay }; out.designs[d + pay] = { test: r.run(o).test, seeds: seeds(o) }; out.honest[d + pay] = r.test(plain, o).reward; }
  out.perfect[d] = r.test(r.perfect({ design: d }), { design: d });
}
out.perfect.impatient = r.test(r.perfect({ gamma: 0.3 }), { gamma: 0.3 });
for (const w in r.WORLDS) { out.offers[w] = {}; for (const u in r.RULES) { const x = r.offersMany(w, u, 100); out.offers[w][u] = { mean: x.mean, lo: x.lo, hi: x.hi, share: x.share, curve: x.curve }; } }
out.habits = r.habits(1000);
out.day1 = [0, 1, 2, 3, 4, 5, 6].map((m) => r.habit(r.day(1), m));
out.fit = r.fitCounts();
console.log(JSON.stringify(out));
