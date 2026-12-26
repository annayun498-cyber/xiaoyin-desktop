// One AudioContext for ambience and timer chimes. Duck only the built-in music player.
function createAmbience({ voicePlayer, lowerMusic, save, toast, onBackdrop }) {
  const $ = id => document.getElementById(id);
  let audio = null,
    masterGain = null,
    soundOn = false,
    soundKind = 'rain',
    ambienceRevision = 0;
  const activeSources = new Set(),
    ambienceTimers = new Set();
  const ambienceBackdrops = new Set(['rain', 'fire', 'night']);

  function armChime() {
    if ($('chimeEnabled').checked && ensureAudio() && audio.state !== 'running') {
      audio.resume().catch(() => {});
    }
  }
  function playChime(wasFocus) {
    if (!$('chimeEnabled').checked || audio?.state !== 'running') return;
    const notes = wasFocus ? [659.25, 523.25] : [523.25, 659.25, 783.99];
    notes.forEach((frequency, index) => {
      const start = audio.currentTime + 0.02 + index * 0.16;
      const tone = audio.createOscillator();
      const envelope = audio.createGain();
      tone.frequency.value = frequency;
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(0.075, start + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
      tone.connect(envelope).connect(audio.destination);
      tone.onended = () => {
        tone.disconnect();
        envelope.disconnect();
      };
      tone.start(start);
      tone.stop(start + 0.33);
    });
  }

  $('ambience').addEventListener('change', async e => {
    const val = e.target.value;
    if (val === 'work' || ambienceBackdrops.has(val)) {
      onBackdrop(val);
    }
    if (val === 'work' || val === 'off') {
      stopSound();
      return;
    }
    ensureAudio();
    if (!audio) return;
    await audio.resume();
    if ($('ambience').value !== val) return;
    if (!soundOn) {
      soundOn = true;
      startAmbience(val);
    } else if (soundKind !== val) startAmbience(val);
    updateSoundLevel();
    $('soundToggle').textContent = '◖♫';
    $('soundToggle').setAttribute('aria-label', '关闭环境音');
    $('soundToggle').title = '关闭环境音';
  });
  function ensureAudio() {
    if (audio) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      toast('此浏览器暂不支持环境音');
      return false;
    }
    audio = new AC();
    masterGain = audio.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(audio.destination);
    return true;
  }
  function makeNoiseBuffer(seconds = 18) {
    const length = Math.ceil(audio.sampleRate * seconds),
      buffer = audio.createBuffer(2, length, audio.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let pink = 0,
        brown = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        pink = pink * 0.985 + white * 0.11;
        brown = (brown + white * 0.025) / 1.025;
        data[i] = white * 0.36 + pink * 0.55 + brown * 0.65;
      }
    }
    return buffer;
  }
  function trackSource(source) {
    activeSources.add(source);
    source.addEventListener(
      'ended',
      () => {
        activeSources.delete(source);
        try {
          source.disconnect();
        } catch {}
      },
      { once: true }
    );
  }
  function addNoiseLayer(type, frequency, level, q = 0.7, pan = 0) {
    const source = audio.createBufferSource();
    source.buffer = makeNoiseBuffer();
    source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const layerGain = audio.createGain();
    layerGain.gain.value = level;
    const panner = audio.createStereoPanner();
    panner.pan.value = pan;
    source.connect(filter).connect(layerGain).connect(panner).connect(masterGain);
    trackSource(source);
    source.start();
  }
  function scheduleTimer(fn, delay) {
    const id = setTimeout(() => {
      ambienceTimers.delete(id);
      if (soundOn) fn();
    }, delay);
    ambienceTimers.add(id);
  }
  function transient(type) {
    if (!soundOn) return;
    const source = audio.createBufferSource();
    source.buffer = makeNoiseBuffer(0.22);
    const filter = audio.createBiquadFilter();
    const env = audio.createGain();
    const pan = audio.createStereoPanner();
    const t = audio.currentTime,
      duration = type === 'rain' ? 0.018 + Math.random() * 0.075 : 0.025 + Math.random() * 0.12;
    if (type === 'rain') {
      filter.type = Math.random() < 0.7 ? 'bandpass' : 'highpass';
      filter.frequency.value = 1800 + Math.random() * 6200;
      filter.Q.value = 0.5 + Math.random() * 1.5;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.035 + Math.random() * 0.14, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    } else {
      filter.type = Math.random() < 0.65 ? 'highpass' : 'bandpass';
      filter.frequency.value = 900 + Math.random() * 4200;
      filter.Q.value = 0.6 + Math.random() * 2.2;
      const pop = Math.random() < 0.07 ? 0.26 : 0.035 + Math.random() * 0.12;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(pop, t + 0.0015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    }
    pan.pan.value = Math.random() * 1.8 - 0.9;
    source.connect(filter).connect(env).connect(pan).connect(masterGain);
    trackSource(source);
    source.start(t, Math.random() * 0.15, duration);
    source.stop(t + duration + 0.01);
  }
  function chirp() {
    if (!soundOn || soundKind !== 'night') return;
    const t = audio.currentTime + 0.03,
      osc = audio.createOscillator(),
      env = audio.createGain(),
      pan = audio.createStereoPanner();
    const base = 4100 + Math.random() * 1100,
      duration = 0.11 + Math.random() * 0.16;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.linearRampToValueAtTime(base + 250, t + duration * 0.45);
    osc.frequency.linearRampToValueAtTime(base - 100, t + duration);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.01, t + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    pan.pan.value = Math.random() * 1.6 - 0.8;
    osc.connect(env).connect(pan).connect(masterGain);
    trackSource(osc);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }
  function clearAmbience() {
    ambienceTimers.forEach(clearTimeout);
    ambienceTimers.clear();
    for (const source of activeSources) {
      try {
        source.stop();
      } catch {}
    }
    activeSources.clear();
  }
  function startAmbience(kind) {
    if (!ensureAudio()) return;
    const hadSound = activeSources.size > 0,
      revision = ++ambienceRevision;
    if (hadSound) masterGain.gain.setTargetAtTime(0, audio.currentTime, 0.035);
    clearAmbience();
    soundKind = kind;
    const build = () => {
      if (revision !== ambienceRevision || !soundOn) return;
      if (kind === 'rain') {
        addNoiseLayer('lowpass', 260, 0.22, 0.5, -0.08);
        addNoiseLayer('bandpass', 850, 0.13, 0.55, 0.08);
        addNoiseLayer('highpass', 2600, 0.055, 0.5, 0);
        const drops = () => {
          transient('rain');
          if (Math.random() < 0.24) scheduleTimer(() => transient('rain'), 18 + Math.random() * 50);
          scheduleTimer(drops, 35 + Math.random() * 90);
        };
        scheduleTimer(drops, 20);
      } else if (kind === 'fire') {
        addNoiseLayer('lowpass', 190, 0.2, 0.65, -0.06);
        addNoiseLayer('bandpass', 520, 0.075, 0.7, 0.06);
        addNoiseLayer('lowpass', 1700, 0.018, 0.4, 0);
        const pops = () => {
          transient('fire');
          scheduleTimer(pops, 90 + Math.random() * 260);
        };
        scheduleTimer(pops, 50);
      } else if (kind === 'night') {
        addNoiseLayer('lowpass', 420, 0.12, 0.5, -0.12);
        addNoiseLayer('bandpass', 1050, 0.018, 0.35, 0.12);
        const insects = () => {
          chirp();
          if (Math.random() < 0.65) scheduleTimer(chirp, 170 + Math.random() * 280);
          scheduleTimer(insects, 1500 + Math.random() * 3000);
        };
        scheduleTimer(insects, 500);
      }
      if (hadSound) updateSoundLevel();
    };
    if (hadSound) setTimeout(build, 130);
    else build();
  }
  function updateSoundLevel() {
    if (!masterGain || !audio) return;
    masterGain.gain.setTargetAtTime(soundOn ? (Number($('volume').value) / 100) * 0.72 : 0, audio.currentTime, 0.16);
  }
  function stopSound() {
    soundOn = false;
    updateSoundLevel();
    clearAmbience();
    $('soundToggle').textContent = '♫';
    $('soundToggle').setAttribute('aria-label', '播放环境音');
    $('soundToggle').title = '播放环境音';
  }
  $('soundToggle').addEventListener('click', async () => {
    const selected = $('ambience').value;
    if (!ensureAudio()) return;
    await audio.resume();
    if ($('ambience').value !== selected) return;
    if (soundOn) stopSound();
    else {
      soundOn = true;
      startAmbience(ambienceBackdrops.has(selected) ? selected : 'rain');
      updateSoundLevel();
      $('soundToggle').textContent = '◖♫';
      $('soundToggle').setAttribute('aria-label', '关闭环境音');
      $('soundToggle').title = '关闭环境音';
    }
  });
  $('volume').addEventListener('input', updateSoundLevel);

  const musicPlayer = $('musicPlayer');
  const musicTrack = $('musicTrack');
  musicPlayer.volume = 0.35;
  const speechMusicFactor = 0.4;
  let voiceIsPlaying = false;
  let musicVolumeBeforeSpeech = null;
  function syncMusicVolume() {
    const lower = lowerMusic.checked && voiceIsPlaying && !musicPlayer.paused && !musicPlayer.ended;
    if (lower && musicVolumeBeforeSpeech === null) {
      musicVolumeBeforeSpeech = musicPlayer.volume;
      musicPlayer.volume = musicVolumeBeforeSpeech * speechMusicFactor;
    } else if (!lower && musicVolumeBeforeSpeech !== null) {
      // Keep volume adjustments made by the listener during a line.
      if (musicPlayer.volume === musicVolumeBeforeSpeech * speechMusicFactor) {
        musicPlayer.volume = musicVolumeBeforeSpeech;
      }
      musicVolumeBeforeSpeech = null;
    }
  }
  voicePlayer.addEventListener('playing', () => {
    voiceIsPlaying = true;
    syncMusicVolume();
  });
  ['pause', 'ended', 'error', 'waiting', 'emptied'].forEach(eventName => {
    voicePlayer.addEventListener(eventName, () => {
      voiceIsPlaying = false;
      syncMusicVolume();
    });
  });
  ['play', 'pause', 'ended', 'error'].forEach(eventName => {
    musicPlayer.addEventListener(eventName, syncMusicVolume);
  });
  lowerMusic.addEventListener('change', () => {
    syncMusicVolume();
    save();
  });

  const neteaseMount = $('neteasePlayer');
  const neteaseStatus = $('neteaseStatus');
  const neteaseStop = $('neteaseStop');
  function parseNeteaseLink(input) {
    const isId = value => /^\d{1,20}$/.test(value);
    const cleaned = input.trim();
    if (isId(cleaned)) return { id: cleaned, type: '2' };
    const link = cleaned.match(/https?:\/\/[^\s<>，。！？）]+/i)?.[0];
    if (!link) return null;
    try {
      const url = new URL(link);
      if (url.hostname !== 'music.163.com' && url.hostname !== 'www.music.163.com') return null;
      const page = url.hash.startsWith('#/') ? new URL(url.hash.slice(1), url.origin) : url;
      const route = page.pathname.match(/^\/(?:m\/)?(song|playlist)(?:\/(\d+))?\/?$/);
      const id = route && (page.searchParams.get('id') || route[2]);
      if (!id || !isId(id)) return null;
      return { id, type: route[1] === 'song' ? '2' : '0' };
    } catch {
      return null;
    }
  }
  function closeNeteasePlayer() {
    neteaseMount.replaceChildren();
    neteaseMount.hidden = true;
    neteaseStop.hidden = true;
    neteaseStatus.textContent = '';
  }
  $('neteaseForm').addEventListener('submit', event => {
    event.preventDefault();
    const selection = parseNeteaseLink($('neteaseLink').value);
    if (!selection) {
      neteaseStatus.textContent = '请粘贴 music.163.com 的歌曲或歌单完整链接，也可以输入单曲 ID。';
      return;
    }
    const height = selection.type === '2' ? 66 : 310;
    const playerUrl = new URL('https://music.163.com/outchain/player');
    playerUrl.search = new URLSearchParams({ ...selection, auto: '0', height: String(height) });
    const frame = document.createElement('iframe');
    frame.title = '网易云音乐播放器';
    frame.height = String(height + 20);
    frame.sandbox = 'allow-scripts allow-same-origin';
    frame.src = playerUrl.href;
    musicPlayer.pause();
    neteaseMount.replaceChildren(frame);
    neteaseMount.hidden = false;
    neteaseStop.hidden = false;
    neteaseStatus.textContent = '在下方点播放。部分曲目可能受网易云音乐的外链限制。';
  });
  neteaseStop.addEventListener('click', () => {
    closeNeteasePlayer();
    $('neteaseLink').focus();
  });
  musicPlayer.addEventListener('play', () => {
    if (!neteaseMount.hidden) closeNeteasePlayer();
  });
  function playSelectedMusic() {
    musicPlayer.src = musicTrack.value;
    musicPlayer.play().catch(error => {
      if (error.name === 'NotAllowedError') toast('请点播放器的播放键');
    });
  }
  musicTrack.addEventListener('change', playSelectedMusic);
  musicPlayer.addEventListener('ended', () => {
    musicTrack.selectedIndex = (musicTrack.selectedIndex + 1) % musicTrack.options.length;
    playSelectedMusic();
  });
  musicPlayer.addEventListener('error', () => {
    const trackLabel = musicTrack.selectedOptions[0].textContent.split(' · ')[0];
    toast(`《${trackLabel}》加载失败。请从项目文件夹打开小音页面。`);
  });

  return { armChime, playChime };
}
