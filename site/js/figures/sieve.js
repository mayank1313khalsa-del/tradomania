/**
 * Sieve: five plates stepping up and back, each with fewer holes than the one
 * below, from the data at the front to the single outcome at the top. The
 * plate under the pointer slides out towards you and its holes light; the
 * others follow less, staggered outwards from it on the 700ms lift curve. The
 * read-out names the stage. The slider is how far the plate slides, in world
 * units.
 *
 * Tradomania's Intelligence Centre figure, on the Hairline kernel
 * (@lucasmarkes/hairline, MIT). Decoration only: it shows no market data.
 *
 * The pattern: discrete items at different heights. Tweens, a stagger by
 * distance, a falloff with a floor, and a hit test that casts the pointer onto
 * each plate's own resting top, highest first, so a plate sliding out from
 * under the pointer cannot flip the choice.
 */
const {
  Cam, clamp, facing, fit, proj, prism, rings, unproj,
  tdone, tset, tval, tween, disposer, flatDot, mk, place, pointer, put, register, solid,
} = HL;

const N = 5, W = 120, D0 = 150, DY = 24, GZ = 14, T = 3.2, R = 7, B = 1.6, HOLE = 2.3, MAX = 34;
const NAMES = ["data", "context", "gates", "decision", "outcome"];
const REST = [2, 5, 9, 5, 2];               // rest is a slight fan, the gates plate furthest out
const REACH = [1, 0.32, 0.12, 0.06, 0.06];  // how far a plate follows, by its distance from the chosen one
const STEP = 45;                            // ms of stagger for each plate of distance

const depth = (k) => D0 - k * DY;           // plate k runs from y = 0 to its front edge at depth(k)
const z0 = (k) => k * GZ;                   // and stands from z0(k) to z0(k) + T

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let slide = clamp(value, 0, MAX), act = -1;

  // fitted to the most extreme pose: the bottom plate slid all the way out, the top plate's back corner
  const C = Cam(45, 0.5, 1.48);
  fit(C, [[0, 0, z0(N - 1) + T], [W, 0, z0(N - 1) + T], [0, depth(0) + MAX + REST[0], 0], [W, depth(0) + MAX + REST[0], 0], [W, 0, 0], [0, depth(0), 0]], 200, 166);
  const P = proj(C), front = facing(C);

  // back to front: a higher plate is nearer the camera wherever two overlap, so bottom first
  const g = mk("g", {}, svg);
  const plates = [];
  for (let k = 0; k < N; k++) {
    const s = solid(g), holes = [];
    for (let i = 0; i < N - k; i++) holes.push(flatDot(s.g, C, HOLE, k === N - 1 ? "dot" : "dot off"));
    plates.push({ s, holes, y: tween(REST[k]), last: null });
  }

  /** Plate k slid out by v: its rounded outline and crease, and its row of holes across the middle of its visible band. */
  function draw(k, v) {
    const p = plates[k];
    if (p.last === v) return;
    p.last = v;
    const [ring, inner] = rings(0, v, W, depth(k) + v, R, B);
    put(p.s, prism(P, front, ring, inner, z0(k), z0(k) + T));
    const yc = depth(k) + v - DY / 2, n = p.holes.length;
    p.holes.forEach((el, i) => place(el, P((W * (i + 1)) / (n + 1), yc, z0(k) + T)));
  }

  const L = register(stage, (_dt, now) => {
    let moving = false;
    plates.forEach((p, k) => { draw(k, tval(p.y, now)); if (!tdone(p.y, now)) moving = true; });
    return moving;
  });
  bag.add(L.unregister);

  /** The plate whose RESTING top is under the point, highest first; -1 for none. The front edge keeps a small margin for the plate's thickness. */
  function hit([sx, sy]) {
    for (let k = N - 1; k >= 0; k--) {
      const [x, y] = unproj(C, sx, sy, z0(k) + T);
      if (x >= 0 && x <= W && y >= REST[k] && y <= depth(k) + REST[k] + 4) return k;
    }
    return -1;
  }

  /** Sends every plate to where the choice a puts it, the stagger spreading out from `from`. */
  function aim(a, from, now) {
    plates.forEach((p, k) => {
      const to = a < 0 ? REST[k] : REST[k] + slide * REACH[Math.abs(k - a)];
      tset(p.y, to, now, Math.abs(k - from) * STEP);
      p.s.sil.classList.toggle("hi", k === a);
      const lit = k === a || (a < 0 && k === N - 1);
      p.holes.forEach((el) => el.classList.toggle("off", !lit));
    });
  }

  function setActive(a) {
    if (a === act) return;
    const from = a >= 0 ? a : act;
    act = a;
    aim(a, from, performance.now());
    read.textContent = a < 0 ? "rest" : NAMES[a];
    L.wake();
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { slide = clamp(v, 0, MAX); if (act >= 0) { aim(act, act, performance.now()); L.wake(); } },
    destroy: bag.dispose,
  };
}

hairline({
  name: "sieve",
  means: "Five plates, each passing fewer holes than the one below: the plate under the pointer slides out and its holes light.",
  rules: [1, 2, 3, 5],
  range: [12, 24, 34],
  tour: [[150, 230], [205, 160], [255, 105], null],
  mount,
});
