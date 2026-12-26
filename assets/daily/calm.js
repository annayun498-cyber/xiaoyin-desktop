(() => {
  'use strict';
  if (!document.documentElement.hasAttribute('data-desktop') && !window.xiaoyinMobile) return;
  const portrait = new Image();
  const { bank, lip } = getVoicePoses();

  const { min, max, exp, sin } = Math,
    clamp = (x, a = 0, b = 1) => min(b, max(a, x)),
    mix = (x, y, weight) => x + (y - x) * weight;
  function smooth(a, b, x) {
    let u = clamp((x - a) / (b - a));
    return u * u * (3 - 2 * u);
  }
  function canvas(w, h) {
    return Object.assign(document.createElement('canvas'), { width: w, height: h });
  }
  const { face, paintFace, eyelids } = createFacePainter({ portrait, canvas, clamp, mix, smooth });
  const { blinkAt } = eyelids;

  const pulse = (t, at, w) => Math.exp(-(((t - at) / w) ** 2));
  function key(t, arr) {
    let v = arr[0][1];
    for (let i = 1; i < arr.length; i++) {
      let [a, b] = arr[i];
      if (t <= a) return mix(v, b, smooth(arr[i - 1][0], a, t));
      v = b;
    }
    return v;
  }

  const { pose, express, makeTrack, names, allCues, reelLength, defaultFollow, zeroPointer } = createPortraitMotion({
    lip,
    key,
    pulse,
    clamp,
    smooth,
    mix,
    blinkAt
  });

  const actor = document.getElementById('xyPortrait');
  const { init, paint, vertices, transform, viewScale, centerX, centerY } = createPortraitMesh({
    actor,
    portrait,
    canvas,
    face,
    paintFace,
    eyelids,
    key,
    mix,
    clamp,
    smooth
  });

  // Condense short local voice recordings into 50 mouth poses per second.
  // The three bytes per pose represent jaw opening, rounding and frication.
  function measureVoice(samples, sampleRate) {
    const step = sampleRate / 50,
      n = Math.ceil(samples.length / step);
    const rms = [],
      air = [],
      voicing = [];
    for (let i = 0; i < n; i++) {
      let sum = 0,
        diff = 0,
        changes = 0,
        len = 0;
      for (let j = Math.max(1, Math.round((i - 0.8) * step)); j < Math.min(samples.length, (i + 0.8) * step); j++) {
        let x = samples[j],
          prev = samples[j - 1];
        sum += x * x;
        diff += (x - prev) * (x - prev);
        changes += x * prev < 0;
        len++;
      }
      rms.push(Math.sqrt(sum / Math.max(1, len)));
      air.push(Math.min(1, Math.sqrt(diff / (sum + 1e-12)) * 1.92));
      voicing.push(Math.min(1, (changes / Math.max(1, len)) * 8.5));
    }
    let rank = rms.slice().sort((a, b) => a - b),
      hi = Math.max(0.0008, rank[Math.floor(n * 0.94)], 0.28 * rank[n - 1]),
      floor = Math.min(0.13 * hi, rank[Math.floor(n * 0.1)] * 1.3 + 0.024 * hi);
    let result = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      let r = (rms[i - 1] || 0) * 0.22 + rms[i] * 0.5 + (rms[i + 1] || 0) * 0.28;
      let s = air[i] * 0.81 + voicing[i] * 0.19;
      result[i * 3] = Math.round(255 * Math.pow(Math.min(1, Math.max(0, (r - floor) / hi)), 0.59) * (1 - 0.47 * s));
      result[i * 3 + 1] = Math.round(255 * Math.max(0, 0.9 - 1.47 * s));
      result[i * 3 + 2] = Math.round(255 * s);
    }
    return result;
  }

  const el = id => document.getElementById(id);
  function mount({ voice, storage, save, toast, voiceMode, phase }) {
    const root = document.documentElement,
      outfit = el('outfit'),
      menu = el('xyMenu'),
      panel = el('xyPalette'),
      amount = el('xyAmount');
    const note = el('xyHint'),
      caption = el('xyCaption'),
      moods = Array.from(panel.querySelectorAll('[data-mood]'));
    const active = makeTrack(),
      mouse = { x: 0, y: 0 },
      pt = { ...zeroPointer, chestX: 0, chestY: 0 };
    const now = () => performance.now() / 1000,
      reduced = matchMedia('(prefers-reduced-motion:reduce)');
    const makeDeskArt = (ctx, hands, cup) =>
      createDeskArt(ctx, hands, cup, { vertices, transform, centerX, centerY, viewScale, mix, smooth });
    const day = createDailyFSM({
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
    });
    const support = new Option('动态小音', 'live');
    outfit.add(support);
    let on = false,
      visible = true,
      ready = false,
      loading = false,
      broken = false,
      frame = 0,
      last = -1,
      age = 0;
    let auto = true,
      index = 0,
      reel = -1,
      cue = 0,
      until = 0,
      captionTimer = 0,
      localUrl = '',
      localData = null,
      lastFile = '',
      samples = null;
    let personalRequest = 0,
      headX = 0,
      headY = 0;
    let body = Number.isFinite(storage?.liveSwing) ? clamp(storage.liveSwing) : defaultFollow;
    amount.value = Math.round(100 * body);
    function updateAmount() {
      el('xyPct').value = amount.value + '%';
    }
    updateAmount();
    amount.oninput = updateAmount;
    amount.onchange = save;
    const clock = () => (reduced.matches ? age * 0.2 : age);
    const greeting = 'assets/live-v5/morning.mp3',
      label = '听小音打招呼';
    const greetURL = new URL(greeting, location.href).href;
    const original = outfit.value;
    function setMood(i, time = now()) {
      index = i;
      active.set(index, time);
      moods.forEach((b, j) => b.setAttribute('aria-pressed', String(!auto && j === index)));
      el('xyAuto').setAttribute('aria-pressed', String(auto));
    }
    function stopReel() {
      reel = -1;
      el('xyCycle').textContent = '依次预览';
    }
    function choose(i) {
      if (i >= 0) day.look(2.7);
      auto = i < 0;
      stopReel();
      until = 0;
      setMood(auto ? 0 : i);
      note.textContent = auto
        ? '小音会跟随台词和聊天回复变换表情。'
        : '已选「' + names[i] + '」。选择“自动跟随”可恢复自动表情。';
    }
    moods.forEach((b, i) => (b.onclick = () => choose(i)));
    el('xyAuto').onclick = () => choose(-1);
    el('xyWink').onclick = () => {
      pt.wink = clock();
      day.look(1.4);
    };
    el('xyEar').onclick = () => {
      pt.ear = clock();
      day.look(1.1);
    };
    el('xyCycle').onclick = () => {
      if (reel >= 0) {
        choose(-1);
        return;
      }
      auto = false;
      reel = now();
      cue = 0;
      until = 0;
      el('xyCycle').textContent = '停止预览';
      note.textContent = '依次预览中。点一种表情即可停留。';
    };
    const byMood = [
      [1, [3, 7, 23, 30, 39, 58]],
      [2, [4, 10, 11, 13, 25, 33]],
      [3, [17, 18, 63]],
      [4, [2, 6, 21, 22, 28, 34, 36, 37, 40, 48, 49, 51, 52, 53, 54, 62, 65, 67]],
      [5, [1, 8, 16, 19, 24, 27, 31, 38, 57, 60]]
    ];
    function reaction(i, seconds = 3.6) {
      if (!on || !auto) return;
      setMood(i);
      until = now() + seconds;
    }
    function subtitle(text, seconds) {
      clearTimeout(captionTimer);
      caption.hidden = !text;
      caption.textContent = text;
      if (text)
        captionTimer = setTimeout(() => {
          caption.hidden = true;
        }, seconds * 1000);
    }
    function releaseLocal() {
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
        localUrl = '';
        localData = null;
      }
    }
    function line(text) {
      ++personalRequest;
      if (!on) return;
      let filename = window.xiaoyinVoiceFiles?.[text]?.split('/').pop() || '';
      const id = parseInt(filename, 10),
        duration = bank[filename]?.length / 200 || 0;
      day.look(Math.max(2.1, duration + 0.45));
      reaction(byMood.find(([, ids]) => ids.includes(id))?.[0] ?? 0, Math.max(2.8, duration));
      subtitle(text, Math.max(3.5, duration + 0.6, text.length / 5.8));
      if (auto && [9, 15, 20, 26, 50, 61].includes(id)) pt.wink = clock();
      if ([1, 4, 5, 11, 23, 28, 39, 52].includes(id)) pt.ear = clock();
    }
    // Only completed replies affect the portrait. Ignore history and partial output.
    window.addEventListener('xiaoyin:reply', event => {
      if (!on || !auto || !el('aiChat')?.open) return;
      const text = event.detail?.text;
      if (typeof text !== 'string' || !text.trim()) return;
      const i = /生气|可恶|气死|哼[，！。]|不理你/.test(text)
        ? 2
        : /伤心|难过|心疼|遗憾|委屈|抱抱|😢/.test(text)
          ? 3
          : /害羞|脸红|不好意思|喜欢你|夸我/.test(text)
            ? 1
            : /太好|真棒|开心|做到了|恭喜|哈哈|太厉害|😊|🎉/.test(text)
              ? 4
              : /居然|天啊|哇|难以置信|没想到|惊讶/.test(text)
                ? 5
                : 0;
      reaction(i, 4.2);
      if (i === 0) pt.ear = clock();
    });
    // Explicit previews share the built-in voice channel and music ducking.
    function playClip(src) {
      if (voiceMode.value === 'text') {
        note.textContent = '当前只显示字幕。可在陪伴设置中开启语音。';
        return;
      }
      voice.pause();
      voice.src = src;
      voice.play().catch(err => {
        if (err.name !== 'AbortError') note.textContent = '播放失败，请换一个音频文件。';
      });
    }
    el('xyHello').onclick = () => {
      if (voice.src === greetURL && !voice.paused) {
        voice.pause();
        subtitle('', 0);
        return;
      }
      ++personalRequest;
      playClip(greeting);
      if (voiceMode.value !== 'text') {
        if (auto) setMood(0);
        subtitle('早呀，我是小音。等一下，我这只耳朵怎么又歪了？', 5.9);
      }
    };
    el('xyRead').onclick = () => {
      if (localUrl === voice.src && localUrl && !voice.paused) {
        voice.pause();
        return;
      }
      if (voiceMode.value === 'text') {
        note.textContent = '当前只显示字幕。可在陪伴设置中开启语音。';
        return;
      }
      el('xyFile').click();
    };
    el('xyFile').onchange = async event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      const id = ++personalRequest;
      try {
        note.textContent = '正在分析本地配音…';
        const decoder = new OfflineAudioContext(1, 1, 44100),
          buf = await decoder.decodeAudioData(await file.arrayBuffer());
        if (id !== personalRequest || !on) return;
        voice.pause();
        releaseLocal();
        localData = measureVoice(buf.getChannelData(0), buf.sampleRate);
        localUrl = URL.createObjectURL(file);
        subtitle('', 0);
        note.textContent = file.name + ' · 仅在本机试播';
        playClip(localUrl);
      } catch {
        if (id === personalRequest) note.textContent = '无法读取配音，请尝试 WAV 或 MP3。';
      }
    };
    function buttonState() {
      const playing = !voice.paused && !voice.ended;
      el('xyHello').textContent = playing && voice.src === greetURL ? '停止打招呼' : label;
      el('xyRead').textContent = playing && localUrl === voice.src ? '停止试播' : '试播本地配音';
    }
    for (const event of ['pause', 'ended', 'playing', 'error', 'emptied']) voice.addEventListener(event, buttonState);
    voice.addEventListener('ended', () => {
      if (localUrl && voice.src === localUrl) releaseLocal();
    });
    voice.addEventListener('loadstart', () => {
      if (localUrl && voice.src !== localUrl) releaseLocal();
    });
    function lipAt(pose) {
      if (voice.paused || voice.ended || voice.readyState < 2) return;
      if (voice.src !== lastFile) {
        lastFile = voice.src;
        const data = bank[lastFile.split('/').pop()];
        samples = localUrl === lastFile ? localData : data ? Uint8Array.from(atob(data), ch => ch.charCodeAt(0)) : null;
      }
      if (!samples) return;
      const at = voice.currentTime * 50,
        i = Math.floor(at) * 3,
        dt = at % 1;
      for (const [n, channel] of ['open', 'round', 'hiss'].entries()) {
        pose[channel] = mix(samples[i + n] || 0, samples[i + n + 3] || 0, dt) / 255;
      }
      pose.nod += pose.open * 1.2;
    }
    function tap(event) {
      if (!on || !event.detail) return false;
      const box = actor.getBoundingClientRect(),
        y = (event.clientY - box.top) / box.height,
        x = (event.clientX - box.left) / box.width;
      if (day.turn(x, y)) return true;
      day.look(1.9);
      if (y < 0.28 && (x < 0.42 || x > 0.62) && y > 0.045) {
        pt.ear = clock();
        return true;
      }
      if (y < 0.39) pt.wink = clock();
      return false;
    }
    document.addEventListener(
      'pointermove',
      event => {
        if (!on || !visible || (panel.showPopover ? panel.matches(':popover-open') : !panel.hidden)) return;
        const rect = actor.getBoundingClientRect();
        if (rect.width > 0) {
          mouse.x = clamp(((event.clientX - rect.left) / rect.width - 0.52) * 1.63, -1, 1);
          mouse.y = clamp(((event.clientY - rect.top) / rect.height - 0.43) * 1.82, -1, 1);
        }
      },
      { passive: true }
    );
    function resetPointer() {
      mouse.x = mouse.y = 0;
    }
    window.addEventListener('blur', resetPointer);
    document.addEventListener('pointerleave', resetPointer);
    panel.addEventListener('toggle', resetPointer);
    function fail() {
      broken = true;
      ready = false;
      cancelAnimationFrame(frame);
      frame = 0;
      support.disabled = true;
      outfit.value = original;
      outfit.dispatchEvent(new Event('change'));
      toast('动态立绘未能加载，已切回静态装扮。');
    }
    actor.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      if (!broken) fail();
    });
    async function prepare() {
      if (ready || loading || broken) return;
      loading = true;
      try {
        portrait.src = 'assets/live-v5/portrait.png';
        await portrait.decode();
        init();
        ready = true;
        resume();
      } catch (e) {
        console.warn('动态立绘初始化失败', e);
        fail();
      }
    }
    function resume() {
      cancelAnimationFrame(frame);
      frame = 0;
      last = -1;
      if (ready && on && visible && !document.hidden) frame = requestAnimationFrame(update);
    }
    function scene(enable) {
      if (on === enable) return;
      on = enable;
      root.toggleAttribute('data-xy-live', on);
      menu.hidden = actor.hidden = !on;
      day.visible(on);
      if (on) {
        prepare();
        resetPointer();
      } else {
        ++personalRequest;
        if (!panel.showPopover) panel.hidden = true;
        else if (panel.matches(':popover-open')) panel.hidePopover();
        if (voice.src === greetURL || (voice.src === localUrl && localUrl)) voice.pause();
        releaseLocal();
        stopReel();
        subtitle('', 0);
      }
      resume();
    }
    let fineLidUntil = 0;
    function update(ms) {
      if (!on || document.hidden || !visible || !ready) return;
      const talking = !voice.paused && !voice.ended,
        fast = talking || reel >= 0 || pt.ear >= clock() - 1 || pt.wink >= clock() - 1;
      const elapsed = last < 0 ? 50 : ms - last;
      frame = requestAnimationFrame(update);
      if (elapsed < (reduced.matches && !talking ? 80 : ms < fineLidUntil ? 15 : fast || day.moving() ? 31 : 47))
        return;
      last = ms;
      age += min(elapsed, 90) * 0.001;
      const t = clock(),
        wall = ms / 1000,
        dt = min(90, elapsed);
      body = mix(body, Number(amount.value) / 100, 1 - exp(-dt / 80));
      for (const ax of ['x', 'y']) pt[ax] = mix(pt[ax], mouse[ax], 1 - exp(-dt / 78));
      const follow = 1 - exp(-dt / 145);
      headX = mix(headX, pt.x, follow);
      headY = mix(headY, pt.y, follow);
      pt.chestX = mix(pt.chestX, headX, 1 - exp(-dt / 110));
      pt.chestY = mix(pt.chestY, headY, 1 - exp(-dt / 110));
      if (reel >= 0) {
        while (cue < allCues.length && wall >= reel + allCues[cue][0]) {
          let [start, i] = allCues[cue++];
          setMood(i, reel + start);
        }
        if (wall >= reel + reelLength) choose(-1);
      }
      if (auto && until > 0 && wall >= until) {
        until = 0;
        setMood(0);
      }
      let currentPose = pose(t, false, { ...pt, x: headX, y: headY });
      currentPose.gx = pt.x + 0.07 * sin(t * 1.25);
      currentPose.gy = pt.y + 0.04 * sin(t * 1.83);
      if (talking && voice.src === greetURL) {
        const h = pose(voice.currentTime, true),
          fade = smooth(0, 0.21, voice.currentTime) * smooth(5.8, 5.48, voice.currentTime);
        for (let channel of Object.keys(h))
          if (channel !== 'time') currentPose[channel] = mix(currentPose[channel], h[channel], fade);
        currentPose.left = max(currentPose.left, blinkAt(t - pt.wink, 0.12, 0.34, 1.4));
      } else if (talking) lipAt(currentPose);
      currentPose.strength = reduced.matches ? 0 : body;
      try {
        day.applyPose(currentPose, wall, min(elapsed, 180) * 0.001, talking || reel >= 0, el('aiChat')?.open);
        const facePose = express(currentPose, active.at(wall), talking);
        const phase = t % 5.95,
          halfOpen = x => x > 0.001 && x < 0.999;
        const upcoming =
          !talking &&
          ((phase > 1.62 && phase < 1.91) || (phase > 4.5 && phase < 4.84) || (t % 11.9 > 4.82 && t % 11.9 < 5.08));
        if (upcoming || halfOpen(facePose.left) || halfOpen(facePose.right)) fineLidUntil = ms + 96;
        paint(facePose);
        day.draw(facePose);
      } catch (e) {
        console.warn('动态立绘暂停', e);
        fail();
      }
    }
    document.addEventListener('visibilitychange', resume);
    return {
      scene,
      line,
      tap,
      visible(value) {
        visible = value;
        resume();
      },
      preferences() {
        return {
          dailyMode: day.preference(),
          livePortrait: outfit.value === 'live',
          liveSwing: Number(amount.value) / 100
        };
      }
    };
  }
  window.xiaoyinLive = { mount };
})();
