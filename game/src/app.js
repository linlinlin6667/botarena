// BotArena screens, all driven by the real deterministic engine.
// Arena (animated duel), Replay (key moments), League (podium + table),
// Tournament (knockout bracket), Analytics (win matrix + Elo curves),
// Version compare, Developer (export/import). Sound is WebAudio-synthesised.
import { runDuel, exportDuelLog, importDuelLog } from './engine.js';
import { BOTS, botById, botVariant } from './bots.js';
import { runLeague, eloRatings, runTournament, keyMoments } from './stats.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const fillBots = (sel, value) => {
  sel.innerHTML = BOTS.map((b) => `<option value="${b.id}">${b.icon} ${b.name} — ${b.archetype}</option>`).join('');
  sel.value = value;
};
fillBots($('botX'), 'champion'); fillBots($('botY'), 'marge');
fillBots($('replayX'), 'taktik'); fillBots($('replayY'), 'oracle');
fillBots($('cmpBase'), 'taktik');

// ---------- sound (optional, off by default) ----------
let audio = null, soundOn = false;
function beep(freq, dur = 0.09, type = 'sine', gain = 0.05) {
  if (!soundOn) return;
  audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
}
const sfx = {
  winX: () => beep(660), winY: () => beep(440), pass: () => beep(220, 0.06, 'triangle', 0.03),
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.16, 'triangle', 0.07), i * 110)),
};
$('soundToggle').onclick = () => {
  soundOn = !soundOn;
  $('soundToggle').textContent = soundOn ? '🔊 Sound' : '🔇 Sound';
  if (soundOn) beep(880, 0.08, 'triangle');
};

// ---------- tabs ----------
const SCREENS = ['arena', 'replay', 'league', 'tournament', 'analytics', 'compare', 'dev'];
function showScreen(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === `screen-${name}`));
}
document.querySelectorAll('#tabs button').forEach((btn) => { btn.onclick = () => showScreen(btn.dataset.screen); });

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

// League form (win rate / Elo) shown on fighter and roster cards.
let formCache = null;
function botForm() {
  if (!formCache) {
    const { rows } = runLeague(BOTS, 20);
    const { rating } = eloRatings(BOTS, 20);
    formCache = new Map(rows.map((r, i) => [r.bot.id, {
      rank: i + 1, winRate: r.winRate, elo: Math.round(rating.get(r.bot.id)), avg: r.avgScore,
    }]));
  }
  return formCache;
}

function fighterCard(el, bot, score, cap, leading, pop) {
  const f = botForm().get(bot.id);
  el.style.setProperty('--bot', bot.color);
  el.classList.toggle('leading', leading);
  el.innerHTML = `<div class="avatar">${bot.icon}</div><h2>${bot.name}</h2>
    <div class="archetype">${bot.archetype}</div><div class="style">${bot.style}</div>
    <div class="score${pop ? ' pop' : ''}">${score}</div>
    <div class="bar"><i style="width:${(cap / 24) * 100}%"></i></div>
    <div class="cap">capacity ${cap} / 24</div>
    <div class="form">League #${f.rank} · win ${(f.winRate * 100).toFixed(0)}% · Elo ${f.elo}</div>`;
}

function sparks(winnerBot) {
  const fx = $('stageFx'); fx.innerHTML = '';
  const glyphs = winnerBot === 'X' ? ['✨', '⚡', '💠'] : winnerBot === 'Y' ? ['✨', '🔥', '💗'] : ['💨'];
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('span');
    s.className = 'spark'; s.textContent = glyphs[i % glyphs.length];
    s.style.left = `${winnerBot === 'Y' ? 72 : 24}%`; s.style.top = '38%';
    s.style.setProperty('--dx', `${(i - 5) * 26}px`);
    s.style.setProperty('--dy', `${-40 - (i % 4) * 26}px`);
    fx.appendChild(s);
  }
  setTimeout(() => { fx.innerHTML = ''; }, 1050);
}

function gridHTML(steps, cursor, moments) {
  const keyIdx = new Set(moments.map((m) => m.index));
  return steps.map((s, i) =>
    `<div class="cell ${s.winnerBot === 'X' ? 'winA' : s.winnerBot === 'Y' ? 'winB' : 'none'} ${i === cursor - 1 ? 'now' : ''} ${keyIdx.has(i) ? 'key' : ''} ${i >= cursor ? 'future' : ''}" data-step="${i + 1}" title="Order ${i + 1}">
     ${keyIdx.has(i) ? '⭐' : ''}#${s.index + 1}${s.half === 2 ? '′' : ''}<b>${s.bidX ?? '—'} : ${s.bidY ?? '—'}</b>${s.order.size}u ≤${s.order.ceiling}</div>`).join('');
}
function momentsHTML(moments, jump) {
  return moments.map((m) =>
    `<button class="moment" data-jump="${m.index + 1}">⭐ Order ${m.index + 1} — ${m.label}</button>`).join('');
}

// ---------- arena ----------
let duel = null, steps = [], cursor = 0, timer = null, duelMoments = [];
function renderArena(animate = false) {
  const botX = botById(duel.bots.X), botY = botById(duel.bots.Y);
  $('arenaMeta').textContent = `seed ${duel.seed} · log hash ${duel.hash}`;
  const cur = cursor > 0 ? steps[cursor - 1] : null;
  const sx = cur ? cur.scoreX : 0, sy = cur ? cur.scoreY : 0;
  fighterCard($('cardX'), botX, sx, cur ? cur.capX : 24, sx > sy, animate && cur?.winnerBot === 'X');
  fighterCard($('cardY'), botY, sy, cur ? cur.capY : 24, sy > sx, animate && cur?.winnerBot === 'Y');
  $('duelResult').textContent = cursor === 60
    ? (duel.winner === 'draw' ? `🤝 Draw ${duel.totals.X}–${duel.totals.Y}`
      : `🏆 ${duel.winner === 'X' ? botX.name : botY.name} wins ${duel.totals.X}–${duel.totals.Y}`)
    : '';
  $('momentum').textContent = cur && cursor < 60
    ? (sx === sy ? 'Dead level' : `${sx > sy ? botX.name : botY.name} leads by ${Math.abs(sx - sy)}`)
    : '';
  $('scrub').value = cursor;
  $('stepLabel').textContent = `order ${cursor} / 60`;
  $('orderNow').innerHTML = cur
    ? `<b>Playing ${cur.half}, order ${cur.index + 1}:</b> size ${cur.order.size}, ceiling ${cur.order.ceiling}, cost ${cur.order.cost}.
       ${botX.icon} ${botX.name} <span class="bid-chip ${cur.winnerBot === 'X' ? 'win' : ''}">${cur.bidX ?? 'pass'}</span>
       vs ${botY.icon} ${botY.name} <span class="bid-chip ${cur.winnerBot === 'Y' ? 'win' : ''}">${cur.bidY ?? 'pass'}</span>.
       <span class="why">${cur.why}</span>`
    : 'Press Play or Step to run the duel order by order. ⭐ marks the key moments.';
  $('orderGrid').innerHTML = gridHTML(steps, cursor, duelMoments);
  $('moments').innerHTML = momentsHTML(duelMoments);
  document.querySelectorAll('#orderGrid .cell').forEach((c) => { c.onclick = () => { cursor = Number(c.dataset.step); renderArena(); }; });
  document.querySelectorAll('#moments .moment').forEach((c) => { c.onclick = () => { cursor = Number(c.dataset.jump); renderArena(true); }; });
  if (animate && cur) {
    sparks(cur.winnerBot);
    if (cursor === 60) sfx.fanfare();
    else if (cur.winnerBot === 'X') sfx.winX();
    else if (cur.winnerBot === 'Y') sfx.winY();
    else sfx.pass();
  }
}
function newDuel() {
  stopPlay();
  duel = runDuel($('seed').value || '42', botById($('botX').value), botById($('botY').value));
  steps = stepsOf(duel);
  duelMoments = keyMoments(steps, duel.winner);
  cursor = params.get('shot') === 'arena' ? 37 : 0;
  renderArena();
}
function stopPlay() { if (timer) { clearInterval(timer); timer = null; $('playPause').textContent = '▶ Play'; } }
$('newDuel').onclick = newDuel;
$('swapBots').onclick = () => { const v = $('botX').value; $('botX').value = $('botY').value; $('botY').value = v; newDuel(); };
$('randomSeed').onclick = () => { $('seed').value = Math.floor(Math.random() * 1e9); newDuel(); };
$('botX').onchange = newDuel; $('botY').onchange = newDuel;
$('stepFwd').onclick = () => { cursor = Math.min(60, cursor + 1); renderArena(true); };
$('stepBack').onclick = () => { cursor = Math.max(0, cursor - 1); renderArena(); };
$('scrub').oninput = (e) => { cursor = Number(e.target.value); renderArena(); };
$('playPause').onclick = () => {
  if (timer) { stopPlay(); return; }
  if (cursor >= 60) cursor = 0;
  $('playPause').textContent = '⏸ Pause';
  timer = setInterval(() => {
    cursor = Math.min(60, cursor + 1); renderArena(true);
    if (cursor >= 60) stopPlay();
  }, Number($('speed').value));
};
$('speed').onchange = () => { if (timer) { $('playPause').click(); $('playPause').click(); } };

// Roster cards with live league form; click loads the bot into slot X.
function renderRoster() {
  const form = botForm();
  $('rosterGrid').innerHTML = BOTS.map((b) => {
    const f = form.get(b.id);
    return `<div class="bot-card" style="--bot:${b.color}" data-bot="${b.id}" title="Load ${b.name} into the arena">
      <div class="head"><span class="avatar">${b.icon}</span><div><h3>${b.name}</h3>
      <div class="archetype">${b.archetype}</div></div></div>
      <p>${b.style}</p><p class="counters">⚔️ ${b.counters}</p>
      <div class="stats"><span>League <b>#${f.rank}</b></span><span>Win <b>${(f.winRate * 100).toFixed(0)}%</b></span>
      <span>Elo <b>${f.elo}</b></span><span>Avg <b>${f.avg.toFixed(1)}</b></span></div></div>`;
  }).join('');
  document.querySelectorAll('.bot-card').forEach((c) => {
    c.onclick = () => { $('botX').value = c.dataset.bot; newDuel(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  });
}

// ---------- replay ----------
let replay = null, replaySteps = [], replayCursor = 0, replayTimer = null, replayMomentList = [];
function renderReplay() {
  const botX = botById(replay.bots.X), botY = botById(replay.bots.Y);
  $('replayMeta').textContent = `seed ${replay.seed} · log hash ${replay.hash}`;
  const cur = replayCursor > 0 ? replaySteps[replayCursor - 1] : null;
  $('replayScrub').value = replayCursor;
  $('replayLabel').textContent = `order ${replayCursor} / 60 · ${botX.name} ${cur ? cur.scoreX : 0} — ${cur ? cur.scoreY : 0} ${botY.name}`;
  $('replayNow').innerHTML = cur
    ? `<b>Playing ${cur.half}, order ${cur.index + 1}:</b> size ${cur.order.size}, ceiling ${cur.order.ceiling}, cost ${cur.order.cost}.
       ${botX.icon} ${botX.name} <span class="bid-chip ${cur.winnerBot === 'X' ? 'win' : ''}">${cur.bidX ?? 'pass'}</span> (capacity ${cur.capX}) ·
       ${botY.icon} ${botY.name} <span class="bid-chip ${cur.winnerBot === 'Y' ? 'win' : ''}">${cur.bidY ?? 'pass'}</span> (capacity ${cur.capY}).
       <span class="why">${cur.why}</span>`
    : `Final: ${botX.name} ${replay.totals.X} — ${replay.totals.Y} ${botY.name}. Step through to see why each order was won or lost.`;
  $('replayGrid').innerHTML = gridHTML(replaySteps, replayCursor, replayMomentList);
  $('replayMoments').innerHTML = momentsHTML(replayMomentList);
  document.querySelectorAll('#replayGrid .cell').forEach((c) => { c.onclick = () => { replayCursor = Number(c.dataset.step); renderReplay(); }; });
  document.querySelectorAll('#replayMoments .moment').forEach((c) => { c.onclick = () => { replayCursor = Number(c.dataset.jump); renderReplay(); }; });
}
function loadReplay() {
  replay = runDuel($('replaySeed').value || '42', botById($('replayX').value), botById($('replayY').value));
  replaySteps = stepsOf(replay);
  replayMomentList = keyMoments(replaySteps, replay.winner);
  replayCursor = params.get('shot') === 'replay' ? 23 : 0;
  renderReplay();
}
$('loadReplay').onclick = loadReplay;
$('replayFwd').onclick = () => { replayCursor = Math.min(60, replayCursor + 1); renderReplay(); };
$('replayBack').onclick = () => { replayCursor = Math.max(0, replayCursor - 1); renderReplay(); };
$('replayScrub').oninput = (e) => { replayCursor = Number(e.target.value); renderReplay(); };
$('replayKey').onclick = () => {
  const next = replayMomentList.find((m) => m.index + 1 > replayCursor) || replayMomentList[0];
  if (next) { replayCursor = next.index + 1; renderReplay(); }
};
$('replayPlay').onclick = () => {
  if (replayTimer) { clearInterval(replayTimer); replayTimer = null; $('replayPlay').textContent = '▶ Play'; return; }
  if (replayCursor >= 60) replayCursor = 0;
  $('replayPlay').textContent = '⏸ Pause';
  replayTimer = setInterval(() => {
    replayCursor = Math.min(60, replayCursor + 1); renderReplay();
    if (replayCursor >= 60) $('replayPlay').click();
  }, 450);
};

// ---------- league ----------
function renderLeague() {
  const { rows } = runLeague(BOTS, 20);
  const medals = ['🥇', '🥈', '🥉'];
  const order = [rows[1], rows[0], rows[2]];
  $('podium').innerHTML = order.map((r, i) => {
    const place = i === 1 ? 1 : i === 0 ? 2 : 3;
    return `<div class="step p${place}" style="--bot:${r.bot.color}">
      <div class="medal">${medals[place - 1]}</div><div class="avatar">${r.bot.icon}</div>
      <h3>${r.bot.name}</h3><div>${r.pts} pts · win ${(r.winRate * 100).toFixed(0)}%</div></div>`;
  }).join('');
  $('leagueTable').innerHTML = `<table><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>Win rate</th><th>Points</th><th>Avg score</th><th>Orders won</th></tr>
    ${rows.map((r, i) => `<tr class="${i === 0 ? 'top' : ''}"><td>${i + 1}</td>
      <td>${r.bot.icon} ${r.bot.name}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td>
      <td>${(r.winRate * 100).toFixed(0)}%<span class="winbar"><i style="width:${r.winRate * 100}%"></i></span></td>
      <td>${r.pts}</td><td>${r.avgScore.toFixed(1)}</td><td>${r.ordersWon}</td></tr>`).join('')}</table>`;
}
$('runLeague').onclick = renderLeague;

// ---------- tournament ----------
function renderTournament() {
  const { rounds, champion } = runTournament(BOTS);
  const names = ['Round of 16', 'Quarter-finals', 'Semi-finals', 'Final'];
  $('championBanner').textContent = `🏆 Champion: ${champion.icon} ${champion.name}`;
  $('bracket').innerHTML = rounds.map((round, ri) => `
    <div class="round"><h3>${names[ri] || `Round ${ri + 1}`}</h3>
    ${round.map((t) => `<div class="tie">
      ${[t.a, t.b].map((bot, k) => bot ? `<div class="row ${t.winner === bot ? 'winner' : 'loser'}">
        <span class="avatar">${bot.icon}</span><span>${bot.name}</span>
        <span class="pts">${t.bye ? 'bye' : k === 0 ? t.scoreA : t.scoreB}</span></div>`
        : '<div class="row loser"><span class="avatar">·</span><span>bye</span></div>').join('')}
    </div>`).join('')}</div>`).join('');
}
$('runTournament').onclick = renderTournament;

// ---------- analytics ----------
function renderAnalytics() {
  const { matrix } = runLeague(BOTS, 20);
  const head = `<tr><th></th>${BOTS.map((b) => `<th title="${b.name}">${b.icon}</th>`).join('')}</tr>`;
  const body = BOTS.map((a) => `<tr><th>${a.icon} ${a.name}</th>${BOTS.map((b) => {
    if (a.id === b.id) return '<td class="diag">—</td>';
    const m = matrix[a.id][b.id];
    const rate = (m.w + m.d * 0.5) / Math.max(1, m.w + m.d + m.l);
    const hue = Math.round(rate * 150); // red -> teal/green
    return `<td class="cellm" style="background:hsl(${hue} 75% ${28 + rate * 34}%)" title="${a.name} vs ${b.name}: ${m.w}W ${m.d}D ${m.l}L">${Math.round(rate * 100)}</td>`;
  }).join('')}</tr>`).join('');
  $('matrix').innerHTML = `<table class="matrix">${head}${body}</table>`;

  const { history } = eloRatings(BOTS, 20);
  const all = BOTS.flatMap((b) => history.get(b.id));
  const min = Math.min(...all) - 20, max = Math.max(...all) + 20;
  const W = 1080, H = 340, pad = 34;
  const lines = BOTS.map((b) => {
    const pts = history.get(b.id).map((v, i, arr) =>
      `${(pad + (i / (arr.length - 1)) * (W - pad * 2)).toFixed(1)},${(H - pad - ((v - min) / (max - min)) * (H - pad * 2)).toFixed(1)}`).join(' ');
    const last = history.get(b.id).at(-1);
    return `<polyline points="${pts}" fill="none" stroke="${b.color}" stroke-width="2.6" stroke-linejoin="round" opacity="0.92"><title>${b.name} Elo ${last}</title></polyline>`;
  }).join('');
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const y = H - pad - f * (H - pad * 2), v = Math.round(min + f * (max - min));
    return `<line x1="${pad}" y1="${y}" x2="${W - pad}" y2="${y}" stroke="#2c3468" stroke-dasharray="4 5"/>
      <text x="2" y="${y + 4}" fill="#9aa3c7" font-size="12">${v}</text>`;
  }).join('');
  $('eloChart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Elo rating curves">${grid}${lines}</svg>`;
  $('eloLegend').innerHTML = BOTS.map((b) =>
    `<span><i style="background:${b.color}"></i>${b.icon} ${b.name} ${history.get(b.id).at(-1)}</span>`).join('');
}
$('runAnalytics').onclick = renderAnalytics;

// ---------- version compare ----------
function runCompare() {
  const base = botById($('cmpBase').value);
  const vx = botVariant(base, Number($('cmpX').value || 0), `${base.name} X`);
  const vy = botVariant(base, Number($('cmpY').value || 0), `${base.name} Y`);
  const opponents = BOTS.filter((b) => b.id !== base.id).slice(0, 4);
  let html = `<table><tr><th>Opponent</th><th>${vx.name}</th><th>${vy.name}</th><th>Difference (Y−X)</th></tr>`;
  const diffs = [];
  let sumX = 0, sumY = 0;
  for (const opp of opponents) {
    let sx = 0, sy = 0;
    for (let seed = 1; seed <= 15; seed++) {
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
    html += `<tr><td>${opp.icon} ${opp.name}</td><td>${sx}</td><td>${sy}</td><td>${sy - sx >= 0 ? '+' : ''}${sy - sx}</td></tr>`;
  }
  html += `<tr class="top"><td>Total (60 duels)</td><td>${sumX}</td><td>${sumY}</td><td>${sumY - sumX >= 0 ? '+' : ''}${sumY - sumX}</td></tr></table>`;
  $('compareOut').innerHTML = html;
  $('compareDiffs').innerHTML = `<h3>Orders where the result changed (${diffs.length})</h3>` +
    diffs.slice(0, 40).map((d) => `<div class="diff">vs ${d.opp}, seed ${d.seed}, playing ${d.step.half} order ${d.step.index + 1}
      (size ${d.step.order.size}, ceiling ${d.step.order.ceiling}): X bid ${d.step.bidX ?? 'pass'} → ${d.step.winnerBot ?? 'nobody'};
      Y bid ${d.other.bidX ?? 'pass'} → ${d.other.winnerBot ?? 'nobody'}.</div>`).join('');
}
$('runCompare').onclick = runCompare;

// ---------- developer ----------
$('exportLog').onclick = () => { $('logText').value = exportDuelLog(duel); $('importStatus').textContent = 'Exported.'; };
$('importLog').onclick = () => {
  try {
    const log = importDuelLog($('logText').value);
    duel = log; steps = stepsOf(log); duelMoments = keyMoments(steps, log.winner); cursor = 60;
    renderArena(); showScreen('arena');
    $('importStatus').textContent = `Verified hash ${log.hash}; loaded into Arena.`;
  } catch (err) { $('importStatus').textContent = `Import failed: ${err.message}`; }
};

// ---------- keyboard ----------
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.code === 'Space') { e.preventDefault(); $('playPause').click(); }
  else if (e.key === 'ArrowRight') $('stepFwd').click();
  else if (e.key === 'ArrowLeft') $('stepBack').click();
  else if (e.key === 'r' || e.key === 'R') $('randomSeed').click();
  else if (e.key === 'm' || e.key === 'M') $('soundToggle').click();
  else if (/^[1-7]$/.test(e.key)) showScreen(SCREENS[Number(e.key) - 1]);
});

// ---------- boot (screenshot deep-links: ?shot=arena|replay|league|tournament|analytics|compare) ----------
newDuel(); loadReplay(); renderRoster(); renderLeague(); renderTournament(); renderAnalytics(); runCompare();
const shot = params.get('shot');
if (shot) document.querySelectorAll('.screen').forEach((s) => { s.style.animation = 'none'; });
if (shot && SCREENS.includes(shot)) showScreen(shot);
if (shot === 'league') window.scrollTo(0, 0);
