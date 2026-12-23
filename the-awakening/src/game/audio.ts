/**
 * Original sound, synthesised live: no files, no licences.
 * Asleep, the city is a two-note drone and a strict tick. As dawn rises the harmony opens
 * into a five-note scale, played at irregular moments, and the tick recedes.
 */
export function createAudio() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  master.connect(limiter).connect(ctx.destination);

  // A short synthetic room.
  const room = ctx.createConvolver();
  const len = ctx.sampleRate * 3.2;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.4;
  }
  room.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  room.connect(wet).connect(master);

  const root = 73.42; // D2
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 220;
  const pad = ctx.createGain();
  pad.gain.value = 0.16;
  filter.connect(pad);
  pad.connect(master);
  pad.connect(room);
  const oscs = [1, 1.5, 2.003, 3.01].map((m, i) => {
    const o = ctx.createOscillator();
    o.type = i < 2 ? "sawtooth" : "triangle";
    o.frequency.value = root * m;
    const g = ctx.createGain();
    g.gain.value = [0.5, 0.3, 0.22, 0.08][i];
    o.connect(g).connect(filter);
    o.start();
    return o;
  });

  let level = 0;
  let bell = true;
  let ringing = 0;
  const note = (f: number, t: number, vol: number, dur: number, type: OscillatorType = "sine") => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    g.connect(room);
    o.start(t);
    o.stop(t + dur + 0.05);
  };
  const scale = [4, 4.5, 5, 6, 6.75, 8, 9];
  let tick = 0;
  const timer = setInterval(() => {
    if (ctx.state !== "running" || document.hidden) return;
    const t = ctx.currentTime + 0.05;
    note(1180, t, 0.02 * (1 - level * 0.85), 0.05, "square");
    if (bell && tick % 32 === 0) [1, 2.01, 2.76, 5.4].forEach((m, i) => note(196 * m, t, 0.07 / (i + 1), 5 - i));
    if (Math.random() < level * 0.55) note(root * scale[Math.floor(Math.random() * scale.length)], t + Math.random() * 0.8, 0.045, 3.5);
    tick++;
  }, 1000);

  return {
    setOn(on: boolean) {
      if (on) void ctx.resume();
      master.gain.setTargetAtTime(on ? 0.7 : 0, ctx.currentTime, 0.6);
      clearTimeout(ringing);
      if (!on) ringing = window.setTimeout(() => void ctx.suspend(), 3000);
    },
    setDawn(d: number) {
      level = d;
      filter.frequency.setTargetAtTime(220 + d * 900, ctx.currentTime, 3);
      oscs[1].frequency.setTargetAtTime(root * (d > 0.5 ? 1.25 * 1.2 : 1.5), ctx.currentTime, 2);
    },
    setBell(on: boolean) {
      bell = on;
    },
    cue(kind: "tap" | "open" | "realise" | "wrong") {
      if (ctx.state !== "running") return;
      const t = ctx.currentTime;
      if (kind === "tap") note(660, t, 0.05, 0.12);
      if (kind === "wrong") note(150, t, 0.08, 0.2, "triangle");
      if (kind === "open") [4, 6].forEach((m, i) => note(root * m, t + i * 0.09, 0.07, 1.8));
      if (kind === "realise") [2, 3, 4, 5, 6, 9].forEach((m, i) => note(root * m, t + i * 0.16, 0.06, 5));
    },
    dispose() {
      clearInterval(timer);
      clearTimeout(ringing);
      void ctx.close();
    },
  };
}
export type Audio = ReturnType<typeof createAudio>;
