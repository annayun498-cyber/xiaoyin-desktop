// The timer supplies a read-only phase. A temporary reaction takes priority over the idle pose.
function createDeskPet({ showDeskPet, timer, save, reply }) {
  const $ = id => document.getElementById(id);
  const deskPet = $('deskPet');
  deskPet.hidden = !showDeskPet.checked;
  const petCanvas = $('deskPetArt');
  const petContext = petCanvas.getContext('2d');
  const petAtlas = new Image();
  // Positions and sizes of the poses in the supplied PNG sheet.
  const petPoses = {
    reading: [520, 34, 234, 268],
    working: [1269, 42, 254, 257],
    paused: [770, 647, 232, 275],
    tea: [506, 334, 245, 275],
    sleeping: [995, 65, 259, 228],
    happy: [1003, 331, 261, 278],
    curious: [1276, 335, 259, 274]
  };
  let petReaction = '';
  let petReactionTimeout;
  let renderedPetPose = '';
  function renderDeskPet() {
    if (!petContext || !petAtlas.naturalWidth) return;
    let pose = petReaction;
    const { mode, phase } = timer.status();
    if (!pose) {
      if (mode === 'short') pose = 'tea';
      else if (mode === 'long') pose = phase === 'break' ? 'sleeping' : 'tea';
      else if (phase === 'focus') pose = 'working';
      else if (phase === 'pause') pose = 'paused';
      else if (phase === 'done') pose = 'happy';
      else pose = 'reading';
    }
    if (pose === renderedPetPose) return;

    const [left, top, width, height] = petPoses[pose];
    const size = petCanvas.width;
    const scale = (size - 12) / Math.max(width, height);
    const drawWidth = width * scale;
    const drawHeight = height * scale;
    petContext.clearRect(0, 0, size, size);
    petContext.drawImage(
      petAtlas,
      left,
      top,
      width,
      height,
      (size - drawWidth) / 2,
      size - drawHeight - 6,
      drawWidth,
      drawHeight
    );
    renderedPetPose = pose;
  }
  function showDeskPetReaction(pose, duration) {
    petReaction = pose;
    renderDeskPet();
    clearTimeout(petReactionTimeout);
    petReactionTimeout = setTimeout(() => {
      petReaction = '';
      renderDeskPet();
    }, duration);
  }
  petAtlas.addEventListener('load', renderDeskPet);
  petAtlas.src = 'assets/pet/xiaoyin-sprites.png';

  let petDrag = null;
  let petWasDragged = false;
  function placeDeskPet(left, top) {
    const margin = 8;
    const page = document.documentElement;
    const maxLeft = page.clientWidth - deskPet.offsetWidth - margin;
    const maxTop = page.clientHeight - deskPet.offsetHeight - margin;
    deskPet.style.left = `${Math.max(margin, Math.min(left, maxLeft))}px`;
    deskPet.style.top = `${Math.max(margin, Math.min(top, maxTop))}px`;
    deskPet.style.right = 'auto';
  }
  function keepDeskPetVisible() {
    if (deskPet.hidden || !deskPet.style.left) return;
    const { left, top } = deskPet.getBoundingClientRect();
    placeDeskPet(left, top);
  }
  deskPet.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    const { left, top } = deskPet.getBoundingClientRect();
    petDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, left, top };
    petWasDragged = false;
    deskPet.setPointerCapture(event.pointerId);
  });
  deskPet.addEventListener('pointermove', event => {
    if (petDrag?.id !== event.pointerId) return;
    const dx = event.clientX - petDrag.x;
    const dy = event.clientY - petDrag.y;
    if (!petWasDragged && Math.hypot(dx, dy) < 5) return;
    petWasDragged = true;
    placeDeskPet(petDrag.left + dx, petDrag.top + dy);
  });
  deskPet.addEventListener('lostpointercapture', event => {
    if (petDrag?.id === event.pointerId) petDrag = null;
  });
  deskPet.addEventListener('click', event => {
    if (event.detail !== 0 && petWasDragged) return;
    showDeskPetReaction(timer.status().phase === 'focus' ? 'curious' : 'happy', 1600);
    reply();
  });
  window.addEventListener('resize', keepDeskPetVisible);
  showDeskPet.addEventListener('change', () => {
    deskPet.hidden = !showDeskPet.checked;
    keepDeskPetVisible();
    save();
  });

  return { render: renderDeskPet, react: showDeskPetReaction };
}
