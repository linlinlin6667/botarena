// BotArena screens, all driven by the real engine in engine.js.
import { runDuel, exportDuelLog, importDuelLog } from './engine.js';
import { BOTS, botById, botVariant } from './bots.js';

const $ = (id) => document.getElementById(id);
const fillBots = (sel, value) => {
  sel.innerHTML = BOTS.map((b) => `<option value="${b.id}">${b.name} — ${b.style}</option>`).join('');
  sel.value = value;
};
fillBots($('botX'), 'sprint'); fillBots($('botY'), 'taktik');
fillBots($('replayX'), 'sprint'); fillBots($('replayY'), 'taktik');
fillBots($('cmpBase'), 'taktik');

document.querySelectorAll('#tabs button').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b === btn));
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === `screen-${btn.dataset.screen}`));
  };
});
const showScreen = (name) => document.querySelector(`#tabs button[data-screen="${name}"]`).click();

// Flatten a duel into 60 steps; totals follow bots X/Y across the seat swap.
function stepsOf(log) {
  const steps = [];
  log.halves.forEach((rows, h) => rows.forEach((row) => {
    const xIsA = h === 0;
    steps.push({
      ...row,
      bidX: xIsA ? row.bidA : row.bidB, bidY: xIsA ? row.bidB : row.bidA,
      capX: xIsA ? row.capacityA : row.capacityB, capY: xIsA ? row.capacityB : row.capacityA,
      scoreX: (h === 0 ? 0 : log.halves[0].at(-1).scoreA) + (xIsA ? row.scoreA : row.scoreB),
      scoreY: (h === 0 ? 0 : log.halves[0].at(-1).scoreB) + (xIsA ? row.scoreB : row.scoreA),
      winnerBot: row.winner === null ? null : (row.winner === 'A') === xIsA ? 'X' : 'Y',
    });
  }));
  return steps;
}

let duel = null, steps = [], cursor = 0, timer = null;

function fighterCard(el, bot, score, cap) {
  el.innerHTML = `<h2>${bot.name}</h2><div class="style">${bot.style}</div>
    <div class="score">${score}</div><div class="cap">capacity left this playing: ${cap} / 24</div>`;
}

function renderArena() {
  const botX = botById(duel.bots.X), botY = botById(duel.bots.Y);
  $('arenaMeta').textContent = `seed ${duel.seed} · log hash ${duel.hash}`;
  const cur = cursor > 0 ? steps[cursor - 1] : null;
  fighterCard($('cardX'), botX, cur ? cur.scoreX : 0, cur ? cur.capX : 24);
  fighterCard($('cardY'), botY, cur ? cur.scoreY : 0, cur ? cur.capY : 24);
  $('duelResult').textContent = cursor === 60
    ? (duel.winner === 'draw' ? `Draw ${duel.totals.X}–${duel.totals.Y}`
      : `${duel.winner === 'X' ? botX.name : botY.name} wins ${duel.totals.X}–${duel.totals.Y}`)
    : '';
  $('scrub').value = cursor;
  $('stepLabel').textContent = `order ${cursor} / 60`;
  $('orderNow').innerHTML = cur
    ? `<b>Playing ${cur.half}, order ${cur.index + 1}:</b> size ${cur.order.size}, ceiling ${cur.order.ceiling}, cost ${cur.order.cost}.
       ${botX.name} bid <b>${cur.bidX ?? 'pass'}</b> · ${botY.name} bid <b>${cur.bidY ?? 'pass'}</b>.
       <span class="why">${cur.why}</span>`
    : 'Press Play or Step to run the duel order by order.';
  $('orderGrid').innerHTML = steps.map((s, i) =>
    `<div class="cell ${s.winnerBot === 'X' ? 'winA' : s.winnerBot === 'Y' ? 'winB' : 'none'} ${i === cursor - 1 ? 'now' : ''}">
     #${s.index + 1}${s.half === 2 ? '′' : ''}<b>${s.bidX ?? '—'} : ${s.bidY ?? '—'}</b>${s.order.size}u ≤${s.order.ceiling}</div>`).join('');
}

function newDuel() {
  duel = runDuel($('seed').value || '42', botById($('botX').value), botById($('botY').value));
  steps = stepsOf(duel);
  const params = new URLSearchParams(location.search);
  cursor = params.get('shot') === 'arena' ? 37 : 0;
  renderArena();
}
$('newDuel').onclick = newDuel;
$('stepFwd').onclick = () => { cursor = Math.min(60, cursor + 1); renderArena(); };
$('stepBack').onclick = () => { cursor = Math.max(0, cursor - 1); renderArena(); };
$('scrub').oninput = (e) => { cursor = Number(e.target.value); renderArena(); };
$('playPause').onclick = () => {
  if (timer) { clearInterval(timer); timer = null; $('playPause').textContent = '▶ Play'; return; }
  if (cursor >= 60) cursor = 0;
  $('playPause').textContent = '⏸ Pause';
  timer = setInterval(() => {
    cursor = Math.min(60, cursor + 1); renderArena();
    if (cursor >= 60) $('playPause').click();
  }, 450);
};

// Replay screen: same engine, opened from a seed, stepped with explanations.
let replay = null, replaySteps = [], replayCursor = 0;
function renderReplay() {
  const botX = botById(replay.bots.X), botY = botById(replay.bots.Y);
  $('replayMeta').textContent = `seed ${replay.seed} · log hash ${replay.hash}`;
  const cur = replayCursor > 0 ? replaySteps[replayCursor - 1] : null;
  $('replayScrub').value = replayCursor;
  $('replayLabel').textContent = `order ${replayCursor} / 60 · ${botX.name} ${cur ? cur.scoreX : 0} — ${cur ? cur.scoreY : 0} ${botY.name}`;
  $('replayNow').innerHTML = cur
    ? `<b>Playing ${cur.half}, order ${cur.index + 1}:</b> size ${cur.order.size}, ceiling ${cur.order.ceiling}, cost ${cur.order.cost}.
       ${botX.name} bid <b>${cur.bidX ?? 'pass'}</b> (capacity ${cur.capX}) ·
       ${botY.name} bid <b>${cur.bidY ?? 'pass'}</b> (capacity ${cur.capY}).
       <span class="why">${cur.why}</span>`
    : `Final: ${botX.name} ${replay.totals.X} — ${replay.totals.Y} ${botY.name}. Step through to see why each order was won or lost.`;
  $('replayGrid').innerHTML = replaySteps.map((s, i) =>
    `<div class="cell ${s.winnerBot === 'X' ? 'winA' : s.winnerBot === 'Y' ? 'winB' : 'none'} ${i === replayCursor - 1 ? 'now' : ''}">
     #${s.index + 1}${s.half === 2 ? '′' : ''}<b>${s.bidX ?? '—'} : ${s.bidY ?? '—'}</b>${s.order.size}u ≤${s.order.ceiling}</div>`).join('');
}
function loadReplay() {
  replay = runDuel($('replaySeed').value || '42', botById($('replayX').value), botById($('replayY').value));
  replaySteps = stepsOf(replay);
  replayCursor = new URLSearchParams(location.search).get('shot') === 'replay' ? 23 : 0;
  renderReplay();
}
$('loadReplay').onclick = loadReplay;
$('replayFwd').onclick = () => { replayCursor = Math.min(60, replayCursor + 1); renderReplay(); };
$('replayBack').onclick = () => { replayCursor = Math.max(0, replayCursor - 1); renderReplay(); };
$('replayScrub').oninput = (e) => { replayCursor = Number(e.target.value); renderReplay(); };

// Leaderboard: round-robin, each pair both seat orders (the duel itself),
// seeds 1..20, league points 3/1/0 and average score.
function runLeague() {
  const table = new Map(BOTS.map((b) => [b.id, { bot: b, w: 0, d: 0, l: 0, pts: 0, score: 0, games: 0 }]));
  for (let i = 0; i < BOTS.length; i++) for (let j = i + 1; j < BOTS.length; j++) {
    for (let seed = 1; seed <= 20; seed++) {
      const log = runDuel(seed, BOTS[i], BOTS[j]);
      const a = table.get(BOTS[i].id), b = table.get(BOTS[j].id);
      a.games++; b.games++; a.score += log.totals.X; b.score += log.totals.Y;
      if (log.winner === 'draw') { a.d++; b.d++; a.pts++; b.pts++; }
      else if (log.winner === 'X') { a.w++; b.l++; a.pts += 3; }
      else { b.w++; a.l++; b.pts += 3; }
    }
  }
  const rows = [...table.values()].sort((a, b) => b.pts - a.pts || b.score - a.score);
  $('leagueTable').innerHTML = `<table><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>Points</th><th>Avg score</th></tr>
    ${rows.map((r, i) => `<tr class="${i === 0 ? 'top' : ''}"><td>${i + 1}</td><td>${r.bot.name}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.pts}</td><td>${(r.score / r.games).toFixed(1)}</td></tr>`).join('')}</table>`;
}
$('runLeague').onclick = runLeague;

// Version comparison: X and Y vs the same three opponents, same seeds.
function runCompare() {
  const base = botById($('cmpBase').value);
  const vx = botVariant(base, Number($('cmpX').value || 0), `${base.name} X`);
  const vy = botVariant(base, Number($('cmpY').value || 0), `${base.name} Y`);
  const opponents = BOTS.filter((b) => b.id !== base.id).slice(0, 3);
  let html = `<table><tr><th>Opponent</th><th>${vx.name}</th><th>${vy.name}</th><th>Difference (Y−X)</th></tr>`;
  const diffs = [];
  let sumX = 0, sumY = 0;
  for (const opp of opponents) {
    let sx = 0, sy = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const lx = runDuel(seed, vx, opp), ly = runDuel(seed, vy, opp);
      sx += lx.totals.X; sy += ly.totals.X;
      const ax = stepsOf(lx), ay = stepsOf(ly);
      ax.forEach((s, i) => {
        if (s.winnerBot !== ay[i].winnerBot || s.bidX !== ay[i].bidX) {
          diffs.push({ opp: opp.name, seed, step: s, other: ay[i] });
        }
      });
    }
    sumX += sx; sumY += sy;
    html += `<tr><td>${opp.name}</td><td>${sx}</td><td>${sy}</td><td>${sy - sx >= 0 ? '+' : ''}${sy - sx}</td></tr>`;
  }
  html += `<tr class="top"><td>Total (30 duels)</td><td>${sumX}</td><td>${sumY}</td><td>${sumY - sumX >= 0 ? '+' : ''}${sumY - sumX}</td></tr></table>`;
  $('compareOut').innerHTML = html;
  $('compareDiffs').innerHTML = `<h3>Orders where the result changed (${diffs.length})</h3>` +
    diffs.slice(0, 40).map((d) => `<div class="diff">vs ${d.opp}, seed ${d.seed}, playing ${d.step.half} order ${d.step.index + 1}
      (size ${d.step.order.size}, ceiling ${d.step.order.ceiling}): X bid ${d.step.bidX ?? 'pass'} → ${d.step.winnerBot ?? 'nobody'};
      Y bid ${d.other.bidX ?? 'pass'} → ${d.other.winnerBot ?? 'nobody'}.</div>`).join('');
}
$('runCompare').onclick = runCompare;

// Developer: export / import the full duel log as JSON, hash-verified.
$('exportLog').onclick = () => { $('logText').value = exportDuelLog(duel); $('importStatus').textContent = 'Exported.'; };
$('importLog').onclick = () => {
  try {
    const log = importDuelLog($('logText').value);
    duel = log; steps = stepsOf(log); cursor = 60; renderArena(); showScreen('arena');
    $('importStatus').textContent = `Verified hash ${log.hash}; loaded into Arena.`;
  } catch (err) { $('importStatus').textContent = `Import failed: ${err.message}`; }
};

// Keyboard shortcuts: Space steps the replay, R starts a fresh duel with a new seed.
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.code === 'Space') { e.preventDefault(); cursor = Math.min(60, cursor + 1); renderArena(); }
  if (e.key === 'r' || e.key === 'R') { $('seed').value = Math.floor(Math.random() * 1e9); newDuel(); }
});

newDuel(); loadReplay(); runLeague(); runCompare();
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'replay') showScreen('replay');
if (shot === 'league') showScreen('league');
if (shot === 'compare') showScreen('compare');
