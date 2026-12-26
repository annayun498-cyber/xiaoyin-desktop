'use strict';

// Draw in portrait coordinates. The mesh renderer uploads this canvas as its moving texture.
function createFacePainter({ portrait, canvas, clamp, mix, smooth }) {
  const { sin, max, PI } = Math;
  function fill(ctx, d, col) {
    ctx.fillStyle = col;
    ctx.fill(typeof d == 'string' ? new Path2D(d) : d);
  }
  function line(ctx, d, col, sz) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = col;
    ctx.lineWidth = sz;
    ctx.stroke(typeof d == 'string' ? new Path2D(d) : d);
  }
  function grad(ctx, x, y, X, Y, ...cols) {
    let g = ctx.createLinearGradient(x, y, X, Y);
    cols.forEach((a, i) => g.addColorStop(i / (cols.length - 1), a));
    return g;
  }
  function dot(ctx, x, y, rx, ry, col) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }
  function glow(ctx, x, y, rx, ry, a, b = 'rgba(255,132,97,0)') {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    let g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const eyelids = createEyelidRig({ portrait, canvas, clamp, mix, smooth, fill, line, glow, grad, dot });

  function skinLip(ctx) {
    ctx.save();
    ctx.translate(554, 598);
    ctx.rotate(-0.08);
    let g = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 1);
    g.addColorStop(0, '#fbc5af');
    g.addColorStop(0.73, '#fcc5ae');
    g.addColorStop(1, '#fcc5af00');
    ctx.scale(57, 23);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function mouth(ctx, pose, only = false) {
    let { open: o, round: r, hiss: z, happy: sm, puzzle: q } = pose;
    if (o < 0.077 && q < 0.02 && !only) return;
    ctx.save();
    ctx.globalAlpha = only ? 1 : smooth(0.077, 0.129, o + 0.9 * q);
    if (!only) skinLip(ctx);
    ctx.translate(554 + q * 1.8, 598 + q * 1.5);
    ctx.rotate(-0.103);
    let w = 36 + 4 * sm - r * o * 12 - z * o * 2 - 13 * q - 1.5 * o;
    let h = (33.5 - 5 * q - 6 * z) * Math.pow(o, 1.15);
    let cy = 4.8 * sm + 1 - q * 3.6,
      y = -h * 0.33 + cy * 0.75,
      base = y + h;
    let edge = cy * -0.28 + h * (0.12 + 0.13 * r);
    let path =
      'M' +
      -w +
      ' ' +
      edge +
      ' C' +
      -w * 0.72 +
      ' ' +
      (y - 0.65) +
      ' ' +
      -w * 0.45 +
      ' ' +
      y +
      ' 0 ' +
      y +
      ' C' +
      w * 0.57 +
      ' ' +
      y +
      ' ' +
      w * 0.84 +
      ' ' +
      (y - 1) +
      ' ' +
      w +
      ' ' +
      (edge - 1);
    let d =
      path +
      ' C' +
      w * 0.86 +
      ' ' +
      (edge + h * 0.41) +
      ' ' +
      w * 0.5 +
      ' ' +
      base +
      ' 0 ' +
      base +
      ' C' +
      -w * 0.5 +
      ' ' +
      base +
      ' ' +
      -w * 0.86 +
      ' ' +
      (edge + h * 0.41) +
      ' ' +
      -w +
      ' ' +
      edge +
      'Z';
    glow(ctx, 0, base, 29, 10, '#fa8567a6');
    glow(ctx, -1, y, 35, 7, '#f68b6f99');
    if (h > 2.35) {
      fill(ctx, d, grad(ctx, 0, y, 0, base, '#66211e', '#a94038', '#d45b51'));
      ctx.save();
      ctx.clip(new Path2D(d));
      dot(ctx, 3.5, base + h * 0.15, w * 0.86, h * 0.66, grad(ctx, 0, base - h * 0.5, 0, base, '#ff8b7a', '#ffae8d'));
      glow(ctx, 7, base - 2, w * 0.44, 3, '#ffd8b65c');
      let teeth = (2.9 + 4 * z + 1.2 * sm - 1.7 * r) * smooth(0, 8, h);
      fill(
        ctx,
        'M' + -w + ' ' + (y - 8) + 'H' + w + ' V' + (y - 0.5) + ' Q0 ' + (y + teeth * 1.88) + ' ' + -w + ' ' + y + ' Z',
        '#ffe9d3'
      );
      ctx.restore();
      line(ctx, d, '#853328', 1.1);
    }
    line(ctx, path, grad(ctx, -w, 0, w, 0, '#592016', '#a44531', '#da7256', '#a6402b', '#49110e'), 1.55);
    dot(ctx, -w + 0.7, edge, 1.5, 1.05, '#4e1613');
    dot(ctx, w - 0.65, edge - 1, 1.4, 1.1, '#5d1708');
    dot(ctx, 1, base + 4.3, 1.25, 0.8, '#fff0db');
    dot(ctx, 5, base + 4, 0.68, 0.59, '#fff7e9');
    ctx.restore();
  }
  const face = canvas(768, 640),
    fc = face.getContext('2d');
  function paintFace(pose) {
    const ctx = fc;
    ctx.setTransform(2, 0, 0, 2, -676, -682);
    ctx.clearRect(338, 341, 384, 320);
    ctx.drawImage(portrait, 0, 0);
    glow(ctx, 443, 542, 69, 32, 'rgba(249,85,67,' + pose.blush + ')');
    glow(ctx, 633, 532, 56, 28, 'rgba(249,85,67,' + pose.blush + ')');
    if (pose.em.feel > 0) complexion(ctx, pose);
    const detailCtx = eyelids.paintEyes(ctx, pose);
    if (pose.em.s > 0) wetEyes(detailCtx, pose);
    expressiveLip(ctx, pose);
  }

  // Extra brush strokes in local face coordinates. They follow the same
  // surface as the eyes, so each tear and blush moves with the cheek.
  function complexion(ctx, pose) {
    const { h, a, s, w, j, feel } = pose.em;
    ctx.save();
    if (h + a + s > 0) {
      const strength = h + 0.36 * a + 0.12 * s;
      ctx.globalAlpha = strength;
      glow(ctx, 539, 542, 117, 31, 'rgba(250,70,62,.29)');
      glow(ctx, 549, 548, 32, 19, 'rgba(255,72,63,.14)');
      for (let [x, y, r] of [
        [446, 545, 1],
        [635, 528, -1]
      ]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.11);
        ctx.scale(r, 1);
        glow(ctx, 0, 0, 61, 30, 'rgba(255,99,87,.35)');
        for (let i = -4; i <= 4; i++) {
          let b = 1 - Math.abs(i) / 6,
            X = 7.4 * i;
          ctx.save();
          ctx.translate(X, 1.9 * sin(i * 3.1));
          ctx.scale(1, b);
          line(ctx, 'M-3 -7 Q1 -1 4 8', '#d5433899', 1.17);
          line(ctx, 'M-2 -5 Q0 0 3 7', '#ffe1b961', 0.6);
          ctx.restore();
        }
        dot(ctx, -23, -5, 2.5, 1.27, '#ffeed5c2');
        dot(ctx, -18, -6.3, 0.97, 0.73, '#fff7ec');
        ctx.restore();
      }
    }
    if (a > 0.001) {
      ctx.save();
      ctx.globalAlpha = pose.em.pout;
      // Two soft highlights on the expanded cheeks. The side facing the
      // window catches more of the light.
      for (let [x, y, d] of [
        [450, 558, 1],
        [633, 538, -1]
      ]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(d, 1);
        ctx.rotate(-0.16);
        glow(ctx, 0, -2, 50, 28, '#ff93835c');
        glow(ctx, -12, -9, 19, 10, '#ffe5c67f', '#ffdda800');
        dot(ctx, -14, -9, 2.5, 1.25, '#ffeacbd6');
        dot(ctx, -8, -10, 0.93, 0.72, '#ffefd9ca');
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.globalAlpha = a * 0.115 + s * 0.41 + w * 0.14 + h * 0.14;
    // Reinforce the existing brows as the inner corners change slope.
    if (a + s + w + h > 0) {
      fill(
        ctx,
        'M380 423 C403 401 457 380 484 397 Q486 402 478 400 C453 390 408 409 380 423Z',
        grad(ctx, 382, 414, 484, 396, '#5e1f082b', '#651f12bf', '#762b19ed')
      );
      fill(
        ctx,
        'M577 391 C593 374 637 378 668 402 C641 387 597 382 579 395Z',
        grad(ctx, 577, 389, 668, 393, '#772619e0', '#742117b8', '#65200e1f')
      );
    }
    ctx.restore();
  }
  function wetEyes(ctx, pose) {
    const { s, ts } = pose.em;
    if (s <= 0.002) return;
    for (let i = 0; i < 2; i++) {
      ctx.save();
      const squint = i ? pose.right : pose.left;
      ctx.globalAlpha = s * (1 - 0.83 * squint);
      ctx.translate(i ? 638 : 427, i ? 500 : 519);
      ctx.rotate(i ? -0.062 : -0.137);
      ctx.scale(i ? -1 : 1, 1);
      const gl = grad(ctx, 0, -7, 0, 5, '#81a4b344', '#b9ecffab', '#fff9eca8', '#cce8e27c');
      const water = 'M-24 -8 C-16 -4 -11 -4 -4 -4 C6 -4 10 -1 22 -2 Q5 5 -7 3 Q-19 1 -24 -8Z';
      fill(ctx, water, gl);
      line(ctx, 'M-22 -7 Q-14 -2 -5 -3 Q3 -3 8 -2', '#fff6e6eb', 1.45);
      line(ctx, 'M-15 0 Q-5 5 14 1', '#aa674976', 0.75);
      dot(ctx, -12, -2, 2.2, 1.72, '#fff');
      dot(ctx, -6, -1, 1.12, 0.95, '#fff');
      dot(ctx, 14, -2, 0.93, 1.08, '#fff');
      ctx.restore();
    }
    // A glint collects on the lower lid before a droplet rolls down.
    for (let i = 0; i < 2; i++) {
      const progress = (ts + (i ? 3.9 : 0)) % 5.9;
      const f = smooth(0.48, 0.88, progress) * (1 - smooth(2.3, 2.73, progress));
      if (!f) continue;
      const slide = smooth(0.88, 2.7, progress),
        x = i ? 653 : 417,
        y = i ? 499 : 519,
        dist = (i ? 36 : 55) * slide;
      const dx = slide * (i ? -7 : 16);
      ctx.save();
      ctx.globalAlpha = s * f;
      ctx.translate(x, y);
      ctx.rotate(i ? -0.06 : 0.025);
      if (dist > 4) {
        let path = 'M0 1 Q' + dx * 0.24 + ' ' + dist * 0.46 + ' ' + dx + ' ' + dist;
        line(ctx, path, grad(ctx, 0, 0, 0, dist, '#e4fbff22', '#e4fcff77', '#fffce9ad'), 3.7);
        ctx.save();
        ctx.translate(-1.8, 0);
        line(ctx, path, '#ce75605c', 0.75);
        ctx.restore();
      }
      ctx.translate(dx, dist);
      ctx.scale((i ? 0.69 : 1) * (0.77 + 0.23 * f), i ? 0.8 : 1);
      let r = 3.4 + 2.3 * f,
        L = 7 + smooth(0.82, 1.13, progress) * 6;
      const path =
        'M0 -2 C-1 2 -' +
        r +
        ' 3 -' +
        r +
        ' ' +
        (L - 3) +
        ' C-' +
        r +
        ' ' +
        (L + 5) +
        ' ' +
        r +
        ' ' +
        (L + 5) +
        ' ' +
        r +
        ' ' +
        (L - 3) +
        ' Q' +
        r +
        ' 3 0 -2Z';
      fill(ctx, path, grad(ctx, -r, 0, r, 0, '#eafaffbb', '#a2d9eb61', '#fffaf0b9'));
      line(ctx, path, '#b6695055', 0.7);
      dot(ctx, -2.3, L - 4, 1.4, 2.5, '#fffdf6');
      dot(ctx, 2, L, 0.88, 1.2, 'white');
      ctx.restore();
    }
  }
  function expressiveLip(ctx, pose) {
    const { h, a, s, j, w, feel, normal, th, ta, ts, tw, tj, huff, peek, giggle, talking } = pose.em;
    if (feel < 0.00001) return mouth(ctx, pose);
    const o = clamp(pose.open),
      z = pose.hiss,
      r = pose.round;
    const tremble = s * (0.77 * sin(18.5 * ts) + 0.5 * sin(27.2 * ts));
    const press = pose.em.pout;
    let half = 36 + 3 * pose.happy - 10 * h - 8 * a - 12 * press - 10 * s + 1 * j - 21 * w;
    half = max(9, half - (12 * r + z * 3 + 1.5) * o * (1 - 0.78 * w));
    const height = (33.5 - 6 * z - 6 * h - 3.6 * s + 4 * j + 4 * w) * Math.pow(o, 1.12);
    const cornerSmile = (6.0 * normal + 3.5 * h + 10 * j - 3.7 * a - 8.1 * s) * (1 - 0.45 * o);
    let top = -height * 0.32 + cornerSmile * 0.55;
    let side = top - cornerSmile + height * (0.185 + 0.25 * w + 0.11 * r);
    let bottom = top + height;
    const curl = (a * 0.53 + h * 2.1 + s * 1.4) * (1 - o) + tremble;
    ctx.save();
    ctx.globalAlpha = max(smooth(0, 0.37, feel), smooth(0.06, 0.13, o));
    skinLip(ctx);
    ctx.translate(554 + 1.2 * h - press * (4 + 2 * pose.em.turn), 598 + 2.6 * h - 1.3 * a - 1.9 * press + tremble);
    ctx.rotate(-0.103 + h * 0.051 - s * 0.015);
    let tip = side - h * 1.4 - j + 1.1 * press;
    const circle = talking ? w * 0.42 : w;
    const outer = mix(0.76, 1, circle),
      inner = mix(0.42, 0.62, circle);
    const cp = mix(top + curl, top + height * 0.12, circle),
      lipcurve = mix(0.42, 0.26, circle);
    let lip =
      'M' +
      -half +
      ' ' +
      side +
      ' C' +
      -half * outer +
      ' ' +
      cp +
      ' ' +
      -half * inner +
      ' ' +
      (top - curl) +
      ' 0 ' +
      top +
      ' C' +
      half * inner +
      ' ' +
      (top + curl) +
      ' ' +
      half * outer +
      ' ' +
      (cp - 2 * curl) +
      ' ' +
      half +
      ' ' +
      tip;
    if (a > 0.0001) {
      // Roll the middle of the lips forward as they press together.
      // Release the compression continuously on voiced vowels.
      const r = press,
        rad = half;
      lip =
        'M' +
        -rad +
        ' ' +
        side +
        ' C' +
        -rad * outer +
        ' ' +
        (cp + 0.9 * r) +
        ' ' +
        -rad * inner +
        ' ' +
        (top - curl - 2.1 * r) +
        ' 0 ' +
        (top + 1.9 * r) +
        ' C' +
        rad * inner +
        ' ' +
        (top + curl - 1.6 * r) +
        ' ' +
        rad * outer +
        ' ' +
        (cp - 2 * curl + 1.2 * r) +
        ' ' +
        rad +
        ' ' +
        tip;
      ctx.save();
      ctx.globalAlpha *= r;
      glow(ctx, -2, 3, 18, 7, '#e96958a8');
      glow(ctx, 1, 6, 11, 3, '#ffdab69c', '#ffb78900');
      ctx.restore();
    }
    const low = mix(0.83, 1, circle);
    let d =
      lip +
      ' C' +
      half * low +
      ' ' +
      (tip + height * lipcurve) +
      ' ' +
      half * 0.55 +
      ' ' +
      bottom +
      ' 0 ' +
      bottom +
      ' C' +
      -half * 0.55 +
      ' ' +
      bottom +
      ' ' +
      -half * low +
      ' ' +
      (side + height * lipcurve) +
      ' ' +
      -half +
      ' ' +
      side +
      'Z';
    glow(ctx, -1, bottom, 28, 9, '#fb8567ab');
    glow(ctx, 0, top, 27, 8, '#f889716e');
    if (height > 2.2) {
      fill(ctx, d, grad(ctx, 0, top, 0, bottom, '#63201c', '#a3463d', '#d55c55'));
      ctx.save();
      ctx.clip(new Path2D(d));
      dot(
        ctx,
        1,
        bottom + height * 0.18,
        half * 0.89,
        height * 0.67,
        grad(ctx, 0, bottom - height * 0.47, 0, bottom, '#ff8773', '#ffb594')
      );
      glow(ctx, 8, bottom - 2, half * 0.38, 3, '#ffe2bf70');
      const teeth = (2.5 + 4.2 * z + 2 * j - 1.6 * r - 1.6 * w) * smooth(0, 8, height);
      fill(
        ctx,
        'M' +
          -half +
          ' ' +
          (top - 7) +
          ' H' +
          half +
          ' V' +
          (top - 0.5) +
          ' Q0 ' +
          (top + teeth * 1.85) +
          ' ' +
          -half +
          ' ' +
          top +
          ' Z',
        '#fff0dd'
      );
      ctx.restore();
      line(ctx, d, '#853328', 1);
    }
    line(
      ctx,
      lip,
      grad(ctx, -half, 0, half, 0, '#59180f', '#a44531', '#cf6048', '#a4432a', '#50150e'),
      mix(1.78, 1.23, circle) - 0.18 * press
    );
    if (w < 0.53 || talking) {
      dot(ctx, -half + 0.58, side, 1.47, 1.05, '#621b12');
      dot(ctx, half - 0.52, tip, 1.59, 1.1, '#632014');
    }
    dot(ctx, 0.7, bottom + 4.6 + 1.9 * press, 1.17 + 0.64 * press, 0.78, '#fff6df');
    dot(ctx, 5, bottom + 4, 0.61, 0.53, '#fff7e9');
    ctx.restore();
  }

  return { face, paintFace, eyelids };
}
