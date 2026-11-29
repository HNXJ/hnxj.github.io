/* Decorative neural flow field: pointer swirls particle trajectories; no network or state. */
(() => {
  const hero = document.querySelector(".site-blocks-cover.neural-hover");
  const canvas = hero?.querySelector(".neural-flow-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const palette = {
    "index-cover": ["#a855f7", "#06b6d4"],
    "labyrinth-cover": ["#06b6d4", "#40e6ae"],
    "info-cover": ["#cfb87c", "#f4aa53"]
  };
  const colors = Object.entries(palette).find(([name]) => hero.classList.contains(name))?.[1]
    || palette["index-cover"];
  const mouse = { x: -1e4, y: -1e4, active: false };
  let width = 1, height = 1, particles = [], time = 0, frame = 0;
  let visible = true;
  const seed = 1.713;
  const random = (n) => {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  let sequence = 0;
  const spawn = () => {
    const i = sequence++;
    return {
      x: random(i * 3 + 1) * width,
      y: random(i * 3 + 2) * height,
      life: 90 + Math.floor(random(i * 3 + 3) * 210),
      hot: i % 9 === 0
    };
  };
  const fit = () => {
    const rect = hero.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sequence = 0;
    particles = Array.from({ length: Math.min(500, Math.max(100, Math.round(width * height / 2400))) }, spawn);
  };
  const noise = (x, y, t) =>
    Math.sin(x * 1.7 + seed + Math.sin(y * 1.3 + t)) +
    0.8 * Math.sin(y * 1.9 - t * 0.7 + Math.cos(x * 1.1 + seed)) +
    0.5 * Math.sin((x + y) * 0.7 + t * 0.5);

  const draw = () => {
    if (!visible) return;
    time += 0.0025;
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.055)";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = 1;
    for (const p of particles) {
      const a = noise(p.x * 0.0024, p.y * 0.0024, time) * Math.PI;
      let vx = Math.cos(a) * 1.35;
      let vy = Math.sin(a) * 1.35;
      if (mouse.active) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 36000) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d2 / 36000) * 3.3;
          vx += (-dy / d + 0.25 * dx / d) * f;
          vy += (dx / d + 0.25 * dy / d) * f;
        }
      }
      const nx = p.x + vx, ny = p.y + vy;
      ctx.strokeStyle = p.hot ? colors[0] : colors[1];
      ctx.globalAlpha = p.hot ? 0.7 : 0.27;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      p.x = nx; p.y = ny; p.life--;
      if (p.life <= 0 || p.x < -5 || p.x > width + 5 || p.y < -5 || p.y > height + 5)
        Object.assign(p, spawn());
    }
    ctx.globalAlpha = 1;
  };
  const tick = () => {
    if (visible) draw();
    frame = requestAnimationFrame(tick);
  };
  fit();
  if (reduced) {
    for (let i = 0; i < 24; i++) draw();
    return;
  }
  const resize = new ResizeObserver(fit);
  resize.observe(hero);
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
  observer.observe(hero);
  if (finePointer) {
    hero.addEventListener("pointermove", (event) => {
      const rect = hero.getBoundingClientRect();
      mouse.x = event.clientX - rect.left;
      mouse.y = event.clientY - rect.top;
      mouse.active = true;
      hero.style.setProperty("--neural-x", mouse.x + "px");
      hero.style.setProperty("--neural-y", mouse.y + "px");
      hero.classList.add("neural-active");
    }, { passive: true });
    hero.addEventListener("pointerleave", () => {
      mouse.active = false;
      hero.classList.remove("neural-active");
    });
  }
  frame = requestAnimationFrame(tick);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(frame);
    else { cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); }
  });
})();
