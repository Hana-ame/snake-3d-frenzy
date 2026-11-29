function makeCtx() {
  const c = {}; const noop = () => {};
  for (const n of ['beginPath','closePath','fill','stroke','moveTo','lineTo','arc','rect','clearRect','fillRect','save','restore','translate','scale','setTransform','fillText']) c[n]=noop;
  c.createLinearGradient=()=>({addColorStop:noop}); c.createRadialGradient=()=>({addColorStop:noop});
  c.measureText=()=>({width:10}); return c;
}
const listeners = {}; const els = {};
function makeEl(id){const el={id,style:{},hidden:true,textContent:'',innerHTML:'',value:'',clientWidth:800,clientHeight:600,width:800,height:600,offsetWidth:100,offsetHeight:100,getContext:()=>makeCtx(),getBoundingClientRect:()=>({width:800,height:600,left:0,top:0}),addEventListener:(ev,fn)=>{(listeners[id]=listeners[id]||{})[ev]=fn;},removeEventListener:()=>{}};el.classList={add:()=>{},remove:()=>{},toggle:()=>{},contains:()=>false};return el;}
globalThis.document={getElementById:(id)=>{if(!els[id])els[id]=makeEl(id);return els[id];},addEventListener:()=>{}};
globalThis.window={devicePixelRatio:2,addEventListener:(ev,fn)=>{listeners.__window=fn;},removeEventListener:()=>{},innerWidth:800,innerHeight:600};
globalThis.requestAnimationFrame=(cb)=>{listeners.__raf=cb;return 1;};
const startTime = performance.now();
await import('./src/main.js');

els['overlay-over'].hidden = true;
els['over-score'].textContent = '';
els['hud-score'].textContent = '0';

let n = 0;
const seq = [];
Math.random = () => { n++; const v = n<=3?0:[0.001,0,0.375][(n-4)%3]; seq.push(v); return v; };
listeners['btn-again'].click();
Math.random = Math.random; // restore not needed

let now = startTime + 1e9;
let tickCount = 0;
const stepLog = [];
const origRaf = listeners.__raf;
let frame = 0;

// wrap to capture head position each frame by reading state via re-import? can't. Use events via hud.

// We'll capture per-frame by monkey-patching? Instead just log score changes.
function frameStep(extra) {
  now += 16; frame++;
  listeners.__raf(now);
  if (Number(els['hud-score'].textContent) !== lastScore) {
    lastScore = Number(els['hud-score'].textContent);
    console.log('frame', frame, 'score', lastScore, 'over', JSON.stringify(els['over-score'].textContent));
  }
}
let lastScore = 0;

listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });
for (let f = 0; f < 140; f++) frameStep();
console.log('--- after up, frame', frame, 'score', els['hud-score'].textContent, 'over', JSON.stringify(els['over-score'].textContent));
listeners.__window({ code: 'ArrowLeft', preventDefault: () => {} });
for (let f = 0; f < 300; f++) frameStep();
console.log('--- after left, frame', frame, 'score', els['hud-score'].textContent, 'over', JSON.stringify(els['over-score'].textContent));
console.log('rng seq first 12:', seq.slice(0,12).join(','));
