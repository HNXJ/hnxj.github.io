/* Widgets for the jnwb deck. All values come from data.js (build_data.py). */
(function () {
  "use strict";
  const { $, el, slider, seg, stats, legend, lines, heat, hist, onSlide, fmt } = window.Deck;
  const D = window.DATA;
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const pct = (v) => (v === null ? "–" : Math.round(v * 100) + "%");

  $("#provenance").textContent = `jnwb ${D.meta.jnwb} at commit ${D.meta.sha.slice(0, 10)}.`;

  /* file */
  const F = D.file;
  stats($("#file-stats"), [[String(F.electrodes), "electrodes"], [String(F.units), "units"], [String(F.unit0_spikes), "spikes in unit 0"], [String(F.intervals[0].rows), `rows in "${F.intervals[0].name}"`]]);
  $("#file-body").replaceChildren(...[["LFP path", F.lfp.path], ["shape", F.lfp.shape.join(" × ") + " (" + F.lfp.layout.replace(/_/g, " ") + ")"], ["rate", F.lfp.rate_hz + " Hz"], ["unit", F.lfp.unit + " (not volts, and the file says so)"]].map(([k, v]) => el("tr", null, el("th", null, k), el("td", null, v))));

  /* refusals */
  const R = D.refusals;
  function refuse(i) {
    const r = R[i];
    $("#ref-call").textContent = "jnwb." + r.call;
    $("#ref-kind").textContent = r.raises ? "Raises " + r.raises : "Returns";
    $("#ref-message").textContent = r.raises ? r.message : `${r.message}: one spike cannot define consistency, so the answer is "not identifiable", not 0.`;
  }
  seg($("#ref-controls"), { label: "Call", options: [[0, "decibels as power"], [1, "unequal lengths"], [2, "NaN p-value"], [3, "one spike"]], value: 0, onchange: refuse });
  refuse(0);

  /* smoothing */
  const S = D.smoothing;
  let width = "20";
  function drawSmooth() {
    const w = S.widths[width];
    legend($("#sm-legend"), [["true rate", "--ink-2"], ["causal, noiseless", "--c1"], ["Gaussian, noiseless", "--c2"]]);
    lines($("#sm-chart"), {
      label: "smoothed firing rate around the event", height: 300,
      x: { label: "time from event (ms)", short: "t", domain: [-150, 200] }, y: { label: "rate (Hz)", domain: [0, 55] },
      vlines: [{ x: 0, text: "event" }],
      series: [
        { x: S.t, y: w.causal.noisy, color: "--c1", width: 1, opacity: 0.45 },
        { x: S.t, y: w.gauss.noisy, color: "--c2", width: 1, opacity: 0.45 },
        { name: "true", x: S.t, y: S.truth, color: "--ink-2", dash: "5 4" },
        { name: "causal", x: S.t, y: w.causal.step, color: "--c1" },
        { name: "Gaussian", x: S.t, y: w.gauss.step, color: "--c2" }
      ]
    });
    stats($("#sm-stats"), [
      [w.causal.onset_ms + " ms", "causal: 5% of the step"], [w.causal.half_ms + " ms", "causal: half height"],
      [w.gauss.onset_ms + " ms", "Gaussian: 5% of the step"], [Math.abs(w.gauss.half_ms) + " ms", "Gaussian: half height"]
    ]);
  }
  seg($("#sm-controls"), { label: "Kernel width, τ or σ (ms)", options: Object.keys(S.widths), value: "20", onchange: (v) => { width = v; drawSmooth(); } });
  onSlide("s-smooth", drawSmooth);

  /* decibels */
  const B = D.decibel;
  const k = { sig: 2, base: 2 };
  function drawDb() {
    const c = B.cells[`${k.sig}|${k.base}`];
    stats($("#db-stats"), [[fmt(B.truth_db, 2) + " dB", "truth"], [fmt(c.ratio_of_means, 2) + " dB", "ratio of means"], [fmt(c.mean_of_ratios, 2) + " dB", "mean of ratios"], [fmt(c.mean_db, 2) + " dB", "mean of per-unit dB"]]);
    hist($("#db-hist"), { edges: B.edges, counts: c.hist, xlabel: "dB per unit", marks: [{ x: B.truth_db, text: "truth", dash: "5 4" }], label: "distribution of per-unit decibel values" });
  }
  seg($("#db-controls"), { label: "Signal trials", options: B.trials, value: 2, onchange: (v) => { k.sig = v; drawDb(); } });
  seg($("#db-controls"), { label: "Baseline trials", options: B.trials, value: 2, onchange: (v) => { k.base = v; drawDb(); } });
  onSlide("s-db", drawDb);

  /* mixing */
  const M = D.mixing;
  let lag = "0";
  function drawMix() {
    const rows = M.lags[lag];
    const names = [["coherence", "coherence", "--c1"], ["wPLI", "wpli", "--c2"], ["wPLI², debiased", "wpli_deb", "--c3"]];
    legend($("#mix-legend"), names.map(([n, , c]) => [n, c]));
    lines($("#mix-chart"), {
      label: "coherence and wPLI against mixing strength", height: 280,
      x: { label: "shared-signal strength m", short: "m", domain: [0, 2] }, y: { label: "8–12 Hz value", domain: [-0.05, 1.05] },
      series: names.map(([n, key, c]) => ({ name: n, x: M.mix, y: rows.map((r) => r[key]), color: c, points: true }))
    });
    const t = M.example.x.map((_, i) => i);
    lines($("#mix-example"), {
      label: "the two channels", height: 180, x: { label: "time (ms)", short: "t" }, y: { label: "a.u." },
      series: [{ name: "x", x: t, y: M.example.x, width: 1 }, { name: "y", x: t, y: M.example.y, color: "--c2", width: 1, opacity: 0.8 }]
    });
  }
  seg($("#mix-controls"), { label: "Lag of the shared signal in the second channel", options: Object.keys(M.lags).map((l) => [l, l + " ms"]), value: "0", onchange: (v) => { lag = v; drawMix(); } });
  onSlide("s-mix", drawMix);

  /* PPC */
  const P = D.ppc;
  let locking = "unlocked";
  function drawPpc() {
    const c = P.cases[locking], n = c.rows.map((r) => r.n);
    legend($("#ppc-legend"), [["R² (squared resultant, NumPy)", "--c2"], ["PPC (jnwb)", "--c1"]]);
    const s = (name, key, color) => ({ name, x: n, y: c.rows.map((r) => r[key][0]), lo: c.rows.map((r) => r[key][1]), hi: c.rows.map((r) => r[key][2]), color, points: true });
    lines($("#ppc-chart"), {
      label: "locking estimates against spike count", height: 300,
      x: { label: "number of spikes", short: "spikes", log: true }, y: { label: "estimate" },
      hlines: [{ y: c.truth, text: `truth ${c.truth}` }],
      series: [s("R²", "r2", "--c2"), s("PPC", "ppc", "--c1")]
    });
  }
  seg($("#ppc-controls"), { label: "Spikes are", options: [["unlocked", "not locked"], ["locked", "locked to phase"]], value: "unlocked", onchange: (v) => { locking = v; drawPpc(); } });
  onSlide("s-ppc", drawPpc);

  /* sign flip */
  const G = D.signflip;
  const pfmt = (p) => (p < 0.001 ? p.toExponential(1) : fmt(p, 4));
  const flip = { n: 5, d: 1 };
  const dkey = (d) => (Number.isInteger(d) ? d.toFixed(1) : String(d));
  function drawFlip() {
    const c = G.cells[`${flip.n}|${dkey(flip.d)}`];
    stats($("#flip-stats"), [[fmt(c.obs, 2), "observed mean difference"], [pfmt(c.p), "p, two-sided"], [pfmt(c.floor), "smallest possible p"]]);
    hist($("#flip-hist"), { edges: c.edges, counts: c.counts, xlabel: "mean difference under sign flips", marks: [{ x: c.obs, text: "observed" }, { x: -c.obs, text: "", dash: "4 3" }], label: "null distribution" });
    $("#flip-note").textContent = c.floor > 0.05 ? `With ${flip.n} pairs no result, however clean, can reach p < 0.05 two-sided: the floor is 2 / 2^${flip.n}.` : `The floor is 2 / 2^${flip.n}. A p at the floor means every difference pointed the same way.`;
  }
  seg($("#flip-controls"), { label: "Sessions n", options: G.ns, value: 5, onchange: (v) => { flip.n = v; drawFlip(); } });
  seg($("#flip-controls"), { label: "True effect (SD units)", options: G.effects, value: 1, onchange: (v) => { flip.d = v; drawFlip(); } });
  onSlide("s-flip", drawFlip);

  /* FDR */
  const Q = D.fdr;
  let effects = 10;
  function drawFdr() {
    const c = Q.cells[String(effects)], rank = range(Q.m, (i) => i + 1);
    const lp = (p) => -Math.log10(Math.max(p, 1e-10));
    const pick = (real) => ({ x: rank.filter((_, i) => c.real[i] === real), y: c.p.filter((_, i) => c.real[i] === real).map(lp) });
    legend($("#fdr-legend"), [["real effect", "--c2"], ["no effect", "--c1"], ["BH line", "--c3"], ["p = 0.05", "--ink-2"]]);
    const series = [
      { name: "BH line", x: rank, y: rank.map((r) => lp((Q.alpha * r) / Q.m)), color: "--c3" },
      { name: "p = 0.05", x: rank, y: rank.map(() => lp(Q.alpha)), color: "--ink-2", dash: "4 4" },
      { ...pick(0), color: "--c1", pointsOnly: true }
    ];
    if (effects) series.push({ ...pick(1), color: "--c2", pointsOnly: true });
    lines($("#fdr-chart"), { label: "sorted p-values with the Benjamini-Hochberg line", height: 300, x: { label: "rank of p", short: "rank", domain: [0, Q.m + 1] }, y: { label: "−log10 p", zero: true }, series });
    const count = (hit) => [c.p.filter((_, i) => hit(i) && c.real[i] === 1).length, c.p.filter((_, i) => hit(i) && c.real[i] === 0).length];
    const [rt, rf] = count((i) => c.p[i] < Q.alpha), [bt, bf] = count((i) => c.q[i] < Q.alpha);
    stats($("#fdr-stats"), [[`${rt} + ${rf}`, "p < 0.05: real + false"], [`${bt} + ${bf}`, "BH q < 0.05: real + false"]]);
    $("#fdr-body").replaceChildren(...[["p < 0.05", c.average.raw], ["BH q < 0.05", c.average.bh]].map(([name, a]) => el("tr", null, el("td", null, name), el("td", null, pct(a.any_false)), el("td", null, pct(a.fdp)), el("td", null, pct(a.power)))));
  }
  seg($("#fdr-controls"), { label: "Tests with a real effect", options: [0, 5, 10, 20], value: 10, onchange: (v) => { effects = v; drawFdr(); } });
  onSlide("s-fdr", drawFdr);

  /* laminar */
  const L = D.laminar;
  let snr = 10;
  const skey = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
  function drawLam() {
    const c = L.cells[skey(snr)];
    stats($("#lam-stats"), [
      [c.accepted ? "contact " + fmt(c.crossover, 2) : "refused", c.accepted ? "first recording" : "first recording: " + c.reason.replace(/_/g, " ")],
      [fmt(c.sd_ratio, 2), "motif SD / background SD"], [fmt(c.score, 2), "support score (needs 3.75)"], [pct(c.accept_rate), "of 40 recordings accepted"],
      [c.median_error === null ? "–" : c.median_error + " contacts", "median error when accepted"]
    ]);
    legend($("#lam-legend"), [["8–30 Hz", "--c1"], ["50–150 Hz", "--c2"]]);
    lines($("#lam-profile"), {
      label: "band power against contact", height: 220,
      x: { label: "contact (0 = top)", short: "contact", domain: [0, 23] }, y: { label: "relative power" },
      vlines: [{ x: L.truth, text: "truth" }].concat(c.accepted ? [{ x: c.crossover, text: "" }] : []),
      series: [{ name: "8–30 Hz", x: range(24, (i) => i), y: c.low, color: "--c1", points: true }, { name: "50–150 Hz", x: range(24, (i) => i), y: c.high, color: "--c2", points: true }]
    });
    heat($("#lam-heat"), {
      z: c.rel, x: c.freqs, y: range(24, (i) => i), xlabel: "frequency (Hz)", ylabel: "contact (0 = top)", height: 300, domain: [0, 1],
      marks: c.accepted ? [{ row: c.crossover }] : [], label: "relative power by contact and frequency"
    });
    lines($("#lam-rate"), {
      label: "acceptance rate against motif gain", height: 200,
      x: { label: "motif gain (snr=)", short: "gain", log: true }, y: { label: "share accepted", domain: [0, 1.05] },
      vlines: [{ x: snr }],
      series: [{ name: "accepted", x: L.snrs, y: L.snrs.map((v) => L.cells[skey(v)].accept_rate), points: true }]
    });
  }
  slider($("#lam-controls"), { label: "Motif gain (snr=)", values: L.snrs, value: 10, onchange: (v) => { snr = v; drawLam(); } });
  onSlide("s-lam", drawLam);

  /* time-frequency */
  const T = D.tfr;
  let cycles = "5";
  function drawTfr() {
    const c = T.cycles[cycles];
    stats($("#tfr-stats"), [[c.sigma_t_ms_10hz + " ms", "time blur σₜ at 10 Hz"], [c.sigma_f_hz_10hz + " Hz", "frequency blur σ_f at 10 Hz"]]);
    lines($("#tfr-signal"), {
      label: "the signal", height: 150, right: 66, x: { label: "time (ms)", short: "t", domain: [0, 2000] }, y: { label: "signal" },
      series: [{ name: "x", x: T.signal.map((_, i) => i * T.signal_dt_ms), y: T.signal, width: 1 }]
    });
    heat($("#tfr-heat"), {
      z: c.amp, mask: c.valid, x: T.t_ms, y: T.freqs, ylow: true, xlabel: "time (ms)", ylabel: "frequency (Hz)", height: 320, unit: "amp.", label: "wavelet amplitude over time and frequency"
    });
  }
  seg($("#tfr-controls"), { label: "Wavelet cycles", options: Object.keys(T.cycles), value: "5", onchange: (v) => { cycles = v; drawTfr(); } });
  onSlide("s-tfr", drawTfr);

  window.Deck.start();
})();
