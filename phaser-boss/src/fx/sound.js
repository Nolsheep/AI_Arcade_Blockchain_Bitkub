// เสียงสังเคราะห์ด้วย WebAudio (ไม่ต้องมีไฟล์เสียง) + เพลงพื้นหลังสไตล์ chiptune
let ctx = null, master = null, muted = false, musicOn = false, musicTimer = null, step = 0;
try { muted = localStorage.getItem('bossmind-mute') === '1'; } catch {}

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone({ f = 440, f2 = null, dur = 0.15, type = 'square', vol = 0.3, delay = 0, dest = null }) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02);
}
function noise({ dur = 0.15, vol = 0.3, delay = 0, hp = 800, lp = 8000 }) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(); s.buffer = b;
  const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp;
  const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp;
  const g = c.createGain(); g.gain.value = vol;
  s.connect(h); h.connect(l); l.connect(g); g.connect(master); s.start(t);
}

export const sfx = {
  unlock() { ac(); },
  select() { tone({ f: 660, dur: 0.06, vol: 0.2 }); tone({ f: 990, dur: 0.08, vol: 0.2, delay: 0.05 }); },
  move() { tone({ f: 300, f2: 700, dur: 0.1, vol: 0.2 }); },
  tick() { tone({ f: 880, dur: 0.04, vol: 0.12, type: 'triangle' }); },
  whoosh() { noise({ dur: 0.18, vol: 0.18, hp: 400, lp: 3000 }); },
  punch() { noise({ dur: 0.12, vol: 0.5, hp: 300 }); tone({ f: 180, f2: 50, dur: 0.18, type: 'square', vol: 0.5 }); },
  kick() { noise({ dur: 0.16, vol: 0.5, hp: 200 }); tone({ f: 120, f2: 35, dur: 0.25, type: 'sawtooth', vol: 0.5 }); },
  throw() { tone({ f: 200, f2: 900, dur: 0.2, type: 'sawtooth', vol: 0.25 }); noise({ dur: 0.1, vol: 0.4, delay: 0.2, hp: 200 }); tone({ f: 90, f2: 30, dur: 0.3, vol: 0.5, delay: 0.2 }); },
  guard() { tone({ f: 1200, f2: 900, dur: 0.25, type: 'triangle', vol: 0.35 }); tone({ f: 1800, dur: 0.2, type: 'sine', vol: 0.2, delay: 0.02 }); },
  clash() { noise({ dur: 0.2, vol: 0.5, hp: 1000 }); tone({ f: 1500, f2: 300, dur: 0.2, type: 'square', vol: 0.3 }); },
  hurt() { tone({ f: 300, f2: 80, dur: 0.3, type: 'sawtooth', vol: 0.35 }); },
  ko() { [0, 0.12, 0.24, 0.36].forEach((d, i) => tone({ f: 400 - i * 80, f2: 100, dur: 0.3, type: 'sawtooth', vol: 0.4, delay: d })); noise({ dur: 0.6, vol: 0.5, hp: 100, lp: 1500, delay: 0.4 }); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone({ f, dur: 0.16, type: 'square', vol: 0.28, delay: i * 0.12 })); },
  lose() { [392, 349, 330, 262].forEach((f, i) => tone({ f, dur: 0.3, type: 'triangle', vol: 0.35, delay: i * 0.22 })); },
  thunder() { noise({ dur: .7, vol: .35, hp: 40, lp: 500 }); noise({ dur: .3, vol: .25, hp: 100, lp: 900, delay: .25 }); },
  heart() { tone({ f: 70, f2: 40, dur: .12, type: 'sine', vol: .5 }); tone({ f: 70, f2: 40, dur: .12, type: 'sine', vol: .4, delay: .16 }); },
  combo() { [660, 880, 1100].forEach((f, i) => tone({ f, dur: .07, type: 'square', vol: .18, delay: i * .06 })); },
  rage() { tone({ f: 90, f2: 40, dur: .8, type: 'sawtooth', vol: .5 }); noise({ dur: .8, vol: .3, hp: 80, lp: 1200 }); },
  read() { tone({ f: 500, f2: 1000, dur: 0.18, type: 'sine', vol: 0.18 }); tone({ f: 1000, f2: 500, dur: 0.18, type: 'sine', vol: 0.12, delay: 0.18 }); },
};

// เพลงพื้นหลัง: เบส + อาร์เพจจิโอ 8 โน้ต วนลูป
const BASS = [55, 55, 65.4, 73.4, 55, 55, 49, 58.3];
const ARP = [[220, 262, 330], [220, 262, 330], [262, 330, 392], [294, 349, 440], [220, 262, 330], [220, 262, 330], [196, 247, 294], [233, 294, 349]];
function scheduleStep() {
  if (!musicOn) return;
  const i = step % 8, a = ARP[i], dur = 0.17;
  tone({ f: BASS[i], dur: dur * 1.8, type: 'triangle', vol: 0.22 });
  for (let k = 0; k < 4; k++) tone({ f: a[k % 3] * (k === 3 ? 2 : 1), dur: 0.07, type: 'square', vol: 0.05, delay: k * (dur / 4) });
  if (i % 2 === 0) noise({ dur: 0.04, vol: 0.06, hp: 6000 });
  step++;
  musicTimer = setTimeout(scheduleStep, dur * 1000 * 1.0);
}
export const music = {
  start() { if (musicOn) return; musicOn = true; ac(); scheduleStep(); },
  stop() { musicOn = false; clearTimeout(musicTimer); },
};
export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted; ac();
  if (master) master.gain.value = muted ? 0 : 0.5;
  try { localStorage.setItem('bossmind-mute', muted ? '1' : '0'); } catch {}
  return muted;
}
