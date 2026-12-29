import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const ADS_PATH = path.join(DATA_DIR, 'ads.json');

// Global USD pricing tiers (Self-serve Indie / Creator friendly)
export const SLOT_PRICING = {
  'ad-left-outer': { positionIndex: 0, labelEn: 'Left Outer #1', labelKo: '좌측 외곽 #1', dailyUsd: 7 },
  'ad-left-inner': { positionIndex: 1, labelEn: 'Left Prime #2 (Hot)', labelKo: '좌측 골대옆 #2 (인기)', dailyUsd: 12 },
  'ad-right-inner': { positionIndex: 3, labelEn: 'Right Prime #4 (Hot)', labelKo: '우측 골대옆 #4 (인기)', dailyUsd: 12 },
  'ad-right-outer': { positionIndex: 4, labelEn: 'Right Outer #5', labelKo: '우측 외곽 #5', dailyUsd: 7 },
};

const HOUSE_ADS = {
  'ad-left-outer': {
    id: 'ad-left-outer',
    positionIndex: 0,
    brandName: 'YOUR AD HERE',
    tagline: 'Reach Global Players · From $7/day',
    bgColor: '#0f172a',
    accentColor: '#38bdf8',
    textColor: '#ffffff',
    url: '#ad-market',
    imageUrl: '',
    pricePerDay: '$7/day',
    impressions: 3420,
    clicks: 118,
    expiresAt: null,
  },
  'ad-left-inner': {
    id: 'ad-left-inner',
    positionIndex: 1,
    brandName: 'INDIE GAME SPOT',
    tagline: 'Promote Your Game or Channel · $12/day',
    bgColor: '#1e1b4b',
    accentColor: '#a855f7',
    textColor: '#ffffff',
    url: '#ad-market',
    imageUrl: '',
    pricePerDay: '$12/day',
    impressions: 4890,
    clicks: 241,
    expiresAt: null,
  },
  'ad-right-inner': {
    id: 'ad-right-inner',
    positionIndex: 3,
    brandName: 'CREATOR BILLBOARD',
    tagline: 'Center-Screen Every Kick · $12/day',
    bgColor: '#064e3b',
    accentColor: '#34d399',
    textColor: '#ffffff',
    url: '#ad-market',
    imageUrl: '',
    pricePerDay: '$12/day',
    impressions: 4610,
    clicks: 194,
    expiresAt: null,
  },
  'ad-right-outer': {
    id: 'ad-right-outer',
    positionIndex: 4,
    brandName: 'BLOX ENERGY',
    tagline: 'Book This LED Slot · $7/day',
    bgColor: '#4c0519',
    accentColor: '#fb7185',
    textColor: '#ffffff',
    url: '#ad-market',
    imageUrl: '',
    pricePerDay: '$7/day',
    impressions: 3180,
    clicks: 102,
    expiresAt: null,
  },
};

function sanitizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'https://example.com';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 300);
  return `https://${s.slice(0, 290)}`;
}

function sanitizeImageUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 500);
  return '';
}

function sanitizeColor(raw, fallback) {
  const s = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

export function calculatePriceUsd(slotId, days) {
  const meta = SLOT_PRICING[slotId];
  const base = meta ? meta.dailyUsd : 7;
  const d = [1, 7, 30].includes(Number(days)) ? Number(days) : 1;
  if (d === 7) return Math.round(base * 7 * 0.8);
  if (d === 30) return Math.round(base * 30 * 0.65);
  return base;
}

export function verifyLemonSqueezySignature(rawBody, signatureHeader, secret) {
  if (!secret) return true; // demo mode when no signing secret configured
  if (!signatureHeader) return false;
  const hmac = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(hmac, 'utf8'), Buffer.from(signatureHeader, 'utf8'));
  } catch {
    return false;
  }
}

export async function notifyDiscord(webhookUrl, content) {
  if (!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
  } catch (err) {
    console.error('[discord webhook] failed:', err);
  }
}

export class AdStore {
  constructor() {
    this.slots = [];
    this.submissions = [];
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(ADS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(ADS_PATH, 'utf-8'));
        if (parsed && Array.isArray(parsed.slots) && parsed.slots.length === 4) {
          this.slots = parsed.slots.map((s) => ({
            ...HOUSE_ADS[s.id],
            ...s,
            pricePerDay: HOUSE_ADS[s.id]?.pricePerDay || '$7/day',
          }));
          this.submissions = Array.isArray(parsed.submissions) ? parsed.submissions : [];
          this.purgeExpiredSlots();
          return;
        }
      }
    } catch {
      // Fallback to house ads
    }
    this.slots = Object.values(HOUSE_ADS).map((s) => ({ ...s }));
    this.submissions = [];
    this.save();
  }

  save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(
        ADS_PATH,
        JSON.stringify({ slots: this.slots, submissions: this.submissions }, null, 2),
        'utf-8',
      );
    } catch (err) {
      console.error('[adStore] save error:', err);
    }
  }

  // Automatically revert expired paid slots back to House Ads
  purgeExpiredSlots() {
    const now = Date.now();
    let changed = false;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.expiresAt && new Date(s.expiresAt).getTime() <= now) {
        const house = HOUSE_ADS[s.id];
        if (house) {
          this.slots[i] = {
            ...house,
            impressions: s.impressions || house.impressions,
            clicks: s.clicks || house.clicks,
            expiresAt: null,
          };
          changed = true;
        }
      }
    }
    if (changed) this.save();
    return changed;
  }

  getFullBoards(champion) {
    this.purgeExpiredSlots();
    const champSlot = {
      id: 'ad-center-champ',
      positionIndex: 2,
      isChampionSlot: true,
      brandName: `👑 #1: ${champion?.name || 'KICK_GOD_KR'}`,
      tagline: `${champion?.streak ?? 0} Win Streak · "${champion?.motto || 'Unstoppable'}"`,
      bgColor: '#451a03',
      accentColor: '#facc15',
      textColor: '#fef08a',
      url: '#ranking',
      imageUrl: '',
      pricePerDay: '#1 Free',
      impressions: this.slots.reduce((acc, s) => acc + (s.impressions || 0), 0),
      clicks: 0,
      expiresAt: null,
    };
    return [...this.slots, champSlot].sort((a, b) => a.positionIndex - b.positionIndex);
  }

  getAnalyticsSummary() {
    const totalImpressions = this.slots.reduce((sum, s) => sum + (s.impressions || 0), 0);
    const totalClicks = this.slots.reduce((sum, s) => sum + (s.clicks || 0), 0);
    const avgCtr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;
    const pendingCount = this.submissions.filter((s) => s.status === 'pending').length;
    const approvedRevenueUsd = this.submissions
      .filter((s) => s.status === 'approved')
      .reduce((sum, s) => sum + (s.totalPriceUsd ?? 0), 0);
    return { totalImpressions, totalClicks, avgCtr, pendingCount, approvedRevenueUsd };
  }

  recordImpressions(countPerSlot = 1) {
    for (const s of this.slots) {
      s.impressions = (s.impressions || 0) + countPerSlot;
    }
    this.save();
  }

  recordClick(slotId) {
    const slot = this.slots.find((s) => s.id === slotId);
    if (!slot) return null;
    slot.clicks = (slot.clicks || 0) + 1;
    this.save();
    return slot;
  }

  submitAdRequest(input) {
    const slotId = SLOT_PRICING[input.slotId] ? input.slotId : 'ad-left-inner';
    const brandName = String(input.brandName || '').trim().slice(0, 24);
    const tagline = String(input.tagline || '').trim().slice(0, 38);
    if (!brandName || !tagline) {
      throw new Error('Brand name and tagline are required.');
    }
    const days = [1, 7, 30].includes(Number(input.days)) ? Number(input.days) : 1;
    const totalPriceUsd = calculatePriceUsd(slotId, days);
    const id = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    // Build Lemon Squeezy checkout URL if configured via env (passes submission_id in custom data!)
    const lemonBase = process.env.LEMON_CHECKOUT_URL || '';
    const checkoutUrl = lemonBase
      ? `${lemonBase}${lemonBase.includes('?') ? '&' : '?'}checkout[custom][submission_id]=${encodeURIComponent(id)}&checkout[email]=${encodeURIComponent(String(input.contact || ''))}`
      : null;

    const sub = {
      id,
      slotId,
      slotLabel: SLOT_PRICING[slotId].labelEn,
      brandName,
      tagline,
      bgColor: sanitizeColor(input.bgColor, '#0f172a'),
      accentColor: sanitizeColor(input.accentColor, '#38bdf8'),
      textColor: '#ffffff',
      url: sanitizeUrl(input.url),
      imageUrl: sanitizeImageUrl(input.imageUrl),
      contact: String(input.contact || '').trim().slice(0, 60) || 'N/A',
      days,
      totalPriceUsd,
      status: 'pending', // moderation required before live 3D broadcast
      paymentStatus: checkoutUrl ? 'awaiting_payment' : 'paid_demo',
      checkoutUrl,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };

    this.submissions.unshift(sub);
    if (this.submissions.length > 100) this.submissions.pop();
    this.save();
    return sub;
  }

  markSubmissionPaid(submissionId, orderId = '') {
    const sub = this.submissions.find((s) => s.id === submissionId);
    if (!sub) return null;
    sub.paymentStatus = 'paid';
    sub.orderId = String(orderId || '');
    sub.paidAt = new Date().toISOString();
    this.save();
    return sub;
  }

  reviewSubmission(subId, action) {
    const sub = this.submissions.find((s) => s.id === subId);
    if (!sub) throw new Error('Submission not found.');
    if (action !== 'approve' && action !== 'reject') {
      throw new Error('Invalid review action.');
    }

    sub.status = action === 'approve' ? 'approved' : 'rejected';
    sub.reviewedAt = new Date().toISOString();

    if (action === 'approve') {
      const targetSlot = this.slots.find((s) => s.id === sub.slotId);
      if (targetSlot) {
        targetSlot.brandName = sub.brandName;
        targetSlot.tagline = sub.tagline;
        targetSlot.bgColor = sub.bgColor;
        targetSlot.accentColor = sub.accentColor;
        targetSlot.textColor = sub.textColor;
        targetSlot.url = sub.url;
        targetSlot.imageUrl = sub.imageUrl;
        targetSlot.expiresAt = new Date(Date.now() + sub.days * 86400 * 1000).toISOString();
      }
    }
    this.save();
    return sub;
  }

  getSubmissionReport(subId) {
    const sub = this.submissions.find((s) => s.id === subId);
    if (!sub) return null;
    const slot = this.slots.find((s) => s.id === sub.slotId);
    return {
      submission: sub,
      liveSlot: slot
        ? {
            impressions: slot.impressions || 0,
            clicks: slot.clicks || 0,
            ctr: slot.impressions ? Number((((slot.clicks || 0) / slot.impressions) * 100).toFixed(2)) : 0,
            expiresAt: slot.expiresAt,
          }
        : null,
    };
  }
}
