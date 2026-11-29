/* Decorative pointer glow: no network access, input capture or persistent state. */
(() => {
  const hero = document.querySelector(".site-blocks-cover.neural-hover");
  if (!hero || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let frame = 0;
  let x = 0, y = 0;
  hero.addEventListener("pointermove", (event) => {
    const rect = hero.getBoundingClientRect();
    x = event.clientX - rect.left;
    y = event.clientY - rect.top;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      hero.style.setProperty("--neural-x", x + "px");
      hero.style.setProperty("--neural-y", y + "px");
      hero.classList.add("neural-active");
      frame = 0;
    });
  }, { passive: true });
  hero.addEventListener("pointerleave", () => {
    hero.classList.remove("neural-active");
  });
})();
