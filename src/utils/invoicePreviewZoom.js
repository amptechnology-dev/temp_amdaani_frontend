// Pinch and button zoom both run as a GPU transform while the gesture is
// active (no layout work per frame, so it stays smooth). When the gesture
// ends, the final scale is committed once as layout zoom, so the scrollable
// bounds are correct and the text is sharp again.
export const invoicePreviewZoomScript = `
(function () {
  var content = document.getElementById && document.getElementById('invoice-preview-content');
  var stage = document.getElementById && document.getElementById('invoice-preview-stage');
  if (content && stage) {
    if (window.invoicePreviewLayout) { window.invoicePreviewLayout(); return; }
    if (document.body) document.body.style.zoom = '1';
    var MAX_LEVEL = 4;
    var level = clamp(Number(content.dataset && content.dataset.initialZoom) || 1, 1, MAX_LEVEL);
    var fit = 1;
    var pageWidth = Number(content.getAttribute('data-page-width'));
    // Android may expand its layout viewport to the document's overflow width.
    // Only the React Native onLayout measurement represents the visible area.
    var viewportWidth = Number(content.getAttribute('data-viewport-width'));

    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    function layout() {
      var width = Math.max(pageWidth, content.scrollWidth);
      var height = content.scrollHeight;
      if (!(width > 0 && height > 0 && viewportWidth > 0)) return;
      fit = Math.min(viewportWidth / width, 1);
      var scale = fit * level;
      content.style.zoom = String(scale);
      stage.style.width = Math.ceil(width * scale) + 'px';
      stage.style.height = 'auto';
      content.style.position = 'relative';
    }

    function maxScroll() {
      var el = document.scrollingElement;
      var h = el ? el.scrollHeight : Math.ceil(content.scrollHeight * fit * level);
      return {
        x: Math.max(0, (parseFloat(stage.style.width) || viewportWidth) - viewportWidth),
        y: Math.max(0, h - window.innerHeight)
      };
    }

    // We handle pinch ourselves, so switch off the browser's own pinch zoom.
    // One-finger scrolling stays native.
    document.documentElement.style.touchAction = 'pan-x pan-y';
    if (document.body) document.body.style.touchAction = 'pan-x pan-y';
    stage.style.transformOrigin = '0 0';

    // g = the active gesture. fx/fy is the content point that must stay under
    // the fingers (document coordinates), r is the scale ratio so far.
    var g = null;
    var anim = 0;
    var d0 = 1;

    function begin(cx, cy) {
      g = { fx: window.scrollX + cx, fy: window.scrollY + cy, r: 1, cx: cx, cy: cy };
      stage.style.willChange = 'transform';
    }

    function show(r, cx, cy) {
      g.r = r; g.cx = cx; g.cy = cy;
      var tx = window.scrollX + cx - r * g.fx;
      var ty = window.scrollY + cy - r * g.fy;
      stage.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + r + ')';
    }

    function commit() {
      var s = g;
      g = null;
      stage.style.transform = '';
      stage.style.willChange = '';
      level = clamp(level * s.r, 1, MAX_LEVEL);
      if (level < 1.001) level = 1;
      layout();
      var m = maxScroll();
      window.scrollTo(
        level === 1 ? 0 : clamp(s.r * s.fx - s.cx, 0, m.x),
        clamp(s.r * s.fy - s.cy, 0, m.y)
      );
    }

    function spread(t) {
      return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
    }
    function midX(t) { return (t[0].clientX + t[1].clientX) / 2; }
    function midY(t) { return (t[0].clientY + t[1].clientY) / 2; }

    function settleAnimation() {
      if (anim) {
        cancelAnimationFrame(anim);
        anim = 0;
        if (g) commit();
      }
    }

    document.addEventListener('touchstart', function (e) {
      settleAnimation();
      if (e.touches.length === 2) {
        // Claim the second finger before WebView starts native scrolling or
        // its disabled native zoom recognizer cancels our touch sequence.
        if (e.cancelable) e.preventDefault();
        if (!g) {
          begin(midX(e.touches), midY(e.touches));
          d0 = spread(e.touches);
        }
      }
    }, { passive: false });

    document.addEventListener('touchmove', function (e) {
      if (!g || e.touches.length < 2) return;
      if (e.cancelable) e.preventDefault();
      var t = e.touches;
      var next = clamp(level * (spread(t) / d0), 1, MAX_LEVEL);
      show(next / level, midX(t), midY(t));
    }, { passive: false });

    function finish(e) {
      if (g && !anim && e.touches.length < 2) commit();
    }
    document.addEventListener('touchend', finish, { passive: true });
    document.addEventListener('touchcancel', function () {
      if (g && !anim) commit();
    }, { passive: true });
    // iOS fires its own gesture events for pinch; block them.
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

    // Zoom buttons: same transform path, animated, then committed.
    window.invoicePreviewZoom = function (direction) {
      settleAnimation();
      var target = clamp(level * (direction > 0 ? 1.25 : 0.8), 1, MAX_LEVEL);
      if (target === level) return;
      var R = target / level;
      var cx = viewportWidth / 2;
      var cy = window.innerHeight / 2;
      begin(cx, cy);
      var t0 = performance.now();
      function tick(now) {
        var p = Math.min(1, (now - t0) / 180);
        var eased = 1 - Math.pow(1 - p, 3);
        show(Math.pow(R, eased), cx, cy);
        if (p < 1) {
          anim = requestAnimationFrame(tick);
        } else {
          anim = 0;
          commit();
        }
      }
      anim = requestAnimationFrame(tick);
    };

    layout();
    window.invoicePreviewLayout = layout;
    window.addEventListener('resize', layout);
    document.addEventListener('load', layout, true);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(layout).observe(content);
    return;
  }
  if (window.invoicePreviewZoom) return;
  var body = document.body;
  var baseScale = window.visualViewport ? window.visualViewport.scale : 1;
  var zoom = 1;
  var target = 1;
  var frame = 0;
  function stop() { cancelAnimationFrame(frame); frame = 0; target = zoom; }
  document.addEventListener('touchstart', stop, { passive: true });
  window.invoicePreviewZoom = function (direction) {
    var viewport = window.visualViewport;
    var nativeRatio = viewport ? viewport.scale / baseScale : 1;
    target = Math.max(1 / nativeRatio, Math.min(4 / nativeRatio,
      target * (direction > 0 ? 1.25 : 0.8)));
    cancelAnimationFrame(frame);
    var start = zoom;
    var end = target;
    var started = performance.now();
    var centerX = (viewport ? viewport.width : window.innerWidth) / 2;
    var centerY = (viewport ? viewport.height : window.innerHeight) / 2;
    var anchorX = (window.scrollX + centerX) / start;
    var anchorY = (window.scrollY + centerY) / start;
    function tick(now) {
      var progress = Math.min(1, (now - started) / 180);
      var eased = 1 - Math.pow(1 - progress, 3);
      zoom = start + (end - start) * eased;
      body.style.zoom = String(zoom);
      window.scrollTo(Math.max(0, anchorX * zoom - centerX), Math.max(0, anchorY * zoom - centerY));
      frame = progress < 1 ? requestAnimationFrame(tick) : 0;
    }
    frame = requestAnimationFrame(tick);
  };
})();
true;
`;

export const zoomInvoicePreview = (ref, direction) => {
  ref.current?.injectJavaScript(
    `window.invoicePreviewZoom && window.invoicePreviewZoom(${direction > 0 ? 1 : -1}); true;`,
  );
};
