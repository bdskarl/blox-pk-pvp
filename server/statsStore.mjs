import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadSupabaseState, saveSupabaseStateNow, scheduleSupabaseSave } from './supabaseDb.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const STATS_PATH = path.join(DATA_DIR, 'stats.json');

function kstDateKey() {
  // KST (UTC+9) date string YYYY-MM-DD so daily counters reset cleanly at midnight Korea time
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function hashVisitorId(rawIp) {
  const clean = String(rawIp || 'unknown').split(',')[0].trim();
  return crypto.createHash('sha256').update(`${clean}:bloxpk-v1`).digest('hex').slice(0, 12);
}

function createEmptyDay(date) {
  return {
    date,
    visits: 0,
    uniqueVisitors: 0,
    matches: 0,
    pvpMatches: 0,
    botMatches: 0,
    peakOnline: 0,
    _seenHashes: [],
  };
}

export class StatsStore {
  constructor() {
    this.data = {
      totalVisits: 0,
      totalMatches: 0,
      totalPvpMatches: 0,
      totalBotMatches: 0,
      peakOnlineAllTime: 0,
      daily: {},
      recentMatches: [],
      startedAt: new Date().toISOString(),
    };
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(STATS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(STATS_PATH, 'utf-8'));
        if (parsed && typeof parsed.totalVisits === 'number') {
          this.data = {
            ...this.data,
            ...parsed,
            daily: parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : {},
            recentMatches: Array.isArray(parsed.recentMatches) ? parsed.recentMatches : [],
          };
          return;
        }
      }
    } catch {
      // fallback to fresh stats
    }
    this.save();
  }

  save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STATS_PATH, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[statsStore] save error:', err);
    }
    scheduleSupabaseSave('stats', () => this.data);
  }

  async hydrateFromSupabase() {
    const remote = await loadSupabaseState('stats');
    if (remote && typeof remote.totalVisits === 'number') {
      this.data = {
        ...this.data,
        ...remote,
        daily: remote.daily && typeof remote.daily === 'object' ? remote.daily : {},
        recentMatches: Array.isArray(remote.recentMatches) ? remote.recentMatches : [],
      };
      try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(STATS_PATH, JSON.stringify(this.data, null, 2), 'utf-8');
      } catch {
        // ignore disk write error
      }
      console.log(`[supabase] hydrated stats (visits=${this.data.totalVisits}, matches=${this.data.totalMatches})`);
    } else {
      await saveSupabaseStateNow('stats', this.data);
    }
  }

  ensureTodayBucket() {
    const today = kstDateKey();
    if (!this.data.daily[today]) {
      this.data.daily[today] = createEmptyDay(today);
      // Retain only the last 30 days to keep JSON compact
      const keys = Object.keys(this.data.daily).sort();
      while (keys.length > 30) {
        const oldest = keys.shift();
        if (oldest) delete this.data.daily[oldest];
      }
    }
    return this.data.daily[today];
  }

  recordVisit(rawIp, currentOnlineCount) {
    const bucket = this.ensureTodayBucket();
    this.data.totalVisits += 1;
    bucket.visits += 1;

    const visitorHash = hashVisitorId(rawIp);
    if (!Array.isArray(bucket._seenHashes)) bucket._seenHashes = [];
    if (!bucket._seenHashes.includes(visitorHash)) {
      bucket._seenHashes.push(visitorHash);
      if (bucket._seenHashes.length > 5000) bucket._seenHashes.shift();
      bucket.uniqueVisitors = bucket._seenHashes.length;
    }

    if (currentOnlineCount > this.data.peakOnlineAllTime) {
      this.data.peakOnlineAllTime = currentOnlineCount;
    }
    if (currentOnlineCount > (bucket.peakOnline || 0)) {
      bucket.peakOnline = currentOnlineCount;
    }
    this.save();
  }

  recordMatchCompleted({ p1Name, p1Country, p2Name, p2Country, isBot, scoreText, winnerName, reason }) {
    const bucket = this.ensureTodayBucket();
    this.data.totalMatches += 1;
    bucket.matches += 1;
    if (isBot) {
      this.data.totalBotMatches += 1;
      bucket.botMatches += 1;
    } else {
      this.data.totalPvpMatches += 1;
      bucket.pvpMatches += 1;
    }

    this.data.recentMatches.unshift({
      at: new Date().toISOString(),
      p1: p1Name,
      p1Country: p1Country || 'KR',
      p2: p2Name,
      p2Country: p2Country || 'US',
      isBot: Boolean(isBot),
      score: scoreText,
      winner: winnerName,
      reason: reason || 'normal',
    });
    if (this.data.recentMatches.length > 20) {
      this.data.recentMatches.pop();
    }
    this.save();
  }

  getAdminSnapshot({ onlineCount, activeMatches, queued, onlineUsers, totalPlayersCount, supabase }) {
    const today = kstDateKey();
    const bucket = this.ensureTodayBucket();
    const dailyHistory = Object.keys(this.data.daily)
      .sort()
      .slice(-7)
      .reverse()
      .map((d) => {
        const b = this.data.daily[d];
        return {
          date: b.date || d,
          visits: b.visits || 0,
          uniqueVisitors: b.uniqueVisitors || 0,
          matches: b.matches || 0,
          pvpMatches: b.pvpMatches || 0,
          botMatches: b.botMatches || 0,
          peakOnline: b.peakOnline || 0,
        };
      });

    return {
      todayDate: today,
      realtime: {
        onlineCount,
        activeMatches,
        queued,
        peakOnlineToday: Math.max(bucket.peakOnline || 0, onlineCount),
        peakOnlineAllTime: Math.max(this.data.peakOnlineAllTime || 0, onlineCount),
      },
      today: {
        visits: bucket.visits || 0,
        uniqueVisitors: bucket.uniqueVisitors || 0,
        matches: bucket.matches || 0,
        pvpMatches: bucket.pvpMatches || 0,
        botMatches: bucket.botMatches || 0,
      },
      totals: {
        visits: this.data.totalVisits || 0,
        matches: this.data.totalMatches || 0,
        pvpMatches: this.data.totalPvpMatches || 0,
        botMatches: this.data.totalBotMatches || 0,
        realPlayers: Math.max(0, (totalPlayersCount || 0) - 5),
      },
      onlineUsers: onlineUsers || [],
      dailyHistory,
      recentMatches: this.data.recentMatches.slice(0, 15),
      supabase: supabase || null,
    };
  }
}
