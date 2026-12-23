// Run with: node --test vibration-meter/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const DSP=new Function(html.match(/<script id="dsp">([\s\S]*?)<\/script>/)[1]+';return DSP')();
const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<=tol,`${a} is not within ${tol} of ${b}`);
const sine=(n,fs,...c)=>Array.from({length:n},(_,i)=>c.reduce((s,[f,a])=>s+a*Math.sin(2*Math.PI*f*i/fs+.3),0));

test('frequency, velocity, acceleration and displacement of a known sine',()=>{
  for(const f of [7.3,12,24.87]){
    const a=1.5,w=2*Math.PI*f,r=DSP.analyze(sine(480,60,[f,a]).map(v=>v+9.81),60,5);
    near(r.peaks[0].f,f,.02);near(r.peaks[0].a,a,a*.01);assert.equal(r.peaks.length,1);
    near(r.acc,a/Math.SQRT2,.01);near(r.vel,a/w/Math.SQRT2*1e3,a/w*1e3*.01);near(r.peaks[0].disp,2*a/w**2*1e6,2*a/w**2*1e6*.02);
  }
});
test('separates harmonics',()=>{
  const r=DSP.analyze(sine(1600,100,[20,.42],[40,.16]),100,5);
  assert.deepEqual(r.peaks.map(p=>Math.round(p.f)),[20,40]);
});
test('audio tone',()=>near(DSP.analyze(sine(32768,48000,[440,.1]),48000,20,2000).peaks[0].f,440,.05));
test('uneven sensor timing keeps frequency and amplitude',()=>{
  for(const n of [480,4000])for(const f of n>2048?[10,15]:[10,15,24,29.2]){
    const t=Array.from({length:n},(_,i)=>i/60+Math.sin(i*7.7)*.004);
    const s=DSP.resample(t,[t.map(v=>.5*Math.sin(2*Math.PI*f*v))]),r=DSP.analyze(s.cols[0],s.fs,5,0,s.t);
    near(s.fs,60,.1);near(r.peaks[0].f,f,.03);near(r.peaks[0].a,.5,.02);
    near(r.acc,.3536,.3536*(f>15?.2:.07)); // heavy jitter raises overall RMS near the sensor limit
  }
});
test('direct transform matches the FFT on even samples',()=>{
  const x=sine(480,60,[13,1],[22,.3]),a=DSP.analyze(x,60,5),b=DSP.analyze(x,60,5,0,x.map((_,i)=>i/60));
  near(a.vel,b.vel,a.vel*.005);near(a.peaks[1].f,b.peaks[1].f,.01);
});
test('noise and silence rarely or never give a frequency',()=>{
  let s=1;const rnd=()=>{s=s*16807%2147483647;return s/2147483647-.5};let hits=0;
  for(let i=0;i<50;i++)if(DSP.analyze(Array.from({length:480},rnd),60,5).peaks.length)hits++;
  assert.ok(hits<=2,`${hits} false tones in 50`);
  assert.equal(DSP.analyze(Array(480).fill(9.81),60,5).peaks.length,0);
});
test('ISO zones',()=>assert.deepEqual([.5,2,5,9].map(v=>DSP.zone(v,1)),[0,1,2,3]));
test('CSV formats',()=>{
  const x=sine(2000,1000,[50,1]);
  const chk=(d,a=1)=>{const r=DSP.analyze(d.cols.at(-1),d.fs,5);near(d.fs,1000,.5);near(r.peaks[0].f,50,.05);near(r.peaks[0].a,a,a*.02)};
  chk(DSP.parseCSV('"Time (s)","x (m/s^2)"\n'+x.map((v,i)=>`${i/1000},${v}`).join('\n')));
  chk(DSP.parseCSV('time_ms;accel (g)\n'+x.map((v,i)=>`${i};${String(v).replace('.',',')}`).join('\r\n')),9.80665);
  chk(DSP.parseCSV(x.join('\n'),1000));
  assert.throws(()=>DSP.parseCSV(x.join('\n')),/sample rate/);
  assert.throws(()=>DSP.parseCSV('a,b\n1,2'),/fewer than 32/);
});
test('gaps and paired timestamps keep the amplitude right',()=>{
  for(const n of [480,4000])for(const make of [i=>i%2?(i-.98)/60:i/60,i=>i/60+Math.floor(i/284)*.27]){
    const t=Array.from({length:n},(_,i)=>make(i)),s=DSP.resample(t,[t.map(v=>.5*Math.sin(2*Math.PI*9*v))]),r=DSP.analyze(s.cols[0],s.fs,5,0,s.t);
    near(r.peaks[0].f,9,.05);near(r.acc,.3536,.03);
  }
});
