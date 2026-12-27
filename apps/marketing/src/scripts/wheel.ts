// A wheel or a trackpad moves one stop at a time. Swipes and keys already do, by the browser's own snapping, but a wheel's
// small notch snaps back and a hard flick skips a stop, so a wheel is read here: one gesture, one stop.
const QUIET = 160;
/** How long a wheel has to keep turning before it counts as asking for the next stop. */
const HELD = 850;

export function startWheel() {
  const parts = [...document.querySelectorAll<HTMLElement>(".hero, .beat, main > .sec, .lfoot")];
  /** Where the page stops, and how far you can scroll on inside a part that's taller than the window. */
  const stops = () => {
    const most = document.documentElement.scrollHeight - innerHeight;
    return parts.map((el) => {
      const { top, height } = el.getBoundingClientRect();
      const from = Math.min(most, Math.round(top + scrollY));
      return {
        from,
        to: el.matches(".sec") ? Math.max(from, Math.round(from + height - innerHeight)) : from,
      };
    });
  };
  let [last, peak, before, stepped] = [-1e9, 0, 0, -1e9];
  let way = 0;
  /** Where a tall part is being scrolled to. */
  let [goal, raf] = [0, 0];
  const ease = () => {
    raf = 0;
    const left = goal - scrollY;
    scrollTo({ top: Math.abs(left) < 1.5 ? goal : scrollY + left * 0.22, behavior: "instant" });
    if (Math.abs(left) >= 1.5) raf = requestAnimationFrame(ease);
  };

  addEventListener(
    "wheel",
    (event) => {
      const inside = event.target instanceof Element && event.target.closest(".menu nav");
      if (event.ctrlKey || inside || Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.deltaY === 0)
        return;
      event.preventDefault();
      const now = event.timeStamp;
      const by = event.deltaY * (event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? innerHeight : 1);
      const size = Math.abs(by);
      const fresh = now - last > QUIET || Math.sign(by) !== way;
      // A second flick while the first is still dying away.
      const again = now - stepped > 420 && size > before * 1.6 + 8;
      if (fresh || again) peak = 0;
      peak = Math.max(peak, size);
      const held = now - stepped > HELD && size > peak * 0.8;
      [last, before, way] = [now, size, Math.sign(by)];

      const all = stops();
      const tall = all.find(({ from, to }) => to - from > 4 && scrollY >= from - 2 && scrollY <= to + 2);
      if (tall && now - stepped > 420) {
        const base = raf ? goal : scrollY;
        const next = Math.min(tall.to, Math.max(tall.from, base + by));
        if (Math.abs(next - base) > 1) {
          goal = next;
          if (raf === 0) raf = requestAnimationFrame(ease);
          return;
        }
      }
      if (!(fresh || again || held)) return;
      // From wherever it's heading, so a flick during a glide goes one further.
      const at = now - stepped < 700 ? goal : scrollY;
      const next = way > 0 ? all.find(({ from }) => from > at + 4) : all.findLast(({ to }) => to < at - 4);
      if (!next) return;
      cancelAnimationFrame(raf);
      raf = 0;
      goal = way > 0 ? next.from : next.to;
      stepped = now;
      scrollTo({ top: goal, behavior: "smooth" });
    },
    { passive: false },
  );
}
