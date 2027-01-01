// Each file packs a whole row, left to right. One decoder keeps every edit
// on the source frame, even when looping, scrubbing or enlarging a panel.
(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.show(entry.isIntersecting);
  }, {rootMargin: '-48px 0px 0px'});

  for (const row of document.querySelectorAll('#agents figure')) {
    const video = row.querySelector('video');
    const request = row.querySelector('figcaption').textContent;
    const strip = document.createElement('div');
    strip.className = 'agent-strip';
    const source = document.createElement('span');
    source.textContent = 'Original';
    strip.append(source, row.parentElement.querySelector('template').content.cloneNode(true));
    const panels = [...strip.children];
    const edits = panels.slice(1);
    strip.style.setProperty('--poster', `url("${video.poster}")`);
    strip.style.setProperty('--panels', `${100 * panels.length}%`);
    row.append(strip, document.querySelector('#agent-controls').content.cloneNode(true));
    video.controls = false;
    video.className = 'sr';
    video.setAttribute('aria-hidden', 'true');
    const play = row.querySelector('.pp');
    const time = row.querySelector('.scrub');
    const reset = row.querySelector('.chip');
    const browse = row.querySelector('.browse');
    time.setAttribute('aria-label', `Seek: ${request}`);

    const generated = !!row.closest('#generated-edits');
    const contexts = panels.map((panel, i) => {
      const canvas = document.createElement('canvas');
      canvas.width = generated ? 600 : 624;
      canvas.height = generated ? 340 : 360;
      canvas.style.setProperty('--offset', `${100 * i / (panels.length - 1)}%`);
      panel.append(canvas);
      return canvas.getContext('2d');
    });

    function draw() {
      if (video.readyState < 2) return;
      const w = video.videoWidth / panels.length, h = video.videoHeight;
      contexts.forEach((ctx, i) => {
        if (!panels[i].hidden) ctx.drawImage(video, i*w, 0, w, h, 0, 0, ctx.canvas.width, ctx.canvas.height);
      });
      time.value = video.currentTime / video.duration * 100;
      time.style.setProperty('--p', time.value + '%');
    }

    // On phones the original stays pinned while the edits scroll past it.
    const [prev, count, next] = browse.children;
    function position() {
      return Math.round(strip.scrollLeft / (edits[1].offsetLeft - edits[0].offsetLeft));
    }
    function page() {
      if (!browse.hidden) count.textContent = `${position() + 1}/${edits.length}`;
    }
    function move(direction) {
      const i = (position() + direction + edits.length) % edits.length;
      strip.scrollLeft = edits[i].offsetLeft - edits[0].offsetLeft;
    }
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
    strip.addEventListener('scroll', page);
    new ResizeObserver(page).observe(strip);

    let selected;
    function focusOn(panel) {
      const previous = selected;
      selected = panel === selected ? null : panel;
      strip.classList.toggle('enlarged', !!selected);
      browse.hidden = !!selected;
      reset.hidden = !selected;
      for (const button of edits) {
        button.hidden = !!selected && button !== selected;
        button.setAttribute('aria-pressed', button === selected);
      }
      if (!selected && previous) {
        previous.focus({preventScroll:true});
        strip.scrollLeft = previous.offsetLeft - edits[0].offsetLeft;
        page();
      }
      draw();
    }
    for (const button of edits) {
      button.setAttribute('aria-pressed', 'false');
      button.onclick = () => focusOn(button);
    }
    reset.onclick = () => focusOn(null);
    row.addEventListener('keydown', e => {
      if (e.key === 'Escape' && selected) focusOn(null);
    });

    let visible = false, paused = motion.matches;
    function update() {
      row.classList.toggle('paused', paused);
      play.setAttribute('aria-label', `${paused ? 'Play' : 'Pause'}: ${request}`);
      if (!visible || document.hidden || paused) {
        video.pause();
      } else {
        video.play().catch(error => {
          if (error.name === 'NotAllowedError') { paused = true; update(); }
        });
      }
    }
    if (video.requestVideoFrameCallback) {
      const tick = () => {
        draw();
        video.requestVideoFrameCallback(tick);
      };
      video.requestVideoFrameCallback(tick);
    } else {
      let frame;
      const tick = () => {
        draw();
        if (!video.paused) frame = requestAnimationFrame(tick);
      };
      video.addEventListener('playing', () => { cancelAnimationFrame(frame); tick(); });
    }
    video.addEventListener('loadeddata', draw);
    video.addEventListener('seeked', draw);
    play.onclick = () => { paused = !paused; update(); };
    time.oninput = () => {
      if (Number.isFinite(video.duration)) video.currentTime = time.value / 100 * (video.duration - 1/48);
    };
    motion.addEventListener('change', () => { paused = motion.matches; update(); });
    document.addEventListener('visibilitychange', update);
    row.show = on => {
      visible = on;
      if (on) video.preload = 'auto';
      update();
    };
    observer.observe(row);
  }
})();
