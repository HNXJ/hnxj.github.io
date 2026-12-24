/* Slide navigation, controls and charts shared by the interactive decks.
   Static page: no network calls; text goes in through textContent. */
(function () {
  "use strict";
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const color = (c) => (c && c.startsWith("--") ? css(c) : c);

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n[k] = v;
      else if (v !== null && v !== undefined) n.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined) n.append(kid);
    return n;
  }
  function svg(tag, attrs, text) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    return n;
  }
  const fmt = (v, d) => {
    if (v === null || v === undefined || Number.isNaN(v)) return "–";
    if (d !== undefined) return v.toFixed(d);
    const a = Math.abs(v);
    if (a === 0) return "0";
    if (a >= 10000) return (v / 1000).toFixed(0) + "k";
    if (a >= 100) return v.toFixed(0);
    if (a >= 1) return String(+v.toFixed(2));
    return String(+v.toPrecision(2));
  };

  /* ---- controls ---------------------------------------------------------- */
  function slider(host, { label, values, value, format, onchange }) {
    const show = format || String;
    let i = Math.max(0, values.indexOf(value));
    const out = el("output", null, show(values[i]));
    const input = el("input", { type: "range", min: 0, max: values.length - 1, step: 1, value: i, "aria-label": label });
    input.oninput = () => { i = +input.value; out.textContent = show(values[i]); input.setAttribute("aria-valuetext", show(values[i])); onchange(values[i]); };
    host.append(el("label", { class: "control" }, el("span", null, label + ": ", out), input));
  }
  function seg(host, { label, options, value, onchange }) {
    const box = el("div", { class: "seg", role: "group", "aria-label": label });
    for (const o of options) {
      const [val, text] = Array.isArray(o) ? o : [o, String(o)];
      const b = el("button", { type: "button", "aria-pressed": String(val === value) }, text);
      b.onclick = () => { $$("button", box).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); onchange(val); };
      box.append(b);
    }
    host.append(el("div", { class: "control" }, el("span", null, label), box));
  }
  function stats(host, items) {
    host.replaceChildren(...items.map(([v, k]) => el("div", { class: "stat" }, el("b", null, v), el("span", null, k))));
  }
  function legend(host, items) {
    host.replaceChildren(...items.map(([name, c]) => {
      const i = el("i");
      i.style.background = color(c);
      return el("span", null, i, name);
    }));
  }
  function quiz(host) {
    const right = +host.dataset.answer;
    const buttons = $$("[data-option]", host);
    const status = el("p", { class: "sr", role: "status" });
    host.append(status);
    buttons.forEach((b, i) => {
      b.onclick = () => {
        host.classList.add("done");
        buttons.forEach((x, j) => x.setAttribute("aria-pressed", String(j === i)));
        const verdict = $(".verdict", host);
        if (verdict) verdict.textContent = i === right ? "Yes. " : "Not quite. ";
        status.textContent = $(".answer", host).textContent;
      };
    });
  }

  /* ---- shared chart frame ------------------------------------------------ */
  function frame(host, height) {
    host.replaceChildren();
    const w = Math.max(220, host.clientWidth || 600);
    const tip = el("div", { class: "tip" });
    return { w, h: height, tip };
  }
  function place(tip, host, x, y) {
    tip.style.display = "block";
    const max = host.clientWidth - tip.offsetWidth - 4;
    tip.style.left = Math.max(0, Math.min(max, x + 12)) + "px";
    tip.style.top = Math.max(0, y - 10) + "px";
  }
  function ticks(lo, hi, n) {
    const span = hi - lo || 1;
    const raw = span / n;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toPrecision(12));
    return out;
  }
  const extent = (arrs) => {
    let lo = Infinity, hi = -Infinity;
    for (const a of arrs) for (const v of a) if (v !== null && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return lo <= hi ? [lo, hi] : [0, 1];
  };

  /* ---- lines (optionally with points and bands) -------------------------- */
  function lines(host, o) {
    const { w, h, tip } = frame(host, o.height || 260);
    const M = { l: o.y.ticks ? 70 : 52, r: o.right || 16, t: 8, b: 36 };
    const logx = !!o.x.log;
    const tx = (v) => (logx ? Math.log10(v) : v);
    const xd = o.x.domain || extent(o.series.map((s) => s.x));
    const yd = o.y.domain || extent(o.series.flatMap((s) => (s.lo ? [s.y, s.lo, s.hi] : [s.y])));
    const pad = o.y.domain ? 0 : (yd[1] - yd[0]) * 0.06 || 1;
    const y0 = o.y.zero ? Math.min(0, yd[0]) : yd[0] - pad, y1 = yd[1] + pad;
    const X = (v) => M.l + ((tx(v) - tx(xd[0])) / (tx(xd[1]) - tx(xd[0]) || 1)) * (w - M.l - M.r);
    const Y = (v) => M.t + (o.y.reverse ? (v - y0) / (y1 - y0 || 1) : 1 - (v - y0) / (y1 - y0 || 1)) * (h - M.t - M.b);
    const s = svg("svg", { viewBox: `0 0 ${w} ${h}`, height: h, role: "img", "aria-label": o.label || "chart" });
    const ink = css("--ink-2"), grid = css("--grid");
    for (const [v, text] of o.y.ticks || ticks(y0, y1, 4).map((t) => [t, fmt(t)])) {
      s.append(svg("line", { x1: M.l, x2: w - M.r, y1: Y(v), y2: Y(v), stroke: grid }));
      s.append(svg("text", { x: M.l - 6, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: ink }, text));
    }
    const xt = logx ? o.series[0].x : ticks(xd[0], xd[1], w < 420 ? 4 : 7);
    for (const v of xt) s.append(svg("text", { x: X(v), y: h - M.b + 15, "text-anchor": "middle", "font-size": 11, fill: ink }, fmt(v)));
    s.append(svg("text", { x: (M.l + w - M.r) / 2, y: h - 5, "text-anchor": "middle", "font-size": 12, fill: ink }, o.x.label || ""));
    s.append(svg("text", { x: 12, y: (M.t + h - M.b) / 2, "text-anchor": "middle", "font-size": 12, fill: ink, transform: `rotate(-90 12 ${(M.t + h - M.b) / 2})` }, o.y.label || ""));
    for (const v of o.vlines || []) {
      s.append(svg("line", { x1: X(v.x), x2: X(v.x), y1: M.t, y2: h - M.b, stroke: ink, "stroke-dasharray": "3 3" }));
      if (v.text) s.append(svg("text", { x: X(v.x) + 4, y: M.t + 11, "font-size": 11, fill: ink }, v.text));
    }
    for (const v of o.hlines || []) {
      s.append(svg("line", { x1: M.l, x2: w - M.r, y1: Y(v.y), y2: Y(v.y), stroke: ink, "stroke-dasharray": "3 3" }));
      if (v.text) s.append(svg("text", { x: w - M.r - 2, y: Y(v.y) - 4, "text-anchor": "end", "font-size": 11, fill: ink }, v.text));
    }
    const path = (xs, ys) => {
      let d = "", pen = false;
      for (let i = 0; i < xs.length; i++) {
        if (ys[i] === null || !Number.isFinite(ys[i])) { pen = false; continue; }
        d += (pen ? "L" : "M") + X(xs[i]).toFixed(1) + " " + Y(ys[i]).toFixed(1);
        pen = true;
      }
      return d;
    };
    for (const q of o.series) {
      const c = color(q.color || "--c1");
      if (q.lo) {
        const d = path(q.x, q.hi) + path(q.x.slice().reverse(), q.lo.slice().reverse()).replace(/^M/, "L") + "Z";
        s.append(svg("path", { d, fill: c, opacity: 0.16 }));
      }
      if (!q.pointsOnly) s.append(svg("path", { d: path(q.x, q.y), fill: "none", stroke: c, "stroke-width": q.width || 2, "stroke-dasharray": q.dash || "none", opacity: q.opacity || 1 }));
      if (q.points || q.pointsOnly) q.x.forEach((v, i) => {
        if (Number.isFinite(q.y[i])) s.append(svg("circle", { cx: X(v), cy: Y(q.y[i]), r: q.r || 4, fill: c, stroke: css("--surface"), "stroke-width": 1.5 }));
      });
    }
    const cross = svg("line", { y1: M.t, y2: h - M.b, stroke: ink, opacity: 0 });
    s.append(cross);
    s.onpointermove = (ev) => {
      const box = s.getBoundingClientRect();
      const px = ((ev.clientX - box.left) / box.width) * w;
      const xs = o.series[0].x;
      let best = 0;
      for (let i = 1; i < xs.length; i++) if (Math.abs(X(xs[i]) - px) < Math.abs(X(xs[best]) - px)) best = i;
      const x = xs[best];
      cross.setAttribute("x1", X(x)); cross.setAttribute("x2", X(x)); cross.setAttribute("opacity", 0.5);
      const rows = o.series.filter((q) => q.name).map((q) => {
        let k = 0;
        for (let i = 1; i < q.x.length; i++) if (Math.abs(q.x[i] - x) < Math.abs(q.x[k] - x)) k = i;
        return `${q.name}: ${fmt(q.y[k])}`;
      });
      tip.textContent = [`${o.x.short || o.x.label}: ${fmt(x)}`, ...rows].join("\n");
      place(tip, host, (X(x) / w) * box.width, ev.clientY - box.top);
    };
    s.onpointerleave = () => { tip.style.display = "none"; cross.setAttribute("opacity", 0); };
    host.append(s, tip);
  }

  /* ---- canvas helpers ---------------------------------------------------- */
  function canvas(w, h) {
    const c = el("canvas", { role: "img" });
    const r = window.devicePixelRatio || 1;
    c.width = Math.round(w * r); c.height = Math.round(h * r);
    c.style.height = h + "px";
    const g = c.getContext("2d");
    g.scale(r, r);
    g.font = "11px system-ui,sans-serif";
    return [c, g];
  }
  function axes(g, o, M, w, h, xd, yTicks, Y) {
    const ink = css("--ink-2");
    g.fillStyle = ink; g.strokeStyle = ink;
    g.textAlign = "center";
    for (const v of ticks(xd[0], xd[1], w < 420 ? 4 : 7)) g.fillText(fmt(v), M.l + ((v - xd[0]) / (xd[1] - xd[0])) * (w - M.l - M.r), h - M.b + 14);
    g.fillText(o.xlabel || "", (M.l + w - M.r) / 2, h - 5);
    g.textAlign = "right";
    for (const [v, text] of yTicks) g.fillText(text, M.l - 6, Y(v) + 4);
    g.save(); g.translate(11, (M.t + h - M.b) / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillText(o.ylabel || "", 0, 0); g.restore();
  }

  /* raster: o = {t, n, rows, color(row), groups:[[name, firstRow, endRow]], xlim} */
  function raster(host, o) {
    const { w, h } = frame(host, o.height || 300);
    const M = { l: 52, r: 16, t: 6, b: 34 };
    const [c, g] = canvas(w, h);
    c.setAttribute("aria-label", o.label || "spike raster");
    const xd = o.xlim;
    const Y = (row) => M.t + (row / o.rows) * (h - M.t - M.b);
    const dot = Math.max(1, (h - M.t - M.b) / o.rows);
    const colors = o.colors.map(color);
    for (let i = 0; i < o.t.length; i++) {
      const x = M.l + ((o.t[i] - xd[0]) / (xd[1] - xd[0])) * (w - M.l - M.r);
      if (x < M.l || x > w - M.r) continue;
      g.fillStyle = colors[o.colorOf(o.n[i])];
      g.fillRect(x, Y(o.n[i]), 1.6, Math.max(1.4, dot));
    }
    g.strokeStyle = css("--line");
    for (const [, , end] of o.groups.slice(0, -1)) { g.beginPath(); g.moveTo(M.l, Y(end)); g.lineTo(w - M.r, Y(end)); g.stroke(); }
    axes(g, o, M, w, h, xd, o.groups.map(([name, a, b]) => [(a + b) / 2, name]), Y);
    host.append(c);
  }

  /* heatmap: o = {z (rows x cols), x, y, diverging, unit, mask (rows x cols, true = valid)} ; row 0 on top
     unless o.ylow (row 0 at the bottom). */
  function ramp(t, diverging) {
    const hex = (s) => { s = s.replace("#", ""); if (s.length === 3) s = s.split("").map((a) => a + a).join(""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
    const mix = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
    const light = document.documentElement.dataset.theme === "light";
    if (diverging) {
      const mid = hex(css("--mid"));
      return t < 0.5 ? mix(hex("#4d9bf0"), mid, t * 2) : mix(mid, hex("#eb5a5b"), (t - 0.5) * 2);
    }
    const stops = (light ? ["#ffffff", "#b6d5f8", "#519ced", "#1757ac", "#0e3d7e"] : ["#121212", "#0e3d7e", "#2370cd", "#6aabf1", "#e8f2fe"]).map(hex);
    const p = Math.max(0, Math.min(0.999999, t)) * (stops.length - 1);
    return mix(stops[Math.floor(p)], stops[Math.floor(p) + 1], p % 1);
  }
  function heat(host, o) {
    const { w, h, tip } = frame(host, o.height || 260);
    const M = { l: 52, r: 66, t: 6, b: 34 };
    const rows = o.z.length, cols = o.z[0].length;
    const [c, g] = canvas(w, h);
    c.setAttribute("aria-label", o.label || "heatmap");
    let [lo, hi] = o.domain || extent(o.z);
    if (o.diverging) { const m = Math.max(Math.abs(lo), Math.abs(hi)) || 1; lo = -m; hi = m; }
    const off = el("canvas");
    off.width = cols; off.height = rows;
    const og = off.getContext("2d");
    const img = og.createImageData(cols, rows);
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const src = o.ylow ? rows - 1 - r : r;
      const rgb = ramp((o.z[src][k] - lo) / (hi - lo || 1), o.diverging);
      const i = 4 * (r * cols + k);
      img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2];
      img.data[i + 3] = o.mask && !o.mask[src][k] ? 60 : 255;
    }
    og.putImageData(img, 0, 0);
    const pw = w - M.l - M.r, ph = h - M.t - M.b;
    g.imageSmoothingEnabled = false;
    g.drawImage(off, M.l, M.t, pw, ph);
    const rowPos = (r) => M.t + ((o.ylow ? rows - 1 - r : r) + 0.5) * (ph / rows);
    const nTicks = Math.min(rows, 6);
    const yt = Array.from({ length: nTicks }, (_, i) => Math.round((i * (rows - 1)) / Math.max(1, nTicks - 1)));
    const xd = [o.x[0], o.x[o.x.length - 1]];
    axes(g, o, M, w, h, xd, yt.map((r) => [r, fmt(o.y[r])]), rowPos);
    for (const m of o.marks || []) {
      const y = rowPos(m.row);
      g.strokeStyle = css("--accent"); g.lineWidth = 2; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(M.l, y); g.lineTo(w - M.r, y); g.stroke(); g.setLineDash([]); g.lineWidth = 1;
    }
    for (let i = 0; i < ph; i++) { const rgb = ramp(1 - i / ph, o.diverging); g.fillStyle = `rgb(${rgb})`; g.fillRect(w - M.r + 10, M.t + i, 10, 1); }
    g.fillStyle = css("--ink-2"); g.textAlign = "left";
    g.fillText(fmt(hi), w - M.r + 24, M.t + 9);
    g.fillText(fmt(lo), w - M.r + 24, h - M.b);
    if (o.unit) g.fillText(o.unit, w - M.r + 24, M.t + ph / 2 + 4);
    c.onpointermove = (ev) => {
      const box = c.getBoundingClientRect();
      const px = ((ev.clientX - box.left) / box.width) * w, py = ((ev.clientY - box.top) / box.height) * h;
      const k = Math.floor(((px - M.l) / pw) * cols), rr = Math.floor(((py - M.t) / ph) * rows);
      if (k < 0 || k >= cols || rr < 0 || rr >= rows) { tip.style.display = "none"; return; }
      const r = o.ylow ? rows - 1 - rr : rr;
      tip.textContent = `${o.xlabel}: ${fmt(o.x[k])}\n${o.ylabel}: ${fmt(o.y[r])}\nvalue: ${fmt(o.z[r][k])}`;
      place(tip, host, ev.clientX - box.left, ev.clientY - box.top);
    };
    c.onpointerleave = () => { tip.style.display = "none"; };
    host.append(c, tip);
  }

  /* histogram: o = {edges, counts, mark} */
  function hist(host, o) {
    const { w, h, tip } = frame(host, o.height || 220);
    const M = { l: 46, r: 12, t: 8, b: 36 };
    const s = svg("svg", { viewBox: `0 0 ${w} ${h}`, height: h, role: "img", "aria-label": o.label || "histogram" });
    const [x0, x1] = o.domain || [o.edges[0], o.edges[o.edges.length - 1]];
    const top = Math.max(...o.counts) * 1.08 || 1;
    const X = (v) => M.l + ((v - x0) / (x1 - x0)) * (w - M.l - M.r);
    const Y = (v) => M.t + (1 - v / top) * (h - M.t - M.b);
    const ink = css("--ink-2");
    for (const v of ticks(0, top, 3)) {
      s.append(svg("line", { x1: M.l, x2: w - M.r, y1: Y(v), y2: Y(v), stroke: css("--grid") }));
      s.append(svg("text", { x: M.l - 6, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: ink }, fmt(v)));
    }
    o.counts.forEach((n, i) => {
      const bw = X(o.edges[i + 1]) - X(o.edges[i]);
      const b = svg("rect", { x: X(o.edges[i]) + 0.5, y: Y(n), width: Math.max(0.5, bw - 1), height: Y(0) - Y(n), fill: color(o.color || "--c1") });
      b.onpointermove = (ev) => {
        const box = s.getBoundingClientRect();
        tip.textContent = `${fmt(o.edges[i])} to ${fmt(o.edges[i + 1])}\ncount: ${n}`;
        place(tip, host, ev.clientX - box.left, ev.clientY - box.top);
      };
      b.onpointerleave = () => { tip.style.display = "none"; };
      s.append(b);
    });
    for (const v of ticks(x0, x1, w < 420 ? 4 : 7)) s.append(svg("text", { x: X(v), y: h - M.b + 15, "text-anchor": "middle", "font-size": 11, fill: ink }, fmt(v)));
    for (const m of o.marks || []) {
      s.append(svg("line", { x1: X(m.x), x2: X(m.x), y1: M.t, y2: h - M.b, stroke: color(m.color || "--accent"), "stroke-width": 2, "stroke-dasharray": m.dash || "none" }));
      s.append(svg("text", { x: X(m.x) + (X(m.x) > w * 0.7 ? -5 : 5), y: M.t + 11, "font-size": 11, fill: css("--ink"), "text-anchor": X(m.x) > w * 0.7 ? "end" : "start" }, m.text));
    }
    s.append(svg("text", { x: (M.l + w - M.r) / 2, y: h - 5, "text-anchor": "middle", "font-size": 12, fill: ink }, o.xlabel || ""));
    host.append(s, tip);
  }

  /* ---- deck -------------------------------------------------------------- */
  const painters = new Map();
  let slides = [], at = 0;
  function paint() {
    for (const fn of painters.get(slides[at].id) || []) fn();
  }
  function go(i) {
    at = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, k) => s.classList.toggle("on", k === at));
    $("#counter").textContent = `${at + 1} / ${slides.length}`;
    $("#prev").disabled = at === 0;
    $("#next").disabled = at === slides.length - 1;
    $$("#dots button").forEach((b, k) => (k === at ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    $("main").scrollTop = 0;
    if (location.hash !== "#" + (at + 1)) history.replaceState(null, "", "#" + (at + 1));
    paint();
  }
  function start() {
    slides = $$(".slide");
    const dots = $("#dots");
    slides.forEach((s, k) => {
      const b = el("button", { type: "button", "aria-label": `Slide ${k + 1}: ${s.dataset.title || ""}`, title: s.dataset.title || "" });
      b.onclick = () => go(k);
      dots.append(b);
    });
    $$(".quiz").forEach(quiz);
    $("#prev").onclick = () => go(at - 1);
    $("#next").onclick = () => go(at + 1);
    $("#theme").onclick = () => {
      const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem("theme", t); } catch (e) { /* private mode */ }
      paint();
    };
    window.addEventListener("keydown", (e) => {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(at + 1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(at - 1); }
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(slides.length - 1);
    });
    let timer = 0, width = window.innerWidth;
    window.addEventListener("resize", () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      clearTimeout(timer); timer = setTimeout(paint, 120);
    });
    // Print lays out every slide, so draw the ones not yet visited.
    window.addEventListener("beforeprint", () => {
      slides.forEach((s) => { s.classList.add("on"); for (const fn of painters.get(s.id) || []) fn(); });
    });
    window.addEventListener("afterprint", () => go(at));
    window.addEventListener("hashchange", () => { const n = parseInt(location.hash.slice(1), 10); if (n && n - 1 !== at) go(n - 1); });
    go((parseInt(location.hash.slice(1), 10) || 1) - 1);
  }
  function onSlide(id, fn) {
    if (!painters.has(id)) painters.set(id, []);
    painters.get(id).push(fn);
  }

  window.Deck = { $, $$, el, css, fmt, slider, seg, stats, legend, lines, raster, heat, hist, onSlide, start };
})();
