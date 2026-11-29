import CONFIG from '../src/config.js';
import { createGame, step, setDir } from '../src/engine.js';
import { createPowerups } from '../src/powerup.js';

const powerups = createPowerups(CONFIG);

let n = 0;
const rng = () => { n++; const v = n<=3?0:[0.001,0,0.375][(n-4)%3]; return v; };

const cfg = { ...CONFIG, rng };
let state = createGame(cfg);
console.log('boxes', JSON.stringify(state.boxes), 'shield', state.shield);
console.log('head', JSON.stringify(state.snake[0]), 'dir', JSON.stringify(state.dir), 'tickMs', state.tickMs);

let gameNow = 0, acc = 0;
let tick = 0;
const headLog = [];
const tickMsLog = [];
const pwLog = [];

function doFrames(frames) {
  for (let f=0; f<frames; f++) {
    acc += 16;
    let guard = 0;
    while (acc >= state.tickMs && state.alive && guard < 4) {
      acc -= state.tickMs;
      tick++;
      gameNow += state.tickMs;
      state = step(state, { now: gameNow });
      state = powerups.maybeSpawn(state);
      if (tick<=8) {
        headLog.push(tick+':'+JSON.stringify(state.snake[0])+' dir='+JSON.stringify(state.dir)+' pw='+JSON.stringify(state.fieldPowerups)+' score='+state.score+' shield='+state.shield+' tickMs='+state.tickMs);
      }
      guard++;
    }
  }
}

// up
state = setDir(state, 'up');
doFrames(140);
console.log('--- after up. head', JSON.stringify(state.snake[0]), 'alive', state.alive, 'cause', state.deathCause, 'score', state.score);
console.log(headLog.join('\n'));
// left
state = setDir(state, 'left');
let broke=false;
for (let f=0; f<300; f++) {
  acc += 16; let guard=0;
  while (acc >= state.tickMs && state.alive && guard < 4) {
    acc -= state.tickMs; tick++; gameNow += state.tickMs;
    state = step(state, { now: gameNow });
    state = powerups.maybeSpawn(state);
    if (!state.alive) { console.log('DIED at tick', tick, 'head', JSON.stringify(state.snake[0]), 'cause', state.deathCause, 'score', state.score); broke=true; break; }
    if (state.score >= 15) { console.log('EATEN pw at tick', tick, 'head', JSON.stringify(state.snake[0]), 'shield', state.shield, 'score', state.score); broke=true; break; }
  }
  if (broke) break;
}
console.log('final head', JSON.stringify(state.snake[0]), 'score', state.score, 'alive', state.alive, 'cause', state.deathCause, 'pw', JSON.stringify(state.fieldPowerups), 'rngCalls', n);
