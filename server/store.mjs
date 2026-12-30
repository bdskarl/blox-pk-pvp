import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSupabaseState, saveSupabaseStateNow, scheduleSupabaseSave } from './supabaseDb.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

const SEED_PLAYERS = [
  {
    name: 'KICK_GOD_KR',
    country: 'KR',
    elo: 1840,
    streak: 12,
    bestStreak: 12,
    wins: 48,
    losses: 9,
    dailyWins: 6,
    dailyElo: 1840,
    dailyDate: todayKey(),
    motto: 'Center 10 times in a row',
    jerseyColor: '#eab308',
    kickHistory: ['center', 'center', 'left', 'center', 'right', 'center', 'center', 'left'],
    keepHistory: ['left', 'center', 'right', 'center', 'left', 'center', 'right', 'center'],
  },
  {
    name: 'YASHIN_BLOX',
    country: 'DE',
    elo: 1765,
    streak: 7,
    bestStreak: 9,
    wins: 39,
    losses: 11,
    dailyWins: 5,
    dailyElo: 1765,
    dailyDate: todayKey(),
    motto: 'Right corner is a brick wall',
    jerseyColor: '#ef4444',
    kickHistory: ['right', 'left', 'right', 'right', 'center', 'right', 'left', 'right'],
    keepHistory: ['right', 'right', 'left', 'right', 'center', 'right', 'right', 'left'],
  },
  {
    name: 'MIND_READER',
    country: 'US',
    elo: 1690,
    streak: 5,
    bestStreak: 8,
    wins: 31,
    losses: 12,
    dailyWins: 4,
    dailyElo: 1690,
    dailyDate: todayKey(),
    motto: 'I see your pattern',
    jerseyColor: '#8b5cf6',
    kickHistory: ['left', 'right', 'center', 'left', 'right', 'left', 'center', 'right'],
    keepHistory: ['center', 'left', 'right', 'left', 'center', 'right', 'left', 'center'],
  },
  {
    name: 'SONNY_777',
    country: 'GB',
    elo: 1610,
    streak: 4,
    bestStreak: 6,
    wins: 27,
    losses: 14,
    dailyWins: 3,
    dailyElo: 1610,
    dailyDate: todayKey(),
    motto: 'Top bins only',
    jerseyColor: '#0ea5e9',
    kickHistory: ['left', 'left', 'right', 'left', 'center', 'left', 'left', 'right'],
    keepHistory: ['left', 'right', 'left', 'center', 'right', 'left', 'right', 'left'],
  },
  {
    name: 'PANENKA_BOY',
    country: 'BR',
    elo: 1520,
    streak: 2,
    bestStreak: 4,
    wins: 22,
    losses: 15,
    dailyWins: 2,
    dailyElo: 1520,
    dailyDate: todayKey(),
    motto: 'Joga Bonito!',
    jerseyColor: '#10b981',
    kickHistory: ['center', 'left', 'center', 'right', 'center', 'left', 'center', 'center'],
    keepHistory: ['center', 'center', 'left', 'right', 'center', 'left', 'center', 'right'],
  },
];

const JERSEY_PALETTE = ['#2563eb', '#ef4444', '#10b981', '#9333ea', '#f97316', '#06b6d4', '#ec4899'];

function sanitizeName(raw) {
  const cleaned = String(raw || '').trim().slice(0, 14);
  return cleaned || `PLAYER_${Math.floor(100 + Math.random() * 900)}`;
}

function sanitizeJerseyColor(raw) {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim()) ? raw.trim() : null;
}

function sanitizeJerseyNumber(raw) {
  if (raw === undefined || raw === null) return null;
  const digits = String(raw).replace(/[^0-9]/g, '').slice(0, 2);
  return digits.length > 0 ? digits : null;
}

export class RankingStore {
  constructor() {
    this.players = {};
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(STORE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
        if (parsed && parsed.players) {
          this.players = parsed.players;
          return;
        }
      }
    } catch {
      // Fallback to seed on corrupted store
    }
    for (const p of SEED_PLAYERS) {
      this.players[p.name.toLowerCase()] = { ...p };
    }
    this.save();
  }

  save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify({ players: this.players }, null, 2), 'utf-8');
    } catch (err) {
      console.error('[store] save error:', err);
    }
    scheduleSupabaseSave('rankings', () => ({ players: this.players }));
  }

  async hydrateFromSupabase() {
    const remote = await loadSupabaseState('rankings');
    if (remote && remote.players && Object.keys(remote.players).length > 0) {
      this.players = remote.players;
      try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(STORE_PATH, JSON.stringify({ players: this.players }, null, 2), 'utf-8');
      } catch {
        // ignore local disk write error on read-only FS
      }
      console.log(`[supabase] hydrated ${Object.keys(this.players).length} players`);
    } else {
      // Seed initial rankings into Supabase if DB is fresh
      await saveSupabaseStateNow('rankings', { players: this.players });
    }
  }

  getOrCreatePlayer(rawName, motto, country, jerseyColor, jerseyNumber) {
    const name = sanitizeName(rawName);
    const key = name.toLowerCase();
    const today = todayKey();
    const cleanCountry = typeof country === 'string' && /^[A-Z]{2}$/.test(country.trim().toUpperCase())
      ? country.trim().toUpperCase()
      : null;
    const cleanColor = sanitizeJerseyColor(jerseyColor);
    const cleanNumber = sanitizeJerseyNumber(jerseyNumber);
    let p = this.players[key];
    if (!p) {
      const color = cleanColor || JERSEY_PALETTE[Object.keys(this.players).length % JERSEY_PALETTE.length];
      p = {
        name,
        country: cleanCountry || 'KR',
        elo: 1500,
        streak: 0,
        bestStreak: 0,
        wins: 0,
        losses: 0,
        dailyWins: 0,
        dailyElo: 1500,
        dailyDate: today,
        motto: (motto || 'Mind game champion').trim().slice(0, 22),
        jerseyColor: color,
        jerseyNumber: cleanNumber || '10',
        kickHistory: [],
        keepHistory: [],
      };
      this.players[key] = p;
      this.save();
    } else {
      let changed = false;
      p.name = name;
      if (cleanCountry && p.country !== cleanCountry) { p.country = cleanCountry; changed = true; }
      else if (!p.country) p.country = 'KR';
      if (cleanColor && p.jerseyColor !== cleanColor) { p.jerseyColor = cleanColor; changed = true; }
      if (cleanNumber && p.jerseyNumber !== cleanNumber) { p.jerseyNumber = cleanNumber; changed = true; }
      else if (!p.jerseyNumber) p.jerseyNumber = '10';
      if (motto && motto.trim() && p.motto !== motto.trim().slice(0, 22)) {
        p.motto = motto.trim().slice(0, 22);
        changed = true;
      }
      if (p.dailyDate !== today) {
        p.dailyDate = today;
        p.dailyWins = 0;
        p.dailyElo = p.elo;
      }
      if (changed) this.save();
    }
    return p;
  }

  recordMove(rawName, role, worldDir) {
    const p = this.getOrCreatePlayer(rawName);
    const list = role === 'kicker' ? p.kickHistory : p.keepHistory;
    list.push(worldDir);
    if (list.length > 30) list.shift();
    this.save();
  }

  recordMatchOutcome(winnerName, loserName, winnerIsBot = false, loserIsBot = false, botElo = 1520) {
    const today = todayKey();
    const wProfile = winnerIsBot ? { elo: botElo } : this.getOrCreatePlayer(winnerName);
    const lProfile = loserIsBot ? { elo: botElo } : this.getOrCreatePlayer(loserName);

    const expectedWin = 1 / (1 + Math.pow(10, (lProfile.elo - wProfile.elo) / 400));
    const K = 32;
    const winDelta = Math.max(12, Math.round(K * (1 - expectedWin)));
    const loseDelta = -Math.max(10, Math.round(K * (1 - expectedWin) * 0.78));

    if (!winnerIsBot) {
      wProfile.elo += winDelta;
      wProfile.wins += 1;
      wProfile.streak += 1;
      wProfile.bestStreak = Math.max(wProfile.bestStreak || 0, wProfile.streak);
      if (wProfile.dailyDate !== today) {
        wProfile.dailyDate = today;
        wProfile.dailyWins = 0;
      }
      wProfile.dailyWins += 1;
      wProfile.dailyElo = wProfile.elo;
    }

    if (!loserIsBot) {
      lProfile.elo = Math.max(1000, lProfile.elo + loseDelta);
      lProfile.losses += 1;
      lProfile.streak = 0;
      if (lProfile.dailyDate !== today) {
        lProfile.dailyDate = today;
        lProfile.dailyWins = 0;
      }
      lProfile.dailyElo = lProfile.elo;
    }

    this.save();
    return {
      winDelta,
      loseDelta,
      winnerProfile: winnerIsBot ? null : wProfile,
      loserProfile: loserIsBot ? null : lProfile,
    };
  }

  getLeaderboard(tab = 'all', limit = 15) {
    const today = todayKey();
    const all = Object.values(this.players);
    let sorted;
    if (tab === 'daily') {
      sorted = all
        .filter((p) => p.dailyDate === today && (p.dailyWins > 0 || p.wins > 0))
        .sort((a, b) => (b.dailyWins - a.dailyWins) || (b.elo - a.elo));
    } else {
      sorted = all.sort((a, b) => (b.elo - a.elo) || (b.streak - a.streak));
    }

    return sorted.slice(0, limit).map((p, idx) => ({
      rank: idx + 1,
      name: p.name,
      country: p.country || 'KR',
      elo: p.elo,
      streak: p.streak,
      wins: tab === 'daily' ? p.dailyWins : p.wins,
      losses: p.losses,
      motto: p.motto,
      jerseyColor: p.jerseyColor,
    }));
  }

  getChampion() {
    const top = this.getLeaderboard('all', 1)[0];
    return top || SEED_PLAYERS[0];
  }
}
