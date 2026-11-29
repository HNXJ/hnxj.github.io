/* Pointer-reactive neural spotlight.
 * The fixed overlay is decorative only and never captures input.
 */
(() => {
    const overlay = document.querySelector(".neural-overlay");
    if (!overlay || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const root = document.documentElement;
    let frame = 0;
    let x = window.innerWidth * 0.5;
    let y = window.innerHeight * 0.35;

    const update = (event) => {
        x = event.clientX;
        y = event.clientY;
        if (frame) return;
        frame = window.requestAnimationFrame(() => {
            root.style.setProperty("--pointer-x", x + "px");
            root.style.setProperty("--pointer-y", y + "px");
            frame = 0;
        });
    };

    window.addEventListener("pointermove", update, { passive: true });
})();
