(async () => {
  const storage = window.xiaoyinStorage;
  await storage.ready;
  const greetings = {
    focus: ['我也准备好了。我们从这一页开始吧。', '不用着急，先专心做眼前这一点。', '我会在这里陪你。'],
    paused: ['先停一下，准备好了再继续。'],
    restPaused: ['休息暂停了。想接着歇一会儿，随时可以继续。'],
    rested: ['休息结束啦。准备好了，我们再开始下一段。'],
    short: ['辛苦啦，起来伸个懒腰吧。', '休息一下，喝口水也很好。'],
    long: ['好好放松一会儿，等你准备好了再回来。'],
    done: ['完成啦！这一小段时间也很了不起。', '辛苦了，给自己一点掌声吧。', '这一段做完啦。先喝口水，休息一下吧。']
  };
  const replies = {
    idle: [
      '怎么啦，突然找我？',
      '我在呢。想好今天先做哪一件事了吗？',
      '还没想好呀？挑一件最容易开始的吧。',
      '你又戳我。要不先把想做的事写在上面？',
      '嗯……我们总得有一个人先翻开书吧？',
      '好啦，我数到三。三、二……一，你来按。',
      '轮到你啦。按下「开始专注」，我陪你做第一步。'
    ],
    focus: [
      '嗯？先把手上这一小步做完，我在呢。',
      '想说的话先记下来，休息时再告诉我。',
      '认真工作啦，不要分心。等休息了我们再聊。',
      '又来啦？把手挪回键盘，接着刚才那一步。',
      '我可看见你了。先做完眼前这件事，再抬头。',
      '好啦，先别点我了。计时还在走，回去继续。',
      '现在专心工作。等这段计时结束，我们再说话。'
    ],
    paused: [
      '停一下也可以。慢慢吸口气。',
      '卡住了吗？先看看是哪一步没想通。',
      '我陪你把事情拆小一点。下一步只做什么？',
      '要是脑子还乱，就把那一步写下来给自己看。',
      '还拿不准？那就先做两分钟，试完再决定。',
      '如果只是走神了，现在就按一下，接着刚才那步来。',
      '我们选一个吧。准备好了就继续，累了就切到休息。'
    ],
    short: [
      '终于可以聊两句啦！先松松肩膀。',
      '刚才看屏幕看了好久吧？来，看看窗外。',
      '我猜你那杯水还没动。先喝一口？',
      '光戳我可不算活动手指喔。把手腕转两圈。',
      '要不要站起来走两步？我替你看着桌子。',
      '好啦，先把屏幕放一放。给眼睛留点休息时间。',
      '去歇一会儿吧，等计时响了我们再碰头。'
    ],
    long: [
      '这次可以多歇一会儿，慢慢来。',
      '想喝点热的吗？我想给自己泡杯茶。',
      '刚才那件事还在脑子里转？先把它留在桌上。',
      '要不去窗边站一会儿？看看外面的光是什么颜色。',
      '你一直戳我，是不是忘了自己还可以去散个步？',
      '喏，起来走一圈吧。桌子我给你看着。',
      '去吧，离开屏幕一会儿。等你回来，我还坐在这里。'
    ],
    done: [
      '这一段做完啦！辛苦了。',
      '来，跟我碰个杯。水也算！',
      '刚才最顺利的是哪一步？那一步值得记一下。',
      '还想听我夸你呀？好吧，你刚才做得真不错。',
      '手先离开键盘，伸个懒腰。这次听我的。',
      '别急着马上开下一段，给自己倒杯水吧。',
      '这段已经收工了。按个短休，好好歇几分钟。'
    ]
  };
  const $ = id => document.getElementById(id);
  const idleFrequency = $('idleFrequency');
  const voiceMode = $('voiceMode');
  const lowerMusic = $('lowerMusic');
  const showDeskPet = $('showDeskPet');
  const idleLines = {
    waiting: [
      '刚才窗边好安静。你也在发呆吗？',
      '你要是在想事情，就慢慢想。我在这儿陪你。',
      '我刚把书翻了一页。你今天想从哪一页开始？',
      '要不要喝口水？回来我还坐在这里。',
      '桌上的灯还亮着。等你准备好，我们就做一小步。'
    ],
    paused: [
      '先停一会儿也好。刚才做到哪儿了？我陪你想想。',
      '刚才那一步要是有点难，我们可以从更小的一步试起。',
      '歇到舒服一点再继续吧。我还在这里。'
    ],
    resting: [
      '还在歇着呀？我也想再坐一小会儿。',
      '把肩膀放松一点。我们还有时间慢慢来。',
      '窗外好像比刚才亮了一点。你那边呢？'
    ]
  };
  const storageKey = 'cozy-companion-prototype-v1';
  const desktop = window.xiaoyinDesktop;
  let saved = {};
  try {
    saved = JSON.parse(storage.getItem(storageKey) || '{}') || {};
  } catch {}
  const voicePlayer = new Audio();
  voicePlayer.preload = 'none';
  let nextReply = 0;
  let lastActivityAt = performance.now();
  let idlePromptShown = false;
  let lastIdleLine = '';
  let replyAnimation;
  let toastTimeout;
  $('outfit').value = saved.outfit === 'pink' ? 'pink' : 'original';
  const savedCompanion = saved.companion;
  lowerMusic.checked = savedCompanion?.lowerMusic !== false;
  showDeskPet.checked = savedCompanion?.showDeskPet !== false;
  let lastStaticOutfit = $('outfit').value;
  let backdrop = 'work';
  const { armChime, playChime } = createAmbience({
    voicePlayer,
    lowerMusic,
    save,
    toast,
    onBackdrop(value) {
      backdrop = value;
      renderScene();
    }
  });
  const timer = createDeskTimer({
    saved,
    save,
    say,
    toast,
    armChime,
    playChime,
    desktop,
    mobile: window.xiaoyinMobile,
    onRender: () => pet.render()
  });
  const pet = createDeskPet({ showDeskPet, timer, save, reply });
  const liveActor = window.xiaoyinLive?.mount({
    voice: voicePlayer,
    storage: savedCompanion,
    save,
    toast,
    voiceMode,
    phase: () => timer.status().phase
  });
  if (liveActor && savedCompanion?.livePortrait !== false) $('outfit').value = 'live';
  if (Array.from(idleFrequency.options).some(option => option.value === savedCompanion?.idleMinutes)) {
    idleFrequency.value = savedCompanion.idleMinutes;
  }
  if (savedCompanion?.voice === 'click' || savedCompanion?.voice === 'text') voiceMode.value = savedCompanion.voice;
  const closeToTray = $('closeToTray');
  let desktopVisible = true;
  closeToTray.checked = savedCompanion?.closeToTray !== false;
  $('desktopTraySetting').hidden = !desktop;
  desktop?.onVisibilityChange(visible => {
    desktopVisible = visible;
    liveActor?.visible(visible);
    recordActivity();
  });
  desktop?.setCloseToTray(closeToTray.checked);
  closeToTray.addEventListener('change', () => {
    desktop?.setCloseToTray(closeToTray.checked);
    save();
  });
  function save() {
    try {
      return storage.setItem(
        storageKey,
        JSON.stringify({
          ...timer.snapshot(),
          outfit: lastStaticOutfit,
          companion: {
            ...liveActor?.preferences(),
            idleMinutes: idleFrequency.value,
            voice: voiceMode.value,
            lowerMusic: lowerMusic.checked,
            showDeskPet: showDeskPet.checked,
            closeToTray: closeToTray.checked
          }
        })
      );
    } catch {
      return false;
    }
  }
  function speakLine(line, fromClick = false) {
    voicePlayer.pause();
    liveActor?.line(line);
    if (voiceMode.value === 'text' || (voiceMode.value === 'click' && !fromClick)) return;
    const file = window.xiaoyinVoiceFiles?.[line];
    if (!file) return;
    voicePlayer.src = file;
    voicePlayer.play().catch(() => {});
  }
  function say(kind, speak = true) {
    recordActivity();
    nextReply = 0;
    replyAnimation?.cancel();
    const bubble = $('companionReply');
    const footer = $('say');
    const previous = kind === 'done' ? bubble.textContent.replace(/^小音：/, '') : footer.textContent;
    const lines = greetings[kind];
    const choices = lines.filter(line => line !== previous);
    const line = choices[Math.floor(Math.random() * choices.length)] ?? lines[0];
    bubble.textContent = kind === 'done' ? `小音：${line}` : '';
    footer.textContent = kind === 'done' ? '' : line;
    if (speak) speakLine(line);
  }
  function reply() {
    recordActivity();
    const { mode, phase } = timer.status();
    let state = mode;
    if (mode === 'focus' && phase !== 'focus') {
      state = phase === 'done' ? 'done' : phase === 'pause' ? 'paused' : 'idle';
    }
    const lines = replies[state];
    const line = lines[nextReply] ?? (state === 'focus' ? '……先专心，我在呢。' : '……我在呢。');
    nextReply = Math.min(nextReply + 1, lines.length);
    if (showCompanionReply(line)) speakLine(line, true);
  }
  function showCompanionReply(line) {
    const bubble = $('companionReply');
    if (bubble.textContent === line) return false;
    bubble.textContent = line;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      replyAnimation?.cancel();
      replyAnimation = bubble.animate(
        [
          { opacity: 0.45, transform: 'translateY(3px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ],
        { duration: 170, easing: 'ease-out' }
      );
    }
    return true;
  }
  function recordActivity() {
    lastActivityAt = performance.now();
    idlePromptShown = false;
  }
  function checkIdleConversation() {
    const idleDelay = Number(idleFrequency.value) * 60 * 1000;
    if (!idleDelay) return;
    const { mode, phase } = timer.status();
    if (
      document.hidden ||
      !desktopVisible ||
      $('aiChat')?.open ||
      $('aiChatSettings')?.open ||
      idlePromptShown ||
      phase === 'focus'
    )
      return;
    if (performance.now() - lastActivityAt < idleDelay) return;

    let state = 'resting';
    if (mode === 'focus' && phase !== 'done') state = phase === 'pause' ? 'paused' : 'waiting';
    const choices = idleLines[state].filter(line => line !== lastIdleLine);
    lastIdleLine = choices[Math.floor(Math.random() * choices.length)];
    idlePromptShown = true;
    if (showCompanionReply(lastIdleLine)) {
      pet.react('curious', 3500);
      speakLine(lastIdleLine);
    }
  }
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => el.classList.remove('show'), 2200);
  }
  function renderScene() {
    const scene = $('scene');
    const outfit = $('outfit').value;
    if (outfit !== 'live') lastStaticOutfit = outfit;
    const image = outfit === 'pink' ? `outfits/pink/${backdrop}.png` : `${backdrop}.jpg`;
    scene.dataset.outfit = outfit;
    scene.dataset.backdrop = backdrop;
    scene.style.backgroundImage = outfit === 'live' ? 'url("assets/live-v5/room.png")' : 'url("assets/' + image + '")';
    liveActor?.scene(outfit === 'live');
  }
  $('outfit').addEventListener('change', () => {
    renderScene();
    save();
  });
  renderScene();
  idleFrequency.addEventListener('change', () => {
    recordActivity();
    save();
  });
  voiceMode.addEventListener('change', () => {
    voicePlayer.pause();
    save();
  });
  $('companionHotspot').addEventListener('click', event => {
    if (!liveActor?.tap(event)) reply();
  });
  $('companionTrigger').addEventListener('click', reply);
  ['pointerdown', 'keydown', 'wheel'].forEach(eventName => {
    document.addEventListener(eventName, recordActivity, { passive: true });
  });
  document.addEventListener('visibilitychange', recordActivity);
  setInterval(checkIdleConversation, 10000);
  timer.restore();
})();
