document.querySelectorAll('[data-open]').forEach(button => {
  button.onclick = () => document.getElementById(button.dataset.open).showModal();
});

const play = document.querySelector('#play');
const effects = document.querySelector('.effects');
let effect = 'Original';
effects.onclick = event => {
  if (!event.target.matches('button')) return;
  effect = event.target.textContent;
  for (const button of effects.children) button.setAttribute('aria-pressed', button === event.target);
  applyEffect?.();
};
let applyEffect;
const wave = document.querySelector('#wave');
const heights = [9,16,18,23,48,26,16,9,15,30,21,14,10,19,34,60,90,68,37,22,13,18,25,17,8,13,19,28,48,26,14,20,61,82,100,66,44,40,21,14,11,17,28,50,34,18,11,16,29,19,12,8];
const bars = heights.map(height => {
  const bar = document.createElement('i');
  bar.style.height = height + '%';
  wave.append(bar);
  return bar;
});

// Four bars of electric piano, bass and percussion, synthesized once on first play.
function makeLoop(context) {
  const rate = context.sampleRate;
  const beat = .625;
  const buffer = context.createBuffer(1, rate * beat * 16, rate);
  const samples = buffer.getChannelData(0);
  function note(start, length, midi, level, instrument) {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const offset = Math.round(start * beat * rate);
    const duration = length * beat;
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate;
      const phase = 2 * Math.PI * hz * t;
      const envelope = Math.min(1, t * 150, (duration - t) * 12) * Math.exp(-3 * t / duration);
      let sound;
      if (instrument === 'hat') sound = Math.random() * 2 - 1;
      else if (instrument === 'kick') sound = Math.sin(phase + 10 * (1 - Math.exp(-40 * t)));
      else sound = Math.sin(phase + .45 * Math.sin(phase * 2) * Math.exp(-5 * t));
      samples[(offset + i) % samples.length] += sound * level * envelope;
    }
  }
  const chords = [[41,57,60,64,67], [40,55,59,62,67], [38,53,57,60,64], [43,55,59,62,69]];
  chords.forEach(([bass, ...keys], index) => {
    const start = index * 4;
    keys.forEach(key => {
      note(start, 3.5, key, .058);
      note(start + 2.5, 1.5, key, .038);
    });
    note(start, 2, bass, .14);
    note(start + 2.5, 1.5, bass + 12, .105);
    note(start + 1.5, 1, keys[2] + 12, .055);
    note(start + 3.25, 1, keys[3] + 12, .05);
    for (let b = 0; b < 4; b++) {
      note(start + b + .52, .15, 0, .035, 'hat');
      if (b % 2) note(start + b, .24, 0, .055, 'hat');
      else note(start + b, .55, 33, .21, 'kick');
    }
  });
  return buffer;
}

function createDemo(context) {
  const loop = context.createBufferSource();
  loop.buffer = makeLoop(context);
  loop.loop = true;
  const bass = context.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 180;
  const filter = context.createBiquadFilter();
  const delay = context.createDelay();
  delay.delayTime.value = .46875;
  const wet = context.createGain();
  wet.gain.value = 0;
  const meter = context.createAnalyser();
  meter.fftSize = 1024;
  loop.connect(bass).connect(filter).connect(meter).connect(context.destination);
  filter.connect(delay).connect(wet).connect(meter);
  applyEffect = () => {
    const now = context.currentTime;
    bass.gain.setTargetAtTime(effect === 'Bass boost' ? 7 : 0, now, .025);
    filter.frequency.setTargetAtTime(effect === 'Underwater' ? 235 : 21000, now, .025);
    wet.gain.setTargetAtTime(effect === 'Echo' ? .55 : 0, now, .025);
  };
  applyEffect();
  loop.start();
  const data = new Uint8Array(meter.fftSize);
  function draw() {
    if (context.state !== 'running') return;
    meter.getByteTimeDomainData(data);
    bars.forEach((bar, i) => {
      bar.style.height = Math.min(100, 6 + Math.abs(data[i * 18] - 128) * 2) + '%';
    });
    frame = requestAnimationFrame(draw);
  }
  let frame;
  function update() {
    cancelAnimationFrame(frame);
    const playing = context.state === 'running';
    play.classList.toggle('playing', playing);
    play.setAttribute('aria-label', playing ? 'Pause demo' : 'Play demo');
    if (playing) draw();
    else bars.forEach((bar, i) => bar.style.height = heights[i] + '%');
  }
  context.onstatechange = update;
  update();
}

let audio;
play.onclick = async () => {
  try {
    if (!audio) {
      audio = new AudioContext();
      createDemo(audio);
      await audio.resume();
    } else if (audio.state === 'running') await audio.suspend();
    else await audio.resume();
  } catch {
    document.querySelector('output').textContent = 'Audio unavailable. Try Chrome with sound enabled.';
  }
};
