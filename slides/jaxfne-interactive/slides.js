/* Widgets for the jaxfne deck. All values come from data.js (build_data.py). */
(function () {
  "use strict";
  const { $, $$, el, slider, seg, stats, legend, lines, raster, heat, onSlide, fmt } = window.Deck;
  const D = window.DATA, E = D.emitter, C = D.column, F = C.field;
  const CLS = ["E", "PV", "SST", "VIP"], COL = ["--c1", "--c2", "--c3", "--c4"];
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  $("#provenance").textContent = `jaxfne ${D.meta.jaxfne} at commit ${D.meta.sha.slice(0, 10)}, seed ${D.meta.seed}.`;

  /* grammar */
  const STAGES = {
    Emitter: "Dynamics of the cells: Izhikevich, LIF, AdEx, Hodgkin-Huxley, rate and mass models.",
    Source: "The current-like quantity each cell contributes to the extracellular readout.",
    Field: "The map from sources to space: here a depth kernel onto 16 contacts.",
    Probe: "What an instrument would sample: source, φ, LFP and CSD proxies.",
    Objective: "A declared quantity to match or optimize, stated before looking at outcomes.",
    Optimizer: "The search over parameters that the objective scores.",
    Manifest: "The record of what was built and run: configuration, seed, calibration status."
  };
  const stage = (name) => { $("#stage-name").textContent = name; $("#stage-text").textContent = STAGES[name]; };
  seg($("#stage-pick"), { label: "Emitter → Source → Field → Probe → Objective → Optimizer → Manifest", options: Object.keys(STAGES), value: "Emitter", onchange: stage });
  stage("Emitter");

  /* one emitter */
  const em = { cls: "E", drive: 10 };
  function drawEmitter() {
    const run = E.traces[em.cls][E.drives.indexOf(em.drive)], p = E.params[em.cls];
    lines($("#em-trace"), {
      label: `membrane potential of the ${em.cls} preset`,
      x: { label: "time (ms)", short: "t" }, y: { label: "v (mV)", domain: [-90, 40] },
      series: [{ name: "v", x: run.v.map((_, i) => i * E.trace_dt_ms), y: run.v, color: COL[CLS.indexOf(em.cls)], width: 1.5 }]
    });
    stats($("#em-stats"), [[String(run.n), "spikes in 400 ms"], [p.a, "a: recovery speed"], [p.b, "b: recovery coupling"], [p.c, "c: reset voltage"], [p.d, "d: recovery jump"]]);
  }
  seg($("#em-controls"), { label: "Preset", options: CLS, value: "E", onchange: (v) => { em.cls = v; drawEmitter(); } });
  slider($("#em-controls"), { label: "Drive I", values: E.drives, value: 10, onchange: (v) => { em.drive = v; drawEmitter(); } });
  onSlide("s-emitter", drawEmitter);

  /* f–I */
  let fiDrive = 5;
  function drawFI() {
    legend($("#fi-legend"), CLS.map((c, i) => [c, COL[i]]));
    lines($("#fi-chart"), {
      label: "firing rate against drive", x: { label: "drive I", short: "I" }, y: { label: "rate (Hz)", zero: true },
      vlines: [{ x: fiDrive }],
      series: CLS.map((c, i) => ({ name: c, x: E.fi_drives, y: E.fi_hz[c], color: COL[i] }))
    });
    const k = E.fi_drives.indexOf(fiDrive);
    stats($("#fi-stats"), CLS.map((c) => [fmt(E.fi_hz[c][k]) + " Hz", c]));
  }
  slider($("#fi-controls"), { label: "Read at drive", values: E.fi_drives, value: 5, onchange: (v) => { fiDrive = v; drawFI(); } });
  onSlide("s-fi", drawFI);

  /* dt */
  function drawDt() {
    const runs = E.dt_study.runs;
    lines($("#dt-chart"), {
      label: "spike times for five integration steps", height: 250,
      x: { label: "spike time (ms)", short: "t", domain: [0, 300] },
      y: { label: "step", domain: [-0.5, runs.length - 0.5], reverse: true, ticks: runs.map((r, i) => [i, r.dt + " ms"]) },
      series: runs.map((r, i) => ({ x: r.spikes, y: r.spikes.map(() => i), pointsOnly: true, r: 5 }))
    });
    stats($("#dt-stats"), runs.map((r) => [String(r.spikes.length), `spikes at dt = ${r.dt} ms`]));
  }
  onSlide("s-dt", drawDt);

  /* column */
  function drawColumn() {
    const quad = $("#col-quad");
    quad.replaceChildren(...CLS.map((c) => el("div", { class: "panel" }, el("h3", null, c), el("div", { class: "chart" }))));
    CLS.forEach((c, i) => {
      const idx = C.neurons.cls.map((v, k) => (v === i ? k : -1)).filter((k) => k >= 0);
      lines($(".chart", quad.children[i]), {
        label: `${c} positions`, height: 360,
        x: { label: "x (µm)", short: "x", domain: [-260, 260] }, y: { label: "depth (µm)", domain: [0, C.height_um], reverse: true },
        series: [{ x: idx.map((k) => C.neurons.x_um[k]), y: idx.map((k) => C.neurons.z_um[k]), pointsOnly: true, r: 1.8, color: COL[i] }]
      });
    });
    const count = (i) => C.neurons.cls.filter((v) => v === i).length;
    stats($("#col-stats"), [[String(C.n), "neurons"], [C.n_edges.toLocaleString("en-US"), "synaptic edges"], ...CLS.map((c, i) => [String(count(i)), c])]);
  }
  onSlide("s-column", drawColumn);

  /* drive and recurrence */
  const net = { drive: 1, rec: 1 };
  const key = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
  const groups = (() => {
    const out = [];
    CLS.forEach((c, i) => {
      const a = C.shown_cls.indexOf(i);
      out.push([c, a, a + C.shown_cls.filter((v) => v === i).length]);
    });
    return out;
  })();
  function drawNet() {
    const run = C.runs[`${key(net.drive)}|${key(net.rec)}`];
    legend($("#net-legend"), CLS.map((c, i) => [c, COL[i]]));
    raster($("#net-raster"), {
      t: run.t, n: run.n, rows: C.shown_cls.length, xlim: [0, 1000], colors: COL, colorOf: (row) => C.shown_cls[row],
      groups, xlabel: "time (ms)", height: 320
    });
    lines($("#net-rate"), {
      label: "population firing rate", height: 170,
      x: { label: "time (ms)", short: "t", domain: [0, 1000] }, y: { label: "Hz", zero: true },
      series: [{ name: "rate", x: run.pop.map((_, i) => i * 5 + 2.5), y: run.pop, width: 1.5 }]
    });
    stats($("#net-stats"), [[run.total_spikes.toLocaleString("en-US"), "spikes, all neurons"], ...CLS.map((c) => [fmt(run.rate[c]) + " Hz", c + " rate after 100 ms"])]);
  }
  seg($("#net-controls"), { label: "Drive ×", options: C.drive_gains, value: 1, onchange: (v) => { net.drive = v; drawNet(); } });
  seg($("#net-controls"), { label: "Recurrent weight ×", options: C.rec_gains, value: 1, onchange: (v) => { net.rec = v; drawNet(); } });
  onSlide("s-raster", drawNet);

  /* field */
  let contact = 8;
  const tField = range(F.phi[0].length, (i) => i * F.bin_ms);
  const order = range(C.n, (i) => i).sort((a, b) => C.neurons.z_um[a] - C.neurons.z_um[b]);
  function drawField() {
    lines($("#fld-kernel"), {
      label: "kernel weight against neuron depth", height: 190,
      x: { label: "neuron depth (µm)", short: "depth", domain: [0, C.height_um] }, y: { label: "weight", zero: true },
      vlines: [{ x: F.depth_um[contact], text: "contact" }],
      series: [{ name: "weight", x: order.map((k) => C.neurons.z_um[k]), y: order.map((k) => F.kernel[contact][k]) }]
    });
    heat($("#fld-heat"), {
      z: F.phi, x: tField, y: F.depth_um, xlabel: "time (ms)", ylabel: "depth (µm)", unit: "rel.",
      marks: [{ row: contact }], height: 260, label: "field proxy over depth and time"
    });
    lines($("#fld-trace"), {
      label: "signal at the chosen contact", height: 190,
      x: { label: "time (ms)", short: "t", domain: [0, 1000] }, y: { label: "relative" },
      series: [{ name: "φ", x: tField, y: F.phi[contact], width: 1.4 }]
    });
  }
  slider($("#fld-controls"), { label: "Contact", values: range(16, (i) => i), value: 8, format: (i) => `${i + 1} of 16, ${F.depth_um[i]} µm`, onchange: (v) => { contact = v; drawField(); } });
  if (F.lfp_equals_phi && F.source_equals_phi) $("#fld-same").textContent = "In this path the source, φ and LFP proxies are the same array. The three names are three readings of one projection, not three independent measurements.";
  onSlide("s-field", drawField);

  /* CSD */
  let which = "csd";
  function drawCSD() {
    const demean = (row) => { const m = row.reduce((a, b) => a + b, 0) / row.length; return row.map((v) => v - m); };
    const z = which === "phi" ? F.phi : which === "csd" ? F.csd : F.csd.map(demean);
    // Color limits come from the interior contacts: the two edge rows carry the padding artefact.
    const inner = z.slice(1, -1).flat();
    heat($("#csd-heat"), {
      z, x: tField, y: F.depth_um, xlabel: "time (ms)", ylabel: "depth (µm)", unit: "rel.",
      diverging: which !== "phi", height: 340, label: which === "phi" ? "field proxy" : "current source density",
      domain: which === "phi" ? undefined : [Math.min(...inner), Math.max(...inner)]
    });
  }
  seg($("#csd-controls"), { label: "Show", options: [["phi", "φ proxy"], ["csd", "CSD"], ["dyn", "CSD, time mean removed"]], value: "csd", onchange: (v) => { which = v; drawCSD(); } });
  onSlide("s-csd", drawCSD);

  /* ledger */
  const L = D.ledger;
  const classes = [...new Set(L.papers.map((p) => p.class))];
  let filter = "all";
  function drawLedger() {
    const papers = L.papers.filter((p) => (filter === "all" || p.class === filter));
    // Core-method checks of the library are counted apart from paper replications.
    const tally = (rows, what) => {
      const crit = rows.flatMap((p) => p.criteria);
      const n = (v) => crit.filter((c) => c.verdict === v).length;
      return rows.length ? [[String(rows.length), what], [`${n("pass")} / ${n("fail")}`, "their criteria: passed / failed"]] : [];
    };
    stats($("#led-stats"), [...tally(papers.filter((p) => p.class !== "core method"), "paper replications"), ...tally(papers.filter((p) => p.class === "core method"), "core-method checks")]);
    $("#led-body").replaceChildren(...papers.map((p) => {
      const cells = el("div", { class: "cells" }, p.criteria.map((c) => {
        const mark = c.verdict === "pass" ? "✓" : c.verdict === "fail" ? "✗" : "·";
        const b = el("button", { type: "button", class: `cell ${c.verdict}`, "aria-label": `${c.id}: ${c.verdict}. ${c.claim}` }, mark);
        b.onclick = () => { $("#led-claim").textContent = `${p.title} — ${c.id} (${c.verdict}): ${c.claim || "no claim text"}`; };
        return b;
      }));
      return el("tr", null, el("td", null, p.title), el("td", null, p.class), el("td", null, p.criteria.length ? cells : "none scored"));
    }));
  }
  seg($("#led-controls"), { label: "Class", options: ["all", ...classes], value: "all", onchange: (v) => { filter = v; $("#led-claim").textContent = "Choose a square."; drawLedger(); } });
  onSlide("s-ledger", drawLedger);

  window.Deck.start();
})();
