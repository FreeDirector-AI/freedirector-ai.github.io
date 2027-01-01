(() => {
  const outline = document.getElementById('contents');
  const toggle = document.getElementById('contents-toggle');
  const links = [...outline.querySelectorAll('a')];
  const sections = links.map(a => document.querySelector(a.hash));
  const narrow = matchMedia('(max-width:1039px)');
  let current, pending = false;
  function markSection() {
    pending = false;
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const index = sections.findLastIndex(s => s.getBoundingClientRect().top <= Math.max(72, Math.min(116, innerHeight * .22)));
    const active = atEnd ? links.at(-1) : links[Math.max(index, 0)];
    if (current === active) return;
    current?.removeAttribute('aria-current');
    current = active;
    active.setAttribute('aria-current', 'location');
    if (!narrow.matches && !outline.matches(':hover,:focus-within')) revealLink();
  }
  function revealLink() {
    const top = current.offsetTop, end = top + current.offsetHeight;
    if (top < outline.scrollTop) outline.scrollTop = top;
    else if (end > outline.scrollTop + outline.clientHeight) outline.scrollTop = end - outline.clientHeight;
  }
  function menu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    outline.classList.toggle('open', open);
    if (open) {
      revealLink();
      current.focus({preventScroll:true});
    }
  }
  toggle.hidden = false;
  toggle.addEventListener('click', () => menu(!outline.classList.contains('open')));
  document.addEventListener('click', e => {
    if (outline.classList.contains('open') && !toggle.contains(e.target)) menu(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && outline.classList.contains('open')) {
      menu(false);
      toggle.focus();
    }
  });
  document.addEventListener('focusin', e => {
    if (outline.classList.contains('open') && !outline.contains(e.target) && !toggle.contains(e.target)) menu(false);
  });
  narrow.addEventListener('change', () => menu(false));
  for (const type of ['scroll', 'resize', 'load']) addEventListener(type, () => {
    if (!pending) requestAnimationFrame(markSection);
    pending = true;
  }, {passive:true});
  markSection();
})();

(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const icons = {
    previous:'M4 4h3v16H4zm4 8L20 4v16Z', next:'M17 4h3v16h-3zM4 4l12 8-12 8Z',
    pause:'M5 4h5v16H5zm9 0h5v16h-5z', play:'M6 3l15 9-15 9Z',
    replay:'M12 5a8 8 0 1 1-8 8h2.5A5.5 5.5 0 1 0 12 7.5V11L5 6l7-5Z'
  };
  function button(icon, label) {
    return `<button type="button" class="${icon}" aria-label="${label}" title="${label}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[icon]}"/></svg></button>`;
  }
  // Both views come from one decoded frame. Dragging clips the edited pane in
  // CSS, so even a paused comparison never has to seek or redraw on drag.
  function comparison(name) {
    const card = document.createElement('div');
    card.className = 'cmp';
    card.dataset.mode = 'slide';
    card.hidden = true;
    card.innerHTML = `<div class="cmp-media">
      <video muted loop playsinline preload="auto" aria-hidden="true"></video>
      <div class="pane pa"><canvas aria-hidden="true"></canvas><span class="tag">Original</span></div>
      <div class="pane pb"><canvas aria-hidden="true"></canvas><span class="tag">Edited</span></div>
    </div>`;
    const divider = setupDivider(card, name);
    const video = card.querySelector('video');
    const panes = [...card.querySelectorAll('canvas')].map(c => c.getContext('2d'));
    video.addEventListener('loadedmetadata', () => {
      for (const ctx of panes) {
        ctx.canvas.width = video.videoWidth / 2;
        ctx.canvas.height = video.videoHeight;
      }
    });
    function paint() {
      if (card.hidden || video.readyState < 2) return;
      panes.forEach((ctx, i) => {
        const {width:w, height:h} = ctx.canvas;
        ctx.drawImage(video, i*w, 0, w, h, 0, 0, w, h);
      });
    }
    video.addEventListener('loadeddata', paint);
    video.addEventListener('seeked', paint);
    return {card, divider, video, paint};
  }
  function player(figure) {
    const steps = [...figure.querySelectorAll('li')];
    const stage = document.createElement('div');
    stage.className = 'stage';
    stage.innerHTML = `<canvas role="img" hidden></canvas><div class="readout">Loading the saved frames…</div>
      <div class="transport">
        ${button('previous','Previous step')}${button('play','Play walkthrough')}${button('next','Next step')}
        <input type="range" min="0" max="1000" value="0" aria-label="Seek within this step">
        ${button('replay','Replay this step')}
      </div>`;
    const canvas = stage.querySelector('canvas');
    const readout = stage.querySelector('.readout');
    const play = stage.querySelector('.play');
    const slider = stage.querySelector('input');
    const poster = figure.querySelector('.still');
    const operator = figure.querySelector('figcaption b').textContent.replace(/( \(.*\))?\.$/, '');
    const {card, divider, video, paint} = comparison(operator);
    canvas.after(card);
    const bar = document.createElement('div');
    bar.className = 'flow-tabs';
    bar.setAttribute('role','tablist');
    bar.setAttribute('aria-label',operator);
    bar.style.setProperty('--n',steps.length);
    const tabs = steps.map((step, i) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.textContent = step.dataset.tab;
      tab.id = `${figure.id}-tab-${i}`;
      step.id = `${figure.id}-panel-${i}`;
      step.setAttribute('role','tabpanel');
      step.setAttribute('aria-labelledby',tab.id);
      step.tabIndex = 0;
      const number = document.createElement('div');
      number.className = 'step-no';
      number.textContent = `${operator} · Step ${String(i+1).padStart(2,'0')} / ${String(steps.length).padStart(2,'0')}`;
      step.prepend(number);
      tab.setAttribute('role','tab');
      tab.setAttribute('aria-controls',step.id);
      tab.addEventListener('click', () => pick(i));
      bar.append(tab);
      return tab;
    });
    figure.querySelector('ol').setAttribute('role','presentation');
    poster.replaceWith(bar, stage);
    stage.prepend(poster);
    figure.classList.add('ready');

    let at = 0, time = 0, previous, request, frameRequest, scenes, visible = false;
    let playing = !reduce.matches, single = false;
    const duration = 7500;
    function mark(value) {
      time = value;
      slider.value = Math.round(time * 1000);
    }
    function draw(value) {
      mark(value);
      if (!card.hidden) {
        // Seeking exactly to the end of a looping video can show its first frame.
        if (video.duration) video.currentTime = Math.min(time * video.duration, video.duration - .001);
        return;
      }
      if (!scenes) return;
      const text = scenes[steps[at].dataset.view](time);
      if (readout.textContent !== text) {
        readout.textContent = text;
        canvas.setAttribute('aria-label',text);
      }
    }
    function select(i, value = 0) {
      at = (i + steps.length) % steps.length;
      tabs.forEach((tab, k) => {
        tab.tabIndex = k === at ? 0 : -1;
        tab.setAttribute('aria-selected',String(k === at));
        steps[k].classList.toggle('active',k === at);
      });
      const {view} = steps[at].dataset;
      const result = view === 'video';
      slider.setAttribute('aria-label',`Seek within ${tabs[at].textContent}`);
      canvas.classList.toggle('wipe', view === 'compare');
      if (result && card.hidden) {
        divider.value = 50;
        divider.dispatchEvent(new Event('input'));
      }
      card.hidden = !result;
      poster.hidden = !!scenes || result;
      canvas.hidden = !scenes || result;
      if (result) {
        readout.textContent = 'Drag left for the edit · right for the original';
        value = 0;
      } else if (!scenes) readout.textContent = 'Loading the saved frames…';
      draw(value);
    }
    video.addEventListener('loadedmetadata', () => {
      if (!card.hidden && time) draw(time);
    });
    function videoFrame() {
      if (card.hidden || video.paused) return;
      paint();
      if (video.duration) mark(video.currentTime / video.duration);
      if (video.requestVideoFrameCallback) frameRequest = video.requestVideoFrameCallback(videoFrame);
      else request = requestAnimationFrame(videoFrame);
    }
    function tick(now) {
      if (previous == null) previous = now;
      const delta = now - previous;
      if (delta >= 1000/30) {
        draw(Math.min(1, time + delta/duration));
        previous = now;
        if (time === 1) {
          if (single) {
            playing = false;
            sync();
            return;
          }
          select(at + 1);
          sync();
          return;
        }
      }
      request = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(request);
      if (frameRequest != null) video.cancelVideoFrameCallback(frameRequest);
      previous = null;
      const show = !card.hidden;
      const action = playing ? 'Pause' : show ? 'Play result' : 'Play walkthrough';
      play.title = action;
      play.setAttribute('aria-label',action);
      play.querySelector('path').setAttribute('d',playing ? icons.pause : icons.play);
      const on = visible && !document.hidden;
      if (show && on && !video.src) {
        video.muted = true;
        video.src = steps[at].dataset.src;
      }
      if (!show || !playing || !on) video.pause();
      if (!playing || !on) return;
      if (show) {
        video.play().catch(error => {
          if (!card.hidden && error.name !== 'AbortError') {
            playing = false;
            sync();
          }
        });
        videoFrame();
      } else if (scenes) request = requestAnimationFrame(tick);
    }
    video.addEventListener('error', () => {
      if (card.hidden) return;
      playing = false;
      readout.textContent = 'Video unavailable. Select Check to see the saved frame.';
      sync();
    });
    // A selected drawing plays once. The result loops until paused or left.
    function pick(i, replay = false) {
      single = true;
      playing = replay || !reduce.matches;
      select(i, playing ? 0 : 1);
      sync();
    }
    play.addEventListener('click', () => {
      single = false;
      playing = !playing;
      if (playing && time === 1) select(card.hidden ? at + 1 : at);
      sync();
    });
    stage.querySelector('.previous').addEventListener('click', () => pick(at - 1));
    stage.querySelector('.next').addEventListener('click', () => pick(at + 1));
    stage.querySelector('.replay').addEventListener('click', () => pick(at, true));
    for (const link of figure.querySelectorAll('[data-step]')) {
      const index = steps.findIndex(step => step.dataset.view === link.dataset.step);
      link.addEventListener('click', () => pick(index));
    }
    function seek(value) {
      playing = false;
      sync();
      draw(value);
    }
    slider.addEventListener('input', () => seek(slider.valueAsNumber / 1000));
    function wipe(e) {
      const bounds = canvas.getBoundingClientRect();
      seek(Math.max(0, Math.min(1, (bounds.right - e.clientX) / bounds.width)));
    }
    canvas.addEventListener('pointerdown', e => {
      if (!canvas.classList.contains('wipe') || e.button !== 0 || !e.isPrimary) return;
      canvas.setPointerCapture(e.pointerId);
      wipe(e);
    });
    canvas.addEventListener('pointermove', e => {
      if (e.isPrimary && canvas.classList.contains('wipe') && canvas.hasPointerCapture(e.pointerId)) wipe(e);
    });
    bar.addEventListener('keydown', e => {
      const i = {ArrowLeft:at-1, ArrowRight:at+1, Home:0, End:tabs.length-1}[e.key];
      if (i == null) return;
      e.preventDefault();
      pick(i);
      tabs[at].focus({preventScroll:true});
    });
    const start = new URLSearchParams(location.search).get('step');
    select(Math.max(0, steps.findIndex(step => step.dataset.view === start)), reduce.matches ? 1 : 0);
    reduce.addEventListener('change', () => { if (reduce.matches) { playing = false; sync(); } });
    document.addEventListener('visibilitychange',sync);
    new IntersectionObserver(entries => {
      visible = entries.at(-1).intersectionRatio >= .45;
      sync();
    }, {threshold:.45}).observe(stage);
    // Reserve each player's final geometry even on a deep link to a later section.
    const near = new IntersectionObserver(async entries => {
      if (!entries.at(-1).isIntersecting) return;
      near.disconnect();
      try {
        scenes = await walkthroughScenes(canvas, figure.id);
        poster.hidden = true;
        canvas.hidden = !card.hidden;
        if (card.hidden) draw(time);
        sync();
      } catch (error) {
        console.error('Walkthrough unavailable:', error);
        if (card.hidden) readout.textContent = 'Animation unavailable. Select a step to read the tool notes.';
      }
    }, {rootMargin:'900px 0px'});
    near.observe(stage);
    sync();
  }
  document.querySelectorAll('figure.flow').forEach(player);
})();
