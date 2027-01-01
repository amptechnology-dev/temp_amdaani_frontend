import { atlasUri, regions } from './sleighArt';

// Runs inside the globe's existing renderer. No frame updates cross the RN bridge.
// One transparent surface, drawn in depth order around the existing globe.
export const flight = `
<canvas id="near"></canvas>
<script>
(function () {
  const areas = ${JSON.stringify(regions)};
  const ctx = document.getElementById('near').getContext('2d');
  const image = new Image();
  const sheet = document.createElement('canvas');
  let ready = false,
    active = false,
    held = false;
  let request = 0,
    start = null,
    halfWidth = 216;
  const { cos, sin, PI, abs } = Math;
  const turn = 2 * PI;

  // All timings are seconds on a single monotonic clock. The reading pause
  // starts only when the paper has finished unfolding, and the gap starts
  // only once the trailing receipt has cleared the right edge.
  const lap = 5.8,
    unfold = 0.55,
    read = 3,
    leave = 2.25,
    gap = 1,
    enter = 1.7;
  const stopAt = lap + unfold;
  const takeOff = stopAt + read;
  const gone = takeOff + leave;
  const returnAt = gone + gap;
  const cycle = returnAt + enter;
  const clamp = (n) => Math.max(0, Math.min(1, n));
  const smooth = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n));
  const mix = (from, to, f) => from + (to - from) * f;
  const opening = 0.5;
  const paperGaps = [0.73, 1.28, 1.83];
  const parking = [
    [332, 204, 0.84],
    [367, 141, 0.7],
    [375, 83, 0.87],
  ];
  let still = null;

  function timing(elapsed) {
    const time = elapsed % cycle;
    const hold = time >= stopAt && time < stopAt + read;
    const away = time >= gone && time < returnAt;
    const show = smooth((time - lap) / unfold) * (1 - smooth((time - takeOff) / unfold));
    const departing = time >= takeOff && time < gone ? time - takeOff : null;
    const arrival = time >= returnAt ? 1 - smooth((time - returnAt) / enter) : 0;
    // Ease through the first and last 12% of the orbit, cruise in between.
    const f = clamp(time / lap),
      ramp = 0.12;
    const distance =
      f < ramp
        ? (f * f) / (2 * ramp)
        : f > 1 - ramp
        ? 1 - ramp - (1 - f) ** 2 / (2 * ramp)
        : f - ramp / 2;
    const angle = opening + (turn * distance) / (1 - ramp);
    const t =
      elapsed - read * Math.floor(elapsed / cycle) - Math.min(read, Math.max(0, time - stopAt));
    return { angle, t, show, departing, arrival, freeze: hold ? 'bill' : away ? 'gap' : null };
  }

  function resize() {
    still = null;
    train = null;
    halfWidth = (144 * innerWidth) / Math.max(1, innerHeight);
    const scale = Math.min(2.4, (innerHeight * devicePixelRatio) / 288);
    ctx.canvas.width = Math.round(2 * halfWidth * scale);
    ctx.canvas.height = Math.round(288 * scale);
    ctx.setTransform(scale, 0, 0, scale, (halfWidth - 216) * scale, 0);
  }

  function sprite(c, id, x, y, w, h) {
    const [sx, sy, sw, sh] = areas[id];
    c.drawImage(sheet, sx, sy, sw, sh, x, y, w, h);
  }

  function position(angle) {
    const depth = cos(angle);
    return {
      x: 216 + 156 * sin(angle),
      y: 144 + 82 * depth - 19 * Math.min(0, depth) ** 2 - 17 * sin(angle),
      scale: 0.82 + 0.18 * depth,
      depth,
      angle,
    };
  }

  // The lead deer accelerates against air resistance. Each following mass
  // keeps its momentum until tension in the next link redirects it.
  const drive = (t) => t - 0.55 * (1 - Math.exp(-t / 0.55));
  const dt = 1 / 120;
  let train = null,
    step = 0;
  function departure(seconds) {
    const frame = seconds / dt;
    if (!train || frame < step - 1) {
      // Lead, second deer, sleigh, papers and the tip of the wake.
      const pose = [
        parking[2],
        parking[1],
        parking[0],
        [224, 222],
        [138, 224],
        [55, 210],
        [-41, 192],
      ];
      train = pose.map(([x, y], i) => ({
        x,
        y,
        vx: 0,
        vy: 0,
        length: i && Math.hypot(x - pose[i - 1][0], y - pose[i - 1][1]),
      }));
      step = 0;
    }
    // Fixed physics steps plus interpolation keep the same path at any refresh rate.
    while (step <= frame) {
      const s = ++step * dt;
      for (let i = 0; i < train.length; i++) {
        const p = train[i];
        const { x, y } = p;
        if (!i) {
          p.x = 375 + ((halfWidth + 275) * drive(s)) / drive(leave);
          p.y = 83 + 25 * sin(s * 1.85) ** 2 - 8 * (1 - cos(s * 1.6));
        } else {
          const front = train[i - 1];
          const paper = i >= 3;
          const lift = paper ? -75 + 340 * sin(s * 8 + i * 1.85) : 110;
          p.vy += (lift - 2 * p.vy + 16 * Math.max(0, 105 - y)) * dt;
          p.vx -= (paper ? 1.9 : 2.7) * p.vx * dt;
          const dx = x + p.vx * dt - front.x;
          const dy = y + p.vy * dt - front.y;
          const ratio = p.length / Math.hypot(dx, dy);
          p.x = front.x + dx * ratio;
          p.y = front.y + dy * ratio;
        }
        p.vx = (p.x - x) / dt;
        p.vy = (p.y - y) / dt;
      }
    }
    const lag = (step - frame) * dt;
    return train.map(({ x, y, vx, vy }) => ({
      x: x - vx * lag,
      y: y - vy * lag,
      scale: 1,
      depth: 1,
      bank: Math.atan2(vy, 130 + vx) * 0.6,
    }));
  }

  // Smooth the ribbon through the floating papers, starting at the runners.
  function ribbon(nodes, f) {
    const n = f * (nodes.length - 3);
    const i = Math.min(Math.floor(n), nodes.length - 4) + 2;
    const u = n - (i - 2);
    const b = nodes[i],
      c = nodes[i + 1];
    const a = i === 2 ? b : nodes[i - 1],
      d = nodes[i + 2] || c;
    const curve = (key) =>
      mix(b[key], c[key], smooth(u)) +
      (u * (1 - u) * ((1 - u) * (c[key] - a[key]) - u * (d[key] - b[key]))) / 2;
    return { x: curve('x'), y: curve('y'), scale: 1 };
  }
  function sparkle(c, x, y, r, strength) {
    c.save();
    c.globalAlpha *= strength;
    sprite(c, 'star', x - r, y - r, r * 2, r * 2);
    c.restore();
  }

  // Three tapered strands follow the exact path traced by the runners.
  function trail(wake, t) {
    ctx.save();
    ctx.lineCap = 'round';
    const alpha = ctx.globalAlpha;
    const points = Array.from({ length: 49 }, (_, i) => wake(i / 48));
    // Each short arc shares its stroke and opacity instead of issuing a draw
    // for every sample. Neighbouring arcs share their exact endpoints.
    for (let j = -1; j <= 1; j++) {
      ctx.strokeStyle = j === 0 ? '#fffde4' : '#ff9732';
      for (let i = 0; i < 12; i++) {
        const fade = 1 - i / 12;
        ctx.globalAlpha = alpha * fade * (j === 0 ? 0.98 : 0.78);
        ctx.lineWidth = fade * (j === 0 ? 3 : 1.5) + 0.2;
        ctx.beginPath();
        for (let k = 0; k <= 4; k++) {
          const f = (i * 4 + k) / 48,
            p = points[i * 4 + k];
          const y = p.y + 23 * p.scale + j * (3 + f * 12) * cos(f * 11 - 2 * t);
          ctx.lineTo(p.x, y);
        }
        ctx.stroke();
      }
    }
    // Deterministic drift keeps the dust attached to the wake at any frame rate.
    for (let i = 0; i < 85; i++) {
      const f = (i * 0.618034 + t * 0.34) % 1;
      const p = wake(f);
      const spread = 10 + 24 * f;
      const x = p.x + spread * sin(38 * i + 3 * f);
      const y = p.y + 22 * p.scale + spread * cos(73 * i + 6 * f);
      const strength = (1 - f) * Math.min(f * 9, 1) * (0.8 + 0.2 * cos(4 * t + i));
      ctx.globalAlpha = strength * alpha * Math.max(0, Math.min(1, (288 - y) / 18, y / 18));
      const r = i % 5 === 0 ? 15 : 6;
      sprite(ctx, i % 5 === 0 ? 'star' : 'glow', x - r, y - r, 2 * r, 2 * r);
      if (i % 3 === 0) {
        ctx.fillStyle = '#fba227';
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, turn);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function paper(c, p, t, i, show) {
    if (i && show === 1) return;
    const zoom = i === 0 ? show : 0;
    const s = p.scale * (1 - 0.08 * i);
    c.save();
    if (i) c.globalAlpha *= 1 - show;
    c.translate(mix(p.x, 151, zoom), mix(p.y + 5 * sin(t * 2.6 + i * 2), 144, zoom));
    c.rotate(((p.bank || 0) - 0.1 + 0.35 * sin(2 * t + i * 2.2)) * (1 - zoom));
    c.transform(
      mix(s * (0.8 + 0.18 * cos(t * 2.3 + i)), 1, zoom),
      0.1 * sin(t + i) * (1 - zoom),
      0.08 * cos(t + i) * (1 - zoom),
      mix(s, 1, zoom),
      0,
      0
    );
    const w = mix(68, 256, zoom),
      h = mix(82, 276, zoom);
    sprite(c, ['sample', 'receipt', 'invoice'][i], -w / 2, -h / 2, w, h);
    c.restore();
  }

  // Each piece turns around its own centre. Slide the heads and cargo
  // across the body so a reversal never flips the whole silhouette.
  function reindeer(c, stride, side, dir) {
    const faceX = dir * 21 * side;
    const profile = smooth((side - 0.36) / 0.16);
    c.save();
    c.scale(dir, 1);
    c.translate(-49, -45);
    c.save();
    c.translate(43, 0);
    c.scale(0.57 + 0.43 * side, 1);
    c.translate(-43, 0);
    c.globalAlpha *= profile;
    for (let i = 0; i < 4; i++) {
      const rear = i % 2 === 0;
      c.save();
      c.translate(rear ? 24 : 56, 62);
      c.rotate((rear ? 0.97 : -0.37) + sin(stride + (i < 2 ? PI : 0) + (rear ? 0.8 : 0)) * 0.68);
      c.scale(i < 2 ? 0.78 : 1, i < 2 ? 0.8 : 1);
      sprite(c, 'hoof', -8, -6, 22, 33);
      c.restore();
    }
    sprite(c, 'deer', 0, 0, 98, 73);
    c.restore();
    c.restore();
    c.save();
    c.globalAlpha *= 1 - profile;
    if (profile < 1) sprite(c, 'endDeer', -36, -45, 72, 91);
    c.restore();
    c.save();
    c.translate(faceX, -45);
    c.scale(dir, 1);
    const headTurn = profile;
    if (headTurn < 1) {
      c.save();
      c.globalAlpha *= Math.min(1, 2 * (1 - headTurn));
      sprite(c, 'frontHead', -36, 0, 72, 50);
      c.restore();
    }
    if (headTurn > 0) {
      c.globalAlpha *= headTurn;
      sprite(c, 'head', -70, 0, 98, 46);
    }
    c.restore();
  }

  function sleigh(c, t, side, dir) {
    const x = dir * side;
    sprite(c, 'gifts', -30 - 30 * x, -49, 60, 70);
    // Raise the mitten above the wrapped parcels on the return arc.
    c.save();
    c.translate(12 * x, -49);
    sprite(c, 'santa', -72, 0, 100, 74);
    c.translate(13, 45);
    c.rotate(-0.28 + 0.18 * x + 0.35 * sin(t * 5));
    sprite(c, 'arm', -8, -37, 42, 45);
    c.restore();
    c.save();
    c.scale(0.72 + 0.28 * side, 1);
    sprite(c, 'sleigh', -60, -49, 120, 98);
    sparkle(c, -22 * x, 13, 19, 0.87 + 0.13 * cos(t * 5));
    c.restore();
  }

  function body(a, t, index) {
    const p = position(a);
    const stride = 7 * t + index * 1.8;
    p.y += (index ? 4 : 2) * sin(stride);
    p.size = p.scale * (index ? 0.68 : 0.78);
    p.bank = -0.1 - 0.25 * sin(2 * p.angle) + 0.05 * sin(stride);
    return p;
  }

  function rider(c, p, t, index) {
    const dir = p.depth < 0 ? -1 : 1;
    const side = sin((Math.min(1, abs(p.depth) * 1.75) * PI) / 2);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.bank);
    c.scale(p.size, p.size);
    if (index) reindeer(c, 7 * t + index * 1.8, side, dir);
    else sleigh(c, t, side, dir);
    c.restore();
  }
  function reins(from, to, slack) {
    const x = from.x + from.depth * from.size * 28,
      y = from.y;
    const u = to.x + to.depth * to.size * 15,
      v = to.y + 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + u) / 2, (y + v) / 2 + slack, u, v);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#be7429';
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#fff3ad';
    ctx.stroke();
  }

  function clear() {
    ctx.clearRect(215 - halfWidth, -1, halfWidth * 2 + 2, 290);
  }

  const globe = document.querySelector('video');
  function resume() {
    if (held) {
      held = false;
      globe.play().catch(function () {});
    }
  }

  function hat(t) {
    ctx.save();
    ctx.translate(217, 104 + 1.5 * cos(t * 2.2));
    ctx.rotate(-0.16 + 0.035 * sin(t * 2.2));
    sprite(ctx, 'hat', -50, -43, 112, 60);
    ctx.restore();
  }

  function frame(now) {
    request = requestAnimationFrame(frame);
    if (start === null) start = now;
    const elapsed = (now - start) / 1000;
    const { angle: a, t, show, departing, arrival, freeze } = timing(elapsed);
    // Avoid redrawing a completely stationary frame, including the 1s gap.
    if (freeze && freeze === still) return;
    still = freeze;
    clear();
    const opacity = smooth((elapsed - 0.25) / 0.32);
    ctx.globalAlpha = opacity;
    if (freeze === 'gap') {
      hat(t);
      return;
    }

    const flight = departing === null ? null : departure(departing);
    const pull = flight ? smooth(departing / 0.65) : 0;
    // Fly in from the left in single file, then curl into the orbit.
    function approach(p, x) {
      if (!arrival) return p;
      const line = smooth(arrival * 2);
      p.x = mix(p.x, x, line) - arrival * (halfWidth + 236);
      p.y = mix(p.y, 169 - (x - 260) * 0.18 + 6 * sin(t * 4 - x / 55), line);
      p.depth = mix(p.depth, 1, line);
      return p;
    }
    const team = [body(a, t, 0), body(a + 0.68, t, 1), body(a + 1.2, t, 2)];
    // Park Santa alongside the bill, with both reindeer clear of the paper.
    const forward = Math.max(show, 1 - smooth(Math.min(a - opening, opening + turn - a) / 0.6));
    team.forEach((p, i) => {
      const bank = i ? -0.26 : -0.06;
      if (flight) {
        const node = flight[2 - i];
        p.x = node.x;
        p.y = node.y;
        p.depth = mix(parking[i][2], 1, pull);
        p.bank = mix(bank, node.bank - 0.08, pull);
        return;
      }
      p.x = mix(p.x, parking[i][0], show);
      p.y = mix(p.y - 9 * i * forward, parking[i][1], show);
      p.depth = mix(p.depth, parking[i][2], forward);
      p.bank = mix(p.bank, bank, show);
      approach(p, 260 + i * 78);
    });
    const wake = flight
      ? (f) => ribbon(flight, f)
      : (f) => approach(position(a - f * 4.1), 260 - 385 * f);
    ctx.save();
    const fade = flight ? smooth((leave - departing) / 0.4) : 1;
    ctx.globalAlpha = opacity * (1 - show) * fade;
    if (ctx.globalAlpha > 0) trail(wake, t);
    ctx.globalAlpha = opacity;
    reins(team[0], team[1], 13 - 11 * pull);
    reins(team[1], team[2], 13 - 11 * pull);
    ctx.restore();

    function plane(near) {
      for (let i = paperGaps.length - 1; i >= 0; i--) {
        const p = flight ? flight[3 + i] : approach(position(a - paperGaps[i]), 166 - 85 * i);
        if (p.depth >= 0 === near) paper(ctx, p, t, i, show);
      }
      team.forEach((p, i) => {
        if (p.depth >= 0 === near) rider(ctx, p, t, i);
      });
    }
    plane(false);
    hat(t);
    plane(true);
  }

  function holdFrame() {
    if (!globe.paused && active && ready) {
      held = true;
      globe.pause();
    }
  }

  function sync() {
    if (!active || document.hidden) {
      if (request) cancelAnimationFrame(request);
      request = 0;
      if (!active) {
        still = null;
        start = null;
        clear();
        resume();
      }
    } else if (ready && !request) {
      // Keep the current texture and use one animation clock in flight.
      holdFrame();
      resize();
      request = requestAnimationFrame(frame);
    }
  }
  globe.addEventListener('playing', holdFrame);
  window.setFlight = function (value) {
    active = value;
    sync();
  };
  window.addEventListener('resize', function () {
    if (!active || !ready || !innerHeight) return;
    resize();
  });
  document.addEventListener('visibilitychange', sync);
  image.onload = function () {
    sheet.width = image.width;
    sheet.height = image.height;
    sheet.getContext('2d').drawImage(image, 0, 0);
    ready = true;
    sync();
  };
  image.src = '${atlasUri}';
})();
</script>`;
