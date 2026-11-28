'use strict';
// ---------- Música y sonidos chiptune (como el chip de sonido de la Game Boy) ----------
const NOTE = (() => { const n = {}, names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; for (let o = 1; o < 8; o++) names.forEach((s, i) => { n[s + o] = 440 * Math.pow(2, (o * 12 + i - 57) / 12); }); return n; })();
const TRACKS = {
  town: { bpm: 128, loop: true,
    lead: 'E5:2 G5:2 C6:4 B5:2 A5:2 G5:4 E5:2 F5:2 G5:2 A5:2 G5:4 E5:4 F5:2 A5:2 D6:4 C6:2 B5:2 A5:4 G5:2 E5:2 F5:2 D5:2 C5:8 E5:2 G5:2 C6:4 D6:2 E6:2 D6:4 C6:2 A5:2 B5:2 G5:2 A5:4 F5:4 F5:2 A5:2 C6:2 A5:2 G5:2 E5:2 C5:4 D5:2 E5:2 D5:2 B4:2 C5:8',
    harm: 'C5:4 E5:4 D5:4 B4:4 C5:4 E5:4 C5:8 A4:4 D5:4 C5:4 F5:4 B4:4 D5:4 C5:8 C5:4 E5:4 A5:4 G5:4 F5:4 E5:4 F5:8 A4:4 C5:4 E5:4 C5:4 B4:4 G4:4 C5:8',
    bass: 'C3:4 G3:4 C3:4 G3:4 C3:4 G3:4 E3:4 G3:4 F3:4 C4:4 F3:4 C4:4 G3:4 D4:4 C3:8 C3:4 G3:4 C3:4 G3:4 A2:4 E3:4 F3:4 C4:4 F3:4 A3:4 C3:4 E3:4 G3:4 D3:4 C3:8',
    drum: 'k:2 -:2 h:2 -:2 s:2 -:2 h:2 -:2' },
  route: { bpm: 140, loop: true,
    lead: 'G5:2 B5:2 D6:2 B5:2 C6:2 A5:2 F#5:4 G5:2 D5:2 G5:2 B5:2 A5:6 -:2 E5:2 G5:2 C6:2 E6:2 D6:2 B5:2 G5:4 A5:2 F#5:2 D5:2 F#5:2 G5:8',
    harm: 'B4:4 D5:4 E5:4 D5:4 B4:4 D5:4 C5:8 C5:4 E5:4 G5:4 D5:4 C5:4 A4:4 B4:8',
    bass: 'G2:4 D3:4 G2:4 D3:4 C3:4 G3:4 D3:4 A3:4 C3:4 G3:4 G2:4 D3:4 D3:4 A3:4 G2:8',
    drum: 'k:2 h:2 s:2 h:2' },
  battle: { bpm: 172, loop: true,
    lead: 'A4:1 C5:1 E5:1 A5:1 G5:2 E5:2 F5:2 D5:2 E5:4 A4:1 C5:1 E5:1 A5:1 B5:2 C6:2 B5:2 G5:2 A5:4 F5:2 F5:1 F5:1 A5:2 F5:2 G5:2 G5:1 G5:1 B5:2 G5:2 A5:2 E5:2 C5:2 E5:2 A4:8',
    harm: 'E4:4 C5:4 A4:4 E4:4 E4:4 G4:4 E4:4 C5:4 C5:4 A4:4 D5:4 B4:4 C5:4 E5:4 C5:8',
    bass: 'A2:2 A3:2 A2:2 A3:2 A2:2 A3:2 A2:2 A3:2 A2:2 A3:2 A2:2 A3:2 E2:2 E3:2 E2:2 E3:2 F2:2 F3:2 F2:2 F3:2 G2:2 G3:2 G2:2 G3:2 A2:2 A3:2 E2:2 E3:2 A2:8',
    drum: 'k:2 h:1 h:1 s:2 h:2' },
  master: { bpm: 184, loop: true,
    lead: 'D5:1 F5:1 A5:1 D6:1 C6:2 A5:2 A#5:2 G5:2 A5:4 D5:1 F5:1 A5:1 D6:1 E6:2 F6:2 E6:2 C6:2 D6:4 A#5:2 A#5:1 A#5:1 D6:2 A#5:2 C6:2 C6:1 C6:1 E6:2 C6:2 D6:2 A5:2 F5:2 A5:2 D5:8',
    harm: 'A4:4 F5:4 D5:4 A4:4 A4:4 C5:4 A4:4 F5:4 F5:4 D5:4 G5:4 E5:4 F5:4 A5:4 F5:8',
    bass: 'D2:2 D3:2 D2:2 D3:2 D2:2 D3:2 D2:2 D3:2 D2:2 D3:2 D2:2 D3:2 A2:2 A3:2 A2:2 A3:2 A#2:2 A#3:2 A#2:2 A#3:2 C3:2 C4:2 C3:2 C4:2 D3:2 D4:2 A2:2 A3:2 D3:8',
    drum: 'k:1 h:1 h:1 h:1 s:2 h:1 k:1' },
  victory: { bpm: 150, loop: false, lead: 'C5:2 E5:2 G5:2 C6:6 B5:2 C6:2 D6:2 E6:8', harm: 'E4:2 G4:2 C5:2 E5:6 D5:2 E5:2 F5:2 G5:8', bass: 'C3:6 G3:6 C3:4 G2:4 C3:8', drum: '' },
  heal: { bpm: 140, loop: false, lead: 'C6:2 G5:2 E6:4 C6:2 G6:6', harm: 'E5:2 C5:2 G5:4 E5:2 C6:6', bass: 'C3:4 G3:4 C4:8', drum: '' },
  item: { bpm: 160, loop: false, lead: 'G5:2 G5:2 G5:2 C6:6 E6:4', harm: 'E5:2 E5:2 E5:2 G5:6 C6:4', bass: 'C3:8 C4:8', drum: '' },
  title: { bpm: 120, loop: true,
    lead: 'C5:4 G5:4 E5:2 F5:2 G5:4 A5:4 G5:2 F5:2 E5:4 D5:4 C5:2 D5:2 E5:4 G5:8 -:4 C6:4 B5:2 A5:2 G5:4 F5:4 E5:2 D5:2 C5:4 D5:4 E5:2 D5:2 C5:12',
    harm: 'E4:8 C5:8 A4:8 G4:8 B4:8 C5:8 E5:8 D5:8 A4:8 F4:8 G4:8 E4:8',
    bass: 'C3:8 C3:8 F2:8 G2:8 A2:8 F2:8 C3:8 G2:8 F2:8 D3:8 G2:8 C3:8', drum: 'k:4 h:4 s:4 h:4' },
};
const Snd = {
  ctx: null, muted: false, cur: null, timer: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    this.master = this.ctx.createGain(); this.master.gain.value = 0.22; this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = buf;
    if (this.want) this.music(this.want);
  },
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.22; return this.muted; },
  tone(f, t, dur, type = 'square', vol = 0.12, slide = 0) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + dur * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(t, dur, vol = 0.12, hp = 1000) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },
  parse(str) { return str.trim() ? str.trim().split(/\s+/).map(tk => { const [n, d] = tk.split(':'); return [n, +d]; }) : []; },
  music(name) {
    this.want = name; if (!this.ctx) return; if (this.cur && this.cur.name === name) return;
    this.stopMusic(); const tr = TRACKS[name]; if (!tr) return;
    const st = 60 / tr.bpm / 4;
    const chans = [[this.parse(tr.lead), 'square', 0.07], [this.parse(tr.harm), 'square', 0.035], [this.parse(tr.bass), 'triangle', 0.16], [this.parse(tr.drum), 'noise', 0.05]];
    const cur = { name, st, chans: chans.map(([seq, type, vol]) => ({ seq, type, vol, i: 0, t: this.ctx.currentTime + 0.08 })), loop: tr.loop };
    this.cur = cur;
    const step = () => {
      if (this.cur !== cur) return;
      const until = this.ctx.currentTime + 0.25; let alive = false;
      for (const c of cur.chans) {
        if (!c.seq.length) continue;
        while (c.t < until) {
          if (c.i >= c.seq.length) { if (!cur.loop) break; c.i = 0; }
          const [n, d] = c.seq[c.i++], dur = d * st;
          if (c.type === 'noise') { if (n === 'k') this.tone(140, c.t, 0.09, 'sine', 0.25, -90); else if (n === 's') this.noise(c.t, 0.09, c.vol * 1.6, 1500); else if (n === 'h') this.noise(c.t, 0.03, c.vol, 6000); }
          else if (n !== '-' && NOTE[n]) this.tone(NOTE[n], c.t, dur * 0.95, c.type, c.vol);
          c.t += dur;
        }
        if (c.i < c.seq.length || cur.loop) alive = true;
      }
      if (alive) this.timer = setTimeout(step, 80); else if (this.cur === cur) this.cur = null;
    };
    step();
  },
  stopMusic() { this.cur = null; clearTimeout(this.timer); },
  sfx(name, arg) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    switch (name) {
      case 'blip': this.tone(1320, t, 0.04, 'square', 0.06); break;
      case 'select': this.tone(880, t, 0.05, 'square', 0.07); this.tone(1320, t + 0.05, 0.06, 'square', 0.07); break;
      case 'bump': this.tone(110, t, 0.08, 'square', 0.1, -40); break;
      case 'door': this.noise(t, 0.12, 0.08, 400); this.tone(330, t, 0.1, 'square', 0.05, 200); break;
      case 'hit': this.noise(t, 0.18, 0.2, 300); this.tone(160, t, 0.15, 'square', 0.1, -100); break;
      case 'superhit': this.noise(t, 0.3, 0.26, 200); this.tone(220, t, 0.25, 'square', 0.12, -180); break;
      case 'faint': this.tone(600, t, 0.6, 'square', 0.08, -540); break;
      case 'throw': this.tone(500, t, 0.25, 'square', 0.06, 700); break;
      case 'shake': this.tone(220, t, 0.06, 'square', 0.08); this.tone(180, t + 0.08, 0.06, 'square', 0.08); break;
      case 'caught': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, t + i * 0.1, 0.12, 'square', 0.08)); break;
      case 'exclaim': this.tone(1046, t, 0.06, 'square', 0.08); this.tone(1568, t + 0.06, 0.12, 'square', 0.08); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, t + i * 0.08, 0.1, 'square', 0.07)); break;
      case 'cry': { const id = arg || 1, base = 300 + (id * 97) % 600, sl = ((id * 53) % 400) - 200; this.tone(base, t, 0.18, 'square', 0.07, sl); this.tone(base * 1.5, t + 0.12, 0.2, 'sawtooth', 0.04, -sl); this.noise(t, 0.1, 0.05, 2000); break; }
      case 'flee': for (let i = 0; i < 4; i++) this.noise(t + i * 0.06, 0.05, 0.06, 3000); break;
    }
  },
};
