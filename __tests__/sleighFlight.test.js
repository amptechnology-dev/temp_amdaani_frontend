/* eslint-env jest */
import { runInNewContext } from 'vm';
import { flight } from '../src/components/holiday/sleighFlight';
import { regions } from '../src/components/holiday/sleighArt';

// Run the exact embedded script on a controllable frame clock.
function scene(width = 432) {
  const calls = [];
  const harness = [];
  const trail = [];
  let next;
  const noop = () => {};
  const surface = {
    canvas: {},
    save: noop,
    restore: noop,
    rotate: noop,
    scale: noop,
    beginPath: noop,
    arc: noop,
    fill: noop,
    transform: noop,
    setTransform: noop,
    stroke: noop,
    moveTo: (x, y) => harness.push([x, y]),
    lineTo: (x, y) => trail.push([x, y]),
    quadraticCurveTo: (mx, my, x, y) => harness.push([x, y]),
    translate: (x, y) => calls.push([x, y]),
    drawImage: (sheet, ...args) => calls.push(args),
    clearRect: () => {
      calls.length = 0;
      harness.length = 0;
      trail.length = 0;
    },
  };
  const globe = {
    addEventListener: noop,
    pause: jest.fn(),
    play: jest.fn(async () => {}),
  };
  const window = { addEventListener: noop };
  runInNewContext(flight.split('<script>')[1].split('</script>')[0], {
    window,
    innerWidth: width,
    innerHeight: 288,
    devicePixelRatio: 2,
    document: {
      querySelector: () => globe,
      getElementById: () => ({ getContext: () => surface }),
      createElement: () => ({ getContext: () => ({ drawImage: noop }) }),
      addEventListener: noop,
    },
    Image: class {
      set src(value) {
        this.onload();
      }
    },
    requestAnimationFrame(cb) {
      next = cb;
      return 1;
    },
    cancelAnimationFrame() {
      next = null;
    },
  });
  return {
    globe,
    calls,
    harness,
    trail,
    paper(id) {
      const index = calls.findIndex(args =>
        regions[id].every((v, i) => args[i] === v),
      );
      return calls[index - 1];
    },
    set: window.setFlight,
    running: () => !!next,
    tick(ms) {
      const frame = next;
      next = null;
      frame(ms);
    },
  };
}

test('one lap, a three-second full invoice, a right exit and a one-second gap before re-entry', () => {
  const s = scene();
  const draw = id =>
    s.calls.find(args => regions[id].every((v, i) => args[i] === v));
  expect(s.running()).toBe(false);
  s.set(true);
  s.tick(0);
  s.tick(1500);
  expect(draw('sample').slice(-2)).toEqual([68, 82]);
  expect(draw('receipt')).toBeDefined();
  s.tick(6300);
  expect(draw('sample').at(-1)).toBeLessThan(276);
  s.tick(6350);
  expect(draw('sample').slice(-2)).toEqual([256, 276]);
  expect(draw('receipt')).toBeUndefined();
  expect(draw('invoice')).toBeUndefined();
  expect(draw('sleigh')).toBeDefined();
  const parked = s.calls.slice();
  s.tick(9349);
  expect(s.calls).toEqual(parked);
  s.tick(9400);
  expect(draw('sample').at(-1)).toBeLessThan(276);
  s.tick(11000);
  expect(s.paper('sample')[0]).toBeGreaterThan(432);
  expect(s.paper('invoice')[0]).toBeLessThan(432);
  s.tick(11600);
  expect(draw('hat')).toBeDefined();
  expect(draw('sleigh')).toBeUndefined();
  s.tick(12599);
  expect(draw('sleigh')).toBeUndefined();
  s.tick(13000);
  expect(s.paper('sample')[0]).toBeLessThan(0);
  expect(s.harness.at(-1)[0]).toBeGreaterThan(0);
  expect(draw('sleigh')).toBeDefined();
  s.tick(14300 + 7000);
  expect(draw('sample').slice(-2)).toEqual([256, 276]);
  expect(s.globe.play).not.toHaveBeenCalled();
  s.set(false);
  expect(s.globe.play).toHaveBeenCalledTimes(1);
  expect(s.running()).toBe(false);
  expect(s.calls).toHaveLength(0);
  s.set(true);
  s.tick(23000);
  expect(draw('receipt')).toBeDefined();
  s.set(false);
  expect(s.running()).toBe(false);
});

test.each([432, 640])(
  'the lead pulls away before the sleigh and the wake straightens at width %i',
  width => {
    const s = scene(width);
    s.set(true);
    s.tick(0);
    s.tick(8000);
    const santa = s.harness[0][0];
    const lead = s.harness.at(-1)[0];
    s.tick(9750);
    expect(s.harness.at(-1)[0] - lead).toBeGreaterThan(30);
    expect(s.harness[0][0] - santa).toBeLessThan(12);
    s.tick(10350);
    expect(s.harness[0][0] - santa).toBeGreaterThan(60);
    expect(s.paper('sample')[0]).toBeGreaterThan(s.paper('receipt')[0]);
    expect(s.paper('receipt')[0]).toBeGreaterThan(s.paper('invoice')[0]);
    // All three strands run continuously back from the sleigh without looping.
    for (let i = 1; i < s.trail.length; i++) {
      if (i % 60) expect(s.trail[i][0]).toBeLessThanOrEqual(s.trail[i - 1][0]);
    }
    expect(s.trail).toHaveLength(180);
    s.tick(11599);
    expect(s.paper('invoice')[0]).toBeGreaterThan(216 + width / 2 + 32);
  },
);

test('dropped frames do not change the departure physics', () => {
  const regular = scene();
  const skipped = scene();
  for (const s of [regular, skipped]) {
    s.set(true);
    s.tick(0);
  }
  for (let ms = 9350; ms < 10902; ms += 16) regular.tick(ms);
  regular.tick(10902);
  skipped.tick(10902);
  expect(skipped.harness).toEqual(regular.harness);
  expect(skipped.paper('invoice')).toEqual(regular.paper('invoice'));
  expect(skipped.trail).toEqual(regular.trail);
});
