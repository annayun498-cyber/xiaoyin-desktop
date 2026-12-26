'use strict';
// The activity clock runs only for visible time. Replies suspend the action
// while the page is held. A manual selection persists across launches.
function createDailyFSM({
  phase,
  storage,
  reduced,
  save,
  now,
  makeDeskArt,
  centerX,
  centerY,
  clamp,
  smooth,
  mix,
  pulse
}) {
  const { min, max, exp, sin, cos, PI } = Math;
  const el = id => document.getElementById(id);

  const canvas = el('xyProps'),
    ctx = canvas.getContext('2d');
  const buttons = [...el('xyDaily').querySelectorAll('[data-daily]')],
    status = el('xyDoing');
  const labels = { read: '在读书', tea: '在喝茶', music: '在听歌', nap: '在打盹', idle: '在陪你' };
  const manualHints = {
    read: '点书页，陪她翻到下一页。',
    tea: '捧一会儿杯子，再慢慢喝一口。',
    music: '只做跟拍动作，不会自动播放音乐。',
    nap: '轻轻点她一下，就会醒一会儿。',
    idle: '保持原来的呼吸、眨眼和视线跟随。'
  };
  const plans = {
    focus: [
      ['read', 82],
      ['tea', 19],
      ['read', 63],
      ['music', 38],
      ['read', 92],
      ['idle', 12],
      ['tea', 21],
      ['music', 27]
    ],
    break: [
      ['tea', 21],
      ['music', 50],
      ['nap', 48],
      ['idle', 13],
      ['read', 36],
      ['music', 35]
    ],
    pause: [
      ['idle', 4],
      ['tea', 18],
      ['music', 26],
      ['idle', 16],
      ['read', 34]
    ],
    done: [
      ['idle', 5],
      ['tea', 21],
      ['music', 28],
      ['nap', 27],
      ['read', 42]
    ],
    free: [
      ['idle', 6],
      ['read', 43],
      ['tea', 18],
      ['music', 31],
      ['read', 49],
      ['idle', 12],
      ['nap', 20],
      ['music', 25]
    ]
  };
  let mode = buttons.some(b => b.dataset.daily === storage?.dailyMode) ? storage.dailyMode : 'auto';
  let kind = 'idle',
    wanted = 'idle',
    level = 0,
    t = 0,
    plan = '',
    slot = 0,
    since = 0,
    lookUntil = 0,
    attention = 0;
  let enabled = false,
    loaded = false,
    failed = false,
    cleared = true,
    poseState = null,
    art = null,
    extraTurn = -10;
  const atlas = new Image(),
    cup = new Image();
  function prepare() {
    if (loaded || atlas.src || failed) return;
    atlas.src = 'assets/daily/hands.png';
    cup.src = 'assets/daily/tea.png';
    Promise.all([atlas.decode(), cup.decode()])
      .then(() => {
        art = makeDeskArt(ctx, atlas, cup);
        loaded = true;
        announce();
      })
      .catch(() => {
        failed = true;
        announce();
      });
  }
  function announce() {
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(mode === b.dataset.daily));
      b.disabled = failed && ['read', 'tea'].includes(b.dataset.daily);
    }
    const s =
      mode === 'auto'
        ? reduced.matches
          ? '已开启减少动态效果，可手动选择动作。'
          : '小音' + labels[wanted] + ' · ' + (plan === 'focus' ? '专注时以读书为主' : '跟着你的节奏自己安排')
        : manualHints[mode];
    status.textContent = failed ? '手持道具加载失败，仍可听歌和打盹。' : s;
  }
  const needArt = activity => activity === 'read' || activity === 'tea';
  function select(next) {
    mode = next;
    plan = '';
    lookUntil = 0;
    schedule(0);
    announce();
    save();
  }
  buttons.forEach(b => (b.onclick = () => select(b.dataset.daily)));
  function schedule(dt) {
    const state = phase(),
      changed = state !== plan;
    if (changed) {
      plan = state;
      slot = 0;
      since = 0;
    }
    const tasks = plans[plan];
    if (mode === 'auto') {
      since += dt;
      if (since >= tasks[slot][1]) {
        since -= tasks[slot][1];
        slot = (slot + 1) % tasks.length;
      }
    }
    let next = mode === 'auto' ? tasks[slot][0] : mode;
    if (mode === 'auto' && reduced.matches) next = 'idle';
    if (needArt(next) && !loaded) next = 'idle';
    if (wanted !== next || changed) {
      wanted = next;
      announce();
    }
  }
  function look(duration) {
    lookUntil = max(lookUntil, now() + duration);
  }
  function visible(isVisible) {
    enabled = isVisible;
    canvas.hidden = !isVisible;
    if (enabled) {
      prepare();
      schedule(0);
      announce();
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      cleared = true;
      attention = 0;
      poseState = null;
    }
  }
  function turn(x, y) {
    if (kind !== 'read' || level < 0.94 || y < 0.615 || x < 0.24 || x > 0.775) return false;
    if (t - extraTurn > 1.4) {
      extraTurn = t;
      attention = 0;
      lookUntil = 0;
    }
    return true;
  }
  function applyPose(pose, wall, dt, interacting, chat) {
    const busy = interacting || chat || wall < lookUntil;
    attention = mix(attention, busy ? 1 : 0, 1 - exp(-dt / (busy ? 0.092 : 0.32)));
    schedule(busy ? 0 : dt);
    if (kind !== wanted && level === 0) {
      kind = wanted;
      t = 0;
      extraTurn = -10;
    }
    if (kind === wanted) level = kind === 'idle' ? 0 : min(1, level + dt / 0.72);
    else level = max(0, level - dt / 0.56);
    if (!level) {
      poseState = null;
      return;
    }
    const u = smooth(0, 1, level),
      free = 1 - attention;
    if (!busy) t += dt * free * smooth(0.22, 0.82, level);
    const activity = { kind, t, u, attention, off: 1 - u, look: 0, turn: 0, sip: 0 };
    const span = (q, start, end, r) => smooth(start, start + r, q) * smooth(end, end - r, q);
    let x = 0,
      y = 0,
      angle = 0,
      pitch = 0,
      nod = 0,
      yaw = 0,
      eyes = 0,
      brow = 0,
      smile = 0.2,
      ear = 0;
    let engage = u * free;
    if (kind === 'read') {
      const page = extraTurn < 0 ? (t + 0.4) % 13.6 : (t - extraTurn + 12.26) % 13.6;
      const flip = page - 12.26;
      activity.turn = clamp(flip / 1.15);
      const flick = sin(PI * activity.turn);
      const line = page % 3.06;
      const scan = smooth(0.16, 2.53, line) * smooth(3.04, 2.57, line);
      const lineNo = min(3, Math.floor(page / 3.06));
      const glance = span((t + 4) % 23, 19.4, 22, 0.54);
      activity.look = glance;
      // The chin follows a line gradually. A small refixation brings the
      // gaze to the next line without swinging the entire head back and forth.
      x = 0.4 - 0.74 * scan + 0.014 * sin(t * 4.9);
      y = 0.86 + 0.067 * lineNo;
      yaw = 0.35 * x + 0.044 * sin(0.83 * t);
      angle = -0.041 + 0.036 * x + 0.018 * sin(t * 0.65);
      pitch = 0.96 + 0.07 * sin(0.81 * t);
      nod = -9 + 3 * flick - 1.5 * sin(t * 0.93);
      brow = 0.35;
      ear = 0.42 * flick;
      engage *= 1 - glance;
      pose.lowerLid = engage * (0.8 + 0.05 * lineNo + 0.06 * flick);
    } else if (kind === 'tea') {
      const q = t % 15.1,
        raise = span(q, 1.12, 5.94, 1.49),
        swallow = span(q, 2.45, 4.59, 0.55);
      activity.sip = raise * free;
      activity.swallow = swallow * free;
      x = 0.075 * sin(0.72 * t);
      y = 0.48 - 0.31 * raise;
      if (!interacting) {
        pose.open += 0.12 * swallow * engage;
        pose.round += 0.58 * raise * engage;
      }
      yaw = 0.09 * sin(0.8 * t) * (1 - raise);
      pitch = 0.49 - 0.81 * swallow;
      angle = 0.062 * sin(t * 0.89) * (1 - raise);
      nod = -4 + 5 * swallow + 2.8 * pulse(q, 4.14, 0.22);
      eyes = span(q, 2.12, 5.23, 0.31);
      pose.lowerLid = engage * 0.32 * (1 - raise);
      smile = 0.42 + 0.31 * raise + 0.46 * pulse(q, 6.03, 0.9);
      ear = 0.58 * pulse(q, 6, 0.44);
    } else if (kind === 'music') {
      const beat = (t * PI * 2 * 86) / 60,
        sway = sin(beat * 0.25),
        tap = 0.5 - 0.5 * cos(beat);
      x = 0.54 * sway;
      y = 0.06;
      angle = 0.144 * sway + 0.023 * sin(beat);
      yaw = 0.57 * sin(beat * 0.25 - 0.29);
      pitch = 0.21 * tap - 0.11;
      nod = 4.8 - 10 * tap;
      smile = 0.88;
      eyes = span(t % 11.6, 1.4, 8.16, 0.55);
      ear = 0.79 * tap;
      pose.roll += engage * 0.026 * sin(beat * 0.25 - 0.4);
      pose.shiftX += engage * 8.5 * sin(beat * 0.25 - 0.53);
    } else if (kind === 'nap') {
      const cycle = t % 17.5,
        dip = span(cycle, 0, 16.9, 1.5),
        drift = sin(t * 1.64);
      const catchHead = pulse(cycle, 12.38, 0.47) - 0.58 * pulse(cycle, 13.12, 0.33);
      y = 1;
      pitch = 0.74 * dip + 0.26 * catchHead;
      angle = (-0.184 + 0.019 * drift) * dip - 0.036 * catchHead;
      nod = (-19 + 4 * drift) * dip - 15 * catchHead;
      eyes = span(cycle, 0, 16.8, 0.79);
      ear = -1.14 * dip;
      smile = 0.08;
      activity.sleep = span(cycle, 0.32, 16.58, 0.73) * engage;
      activity.quiet = reduced.matches;
      pose.roll -= engage * 0.024 * dip;
      pose.shiftY += engage * (7 * dip - 4 * drift);
    }
    const weight = engage;
    pose.gx = mix(pose.gx, x, weight);
    pose.gy = mix(pose.gy, y, weight);
    pose.pitch = mix(pose.pitch, pitch, weight);
    pose.yaw = mix(pose.yaw, yaw, weight);
    pose.nod = mix(pose.nod, nod, weight);
    pose.angle = mix(pose.angle, angle + 0.012 * sin(t * 1.64), weight);
    pose.left = max(pose.left, weight * eyes);
    pose.right = max(pose.right, weight * eyes);
    pose.happy = mix(pose.happy, smile, weight);
    pose.brow += weight * brow;
    pose.exL += weight * 0.14 * ear;
    pose.exR -= weight * 0.14 * ear;
    pose.shiftY += weight * (kind === 'read' ? 4 : 0);
    pose.shiftX += weight * 6 * yaw;
    pose.roll += weight * 0.012 * yaw;
    poseState = activity;
  }
  function draw(pose) {
    if (!enabled) return;
    const needs = poseState && art && (needArt(kind) || kind === 'nap' || (kind === 'music' && !reduced.matches));
    if (!cleared || needs) ctx.clearRect(0, 0, canvas.width, canvas.height);
    cleared = !needs;
    if (needs) {
      const activity = poseState;
      ctx.save();
      const scale = canvas.width / 1110;
      ctx.setTransform(scale, 0, 0, scale, canvas.width / 2 - centerX * scale, canvas.height / 2 - centerY * scale);
      try {
        art.draw(activity, pose);
      } finally {
        ctx.restore();
      }
    }
  }
  return {
    visible,
    applyPose,
    draw,
    look,
    turn,
    preference: () => mode,
    moving: () =>
      kind !== wanted ||
      (kind !== 'idle' && (level < 1 || poseState?.sip > 0.05 || (poseState?.turn > 0 && poseState?.turn < 1)))
  };
}
