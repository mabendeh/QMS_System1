// Run with: node --test body-check/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const B=new Function(readFileSync(new URL('./index.html',import.meta.url),'utf8').match(/<script id="dsp">([\s\S]*?)<\/script>/)[1]+';return BODY')();
let seed=7;const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647};
const gauss=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(2*Math.PI*rnd());
// Simulated chest: breathing tilt plus a two-part thump per beat, with natural variation, noise and timing jitter
function chest(br,hr,{noise=.008,beat=.05,tilt=.08}={}){
  const beats=[];for(let t=0;t<52;t+=60/hr*(1+.03*gauss()))beats.push(t);
  const t=Array.from({length:3000},(_,i)=>i/60+(rnd()-.5)*.003);let ph=0;
  const z=t.map(x=>{ph+=2*Math.PI*br/60/60*(1+.15*gauss());let v=9.8+tilt*Math.sin(ph)+noise*gauss();
    for(const b of beats)for(const [d,a] of [[0,1],[.32,.6]]){const u=x-b-d;if(Math.abs(u)<.2)v+=beat*a*Math.exp(-((u/.04)**2))*Math.cos(2*Math.PI*13*u)}return v});
  return [t,[t.map(()=>noise*gauss()),t.map(()=>noise*gauss()),z]];
}
test('breathing and heart rate from a simulated chest',()=>{
  for(const [br,hr] of [[8,52],[14,68],[18,85],[24,110]]){const r=B.chest(...chest(br,hr));
    assert.ok(Math.abs(r.breath-br)<1.2,`breath ${r.breath} vs ${br} q${r.bq}`);assert.ok(Math.abs(r.heart-hr)<3,`heart ${r.heart} vs ${hr} q${r.hq}`)}
});
test('a phone on a table gives no reading',()=>{
  let b=0,h=0;for(let i=0;i<30;i++){const r=B.chest(...chest(14,70,{beat:0,tilt:0,noise:.01}));if(r.breath)b++;if(r.heart)h++}
  assert.ok(b<=1&&h===0,`false breath ${b}, heart ${h} of 30`);
});
test('hand tremor size',()=>{
  const t=Array.from({length:900},(_,i)=>i/60),h=B.hand(t,[t.map(x=>.1*Math.sin(2*Math.PI*9*x)),t.map(x=>.5*Math.sin(2*Math.PI*.5*x)),t.map(()=>9.8)]);
  assert.ok(Math.abs(h-70.7)<3,String(h));
});
test('state uses general ranges, then own usual',()=>{
  assert.equal(B.judge({breath:24,heart:80},[]).state,'activated');
  assert.equal(B.judge({breath:15,heart:75,hand:50},[]).state,'steady');
  assert.equal(B.judge({},[]).state,'unknown');assert.equal(B.judge({hand:50},[]).state,'unknown');
  const p=Array(3).fill({breath:16,heart:80,hand:40});
  assert.equal(B.judge({breath:12,heart:70,hand:40},p).state,'settled');
  assert.equal(B.judge({breath:16,heart:80,hand:90},p).state,'activated');
});
test('a steady hum is not a heartbeat',()=>{
  const t=Array.from({length:3000},(_,i)=>i/60);
  assert.equal(B.chest(t,[t.map(x=>.05*Math.sin(2*Math.PI*9*x)+.001*gauss())]).heart,null);
  const [a,c]=chest(14,70);c[1]=a.map(x=>.05*Math.sin(2*Math.PI*9*x));assert.ok(Math.abs(B.chest(a,c).heart-70)<3);
});
test('camera pulse',()=>{
  const cam=(hr,amp)=>{let ph=0;const t=Array.from({length:700},(_,i)=>i/30+(rnd()-.5)*.01);
    return [t,[t.map(x=>{ph+=2*Math.PI*hr/60/30*(1+.1*gauss());return 180+3*Math.sin(x/3)+amp*(Math.sin(ph)+.4*Math.sin(2*ph+1))+.3*gauss()})]]};
  for(const hr of [48,65,72,90,130,165]){const r=B.pulse(...cam(hr,.8));assert.ok(Math.abs(r.rate-hr)<3,`${r.rate} vs ${hr}, q ${r.q}`)}
  let f=0;for(let i=0;i<60;i++)if(B.pulse(...cam(70,0)).rate)f++;assert.ok(f<=1,`${f} false pulses of 60`);
  assert.ok(B.covered(150,30,20)&&!B.covered(120,110,100)&&!B.covered(5,1,1));
});
// Realistic trouble: light drift, a second wave in each beat, and messy sensor timing. No reading is fine; a wrong one is not.
const timing={even:(n,f)=>Array.from({length:n},(_,i)=>i/f),paired:(n,f)=>Array.from({length:n},(_,i)=>i%2?(i-.98)/f:i/f),
  gaps:(n,f)=>Array.from({length:n},(_,i)=>i/f).filter(t=>t%5>.27),double:(n,f)=>Array.from({length:n},(_,i)=>i&&i%37===0?(i-1)/f+.0002:i/f)};
test('camera pulse is not halved, doubled or upset by messy timing',()=>{
  let bad=[],ok=0,all=0;
  for(const hr of [50,72,100,140,170])for(const k in timing)for(let n=0;n<4;n++){
    const beats=[];for(let q=0;q<26;q+=60/hr*(1+.03*gauss()))beats.push(q);
    const t=timing[k](700,30),r=B.pulse(t,[t.map(x=>{let v=180+3*Math.sin(x/3)+.3*gauss();for(const u of beats){const d=x-u;if(d>0&&d<1.5)v-=.8*(Math.exp(-(((d-.15)/.08)**2))+.5*Math.exp(-(((d-.42)/.09)**2)))}return v})]).rate;
    all++;if(r!=null)Math.abs(r-hr)<=5?ok++:bad.push([hr,k,Math.round(r)]);
  }
  assert.ok(bad.length<=1,JSON.stringify(bad));assert.ok(ok>all*.6,`${ok} of ${all}`);
});
test('slow breathing at 6 a minute, the pace the page suggests',()=>{for(const br of [5,6,7])assert.ok(Math.abs(B.chest(...chest(br,60)).breath-br)<1.2)});
test('hand tremor with messy timing',()=>{for(const k in timing){const t=timing[k](900,60),h=B.hand(t,[t.map(x=>9.8+.1*Math.sin(2*Math.PI*9*x))]);assert.ok(Math.abs(h-70.7)<6,`${k} ${h}`)}});
