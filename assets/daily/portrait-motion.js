'use strict';

// Motion is a function of time, interaction and expression weights. No DOM or WebGL dependency.
function createPortraitMotion({ lip, key, pulse, clamp, smooth, mix, blinkAt }) {
  const { PI, max, sin, cos } = Math;
  function twitch(t, start, force) {
    let d = t - start;
    return d < 0 ? 0 : force * Math.sin(d * 20.5) * Math.exp(-d * 6);
  }
  const zeroPointer = { x: 0, y: 0, ear: -1, wink: -1 };
  function headPose(t, playing = true, pt = zeroPointer) {
    let w = playing ? 1 : 0,
      u = playing ? t : -5,
      accent = (a, d) => pulse(u, a, d),
      sampleKeys = a => key(u, a),
      m = playing ? smooth(-0.03, 0.13, u) * (1 - smooth(5.41, 5.78, u)) : 0;
    let i = Math.floor(t * 60),
      f = t * 60 - i;
    function mouthAt(j) {
      if (!playing) return 0;
      const a = n => lip[clamp(n, 0, lip.length - 1)][j];
      return mix(a(i - 1) * 0.15 + a(i) * 0.7 + a(i + 1) * 0.15, a(i) * 0.15 + a(i + 1) * 0.7 + a(i + 2) * 0.15, f);
    }
    let happy =
      w *
        sampleKeys([
          [0, 0.42],
          [0.36, 1],
          [0.84, 0.64],
          [1.46, 0.85],
          [1.8, 1],
          [2.2, 0],
          [4.64, 0.02],
          [5.02, 1],
          [5.35, 1],
          [5.8, 0.42]
        ]) +
      (1 - w) * (0.56 + 0.3 * sin(t * 2.22));
    let puzzle = sampleKeys([
      [0, 0],
      [1.93, 0],
      [2.27, 1],
      [2.6, 0.73],
      [2.94, 1],
      [4.28, 0.94],
      [4.81, 0.51],
      [5, 0]
    ]);
    let eyes = playing
      ? max(
          blinkAt(u, 0.776, 0.055, 1.08),
          blinkAt(u, 2.023),
          blinkAt(u, 3.074, 0.019, 1),
          blinkAt(u, 5.013, 0.263, 1.32)
        )
      : max(blinkAt(t % 5.95, 1.79, 0.006), blinkAt(t % 5.95, 4.67, 0.044), blinkAt(t % 11.9, 4.96, 0.017));
    let instant = pt.wink >= 0 ? t - pt.wink : 10;
    let wink = blinkAt(instant, 0.12, 0.34, 1.4),
      userEar = pt.ear >= 0 ? t - pt.ear : 10;
    if (!playing) happy = clamp(happy + 0.77 * wink);
    let left = max(eyes, wink),
      right = eyes;
    let open = mouthAt(0),
      round = mouthAt(1),
      hiss = mouthAt(2);
    let x = sampleKeys([
      [0, 0.03],
      [0.5, 0],
      [0.84, -0.11],
      [1.02, 0.03],
      [1.81, 0],
      [1.94, 0.12],
      [2.05, 0.91],
      [2.35, 0.85],
      [2.49, 0.11],
      [2.86, 0.15],
      [3.01, 0.87],
      [3.72, 0.85],
      [3.91, 0.37],
      [4.16, 0.49],
      [4.3, 0.06],
      [4.74, 0],
      [4.91, 0],
      [5.03, -0.26],
      [5.31, -0.23],
      [5.51, 0]
    ]);
    let y = sampleKeys([
      [0, 0.08],
      [0.4, 0],
      [0.79, 0.11],
      [1.09, -0.03],
      [1.82, 0],
      [2, -0.78],
      [2.34, -0.84],
      [2.51, -0.06],
      [2.76, -0.06],
      [2.97, -0.86],
      [3.7, -0.9],
      [3.91, -0.5],
      [4.11, -0.7],
      [4.33, -0.03],
      [4.84, 0.1],
      [5.43, 0.16],
      [5.63, 0.03]
    ]);
    let yaw =
      m *
        sampleKeys([
          [0, -0.16],
          [0.52, 0.06],
          [0.98, 0.18],
          [1.55, -0.31],
          [1.9, -0.12],
          [2.28, 0.83],
          [2.67, 0.48],
          [2.91, 0.64],
          [3.48, 1],
          [3.83, 0.64],
          [4.41, -0.37],
          [4.81, -0.33],
          [5.08, 0.29],
          [5.44, 0.13],
          [5.8, -0.13]
        ]) +
      (1 - m) * (0.16 * sin(t * 1.42) + pt.x * 0.78);
    let pitch =
      m *
        sampleKeys([
          [0, 0],
          [0.4, -0.3],
          [0.81, 0.53],
          [1.29, 0],
          [1.72, 0.19],
          [1.98, 0.08],
          [2.23, -0.64],
          [2.62, -0.22],
          [2.95, -0.62],
          [3.52, -0.85],
          [4, -0.33],
          [4.47, 0.29],
          [4.76, 0.02],
          [5.11, 0.72],
          [5.59, -0.12],
          [5.8, 0]
        ]) +
      (1 - m) * (0.07 * sin(t * 1.93) + pt.y * 0.7);
    let angle =
      m *
        sampleKeys([
          [0, 0.03],
          [0.51, -0.052],
          [0.89, -0.005],
          [1.25, 0.051],
          [1.76, 0.128],
          [1.97, 0.104],
          [2.26, -0.023],
          [2.56, 0.019],
          [2.98, 0.101],
          [3.48, 0.153],
          [3.92, 0.096],
          [4.48, -0.097],
          [4.77, -0.121],
          [5.09, 0.025],
          [5.35, 0.067],
          [5.8, 0.03]
        ]) +
      (1 - m) * (0.033 + 0.025 * sin(t * 1.082) + pt.x * 0.06 - 0.042 * wink);
    let nod =
      9 * accent(0.33, 0.19) -
      15 * accent(0.8, 0.159) +
      6 * accent(1.2, 0.28) -
      7 * accent(1.77, 0.17) +
      15 * accent(2.24, 0.14) +
      9 * accent(2.94, 0.19) +
      5 * accent(3.61, 0.12) +
      7 * accent(4.4, 0.2) -
      5 * accent(4.77, 0.12) -
      19 * accent(5.08, 0.2) +
      6 * accent(5.42, 0.19);
    let breath = sin((2 * PI * t) / 2.9 + 0.08);
    let etL =
      twitch(u, 0.27, -0.19) +
      twitch(u, 0.47, -0.125) +
      twitch(u, 1.5, 0.15) +
      twitch(u, 2.04, 0.15) +
      twitch(u, 4.31, -0.13) +
      twitch(u, 5.3, -0.26) +
      twitch(userEar, 0, -0.33) +
      twitch(instant, 0.12, -0.16);
    let etR =
      twitch(u, 0.36, 0.19) +
      twitch(u, 1.56, 0.14) +
      twitch(u, 1.87, 0.23) +
      twitch(u, 2.81, 0.29) +
      twitch(u, 3.49, -0.21) +
      twitch(u, 4.5, 0.2) +
      twitch(u, 4.77, -0.39) +
      twitch(u, 5.26, 0.17) +
      twitch(userEar, 0.15, 0.37);
    if (!playing) {
      etL += twitch(t % 6.11, 2.84, -0.22);
      etR += twitch(t % 6.11, 2.96, 0.18);
    }
    return {
      time: t,
      open,
      round,
      hiss,
      left,
      right,
      happy,
      puzzle,
      angle,
      yaw,
      pitch,
      nod,
      breath,
      gx: m * x + (1 - m) * (pt.x + 0.095 * sin(t * 1.36)),
      gy: m * y + (1 - m) * (pt.y + 0.073 * sin(t * 2.15)),
      spark: clamp(0.77 * accent(2.29, 0.32) + 0.74 * accent(4.5, 0.38) + 0.28 * happy),
      blush: 0.042 + 0.155 * accent(5.17, 0.55) + 0.039 * happy,
      exL: etL - 0.037 * sin(t * 3.25) + puzzle * 0.057,
      exR:
        etR +
        0.027 * sin(t * 2.78) +
        sampleKeys([
          [0, 0],
          [1.75, 0],
          [2.05, 0.225],
          [2.47, 0.194],
          [2.83, 0.21],
          [3.06, 0.413],
          [3.53, 0.31],
          [4.1, 0.371],
          [4.61, 0.46],
          [4.91, 0.075],
          [5.64, 0]
        ]),
      zoom:
        1 +
        0.026 * accent(0.52, 0.42) +
        0.012 * accent(1.62, 0.33) +
        0.035 * accent(2.4, 0.44) +
        0.057 * accent(4.49, 0.6) +
        0.025 * accent(5.16, 0.3),
      brow: 2.5 * happy - 7 * accent(2.25, 0.33) - 4 * accent(3.33, 0.49) - 5 * accent(4.6, 0.29),

      accent: max(accent(2.93, 0.18), accent(4.705, 0.19), pulse(userEar, 0.19, 0.149)),
      flutter:
        0.02 * sin(t * 3.5) +
        0.14 * accent(2.27, 0.16) -
        0.1 * accent(1.99, 0.16) +
        0.16 * accent(4.94, 0.16) -
        0.125 * accent(4.52, 0.21) -
        0.072 * accent(3.24, 0.19) +
        0.095 * accent(3.94, 0.2) -
        0.18 * pulse(userEar, 0.19, 0.13)
    };
  }

  // Filter the original performance over a short interval, so that the eyes
  // lead the head and the upper body settles about a tenth of a second later.
  const defaultFollow = 0.65;
  function pose(t, playing = true, pt = zeroPointer) {
    const currentPose = headPose(t, playing, pt);
    const trailing = { ...pt, x: pt.chestX ?? pt.x, y: pt.chestY ?? pt.y };
    const older = d => headPose(playing ? max(0, t - d) : t - d, playing, trailing);
    const a = older(0.052),
      b = older(0.112),
      oldest = older(0.203);
    const lag = channel => 0.09 * currentPose[channel] + 0.29 * a[channel] + 0.39 * b[channel] + 0.23 * oldest[channel];
    const tilt = lag('angle'),
      turn = lag('yaw'),
      lean = lag('pitch');
    // Rotate the entire blouse about the waist. The neck and both shoulders
    // share the same arc. Keep local cloth details at a constant distance.
    currentPose.roll = 0.179 * tilt + 0.0038 * turn;
    currentPose.shiftX = turn * 4.4 + sin(((t - 0.13) * PI * 2) / 5.8) * (playing ? 3.8 : 6.3);
    currentPose.shiftY = 7.8 * lag('breath') + lean * 7.1 - 0.34 * lag('nod');
    currentPose.swing = clamp((currentPose.angle - tilt) * 6 + (currentPose.yaw - turn) * 0.22, -1, 1);
    currentPose.strength = defaultFollow;
    return currentPose;
  }

  // Blend expressions on top of the original performance. The selected pose
  // survives start/stop and audio replacement. A repeated click replays its onset.
  const names = ['自然', '害羞', '生气', '伤心', '开心', '惊讶'];
  const timings = [0.34, 0.48, 0.36, 0.58, 0.36, 0.22];
  const allCues = [
    [0, 0],
    [0.34, 1],
    [2.64, 2],
    [4.83, 3],
    [7.63, 5],
    [9.49, 4],
    [12.07, 0]
  ];
  const reelLength = 12.8;
  const unit = i => names.map((_, j) => +(i === j));
  function makeTrack() {
    let from = unit(0),
      index = 0,
      since = -10,
      onsets = names.map(() => -10);
    function at(t) {
      const u = smooth(0, timings[index], t - since);
      return { weights: from.map((w, i) => mix(w, +(i === index), u)), ages: onsets.map(onset => max(t - onset, 0)) };
    }
    return {
      at,
      set(i, t) {
        from = at(t).weights;
        index = i;
        since = t;
        onsets[i] = t;
      }
    };
  }
  function express(source, state, talking = false) {
    const pose = { ...source };
    let [normal, h, a, s, j, w] = state.weights,
      [, th, ta, ts, tj, tw] = state.ages;
    const t = pose.time,
      feel = 1 - normal;
    const startle = pulse(tw, 0.28, 0.14),
      huff = pulse(ta, 0.45, 0.17) + 0.27 * pulse(ta, 0.81, 0.15);
    // Avert the gaze first, then turn the chin. Glance back while still pouting.
    const avert = smooth(0.14, 0.3, ta) * (1 - smooth(0.88, 1.09, ta));
    const turn = smooth(0.18, 0.54, ta) * (1 - smooth(1.16, 1.79, ta));
    const air = clamp(0.68 + 0.27 * huff + 0.09 * pulse(ta, 1.28, 0.45) + 0.055 * sin(ta * 2.4));
    const seal = 1 - smooth(0.04, 0.68, clamp(pose.open));
    const pout = a * air * (0.26 + 0.74 * seal);
    const knit = 0.78 + 0.2 * pulse(ta, 0.36, 0.23) + 0.11 * pulse(ta, 1.27, 0.29);
    const attention = pulse(ta, 1.15, 0.18);
    const sniff = pulse(ts, 1.29, 0.14) + 0.6 * pulse(ts, 1.54, 0.12);
    const giggle = pulse(tj, 0.47, 0.135) + 0.67 * pulse(tj, 0.79, 0.131);
    const peek = smooth(1.16, 1.56, th) * (0.81 + 0.16 * cos((th - 1.6) * 2.3));
    const shyBlink = blinkAt(th, 0.51, 0.085, 1.26),
      joyHold = smooth(0.08, 0.32, tj) * (1 - smooth(1.09, 1.56, tj));
    const curl = sin(t * 2.4),
      tight = 0.6 + 0.4 * sin(t * 2.79);
    pose.em = {
      normal,
      h,
      a,
      s,
      j,
      w,
      th,
      ta,
      ts,
      tj,
      tw,
      feel,
      huff,
      turn,
      avert,
      pout,
      knit,
      attention,
      seal,
      sniff,
      giggle,
      startle,
      peek,
      joyHold,
      talking
    };
    if (feel < 0.00001) return pose;
    // Eyes lead the turn. Leave a portion of pointer tracking while posing.
    pose.gx = clamp(
      pose.gx * (1 - 0.68 * h - 0.36 * a - 0.57 * s - 0.42 * w) +
        h * (-1.02 + 0.85 * peek) +
        s * (-0.2 + 0.14 * curl) +
        a * (0.065 - 0.93 * avert + 0.16 * turn + 0.1 * attention),
      -1.12,
      1.12
    );
    pose.gy = clamp(
      pose.gy * (1 - 0.76 * h - 0.68 * s - 0.54 * a - 0.48 * w) +
        h * (0.85 - 0.59 * peek) +
        s * (0.23 + 0.2 * curl) -
        a * (0.33 + 0.18 * attention - 0.4 * avert) -
        0.05 * j -
        0.17 * w,
      -1,
      1
    );
    pose.happy = mix(pose.happy, 0.43, h);
    pose.happy = clamp(pose.happy * (1 - a - s - w) + j);
    pose.spark = clamp(pose.spark * normal + j * 0.89 + s * 0.79 + h * 0.4 + w * 0.31 + a * (0.48 + 0.24 * attention));
    pose.puzzle *= normal;
    pose.blush = clamp(
      pose.blush * (1 - 0.7 * feel) +
        h * (0.425 + 0.055 * curl) +
        a * 0.12 +
        pout * 0.124 +
        s * 0.135 +
        j * 0.22 +
        w * 0.055
    );
    const blink = max(
      h * shyBlink,
      j * joyHold,
      a * blinkAt(ta, 0.23, 0.04, 1.12),
      s * blinkAt(ts, 1.26, 0.07, 1.41),
      w * blinkAt(tw, 1.43, 0.015, 0.85)
    );
    pose.left = max(pose.left, blink);
    pose.right = max(pose.right, blink);
    pose.brow = normal * pose.brow + 4 * h + a * (8.3 + 2 * knit) - 5 * s - 3 * j - w * (13 + 2 * startle);
    pose.browTilt = a * (13.1 + 4.4 * knit) - 13.4 * s - 5 * h + 1.5 * j;
    pose.pitch =
      pose.pitch * (1 - 0.45 * feel) +
      h * (0.59 - 0.14 * peek) +
      a * (0.21 - 0.45 * turn + 0.089 * attention) +
      s * (0.72 + 0.07 * curl) -
      0.17 * j -
      w * (0.44 + 0.26 * startle);
    pose.yaw =
      pose.yaw * (1 - 0.44 * feel) + h * (-0.56 + 0.22 * peek) + s * 0.1 + a * (0.035 - 0.59 * turn - 0.095 * huff);
    pose.angle =
      pose.angle * (1 - 0.35 * feel) +
      h * (-0.105 + 0.03 * peek) -
      a * (0.029 + 0.051 * turn - 0.028 * attention) +
      s * 0.045 +
      j * 0.061 -
      w * 0.022;
    pose.nod +=
      -h * (6.2 - 2 * peek) +
      a * (7.5 * huff - 3.8 * attention - 2.5 * pulse(ta, 0.19, 0.08)) -
      s * (5.2 + 4 * sniff) +
      j * (3.8 + 7 * giggle) +
      w * (4 + 10 * startle);
    pose.roll += -0.007 * a * turn - 0.013 * h + 0.006 * s + 0.007 * j;
    pose.shiftY += h * 2.6 - 1.75 * a * huff + s * (3.2 + 1.4 * sniff) - j * 2.68 * giggle - w * 2.9 * startle;
    pose.exL = clamp(
      pose.exL * (1 - 0.36 * feel) -
        h * (0.177 + 0.057 * curl) -
        a * (0.127 + 0.075 * turn + 0.034 * huff) -
        s * (0.42 + 0.025 * curl) +
        0.079 * j +
        0.054 * w +
        j * twitch(tj, 0.32, 0.16) +
        h * twitch(th, 0.43, -0.15) +
        a * (twitch(ta, 0.28, -0.161) + twitch(ta, 1.06, 0.137)),
      -0.5,
      0.26
    );
    pose.exR = clamp(
      pose.exR * (1 - 0.58 * feel) +
        h * (0.21 - 0.026 * curl) +
        a * (0.078 + 0.054 * huff - 0.041 * turn) +
        a * (twitch(ta, 0.35, 0.13) + twitch(ta, 1.21, -0.11)) +
        s * (0.418 - 0.021 * curl) -
        j * 0.117 -
        w * 0.2 +
        w * twitch(tw, 0.16, -0.155) +
        j * twitch(tj, 0.36, -0.23) +
        h * twitch(th, 0.58, 0.11),
      -0.36,
      0.56
    );
    pose.accent = max(pose.accent * (1 - 0.75 * s - 0.54 * h), w * startle);
    pose.flutter += 0.028 * (-h * shyBlink + s * sniff + j * giggle + w * startle - a * huff);
    if (!talking) {
      pose.open +=
        w * (0.38 + 0.26 * startle + 0.043 * curl) +
        j * (0.56 + 0.16 * giggle - 0.56 * smooth(1.15, 1.65, tj)) +
        0.086 * sniff * s;
      pose.round += w * 0.95;
    }
    return pose;
  }

  return { pose, express, makeTrack, names, allCues, reelLength, defaultFollow, zeroPointer };
}
