/* eslint-env jest */
import vm from 'vm';
import { invoicePreviewZoomScript } from '../src/utils/invoicePreviewZoom';

test('review opens enlarged while preserving the full invoice width', () => {
  const content = { dataset: { initialZoom: '1.8' }, style: {}, scrollWidth: 794, scrollHeight: 1123,
    getAttribute: name => name === 'data-page-width' ? '794' : '360' };
  const stage = { style: {} };
  const document = {
    documentElement: { style: {} },
    getElementById: id => id === 'invoice-preview-content' ? content : stage,
    addEventListener: jest.fn(),
  };
  vm.runInNewContext(invoicePreviewZoomScript, { window: { addEventListener: jest.fn() }, document });
  expect(Number(content.style.zoom)).toBeCloseTo(360 / 794 * 1.8);
  expect(parseFloat(stage.style.width)).toBeCloseTo(648, 0);
});

test('scaled scroll bounds include every page and return to fit after repeated zooms', () => {
  const content = { style: {}, scrollWidth: 816, scrollHeight: 2400,
    getAttribute: name => name === 'data-page-width' ? '816' : '360' };
  const stage = { style: {} };
  const listeners = {};
  const options = {};
  let frame;
  let time = 0;
  const earlyZoomHandler = jest.fn();
  const window = { innerHeight: 600, scrollX: 0, scrollY: 0,
    invoicePreviewZoom: earlyZoomHandler,
    addEventListener: jest.fn(),
    scrollTo(x, y) { this.scrollX = x; this.scrollY = y; },
  };
  const document = {
    documentElement: { clientWidth: 980, style: {} },
    getElementById: id => id === 'invoice-preview-content' ? content : stage,
    addEventListener: (name, fn, opts) => { listeners[name] = fn; options[name] = opts; },
  };
  vm.runInNewContext(invoicePreviewZoomScript, {
    window, document,
    performance: { now: () => time },
    requestAnimationFrame: fn => { frame = fn; return 1; },
    cancelAnimationFrame: () => { frame = null; },
  });
  const zoom = direction => {
    window.invoicePreviewZoom(direction);
    if (frame) { const fn = frame; frame = null; time += 180; fn(time); }
  };
  expect(window.invoicePreviewZoom).not.toBe(earlyZoomHandler);
  expect(stage.style.width).toBe('360px');
  expect(content.style.zoom).toBe(String(360 / 816));
  expect(stage.style.height).toBe('auto');
  expect(content.style.position).toBe('relative');
  expect(options.touchstart.passive).toBe(false);
  const touches = distance => [
    { clientX: 180 - distance / 2, clientY: 200 },
    { clientX: 180 + distance / 2, clientY: 200 },
  ];
  const preventDefault = jest.fn();
  listeners.touchstart({ touches: touches(100), cancelable: true, preventDefault });
  expect(preventDefault).toHaveBeenCalledTimes(1);
  listeners.touchmove({ touches: touches(200), cancelable: true, preventDefault });
  expect(stage.style.transform).toContain('scale(2)');
  listeners.touchend({ touches: [] });
  expect(stage.style.width).toBe('720px');
  listeners.touchstart({ touches: touches(200), cancelable: true, preventDefault });
  listeners.touchmove({ touches: touches(100), cancelable: true, preventDefault });
  listeners.touchcancel({ touches: touches(100) });
  expect(stage.style.width).toBe('360px');
  expect(stage.style.transform).toBe('');
  for (let i = 0; i < 20; i++) zoom(1);
  expect(stage.style.width).toBe('1440px');
  expect(Number(content.style.zoom)).toBeCloseTo(360 / 816 * 4);
  content.scrollHeight = 3000;
  listeners.load();
  expect(stage.style.height).toBe('auto');
  expect(content.style.transform).toBeUndefined();
  for (let i = 0; i < 20; i++) zoom(-1);
  expect(stage.style.width).toBe('360px');
  expect(window.scrollX).toBe(0);
  expect(window.scrollY).toBe(0);
});

function setup() {
  let time = 0;
  let next = 0;
  const frames = new Map();
  const listeners = {};
  const body = { style: {} };
  const window = {
    visualViewport: { scale: 0.5, width: 816, height: 1000 },
    scrollX: 0, scrollY: 100,
    scrollTo(x, y) { this.scrollX = x; this.scrollY = y; },
  };
  vm.runInNewContext(invoicePreviewZoomScript, {
    window,
    document: { body, addEventListener: (name, fn) => { listeners[name] = fn; } },
    performance: { now: () => time },
    requestAnimationFrame: fn => { frames.set(++next, fn); return next; },
    cancelAnimationFrame: id => frames.delete(id),
  });
  const advance = ms => {
    time += ms;
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(fn => fn(time));
  };
  return { window, body, advance, listeners, frames };
}

test('animates repeated presses from the current zoom and restores fit', () => {
  const { window, body, advance } = setup();
  window.invoicePreviewZoom(1);
  advance(90);
  expect(Number(body.style.zoom)).toBeGreaterThan(1);
  expect(Number(body.style.zoom)).toBeLessThan(1.25);
  window.invoicePreviewZoom(1);
  advance(180);
  expect(Number(body.style.zoom)).toBeCloseTo(1.5625);
  for (let i = 0; i < 10; i++) window.invoicePreviewZoom(-1);
  advance(180);
  expect(Number(body.style.zoom)).toBe(1);
});

test('touch interrupts button animation and zoom out accounts for native pinch', () => {
  const { window, body, advance, listeners, frames } = setup();
  window.invoicePreviewZoom(1);
  advance(60);
  listeners.touchstart();
  expect(frames.size).toBe(0);
  window.visualViewport.scale = 1;
  for (let i = 0; i < 10; i++) window.invoicePreviewZoom(-1);
  advance(180);
  expect(Number(body.style.zoom)).toBe(0.5);
  expect(body.style.transform).toBeUndefined();
});
