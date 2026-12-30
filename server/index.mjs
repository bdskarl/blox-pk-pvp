import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { URL } from 'node:url';
import { WebSocketServer } from 'ws';
import { RankingStore } from './store.mjs';
import { StatsStore } from './statsStore.mjs';
import {
  AdStore,
  SLOT_PRICING,
  extractPaidWebhookInfo,
  notifyDiscord,
  verifyMoRWebhookSignature,
} from './adStore.mjs';
import { createPaddleTransaction, getPaddlePublicConfig } from './paddle.mjs';
import { getSupabaseStatus, pingSupabase } from './supabaseDb.mjs';
import {
  renderPricingPage,
  renderPrivacyPage,
  renderRefundPage,
  renderTermsPage,
} from './legalPages.mjs';
import { createServerBot, getBotTaunt, pickBotWorldMove } from './botEngine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_KEY = (process.env.ADMIN_KEY || 'bloxpk-admin').trim();

function isValidAdminKey(provided) {
  const candidate = String(provided || '').trim();
  if (!candidate || !ADMIN_KEY) return false;
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(ADMIN_KEY, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
const PAYMENT_WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || '';
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || '';
const TURN_SECONDS = 10;
const BASE_ROUNDS = 5;
const BOT_FALLBACK_MS = 3500;
const DIRS = ['left', 'center', 'right'];

const store = new RankingStore();
const adStore = new AdStore();
const statsStore = new StatsStore();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

// Connected clients map: ws -> ClientSession
const clients = new Map();
// Quick-match waiting queue: Array<{ ws, timer }>
const matchQueue = [];
// Private invite rooms: code -> { code, hostWs, createdAt }
const inviteRooms = new Map();
// Active matches: matchId -> MatchState
const activeMatches = new Map();

function send(ws, type, payload = {}) {
  if (!ws || ws.readyState !== 1) return;
  ws.send(JSON.stringify({ type, ...payload }));
}

function broadcastServerState() {
  const champion = store.getChampion();
  const payload = {
    onlineCount: clients.size,
    activeMatches: activeMatches.size,
    leaderboardAll: store.getLeaderboard('all', 12),
    leaderboardDaily: store.getLeaderboard('daily', 12),
    champion,
    adBoards: adStore.getFullBoards(champion),
    adSummary: adStore.getAnalyticsSummary(),
  };
  for (const ws of clients.keys()) {
    send(ws, 'server_state', payload);
  }
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const raw = await readRawBody(req);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON body');
  }
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return inviteRooms.has(code) ? generateRoomCode() : code;
}

function removeFromQueue(ws) {
  const idx = matchQueue.findIndex((q) => q.ws === ws);
  if (idx !== -1) {
    clearTimeout(matchQueue[idx].timer);
    matchQueue.splice(idx, 1);
  }
}

function removeHostedRooms(ws) {
  for (const [code, room] of inviteRooms.entries()) {
    if (room.hostWs === ws) {
      inviteRooms.delete(code);
    }
  }
}

function checkEarlyWinner(p0Shots, p1Shots) {
  const g0 = p0Shots.filter((x) => x === 'goal').length;
  const g1 = p1Shots.filter((x) => x === 'goal').length;
  const t0 = p0Shots.length;
  const t1 = p1Shots.length;

  if (t0 <= BASE_ROUNDS && t1 <= BASE_ROUNDS) {
    const r0 = BASE_ROUNDS - t0;
    const r1 = BASE_ROUNDS - t1;
    if (g0 > g1 + r1) return 0;
    if (g1 > g0 + r0) return 1;
    if (t0 === BASE_ROUNDS && t1 === BASE_ROUNDS && g0 !== g1) {
      return g0 > g1 ? 0 : 1;
    }
    return null;
  }
  if (t0 === t1 && g0 !== g1) {
    return g0 > g1 ? 0 : 1;
  }
  return null;
}

function createParticipant(session, isBot = false, botData = null) {
  if (isBot && botData) {
    return {
      ws: null,
      isBot: true,
      botData,
      name: botData.name,
      country: botData.country || 'BR',
      elo: botData.elo,
      streak: botData.streak,
      motto: botData.motto,
      jerseyColor: botData.jerseyColor,
      jerseyNumber: botData.jerseyNumber || '7',
      lang: 'en',
      shots: [],
      pick: null,
      locked: false,
    };
  }
  const profile = store.getOrCreatePlayer(
    session.name,
    session.motto,
    session.country,
    session.jerseyColor,
    session.jerseyNumber,
  );
  return {
    ws: session.ws,
    isBot: false,
    botData: null,
    name: profile.name,
    country: profile.country || 'KR',
    elo: profile.elo,
    streak: profile.streak,
    motto: profile.motto,
    jerseyColor: profile.jerseyColor || '#2563eb',
    jerseyNumber: profile.jerseyNumber || '10',
    lang: session.lang || 'en',
    shots: [],
    pick: null,
    locked: false,
  };
}

function getParticipantHistories(p) {
  if (p.isBot) {
    return { kickHistory: [...p.botData.kickHistory], keepHistory: [...p.botData.keepHistory] };
  }
  const prof = store.getOrCreatePlayer(p.name);
  return { kickHistory: [...prof.kickHistory], keepHistory: [...prof.keepHistory] };
}

function startMatch(sessionA, sessionB, isBotMatch = false, roomCode = null) {
  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const p0 = createParticipant(sessionA, false);
  const p1 = isBotMatch
    ? createParticipant(null, true, createServerBot())
    : createParticipant(sessionB, false);

  const match = {
    id: matchId,
    isBotMatch,
    roomCode,
    players: [p0, p1],
    turnIndex: 0,
    timeLeft: TURN_SECONDS,
    phase: 'choosing',
    tickInterval: null,
    botTimers: [],
    resolveTimeout: null,
    nextTurnTimeout: null,
  };

  activeMatches.set(matchId, match);
  sessionA.matchId = matchId;
  sessionA.seat = 0;
  if (sessionB) {
    sessionB.matchId = matchId;
    sessionB.seat = 1;
  }

  // Record real stadium ad-board impressions for every human viewer entering a match
  adStore.recordImpressions(isBotMatch ? 1 : 2);

  const h0 = getParticipantHistories(p0);
  const h1 = getParticipantHistories(p1);

  [0, 1].forEach((seat) => {
    const self = match.players[seat];
    const opp = match.players[1 - seat];
    if (!self.ws) return;
    const selfHist = seat === 0 ? h0 : h1;
    const oppHist = seat === 0 ? h1 : h0;
    send(self.ws, 'match_start', {
      matchId,
      isBot: isBotMatch,
      roomCode,
      yourSeat: seat,
      yourRole: seat === 0 ? 'kicker' : 'keeper',
      turnIndex: 0,
      roundNumber: 1,
      timeLeft: TURN_SECONDS,
      yourProfile: {
        name: self.name,
        country: self.country,
        elo: self.elo,
        streak: self.streak,
        jerseyColor: self.jerseyColor,
        jerseyNumber: self.jerseyNumber || '10',
        kickHistory: selfHist.kickHistory,
        keepHistory: selfHist.keepHistory,
      },
      opponent: {
        name: opp.name,
        country: opp.country,
        elo: opp.elo,
        streak: opp.streak,
        motto: opp.motto,
        jerseyColor: opp.jerseyColor,
        jerseyNumber: opp.jerseyNumber || '7',
        isBot: opp.isBot,
        kickHistory: oppHist.kickHistory,
        keepHistory: oppHist.keepHistory,
      },
    });
  });

  beginTurn(match, true);
  broadcastServerState();
}

function clearMatchTimers(match) {
  if (match.tickInterval) clearInterval(match.tickInterval);
  if (match.resolveTimeout) clearTimeout(match.resolveTimeout);
  if (match.nextTurnTimeout) clearTimeout(match.nextTurnTimeout);
  for (const t of match.botTimers) clearTimeout(t);
  match.tickInterval = null;
  match.resolveTimeout = null;
  match.nextTurnTimeout = null;
  match.botTimers = [];
}

function beginTurn(match, isFirstTurn = false) {
  clearMatchTimers(match);
  match.phase = 'choosing';
  match.timeLeft = TURN_SECONDS;
  match.players[0].pick = null;
  match.players[0].locked = false;
  match.players[1].pick = null;
  match.players[1].locked = false;

  const kickerSeat = match.turnIndex % 2;
  const roundNumber = Math.floor(match.turnIndex / 2) + 1;

  if (!isFirstTurn) {
    // Count another verified exposure on each kicker turn (when goal + LED boards are center-screen!)
    adStore.recordImpressions(1);
    const h0 = getParticipantHistories(match.players[0]);
    const h1 = getParticipantHistories(match.players[1]);
    [0, 1].forEach((seat) => {
      const self = match.players[seat];
      if (!self.ws) return;
      const selfHist = seat === 0 ? h0 : h1;
      const oppHist = seat === 0 ? h1 : h0;
      send(self.ws, 'turn_start', {
        turnIndex: match.turnIndex,
        roundNumber,
        yourRole: seat === kickerSeat ? 'kicker' : 'keeper',
        timeLeft: TURN_SECONDS,
        yourKickHistory: selfHist.kickHistory,
        yourKeepHistory: selfHist.keepHistory,
        opponentKickHistory: oppHist.kickHistory,
        opponentKeepHistory: oppHist.keepHistory,
      });
    });
  }

  if (match.isBotMatch) {
    const bot = match.players[1];
    const human = match.players[0];
    const botRole = kickerSeat === 1 ? 'kicker' : 'keeper';

    const tauntT = setTimeout(() => {
      if (match.phase !== 'choosing') return;
      const humanSess = human.ws ? clients.get(human.ws) : null;
      const humanLang = humanSess?.lang || human.lang || 'en';
      send(human.ws, 'opponent_taunt', { text: getBotTaunt(botRole, undefined, humanLang) });
    }, 1800 + Math.random() * 2500);
    match.botTimers.push(tauntT);

    const lockT = setTimeout(() => {
      if (match.phase !== 'choosing' || bot.locked) return;
      const humanHist = getParticipantHistories(human);
      const oppHistForBot = botRole === 'keeper' ? humanHist.kickHistory : humanHist.keepHistory;
      bot.pick = pickBotWorldMove(bot.botData, botRole, oppHistForBot);
      bot.locked = true;
      send(human.ws, 'opponent_locked', {});
      checkBothLocked(match);
    }, 2800 + Math.random() * 3200);
    match.botTimers.push(lockT);
  }

  match.tickInterval = setInterval(() => {
    if (match.phase !== 'choosing') return;
    match.timeLeft -= 1;
    [0, 1].forEach((seat) => {
      send(match.players[seat].ws, 'timer_tick', { timeLeft: Math.max(0, match.timeLeft) });
    });
    if (match.timeLeft <= 0) {
      resolveTurn(match);
    }
  }, 1000);
}

function checkBothLocked(match) {
  if (match.phase !== 'choosing') return;
  const p0 = match.players[0];
  const p1 = match.players[1];

  if (match.isBotMatch && p0.locked && !p1.locked) {
    const bot = p1;
    const kickerSeat = match.turnIndex % 2;
    const botRole = kickerSeat === 1 ? 'kicker' : 'keeper';
    const rushT = setTimeout(() => {
      if (match.phase !== 'choosing' || bot.locked) return;
      const humanHist = getParticipantHistories(p0);
      const oppHistForBot = botRole === 'keeper' ? humanHist.kickHistory : humanHist.keepHistory;
      bot.pick = pickBotWorldMove(bot.botData, botRole, oppHistForBot);
      bot.locked = true;
      send(p0.ws, 'opponent_locked', {});
      checkBothLocked(match);
    }, 650);
    match.botTimers.push(rushT);
    return;
  }

  if (p0.locked && p1.locked) {
    clearMatchTimers(match);
    match.resolveTimeout = setTimeout(() => {
      if (match.phase === 'choosing') resolveTurn(match);
    }, 420);
  }
}

function resolveTurn(match) {
  if (match.phase !== 'choosing') return;
  clearMatchTimers(match);
  match.phase = 'animating';

  const kickerSeat = match.turnIndex % 2;
  const keeperSeat = 1 - kickerSeat;
  const kicker = match.players[kickerSeat];
  const keeper = match.players[keeperSeat];

  if (!kicker.pick) {
    if (kicker.isBot) {
      const h = getParticipantHistories(keeper);
      kicker.pick = pickBotWorldMove(kicker.botData, 'kicker', h.keepHistory);
    } else {
      kicker.pick = DIRS[Math.floor(Math.random() * DIRS.length)];
    }
  }
  if (!keeper.pick) {
    if (keeper.isBot) {
      const h = getParticipantHistories(kicker);
      keeper.pick = pickBotWorldMove(keeper.botData, 'keeper', h.kickHistory);
    } else {
      keeper.pick = DIRS[Math.floor(Math.random() * DIRS.length)];
    }
  }

  const kickerWorldDir = kicker.pick;
  const keeperWorldDir = keeper.pick;
  const outcome = kickerWorldDir === keeperWorldDir ? 'saved' : 'goal';

  if (kicker.isBot) kicker.botData.kickHistory.push(kickerWorldDir);
  else store.recordMove(kicker.name, 'kicker', kickerWorldDir);

  if (keeper.isBot) keeper.botData.keepHistory.push(keeperWorldDir);
  else store.recordMove(keeper.name, 'keeper', keeperWorldDir);

  kicker.shots.push(outcome);

  const winnerSeat = checkEarlyWinner(match.players[0].shots, match.players[1].shots);
  const roundNumber = Math.floor(match.turnIndex / 2) + 1;

  [0, 1].forEach((seat) => {
    const self = match.players[seat];
    const opp = match.players[1 - seat];
    send(self.ws, 'turn_result', {
      turnIndex: match.turnIndex,
      roundNumber,
      kickerWorldDir,
      keeperWorldDir,
      outcome,
      yourRole: seat === kickerSeat ? 'kicker' : 'keeper',
      yourShots: self.shots,
      opponentShots: opp.shots,
      nextAction: winnerSeat !== null ? 'match_over' : 'next_turn',
    });
  });

  match.nextTurnTimeout = setTimeout(() => {
    if (!activeMatches.has(match.id)) return;
    if (winnerSeat !== null) {
      endMatch(match, winnerSeat, 'normal');
    } else {
      match.turnIndex += 1;
      beginTurn(match, false);
    }
  }, 3250);
}

function endMatch(match, winnerSeat, reason = 'normal') {
  clearMatchTimers(match);
  activeMatches.delete(match.id);

  const loserSeat = 1 - winnerSeat;
  const winner = match.players[winnerSeat];
  const loser = match.players[loserSeat];

  const botElo = winner.isBot ? winner.elo : loser.isBot ? loser.elo : 1520;
  const eloRes = store.recordMatchOutcome(
    winner.name,
    loser.name,
    winner.isBot,
    loser.isBot,
    botElo,
  );

  const scores = [
    match.players[0].shots.filter((x) => x === 'goal').length,
    match.players[1].shots.filter((x) => x === 'goal').length,
  ];

  statsStore.recordMatchCompleted({
    p1Name: match.players[0].name,
    p1Country: match.players[0].country,
    p2Name: match.players[1].name,
    p2Country: match.players[1].country,
    isBot: match.isBotMatch,
    scoreText: `${scores[0]}:${scores[1]}`,
    winnerName: winner.name,
    reason,
  });

  [0, 1].forEach((seat) => {
    const self = match.players[seat];
    if (!self.ws) return;
    const sess = clients.get(self.ws);
    if (sess) {
      sess.matchId = null;
      sess.seat = null;
    }
    const won = seat === winnerSeat;
    const updatedProf = won ? eloRes.winnerProfile : eloRes.loserProfile;
    send(self.ws, 'match_over', {
      winner: won ? 'you' : 'opponent',
      yourScore: scores[seat],
      opponentScore: scores[1 - seat],
      eloDelta: won ? eloRes.winDelta : eloRes.loseDelta,
      newElo: updatedProf ? updatedProf.elo : self.elo,
      newStreak: updatedProf ? updatedProf.streak : 0,
      newWins: updatedProf ? updatedProf.wins : 0,
      newLosses: updatedProf ? updatedProf.losses : 0,
      reason,
    });
  });

  broadcastServerState();
}

function handlePlayerLeaveMatch(ws) {
  const sess = clients.get(ws);
  if (!sess || !sess.matchId) return;
  const match = activeMatches.get(sess.matchId);
  sess.matchId = null;
  if (!match) return;
  const leaverSeat = sess.seat;
  sess.seat = null;
  const otherSeat = 1 - leaverSeat;
  endMatch(match, otherSeat, 'opponent_left');
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Frontend build (dist/) not found. Run npm run build.' }));
    return;
  }

  let safePath = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  fs.createReadStream(filePath).pipe(res);
}

// Unified HTTP Server: REST API + Production Static SPA Hosting
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Key');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  // Serve Paddle domain-approval legal & pricing pages directly (SSR HTML, zero JS required)
  if (req.method === 'GET') {
    if (url.pathname === '/pricing') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(renderPricingPage());
      return;
    }
    if (url.pathname === '/terms') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(renderTermsPage());
      return;
    }
    if (url.pathname === '/privacy') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(renderPrivacyPage());
      return;
    }
    if (url.pathname === '/refund') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(renderRefundPage());
      return;
    }
  }

  if (url.pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    try {
      if (url.pathname === '/api/health' && req.method === 'GET') {
        const dbAlive = await pingSupabase();
        res.end(JSON.stringify({
          ok: true,
          onlineCount: clients.size,
          activeMatches: activeMatches.size,
          queued: matchQueue.length,
          adSummary: adStore.getAnalyticsSummary(),
          supabase: { ...getSupabaseStatus(), pingOk: dbAlive },
        }));
        return;
      }

      if (url.pathname === '/api/leaderboard' && req.method === 'GET') {
        const tab = url.searchParams.get('tab') === 'daily' ? 'daily' : 'all';
        res.end(JSON.stringify({
          tab,
          leaderboard: store.getLeaderboard(tab, 20),
          champion: store.getChampion(),
        }));
        return;
      }

      if (url.pathname === '/api/profile' && req.method === 'GET') {
        const name = url.searchParams.get('name');
        if (!name) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'name required' }));
          return;
        }
        res.end(JSON.stringify({ profile: store.getOrCreatePlayer(name) }));
        return;
      }

      // === AD MONETIZATION & ANALYTICS ENDPOINTS ===
      if (url.pathname === '/api/ads' && req.method === 'GET') {
        const champion = store.getChampion();
        res.end(JSON.stringify({
          boards: adStore.getFullBoards(champion),
          pricing: SLOT_PRICING,
          summary: adStore.getAnalyticsSummary(),
        }));
        return;
      }

      // === PAYMENT PUBLIC CONFIG (safe Paddle client token + env) ===
      if (url.pathname === '/api/payments/config' && req.method === 'GET') {
        res.end(JSON.stringify(getPaddlePublicConfig()));
        return;
      }

      if (url.pathname === '/api/ads/submit' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const submission = adStore.submitAdRequest(body);

        // If Paddle Billing API key is configured, create dynamic Transaction for exact USD amount!
        let paddleTransactionId = null;
        if (process.env.PADDLE_API_KEY) {
          try {
            const txn = await createPaddleTransaction({
              submissionId: submission.id,
              slotId: submission.slotId,
              slotLabel: submission.slotLabel,
              brandName: submission.brandName,
              days: submission.days,
              totalPriceUsd: submission.totalPriceUsd,
              customerEmail: submission.contact,
            });
            if (txn?.transactionId) {
              paddleTransactionId = txn.transactionId;
              submission.paddleTransactionId = txn.transactionId;
              submission.paymentProvider = 'paddle';
              submission.paymentStatus = 'awaiting_payment';
              if (txn.checkoutUrl) submission.checkoutUrl = txn.checkoutUrl;
              adStore.save();
            }
          } catch (paddleErr) {
            console.error('[paddle] createTransaction error:', paddleErr);
          }
        }

        broadcastServerState();
        notifyDiscord(
          DISCORD_WEBHOOK_URL,
          `📢 **New LED Ad Booking** (${submission.slotLabel})\nBrand: **${submission.brandName}** — "${submission.tagline}"\nPrice: **$${submission.totalPriceUsd}** (${submission.days}d) · Payment: \`${submission.paymentStatus}\`\nID: \`${submission.id}\``,
        );
        res.statusCode = 201;
        res.end(JSON.stringify({ ok: true, submission, paddleTransactionId }));
        return;
      }

      if (url.pathname === '/api/ads/report' && req.method === 'GET') {
        const id = url.searchParams.get('id');
        if (!id) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'id required' }));
          return;
        }
        const report = adStore.getSubmissionReport(id);
        if (!report) {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'Report not found' }));
          return;
        }
        res.end(JSON.stringify(report));
        return;
      }

      // === UNIVERSAL GLOBAL MoR PAYMENT WEBHOOK (Polar.sh / Creem.io / Paddle) ===
      if (url.pathname === '/api/webhooks/payment' && req.method === 'POST') {
        const rawBody = await readRawBody(req);
        if (!verifyMoRWebhookSignature(rawBody, req.headers, PAYMENT_WEBHOOK_SECRET)) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: 'Invalid webhook signature' }));
          return;
        }
        const event = JSON.parse(rawBody || '{}');
        const info = extractPaidWebhookInfo(event);
        if (info.paid && info.submissionId) {
          const paidSub = adStore.markSubmissionPaid(info.submissionId, info.orderId, info.provider);
          if (paidSub) {
            broadcastServerState();
            notifyDiscord(
              DISCORD_WEBHOOK_URL,
              `💰 **PAID via ${info.provider.toUpperCase()}!**\nBrand: **${paidSub.brandName}** ($${paidSub.totalPriceUsd} / ${paidSub.days}d)\nSlot: ${paidSub.slotLabel}\nOrder: \`${info.orderId}\` · Ready for 1-click Admin Approval!`,
            );
          }
        }
        res.end(JSON.stringify({ received: true, parsed: info }));
        return;
      }

      if (url.pathname === '/api/ads/click' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const updated = adStore.recordClick(body.slotId);
        broadcastServerState();
        res.end(JSON.stringify({ ok: Boolean(updated), slot: updated, summary: adStore.getAnalyticsSummary() }));
        return;
      }

      // === ADMIN MODERATION ENDPOINTS ===
      if (url.pathname === '/api/admin/ads' && req.method === 'GET') {
        const key = req.headers['x-admin-key'];
        if (!isValidAdminKey(key)) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: '관리자 키가 올바르지 않습니다.' }));
          return;
        }
        const onlineUsers = Array.from(clients.values()).map((c) => ({
          name: c.name,
          country: c.country || 'KR',
          inMatch: Boolean(c.matchId),
        }));
        res.end(JSON.stringify({
          slots: adStore.slots,
          submissions: adStore.submissions,
          summary: adStore.getAnalyticsSummary(),
          stats: statsStore.getAdminSnapshot({
            onlineCount: clients.size,
            activeMatches: activeMatches.size,
            queued: matchQueue.length,
            onlineUsers,
            totalPlayersCount: Object.keys(store.players).length,
            supabase: getSupabaseStatus(),
          }),
        }));
        return;
      }

      if (url.pathname === '/api/admin/ads/review' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const key = req.headers['x-admin-key'] || body.adminKey;
        if (!isValidAdminKey(key)) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: '관리자 키가 올바르지 않습니다.' }));
          return;
        }
        const submission = adStore.reviewSubmission(body.submissionId, body.action);
        // Immediately push new 3D LED ad boards to every connected stadium!
        broadcastServerState();
        res.end(JSON.stringify({
          ok: true,
          submission,
          boards: adStore.getFullBoards(store.getChampion()),
          summary: adStore.getAnalyticsSummary(),
        }));
        return;
      }

      if (url.pathname === '/api/admin/ads/slot' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const key = req.headers['x-admin-key'] || body.adminKey;
        if (!isValidAdminKey(key)) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: '관리자 키가 올바르지 않습니다.' }));
          return;
        }
        const slot = adStore.updateSlotDirect(body.slotId, body);
        broadcastServerState();
        res.end(JSON.stringify({ ok: true, slot, boards: adStore.getFullBoards(store.getChampion()) }));
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'API endpoint not found' }));
    } catch (err) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Bad Request' }));
    }
    return;
  }

  // Serve built SPA frontend in production (single-port deployment!)
  serveStatic(req, res, url.pathname);
});

// WebSocket Server mounted on /ws
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  const session = {
    ws,
    name: `STRIKER_${Math.floor(100 + Math.random() * 900)}`,
    country: 'KR',
    motto: 'Mind game champion',
    jerseyColor: '#2563eb',
    jerseyNumber: '10',
    lang: 'en',
    matchId: null,
    seat: null,
  };
  clients.set(ws, session);
  const rawIp = req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || '';
  statsStore.recordVisit(rawIp, clients.size);
  broadcastServerState();

  const applySessionIdentity = (msg) => {
    if (msg.name) session.name = String(msg.name).trim().slice(0, 14) || session.name;
    if (msg.motto) session.motto = String(msg.motto).trim().slice(0, 22) || session.motto;
    if (msg.country) session.country = String(msg.country).trim().toUpperCase().slice(0, 2) || session.country;
    if (typeof msg.jerseyColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.jerseyColor.trim())) {
      session.jerseyColor = msg.jerseyColor.trim();
    }
    if (msg.jerseyNumber !== undefined && msg.jerseyNumber !== null) {
      const digits = String(msg.jerseyNumber).replace(/[^0-9]/g, '').slice(0, 2);
      if (digits.length > 0) session.jerseyNumber = digits;
    }
    if (msg.lang === 'en' || msg.lang === 'vi' || msg.lang === 'ko') {
      session.lang = msg.lang;
    }
  };

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const type = msg.type;

    if (type === 'hello') {
      applySessionIdentity(msg);
      const profile = store.getOrCreatePlayer(
        session.name,
        session.motto,
        session.country,
        session.jerseyColor,
        session.jerseyNumber,
      );
      send(ws, 'profile_sync', { profile });
      broadcastServerState();
      return;
    }

    if (type === 'quick_match') {
      applySessionIdentity(msg);
      handlePlayerLeaveMatch(ws);
      removeFromQueue(ws);
      removeHostedRooms(ws);

      if (matchQueue.length > 0) {
        const waiting = matchQueue.shift();
        clearTimeout(waiting.timer);
        const oppSession = clients.get(waiting.ws);
        if (oppSession && waiting.ws.readyState === 1 && waiting.ws !== ws) {
          send(waiting.ws, 'match_status', { status: 'found', opponentName: session.name, message: `Live PvP matched! vs ${session.name}` });
          send(ws, 'match_status', { status: 'found', opponentName: oppSession.name, message: `Live PvP matched! vs ${oppSession.name}` });
          setTimeout(() => startMatch(oppSession, session, false, null), 600);
          return;
        }
      }

      send(ws, 'match_status', {
        status: 'searching',
        message: 'Searching for live PvP opponent... (Smart AI in 3.5s)',
      });
      const timer = setTimeout(() => {
        removeFromQueue(ws);
        if (ws.readyState !== 1 || session.matchId) return;
        send(ws, 'match_status', { status: 'bot_fallback', message: 'Smart pattern AI opponent found! Entering stadium...' });
        setTimeout(() => {
          if (ws.readyState === 1 && !session.matchId) {
            startMatch(session, null, true, null);
          }
        }, 500);
      }, BOT_FALLBACK_MS);

      matchQueue.push({ ws, timer });
      return;
    }

    if (type === 'cancel_match') {
      removeFromQueue(ws);
      removeHostedRooms(ws);
      send(ws, 'match_status', { status: 'cancelled', message: 'Matchmaking cancelled' });
      return;
    }

    if (type === 'create_room') {
      applySessionIdentity(msg);
      handlePlayerLeaveMatch(ws);
      removeFromQueue(ws);
      removeHostedRooms(ws);

      const code = generateRoomCode();
      inviteRooms.set(code, { code, hostWs: ws, createdAt: Date.now() });
      send(ws, 'room_created', { code });
      return;
    }

    if (type === 'join_room') {
      applySessionIdentity(msg);
      const code = String(msg.code || '').trim().toUpperCase();
      const room = inviteRooms.get(code);
      if (!room || room.hostWs.readyState !== 1) {
        inviteRooms.delete(code);
        send(ws, 'room_error', { errorCode: 'not_found', roomCode: code, message: `Room [${code}] not found or already closed.` });
        return;
      }
      if (room.hostWs === ws) {
        send(ws, 'room_error', { errorCode: 'self_join', roomCode: code, message: 'Open the invite link in another browser or send it to a friend.' });
        return;
      }
      inviteRooms.delete(code);
      const hostSession = clients.get(room.hostWs);
      if (!hostSession) {
        send(ws, 'room_error', { errorCode: 'host_left', roomCode: code, message: 'The room host disconnected.' });
        return;
      }
      send(room.hostWs, 'match_status', { status: 'found', opponentName: session.name, message: `Friend (${session.name}) joined! Match starting!` });
      send(ws, 'match_status', { status: 'found', opponentName: hostSession.name, message: `Joined ${hostSession.name}'s room! Match starting!` });
      setTimeout(() => startMatch(hostSession, session, false, code), 500);
      return;
    }

    if (type === 'pick') {
      if (!session.matchId) return;
      const match = activeMatches.get(session.matchId);
      if (!match || match.phase !== 'choosing') return;
      const dir = msg.direction;
      if (!DIRS.includes(dir)) return;

      const player = match.players[session.seat];
      if (player.locked) return;
      player.pick = dir;
      if (msg.lock) {
        player.locked = true;
        const opp = match.players[1 - session.seat];
        send(opp.ws, 'opponent_locked', {});
        checkBothLocked(match);
      }
      return;
    }

    if (type === 'taunt') {
      if (!session.matchId) return;
      const match = activeMatches.get(session.matchId);
      if (!match || match.phase !== 'choosing') return;
      const text = String(msg.text || '').trim().slice(0, 32);
      if (!text) return;

      const opp = match.players[1 - session.seat];
      if (opp.ws) {
        send(opp.ws, 'opponent_taunt', { text });
      } else if (opp.isBot && Math.random() < 0.6) {
        const kickerSeat = match.turnIndex % 2;
        const botRole = kickerSeat === 1 ? 'kicker' : 'keeper';
        const t = setTimeout(() => {
          if (match.phase === 'choosing') {
            send(ws, 'opponent_taunt', { text: getBotTaunt(botRole, text, session.lang || 'en') });
          }
        }, 700);
        match.botTimers.push(t);
      }
      return;
    }

    if (type === 'leave_match') {
      handlePlayerLeaveMatch(ws);
    }
  });

  ws.on('close', () => {
    removeFromQueue(ws);
    removeHostedRooms(ws);
    handlePlayerLeaveMatch(ws);
    clients.delete(ws);
    broadcastServerState();
  });
});

// Periodically expire finished ad campaigns & revert to House Ads
setInterval(() => {
  if (adStore.purgeExpiredSlots()) {
    broadcastServerState();
  }
}, 60_000 * 5);

// Hydrate persistent state from Supabase before opening traffic (non-blocking fallback to local JSON)
Promise.allSettled([
  store.hydrateFromSupabase(),
  adStore.hydrateFromSupabase(),
  statsStore.hydrateFromSupabase(),
]).then(() => {
  broadcastServerState();
});

server.listen(PORT, HOST, () => {
  console.log(`[BLOX PK Global Server] listening on http://${HOST}:${PORT} (ws: /ws)`);
});
