// Share the same navigation and wraparound for manual and automatic advances.
function setupShotGallery(card, changeShot) {
  const gallery = card.closest('.gallery');
  const media = card.querySelector('.cmp-media');
  const takes = [...gallery.querySelectorAll('.takes a')];
  const controls = gallery.querySelector('.film-tools');
  const [previous, next] = controls.querySelectorAll('button');
  controls.hidden = false;
  let at = 0;

  if (document.fullscreenEnabled && card.requestFullscreen) {
    const expand = document.createElement('button');
    expand.type = 'button';
    expand.className = 'expand pp';
    expand.setAttribute('aria-label', 'Full screen');
    expand.innerHTML = '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/></svg>';
    card.querySelector('.bar').append(expand);
    expand.addEventListener('click', () => {
      if (document.fullscreenElement === card) document.exitFullscreen();
      else card.requestFullscreen().catch(() => {});
    });
    document.addEventListener('fullscreenchange', () => {
      expand.setAttribute('aria-label', document.fullscreenElement === card ? 'Exit full screen' : 'Full screen');
    });
  }

  const number = n => String(n).padStart(2, '0');
  const counter = controls.querySelector('span');
  const count = () => { counter.textContent = `${number(at+1)} / ${number(takes.length)}`; };
  count();
  function select(index) {
    takes[at].removeAttribute('aria-current');
    at = (index + takes.length) % takes.length;
    const take = takes[at];
    take.setAttribute('aria-current', 'true');
    count();
    card.querySelector('h3').textContent = take.title;
    changeShot(take);
  }
  takes.forEach((take, i) => take.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    select(i);
  }));
  const advance = () => select(at + 1);
  previous.addEventListener('click', () => select(at - 1));
  next.addEventListener('click', advance);
  gallery.addEventListener('keydown', e => {
    if (e.target.matches('input') || e.altKey || e.ctrlKey || e.metaKey) return;
    const index = {ArrowLeft:at-1, ArrowRight:at+1, Home:0, End:takes.length-1}[e.key];
    if (index == null) return;
    e.preventDefault();
    select(index);
    if (takes.includes(e.target)) takes[at].focus({preventScroll:true});
  });
  let touch;
  // In Before / after, a swipe moves the divider instead of changing the shot.
  media.addEventListener('touchstart', e => {
    touch = card.dataset.mode !== 'slide' && e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  media.addEventListener('touchmove', e => {
    if (!touch || !e.cancelable) return;
    const p = e.touches[0];
    if (Math.abs(p.clientX - touch.clientX) > Math.abs(p.clientY - touch.clientY)) e.preventDefault();
  }, {passive:false});
  media.addEventListener('touchend', e => {
    if (!touch) return;
    const end = e.changedTouches[0], dx = end.clientX - touch.clientX;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(end.clientY - touch.clientY)) select(at - Math.sign(dx));
  }, {passive:true});
  return advance;
}

// [frame, left, top, right, bottom] on the clip's own clock, at a height of
// 540. The Yongzheng regions extend to the bottom edge of the picture.
const continuityTracks = {
  shadow: [
    [[39,520,418,712], [45,380,376,712], [51,192,364,564], [57,12,390,399],
     [63,8,424,286], [69,8,448,202], [73,8,478,115]]
  ],
  costume: [
    // The wrong robe changes color; the modern shirt is still visible at left.
    [[12,46,311,610], [20,145,347,696], [29,264,366,712], [44,360,367,712],
     [54,403,303,712], [65,445,311,712], [76,503,304,712]],
    [[47,8,466,157], [53,8,415,174], [60,8,362,166], [72,8,365,165],
     [80,8,348,128], [87,8,395,83]]
  ],
  cylinder: [
    [[61,230,88,343,216], [63,244,90,364,243], [65,244,96,364,274],
     [68,222,98,342,278], [70,208,100,328,284], [72,196,110,316,292],
     [76,174,130,294,314]]
  ]
};

function positionBox(box, points, frame) {
  const end = points.findIndex(p => p[0] >= frame);
  if (end < 0 || frame < points[0][0]) {
    box.setAttribute('visibility', 'hidden');
    return;
  }
  const a = points[Math.max(0, end - 1)], b = points[end];
  const t = end ? (frame - a[0]) / (b[0] - a[0]) : 0;
  const lerp = i => a[i] + (b[i] - a[i]) * t;
  const left = lerp(1), top = lerp(2), right = lerp(3);
  box.removeAttribute('visibility');
  box.setAttribute('transform', `translate(${left} ${top})`);
  const rect = box.querySelector('rect');
  rect.setAttribute('width', right - left);
  rect.setAttribute('height', (a.length > 4 ? lerp(4) : 532) - top);
  const limit = box.ownerSVGElement.viewBox.baseVal.width - 22;
  box.querySelector('g').setAttribute('transform', `translate(${Math.min(right, limit) - left} 0)`);
}

// One file keeps all columns on the same clock. The second row is a difference
// map for the first gallery and a clean, matched close-up for continuity fixes.
document.querySelectorAll('#comparison .gallery').forEach(gallery => {
  gallery.prepend(document.getElementById('comparison-player').content.cloneNode(true));
  const card = gallery.querySelector('.ex');
  const media = card.querySelector('.tri');
  const video = card.querySelector('video');
  const first = gallery.querySelector('.takes [aria-current]');
  const note = gallery.querySelector('[data-replay]');
  const freeze = gallery.querySelector('[data-freeze]');
  const markers = gallery.querySelector('.mk');
  let fps = 24, tracks;
  if (markers) {
    media.querySelector('figure').remove();
    media.querySelector('.reva .cap').textContent = 'FreeDirector';
    media.querySelector('.comparison-frame').append(markers);
    card.querySelector('[data-view="changes"]').textContent = 'Close-up';
    card.append(note);
  }
  const panes = [...card.querySelectorAll('canvas')].map(c => c.getContext('2d'));
  card.querySelector('h3').textContent = first.title;
  const press = card.querySelector('.bar .pp');
  const scrub = card.querySelector('.scrub');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let visible = false, playing = !reduced.matches, scrubbing = false;

  function mark(frame) {
    scrub.value = frame;
    scrub.style.setProperty('--p', 100 * scrub.value / scrub.max + '%');
  }
  function paint(index = Math.floor(video.currentTime * fps)) {
    if (video.readyState < 2) return;
    media.classList.remove('loading');
    const w = video.videoWidth / panes.length, h = video.videoHeight / 2;
    const y = card.dataset.mode === 'changes' ? h : 0;
    panes.forEach((ctx, i) => {
      ctx.drawImage(video, i*w, y, w, h, 0, 0, ctx.canvas.width, ctx.canvas.height);
    });
    if (markers && !y) tracks.forEach((points, i) => positionBox(markers.children[i], points, index));
    if (!scrubbing) mark(index);
  }
  if (video.requestVideoFrameCallback) {
    function frame(_, metadata) {
      paint(Math.round(metadata.mediaTime * fps));
      video.requestVideoFrameCallback(frame);
    }
    video.requestVideoFrameCallback(frame);
  } else {
    video.addEventListener('timeupdate', () => paint());
  }
  video.addEventListener('loadedmetadata', () => {
    if (markers) {
      const w = video.videoWidth / 2, h = video.videoHeight / 2;
      panes.forEach(({canvas}) => { canvas.width = w; canvas.height = h; });
      markers.setAttribute('viewBox', `0 0 ${540 * w / h} 540`);
    }
    scrub.max = Math.round(video.duration * fps) - 1;
    scrub.disabled = false;
    if (freeze) freeze.disabled = false;
  });
  video.addEventListener('loadeddata', () => paint());
  video.addEventListener('seeked', () => paint());

  function sync() {
    card.classList.toggle('paused', !playing);
    press.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' comparison');
    if (!visible || document.hidden || !playing || scrubbing) return video.pause();
    video.play().catch(e => {
      if (e.name === 'NotAllowedError') { playing = false; sync(); }
    });
  }
  press.addEventListener('click', () => { playing = !playing; sync(); });
  scrub.addEventListener('input', () => {
    scrubbing = true;
    sync();
    mark(scrub.value);
    // Seek inside the frame, not on a boundary that can round down.
    video.currentTime = (scrub.valueAsNumber + .5) / fps;
  });
  for (const type of ['change', 'pointercancel', 'blur']) {
    scrub.addEventListener(type, () => { if (scrubbing) { scrubbing = false; sync(); } });
  }
  const views = card.querySelectorAll('[data-view]');
  function setView(mode) {
    card.dataset.mode = mode;
    views.forEach(b => b.setAttribute('aria-pressed', b.dataset.view === mode));
  }
  views.forEach(button => button.addEventListener('click', () => {
    setView(button.dataset.view);
    paint();
  }));
  freeze?.addEventListener('click', () => {
    playing = false;
    sync();
    setView('edits');
    const frame = Number(gallery.querySelector('.takes [aria-current]').dataset.frame);
    mark(frame);
    video.currentTime = (frame + .5) / fps;
  });

  function describe(take) {
    if (markers) {
      fps = Number(take.dataset.fps || 25);
      tracks = continuityTracks[take.dataset.track];
      const box = markers.firstElementChild;
      markers.replaceChildren(...tracks.map(() => box.cloneNode(true)));
      note.querySelector('[data-repair]').textContent = take.dataset.method;
      note.querySelector('[data-observation]').textContent = take.dataset.note;
      const detail = note.querySelector('img');
      detail.alt = take.dataset.alt;
      detail.src = take.dataset.detail;
      freeze.disabled = true;
      freeze.querySelector('span').textContent = `Pause at ${(take.dataset.frame / fps).toFixed(2)} s`;
    }
    const masked = Boolean(take.dataset.freeDirector && take.dataset.seedance);
    const model = card.querySelector('[data-model-label]');
    model.title = take.dataset.model;
    model.textContent = markers ? model.title : 'Seedance';
    media.querySelector('.comparison-frame canvas').setAttribute('aria-label', `${model.title} result`);
    card.querySelectorAll('[data-mask]').forEach(el => { el.hidden = !masked; });
    card.querySelector('[data-full-frame]').hidden = masked || !!markers;
    card.querySelectorAll('[data-score]').forEach(label => {
      label.hidden = !masked;
      label.textContent = masked ? take.dataset[label.dataset.score] + ' dB' : '';
    });
  }
  describe(first);
  function select(take) {
    setView('edits');
    describe(take);
    scrub.disabled = true;
    mark(0);
    media.classList.add('loading');
    video.preload = 'auto';
    video.src = take.href;
    sync();
  }
  const advance = setupShotGallery(card, select);
  // Replay the second row of the same file before loading the next clip.
  video.addEventListener('ended', () => {
    if (!video.ended) return;
    if (card.dataset.mode === 'changes') return advance();
    setView('changes');
    video.currentTime = 0;
    mark(0);
    sync();
  });
  new IntersectionObserver(entries => {
    visible = entries.at(-1).intersectionRatio >= .25;
    if (visible && !video.src) select(first);
    else sync();
  }, {rootMargin:'-48px 0px 0px', threshold:.25}).observe(media);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => { if (reduced.matches) { playing = false; sync(); } });
});
