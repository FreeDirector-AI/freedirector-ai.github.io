// Cumulative seconds, not evenly spaced animation cues. The last local revision
// includes checking and exporting the selected video. Tokens = input + output.
// The API clock sums prompt work and send-to-download times, excluding breaks.
const editRuns = {
  shadow: {
    fps:25, frame:51, source:'Yongzheng Dynasty · Ep. 10',
    local:[149.012, 246.719, 330.210, 475.398, 676.313],
    api:[202.360, 414.574, 705.974, 961.025, 1337.233],
    rate:1.781451, tokens:[2688702 + 28047, 83574 + 2890],
    track:[[44,396,370,324,170], [48,264,370,394,170], [51,172,370,392,170],
           [54,84,370,396,170], [57,12,388,384,152], [60,0,404,328,136]]
  },
  costume: {
    fps:25, frame:72, source:'Yongzheng Dynasty · Ep. 20',
    // Five repairs and a color draft. Compositing a repair is not a new try.
    local:[130.089, 169.647, 222.821, 254.660, 300.383, 384.719],
    api:[655.558, 828.372, 1030.117, 1221.411, 1430.294, 1634.674],
    rate:1.527862, tokens:[1373819 + 8160, 104443 + 4607],
    track:[[58,0,370,158,170], [64,0,384,142,156], [68,0,360,154,180],
           [72,0,368,160,172], [78,0,366,116,174], [83,0,366,102,174], [87,0,390,76,150]]
  },
  cylinder: {
    fps:24, frame:72, source:'Gladiator',
    local:[146.113, 217.677, 313.477, 430.814, 580.066, 673.909, 806.041],
    // The series stopped after five deliveries. The two empty slots cost nothing.
    api:[280.628, 563.104, 816.556, 1125.394, 1331.902],
    rate:1.518300, tokens:[3590180 + 26580, 77358 + 3432],
    track:[[62,262,102,92,164], [65,266,100,92,164], [68,248,100,92,164],
           [70,230,116,92,164], [72,216,126,92,164], [76,202,138,92,164]]
  },
  faucet: {
    fps:24, frame:50, source:'Brass spout', finding:'Base tinted',
    // Initial composite, two surface repairs, then the final masked composite.
    local:[84.203, 157.070, 206.649, 228.711],
    api:[285.631, 615.333, 867.812, 1131.779],
    rate:1.4679, tokens:[2144344 + 1155, 60554 + 1411],
    track:[[0,154,366,570,110], [50,176,366,570,110], [112,210,366,570,110]]
  }
};

function setupCostReplay(panel) {
  const race = panel.querySelector('.cost-race');
  const totals = panel.querySelector('[data-totals]');
  const lanes = ['FreeDirector', 'Seedance 2.6'].map(name => {
    const lane = panel.querySelector('[data-lane]').content.firstElementChild.cloneNode(true);
    lane.querySelector('b').textContent = name;
    race.append(lane);
    return {
      root:lane, clock:lane.querySelector('.clock'), rounds:lane.querySelector('.rounds'),
      outcome:lane.querySelector('.outcome'), spend:lane.querySelector('.spend'),
      tokens:lane.querySelector('.tokens')
    };
  });
  let duration;
  function load(run) {
    duration = Math.max(run.local.at(-1), run.api.at(-1));
    lanes.forEach((lane, i) => {
      lane.ends = i ? run.api : run.local;
      const amount = i ? run.rate * run.api.length : .001192 * run.local.at(-1);
      const tries = run.api.length === run.local.length
        ? run.api.length : `${run.api.length} of ${run.local.length}`;
      lane.result = i ? `${run.finding || 'Missed'} · ${tries} tries` : `Success · ${run.local.length} edits`;
      lane.spend.textContent = `$${amount.toFixed(2)} ${i ? 'API' : 'H100'}`;
      lane.tokens.textContent = `${run.tokens[i].toLocaleString('en-US')} Astra tokens`;
      lane.rounds.replaceChildren(...run.local.map((_, j) => {
        const segment = document.createElement('span');
        if (j >= lane.ends.length) segment.className = 'unrun';
        return segment;
      }));
    });
  }
  function paint(progress) {
    const elapsed = Math.min(progress, 1) * duration;
    const finished = elapsed >= duration;
    race.classList.toggle('finished', finished);
    const action = finished ? 'Replay' : 'Show totals';
    if (totals.textContent !== action) totals.textContent = action;
    lanes.forEach(({root, ends, clock, rounds, outcome, result}, i) => {
      const done = elapsed >= ends.at(-1);
      const seconds = Math.round(Math.min(elapsed, ends.at(-1)));
      const display = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      if (clock.textContent !== display) clock.textContent = display;
      root.classList.toggle('done', done);
      const current = ends.findIndex(end => elapsed < end);
      const label = done ? result : `${i ? 'Try' : 'Edit'} ${current + 1} / ${rounds.childElementCount}`;
      if (outcome.textContent !== label) outcome.textContent = label;
      ends.forEach((end, j) => {
        const start = ends[j - 1] || 0;
        const fill = Math.max(0, Math.min(1, (elapsed - start) / (end - start)));
        rounds.children[j].style.setProperty('--fill', fill);
      });
    });
  }
  return {load, paint, totals};
}
