'use strict';

// All measurements are in the 1024x1536 portrait space. The mug follows
// the mouth vertex, even when the head tilts.
function createDeskArt(ctx, hands, cup, { vertices, transform, centerX, centerY, viewScale, mix, smooth }) {
  const { PI, sin, cos } = Math;
  const path = (d, fill, stroke, w = 1) => {
    const pathShape = new Path2D(d);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(pathShape);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = w;
      ctx.stroke(pathShape);
    }
  };
  const gradient = (x0, y0, x1, y1, colors) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  };
  const shade = (x, y, rx, ry, a) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(65,20,9,' + a + ')');
    g.addColorStop(1, 'rgba(97,40,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  function leaf(u) {
    // Visible above the binding as a page crosses the reader's line of sight.
    if (u <= 0.001 || u >= 0.999) return;
    const a = PI * smooth(0, 1, u),
      r = sin(a);
    const x = 512 - 213 * cos(a),
      y = 34 - 106 * r;
    const gx = 512 - 95 * cos(a) - 58 * r;
    const d =
      'M512 123 Q' + gx + ' ' + (29 - 104 * r) + ' ' + x + ' ' + y + ' l' + 45 * cos(a) + ' 228 Q500 205 512 123Z';
    path(d, gradient(x, y, 518, 127, ['#fff6d9', '#ffe1c2', '#d18e6c']), '#c37a56', 2);
    path('M511 119 Q' + gx + ' ' + (40 - 101 * r) + ' ' + x + ' ' + (y + 9), null, '#ffffe9', 3);
  }
  function reading(activity, pose) {
    const { t, attention } = activity,
      flip = sin(PI * activity.turn);
    const tilt = -0.028 + 0.023 * sin(t * 0.67) + 0.026 * flip + 0.06 * pose.roll * pose.strength;
    const x = 525 + pose.shiftX * pose.strength * 0.68 + 6.6 * sin(t * 0.62) + 7 * flip;
    const y =
      836 +
      538 * activity.off +
      attention * 93 +
      16 * activity.look +
      4.5 * sin(t * 1.63) -
      17 * flip +
      pose.shiftY * pose.strength * 0.69;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt - 0.062 * activity.off);
    ctx.scale(0.886, 0.89);
    ctx.translate(-512, 0);
    shade(512, 290, 414, 329, 0.36);
    ctx.save();
    ctx.translate(514, 436);
    ctx.rotate(0.088 * sin(1.15 * t) - 0.14 * flip);
    path('M-9 0L9 0L11 90L1 82L-8 90Z', '#b74d4e', '#874031', 1.6);
    path('M-5 12L-5 80M6 11L7 80', null, '#f3b085', 1.5);
    ctx.restore();
    leaf(activity.turn);
    ctx.drawImage(hands, 0, 0, 1024, 556, 0, 0, 1024, 556);
    ctx.restore();
  }
  function steam(t, amount) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = (t * 0.35 + i * 0.35) % 1;
      const x = 466 + 39 * i,
        y = 580 - 132 * a;
      ctx.globalAlpha = amount * 0.55 * sin(a * PI);
      const phase = sin(4 * a + i * 3);
      path(
        'M' + x + ' ' + y + 'ctx' + 33 * phase + ' -24 ' + -32 * phase + ' -42 ' + -12 * phase + ' -73',
        null,
        '#fff6e3',
        3.6 + 2.7 * a
      );
    }
    ctx.restore();
  }
  let lipVertex;
  function tea(activity, pose) {
    const { t, attention, sip, swallow } = activity;
    if (!lipVertex) {
      let nearest = Infinity;
      for (const point of vertices) {
        if (point.layer) continue;
        const r = (point.x - 554) ** 2 + (point.y - 598) ** 2;
        if (r < nearest) {
          lipVertex = point;
          nearest = r;
        }
      }
    }
    const [nx, ny] = transform(lipVertex, pose, cos(pose.angle), sin(pose.angle));
    const mx = (nx - 540) / viewScale + centerX + 554 - lipVertex.x;
    const my = (ny - 675) / viewScale + centerY + 598 - lipVertex.y;
    const x = mix(526 + 6.3 * sin(0.85 * t) + pose.shiftX * pose.strength * 0.68, mx, sip);
    const y = mix(861 + 5 * sin(1.87 * t) + 74 * attention, my - 9 - 2 * swallow, sip) + 458 * activity.off;
    const k = 0.647 - 0.033 * sip;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.025 * sin(t * 0.81) * (1 - sip) + pose.angle * 0.19 * sip);
    shade(5, 202, 328, 277, 0.32);
    ctx.save();
    ctx.translate(-502, -573);
    steam(t, 1 - sip);
    ctx.restore();
    ctx.scale(k, k * (1 - 0.045 * swallow));
    ctx.translate(-615, -31);
    ctx.drawImage(cup, 0, 0);
    ctx.restore();
  }
  function musicNotes(activity, pose) {
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const a = (activity.t * 0.29 + i * 0.5) % 1,
        side = i ? 1 : -1;
      const x = 520 + side * (340 + 58 * a) + pose.yaw * 12 + sin(a * PI) * side * 14;
      const y = 400 - 166 * a + side * 320 * pose.angle;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(side * (0.12 + 0.22 * sin(PI * a)));
      ctx.globalAlpha = 0.8 * activity.u * (1 - activity.attention) * sin(PI * a) ** 2;
      ctx.shadowColor = '#743320a8';
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1;
      path(
        i
          ? 'M-3 2V-23Q12 -16 9 -7Q7 -14 1 -14V4C1 14 -16 18 -16 9Q-15 2 -3 2Z'
          : 'M-8 0V-22L17 -28V1C17 10 3 15 3 6Q4 0 13 0V-18L-4 -14V3C-4 13 -20 16 -20 8Q-19 2 -8 0Z',
        '#ffedc8',
        '#b9705299',
        1.15
      );
      ctx.restore();
    }
    ctx.restore();
  }
  // Three staggered, hand-lettered z's sit in the open space above the ears.
  // Keep their bases visible until she looks up. Only the signs drift.
  function sleepLetters(activity, pose) {
    if (activity.sleep < 0.01) return;
    const phase = activity.quiet ? 0 : activity.t * 1.64;
    const z = 'M-16 -12Q-4 -15 15 -12 Q2 -2 -13 13Q-1 10 16 12';
    for (let i = 0; i < 3; i++) {
      const wave = phase - 0.68 * i;
      const appear = smooth(0.07 + 0.18 * i, 0.62 + 0.18 * i, activity.sleep);
      if (!appear) continue;
      const lift = activity.quiet ? 0 : sin(wave);
      const x = 556 + 62 * i + 4 * sin(wave - 0.45) + (activity.quiet ? 0 : 6 * pose.yaw);
      const y = 70 - 49 * i - 8 * lift;
      const size = (0.82 + 0.28 * i) * (1 + 0.047 * lift) * (0.82 + 0.18 * appear);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.12 + 0.105 * sin(wave - 0.4) - i * 0.052);
      ctx.scale(size, size);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalAlpha = appear * (activity.quiet ? 0.96 : 0.925 + 0.07 * lift);
      ctx.shadowColor = '#57271f91';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      path(z, null, '#803b30bd', 12.4);
      ctx.shadowColor = 'transparent';
      path(z, null, gradient(-4, -16, 3, 15, ['#fffdeb', '#fff2d4', '#ffcb91']), 8.1);
      path('M-15 -14Q-1 -16 11 -14', null, '#fff9e8', 2);
      ctx.restore();
    }
  }
  function draw(activity, pose) {
    if (activity.kind === 'read') reading(activity, pose);
    else if (activity.kind === 'tea') tea(activity, pose);
    else if (activity.kind === 'nap') sleepLetters(activity, pose);
    else if (activity.kind === 'music') musicNotes(activity, pose);
  }
  return { draw };
}
