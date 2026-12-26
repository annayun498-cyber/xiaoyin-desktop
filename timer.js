// Restore only after the other views are ready. An expired deadline may immediately save a session.
function createDeskTimer({ saved, save, say, toast, armChime, playChime, desktop, mobile, onRender }) {
  const $ = id => document.getElementById(id);
  const durations = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };
  const labels = { focus: 'QUIET FOCUS', short: 'A LITTLE REST', long: 'SLOW DOWN' };
  const modeButtons = document.querySelectorAll('.mode');
  const durationInput = $('durationMinutes');
  const dateKey = (time = Date.now()) => new Date(time).toLocaleDateString('sv-SE');
  const historyTime = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

  let deskNote = saved.deskNote || null;
  const savedTimer = saved.timer;
  const savedDuration =
    Number.isInteger(savedTimer?.duration) &&
    savedTimer.duration % 60 === 0 &&
    savedTimer.duration >= 60 &&
    savedTimer.duration <= Number(durationInput.max) * 60
      ? savedTimer.duration
      : durations[savedTimer?.mode];
  const hasSavedTimer =
    savedTimer &&
    Object.hasOwn(durations, savedTimer.mode) &&
    Number.isInteger(savedTimer.remaining) &&
    savedTimer.remaining >= 0 &&
    savedTimer.remaining <= savedDuration;
  let mode = hasSavedTimer ? savedTimer.mode : 'focus';
  let duration = hasSavedTimer ? savedDuration : durations.focus;
  let remaining = hasSavedTimer ? savedTimer.remaining : duration;
  let deadline = hasSavedTimer && Number.isFinite(savedTimer.deadline) ? savedTimer.deadline : 0;
  let paused = Boolean(hasSavedTimer && !deadline && remaining > 0 && savedTimer.paused);
  let ticker = null;
  let totals = {
    day: saved.day || dateKey(),
    minutes: saved.minutes || 0,
    sessions: saved.sessions || 0,
    history: Array.isArray(saved.history) ? saved.history : []
  };
  let renderedHistory;
  $('task').value = saved.task || '';
  $('chimeEnabled').checked = saved.chimeEnabled !== false;
  durationInput.value = duration / 60;
  const fmt = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

  function status() {
    if (deadline) return { mode, phase: mode === 'focus' ? 'focus' : 'break' };
    if (paused) return { mode, phase: 'pause' };
    return { mode, phase: focusFinished() ? 'done' : 'free' };
  }

  function snapshot() {
    return {
      ...totals,
      task: $('task').value,
      chimeEnabled: $('chimeEnabled').checked,
      deskNote,
      timer: { mode, duration, remaining, deadline, paused }
    };
  }

  function renderDeskNote() {
    $('deskNoteTask').value = deskNote?.task ?? '';
    $('deskNoteProgress').value = deskNote?.progress ?? '';
    $('deskNoteNext').value = deskNote?.next ?? '';
    const preview = $('deskNotePreview');
    const reminder = deskNote?.next
      ? `下次从这里接：${deskNote.next}`
      : deskNote?.progress
        ? `上次做到：${deskNote.progress}`
        : deskNote?.task
          ? `上次的任务是「${deskNote.task}」。`
          : '';
    preview.textContent = reminder;
    preview.hidden = !reminder;
    $('deskNoteResume').hidden = !deskNote?.task;
  }
  function focusFinished() {
    return mode === 'focus' && remaining === 0 && !deadline;
  }
  function renderHistory() {
    const isToday = totals.day === dateKey();
    const note = `今天已共坐 ${isToday ? totals.minutes : 0} 分钟 · 完成 ${isToday ? totals.sessions : 0} 段`;
    if ($('sessionNote').textContent !== note) $('sessionNote').textContent = note;
    const history = isToday ? totals.history : null;
    if (history === renderedHistory) return;
    renderedHistory = history;
    const list = $('historyList');
    list.replaceChildren();
    list.hidden = !history?.length;
    $('historyEmpty').hidden = !list.hidden;
    if (!history) return;
    history.forEach(entry => {
      const item = document.createElement('li');
      const time = document.createElement('time');
      const task = document.createElement('span');
      const minutes = document.createElement('span');
      time.textContent = historyTime.format(entry.endedAt);
      task.textContent = entry.task || '未填写任务';
      minutes.textContent = `${entry.minutes} 分钟`;
      item.append(time, task, minutes);
      list.append(item);
    });
  }
  function render() {
    onRender();
    const clock = fmt(remaining);
    if ($('clock').textContent !== clock) $('clock').textContent = clock;
    $('phaseLabel').textContent = labels[mode];
    $('progress').style.width = `${(1 - remaining / duration) * 100}%`;
    const activity = mode === 'focus' ? '专注' : '休息';
    const action = deadline
      ? '暂停一下'
      : paused
        ? `继续${activity}`
        : focusFinished()
          ? '开始下一段'
          : `开始${activity}`;
    if ($('start').textContent !== action) $('start').textContent = action;
    $('completionActions').hidden = !focusFinished();
    $('durationFields').disabled = Boolean(deadline || paused);
    renderHistory();
    document.title = `${clock} · 共桌时光`;
    modeButtons.forEach(button => {
      const selected = button.dataset.mode === mode;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function stop(keepAlarm = false) {
    if (!keepAlarm) mobile?.updateTimerAlarm(0, mode);
    clearInterval(ticker);
    ticker = null;
    deadline = 0;
  }
  function complete(notify = true) {
    const endedAt = deadline;
    const completedDay = dateKey(endedAt);
    const wasFocus = mode === 'focus';
    stop(true);
    paused = false;
    if (wasFocus) {
      if (totals.day < completedDay) totals = { day: completedDay, minutes: 0, sessions: 0, history: [] };
      if (totals.day === completedDay) {
        const minutes = duration / 60;
        totals.sessions++;
        totals.minutes += minutes;
        totals.history = [{ endedAt, task: $('task').value.trim(), minutes }, ...totals.history];
      }
      say('done', notify);
    } else {
      mode = 'focus';
      setDuration(durations.focus);
      say('rested', notify);
    }
    save();
    render();
    if (notify) {
      playChime(wasFocus);
      toast(wasFocus ? '这一段专注完成了' : '休息结束，准备好再开始');
      if (desktop) {
        desktop.notifyTimerFinished(wasFocus ? 'focus' : 'break');
      } else if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('共桌时光', { body: wasFocus ? '专注完成，和小音休息一下吧。' : '休息结束，准备好再开始。' });
      }
    }
  }
  function tick(notify = true) {
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (seconds === remaining && seconds > 0) return;
    remaining = seconds;
    if (remaining === 0) complete(notify);
    else render();
  }
  function begin() {
    armChime();
    if (remaining === 0) setDuration(durations[mode]);
    paused = false;
    deadline = Date.now() + remaining * 1000;
    mobile?.updateTimerAlarm(deadline, mode, true);
    ticker = setInterval(tick, 250);
    say(mode);
  }
  function toggleTimer() {
    if (deadline) {
      tick();
      if (!deadline) return;
      stop();
      paused = true;
      say(mode === 'focus' ? 'paused' : 'restPaused');
    } else {
      begin();
    }
    save();
    render();
  }
  function setDuration(seconds) {
    duration = remaining = seconds;
    durationInput.value = seconds / 60;
  }
  function selectMode(nextMode, startNow = false, seconds = durations[nextMode]) {
    stop();
    mode = nextMode;
    paused = false;
    setDuration(seconds);
    if (startNow) begin();
    else say(mode);
    save();
    render();
  }
  modeButtons.forEach(button =>
    button.addEventListener('click', () => {
      if (mode !== button.dataset.mode || (!deadline && !paused && duration !== durations[mode])) {
        selectMode(button.dataset.mode);
      }
    })
  );
  $('durationForm').addEventListener('submit', event => {
    event.preventDefault();
    const minutes = durationInput.valueAsNumber;
    if (deadline || paused || !durationInput.checkValidity() || !Number.isInteger(minutes)) return;
    selectMode(mode, false, minutes * 60);
  });
  $('start').addEventListener('click', toggleTimer);
  $('reset').addEventListener('click', () => selectMode(mode, false, duration));
  $('startShortBreak').addEventListener('click', () => {
    selectMode('short', true);
    $('start').focus();
  });
  $('sessionNote').addEventListener('click', renderHistory);
  const deskNotePanel = $('deskNotePanel');
  $('openFinishNote').addEventListener('click', () => {
    deskNotePanel.open = true;
    $('deskNoteNext').focus();
  });
  deskNotePanel.addEventListener('toggle', () => {
    if (deskNotePanel.open && !deskNote && !$('deskNoteTask').value) {
      $('deskNoteTask').value = $('task').value;
    }
  });
  $('deskNoteForm').addEventListener('submit', event => {
    event.preventDefault();
    const task = $('deskNoteTask').value.trim();
    const progress = $('deskNoteProgress').value.trim();
    const next = $('deskNoteNext').value.trim();
    deskNote = task || progress || next ? { task, progress, next } : null;
    const stored = save();
    renderDeskNote();
    if (stored) {
      deskNotePanel.open = false;
      deskNotePanel.querySelector('summary').focus();
      toast(deskNote ? '桌边笔记已保存' : '桌边笔记已清空');
    } else {
      toast('浏览器未能保存，笔记暂留在此页面');
    }
  });
  $('deskNoteResume').addEventListener('click', () => {
    if (!deskNote?.task) return;
    $('task').value = deskNote.task;
    $('task').focus();
    save();
  });
  renderDeskNote();
  $('task').addEventListener('input', save);
  $('chimeEnabled').addEventListener('change', () => {
    armChime();
    save();
  });

  if (mobile) {
    $('mobileEnableNotifications').addEventListener('click', async () => {
      await mobile.enableNotifications();
      if (deadline > Date.now()) mobile.updateTimerAlarm(deadline, mode);
    });
    mobile.onResume(() => {
      if (!deadline) return;
      tick(false);
      if (deadline) mobile.updateTimerAlarm(deadline, mode);
    });
  }

  function restore() {
    if (deadline) {
      tick(false);
      if (deadline) {
        say(mode, false);
        ticker = setInterval(tick, 250);
        window.addEventListener('click', armChime, { once: true });
        mobile?.updateTimerAlarm(deadline, mode);
      }
    } else if (focusFinished()) {
      say('done', false);
    } else if (paused) {
      say(mode === 'focus' ? 'paused' : 'restPaused', false);
    }
    render();
  }

  return { status, snapshot, restore };
}
