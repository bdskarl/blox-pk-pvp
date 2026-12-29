import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadSupabaseState, saveSupabaseStateNow, scheduleSupabaseSave } from './supabaseDb.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const ADS_PATH = path.join(DATA_DIR, 'ads.json');

// 3-Tier Behind-the-Goal Mega LED Wall (12 paid slots + 1 free #1 Champion slot = 13 boards)
export const SLOT_PRICING = {
  // Tier 3 (Top Skyline Giant Boards — completely unobstructed above goal!)
  'tier3-left':   { tier: 3, positionIndex: 0, labelEn: 'Skyline Giant Left',   labelKo: '3층 초대형 좌측',     dailyUsd: 16, width: 7.8, height: 2.15 },
  'tier3-center': { tier: 3, positionIndex: 1, labelEn: 'Skyline MEGA Center',  labelKo: '3층 최상단 메가 중앙', dailyUsd: 29, width: 9.4, height: 2.35 },
  'tier3-right':  { tier: 3, positionIndex: 2, labelEn: 'Skyline Giant Right',  labelKo: '3층 초대형 우측',     dailyUsd: 16, width: 7.8, height: 2.15 },

  // Tier 2 (Upper Prime Row — right above the crossbar, 100% clear view!)
  'tier2-0':      { tier: 2, positionIndex: 3, labelEn: 'Upper Left #1',        labelKo: '2층 좌측 외곽',       dailyUsd: 10, width: 4.9, height: 1.75 },
  'tier2-1':      { tier: 2, positionIndex: 4, labelEn: 'Upper Goal Left #2',   labelKo: '2층 골대위 좌측',     dailyUsd: 18, width: 4.9, height: 1.75 },
  'tier2-2':      { tier: 2, positionIndex: 5, labelEn: 'Upper Goal CENTER',    labelKo: '2층 골대 바로위 중앙', dailyUsd: 24, width: 5.1, height: 1.85 },
  'tier2-3':      { tier: 2, positionIndex: 6, labelEn: 'Upper Goal Right #4',  labelKo: '2층 골대위 우측',     dailyUsd: 18, width: 4.9, height: 1.75 },
  'tier2-4':      { tier: 2, positionIndex: 7, labelEn: 'Upper Right #5',       labelKo: '2층 우측 외곽',       dailyUsd: 10, width: 4.9, height: 1.75 },

  // Tier 1 (Pitch-side Row — classic A-boards flanking the #1 Champion board)
  'tier1-0':      { tier: 1, positionIndex: 8,  labelEn: 'Pitch Left Outer',    labelKo: '1층 피치 좌측 외곽',  dailyUsd: 7,  width: 4.9, height: 1.65 },
  'tier1-1':      { tier: 1, positionIndex: 9,  labelEn: 'Pitch Left Prime',    labelKo: '1층 골대옆 좌측',     dailyUsd: 12, width: 4.9, height: 1.65 },
  'tier1-3':      { tier: 1, positionIndex: 11, labelEn: 'Pitch Right Prime',   labelKo: '1층 골대옆 우측',     dailyUsd: 12, width: 4.9, height: 1.65 },
  'tier1-4':      { tier: 1, positionIndex: 12, labelEn: 'Pitch Right Outer',   labelKo: '1층 피치 우측 외곽',  dailyUsd: 7,  width: 4.9, height: 1.65 },
};

const HOUSE_ADS = {
  'tier3-left': {
    id: 'tier3-left', tier: 3, positionIndex: 0,
    brandName: 'SKYLINE GIANT', tagline: 'Wide Top Billboard · $16/day',
    bgColor: '#0c4a6e', accentColor: '#38bdf8', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$16/day', impressions: 4120, clicks: 152, expiresAt: null,
  },
  'tier3-center': {
    id: 'tier3-center', tier: 3, positionIndex: 1,
    brandName: 'MEGA BILLBOARD', tagline: 'Biggest Center Screen · $29/day',
    bgColor: '#3b0764', accentColor: '#e879f9', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$29/day', impressions: 6850, clicks: 342, expiresAt: null,
  },
  'tier3-right': {
    id: 'tier3-right', tier: 3, positionIndex: 2,
    brandName: 'LAUNCH YOUR GAME', tagline: 'Promote to Global Players · $16/day',
    bgColor: '#064e3b', accentColor: '#34d399', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$16/day', impressions: 3980, clicks: 141, expiresAt: null,
  },
  'tier2-0': {
    id: 'tier2-0', tier: 2, positionIndex: 3,
    brandName: 'YOUR AD HERE', tagline: 'Upper Tier Slot · $10/day',
    bgColor: '#0f172a', accentColor: '#60a5fa', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$10/day', impressions: 2940, clicks: 94, expiresAt: null,
  },
  'tier2-1': {
    id: 'tier2-1', tier: 2, positionIndex: 4,
    brandName: 'INDIE DEV SPOT', tagline: 'Above Goal Prime · $18/day',
    bgColor: '#1e1b4b', accentColor: '#a855f7', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$18/day', impressions: 4410, clicks: 189, expiresAt: null,
  },
  'tier2-2': {
    id: 'tier2-2', tier: 2, positionIndex: 5,
    brandName: 'PRIME CENTER LED', tagline: 'Every Kick Looks Right Here · $24/day',
    bgColor: '#4c0519', accentColor: '#fb7185', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$24/day', impressions: 5920, clicks: 288, expiresAt: null,
  },
  'tier2-3': {
    id: 'tier2-3', tier: 2, positionIndex: 6,
    brandName: 'CREATOR PROMO', tagline: 'YouTube / Twitch / X · $18/day',
    bgColor: '#134e4a', accentColor: '#2dd4bf', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$18/day', impressions: 4320, clicks: 176, expiresAt: null,
  },
  'tier2-4': {
    id: 'tier2-4', tier: 2, positionIndex: 7,
    brandName: 'AI TOOL / SAAS', tagline: 'Self-Serve Slot · $10/day',
    bgColor: '#172554', accentColor: '#38bdf8', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$10/day', impressions: 2890, clicks: 89, expiresAt: null,
  },
  'tier1-0': {
    id: 'tier1-0', tier: 1, positionIndex: 8,
    brandName: 'BLOX KICKS', tagline: 'Pitch-Side Slot · $7/day',
    bgColor: '#0f172a', accentColor: '#38bdf8', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$7/day', impressions: 3120, clicks: 104, expiresAt: null,
  },
  'tier1-1': {
    id: 'tier1-1', tier: 1, positionIndex: 9,
    brandName: 'BOOK THIS BOARD', tagline: 'Next to Goalpost · $12/day',
    bgColor: '#1e1b4b', accentColor: '#818cf8', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$12/day', impressions: 3890, clicks: 148, expiresAt: null,
  },
  'tier1-3': {
    id: 'tier1-3', tier: 1, positionIndex: 11,
    brandName: 'YOUR BRAND HERE', tagline: 'Next to Goalpost · $12/day',
    bgColor: '#064e3b', accentColor: '#34d399', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$12/day', impressions: 3810, clicks: 141, expiresAt: null,
  },
  'tier1-4': {
    id: 'tier1-4', tier: 1, positionIndex: 12,
    brandName: 'BLOX ENERGY', tagline: 'Pitch-Side Slot · $7/day',
    bgColor: '#4c0519', accentColor: '#f43f5e', textColor: '#ffffff',
    url: '#ad-market', imageUrl: '', pricePerDay: '$7/day', impressions: 3050, clicks: 98, expiresAt: null,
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
  const base = meta ? meta.dailyUsd : 10;
  const d = [1, 7, 30].includes(Number(days)) ? Number(days) : 1;
  if (d === 7) return Math.round(base * 7 * 0.8);
  if (d === 30) return Math.round(base * 30 * 0.65);
  return base;
}

// Provider-agnostic MoR webhook verification (supports Polar.sh Standard Webhooks, Creem.io HMAC, Paddle HMAC)
export function verifyMoRWebhookSignature(rawBody, headers, secret) {
  if (!secret) return true; // demo mode when no signing secret configured

  // 1. Creem.io (`creem-signature`: hex HMAC-SHA256 of rawBody)
  const creemSig = headers['creem-signature'];
  if (creemSig) {
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    try {
      return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(String(creemSig), 'utf8'));
    } catch {
      return false;
    }
  }

  // 2. Polar.sh (Standard Webhooks: `webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64>`)
  const whSig = headers['webhook-signature'];
  const whId = headers['webhook-id'];
  const whTs = headers['webhook-timestamp'];
  if (whSig && whId && whTs) {
    const cleanSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret;
    const keyBytes = Buffer.from(cleanSecret, 'base64');
    const signedPayload = `${whId}.${whTs}.${rawBody}`;
    const expected = crypto.createHmac('sha256', keyBytes).update(signedPayload).digest('base64');
    const sigParts = String(whSig).split(/\s+/);
    return sigParts.some((part) => {
      const val = part.startsWith('v1,') ? part.slice(3) : part;
      try {
        return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(val, 'utf8'));
      } catch {
        return false;
      }
    });
  }

  // 3. Paddle (`paddle-signature: ts=...;h1=...`)
  const paddleSig = headers['paddle-signature'];
  if (paddleSig) {
    const parts = Object.fromEntries(
      String(paddleSig).split(';').map((kv) => kv.split('=')),
    );
    if (parts.ts && parts.h1) {
      const expected = crypto.createHmac('sha256', secret).update(`${parts.ts}:${rawBody}`).digest('hex');
      try {
        return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(parts.h1, 'utf8'));
      } catch {
        return false;
      }
    }
  }

  // 4. Generic X-Webhook-Signature HMAC-SHA256 hex fallback
  const genericSig = headers['x-webhook-signature'] || headers['x-signature'];
  if (genericSig) {
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    try {
      return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(String(genericSig), 'utf8'));
    } catch {
      return false;
    }
  }

  return false;
}

// Parse paid event across Polar.sh, Creem.io, and Paddle payloads
export function extractPaidWebhookInfo(event) {
  // Polar.sh: { type: "order.paid" | "checkout.updated", data: { id, metadata: { submission_id } } }
  if (event?.type === 'order.paid' || event?.type === 'order.created') {
    const subId = event?.data?.metadata?.submission_id || event?.data?.checkout?.metadata?.submission_id;
    return { paid: Boolean(subId), submissionId: subId, orderId: event?.data?.id || '', provider: 'polar' };
  }

  // Creem.io: { eventType: "checkout.completed", object: { id, order: { id }, metadata: { submission_id } } }
  if (event?.eventType === 'checkout.completed' || event?.type === 'checkout.completed') {
    const obj = event?.object || event?.data || {};
    const subId = obj?.metadata?.submission_id || obj?.request_id;
    const orderId = obj?.order?.id || obj?.id || '';
    return { paid: Boolean(subId), submissionId: subId, orderId, provider: 'creem' };
  }

  // Paddle: { event_type: "transaction.completed", data: { id, custom_data: { submission_id } } }
  if (event?.event_type === 'transaction.completed' || event?.event_type === 'transaction.paid') {
    const subId = event?.data?.custom_data?.submission_id;
    return { paid: Boolean(subId), submissionId: subId, orderId: event?.data?.id || '', provider: 'paddle' };
  }

  return { paid: false, submissionId: null, orderId: '', provider: 'unknown' };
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
        // Only restore if schema matches our 12-slot 3-tier LED wall
        if (parsed && Array.isArray(parsed.slots) && parsed.slots.length === 12 && parsed.slots[0]?.tier) {
          this.slots = parsed.slots.map((s) => ({
            ...HOUSE_ADS[s.id],
            ...s,
            pricePerDay: HOUSE_ADS[s.id]?.pricePerDay || '$10/day',
          }));
          this.submissions = Array.isArray(parsed.submissions) ? parsed.submissions : [];
          this.purgeExpiredSlots();
          return;
        }
      }
    } catch {
      // Fallback to fresh 12-slot house ads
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
    scheduleSupabaseSave('ads', () => ({ slots: this.slots, submissions: this.submissions }));
  }

  async hydrateFromSupabase() {
    const remote = await loadSupabaseState('ads');
    if (remote && Array.isArray(remote.slots) && remote.slots.length === 12 && remote.slots[0]?.tier) {
      this.slots = remote.slots.map((s) => ({
        ...HOUSE_ADS[s.id],
        ...s,
        pricePerDay: HOUSE_ADS[s.id]?.pricePerDay || '$10/day',
      }));
      this.submissions = Array.isArray(remote.submissions) ? remote.submissions : [];
      this.purgeExpiredSlots();
      try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(
          ADS_PATH,
          JSON.stringify({ slots: this.slots, submissions: this.submissions }, null, 2),
          'utf-8',
        );
      } catch {
        // ignore local disk write error
      }
      console.log(`[supabase] hydrated ${this.slots.length} LED slots & ${this.submissions.length} submissions`);
    } else {
      await saveSupabaseStateNow('ads', { slots: this.slots, submissions: this.submissions });
    }
  }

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
    const flagMap = {
      KR: '🇰🇷', US: '🇺🇸', BR: '🇧🇷', GB: '🇬🇧', JP: '🇯🇵', DE: '🇩🇪', FR: '🇫🇷', ES: '🇪🇸',
      AR: '🇦🇷', PT: '🇵🇹', IT: '🇮🇹', MX: '🇲🇽', VN: '🇻🇳', TH: '🇹🇭', ID: '🇮🇩', CA: '🇨🇦',
    };
    const champFlag = flagMap[champion?.country] || '🌍';
    const champSlot = {
      id: 'tier1-2-champ',
      tier: 1,
      positionIndex: 10,
      isChampionSlot: true,
      brandName: `👑 ${champFlag} ${champion?.name || 'KICK_GOD_KR'}`,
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
    const slotId = SLOT_PRICING[input.slotId] ? input.slotId : 'tier2-2';
    const brandName = String(input.brandName || '').trim().slice(0, 24);
    const tagline = String(input.tagline || '').trim().slice(0, 38);
    if (!brandName || !tagline) {
      throw new Error('Brand name and tagline are required.');
    }
    const days = [1, 7, 30].includes(Number(input.days)) ? Number(input.days) : 1;
    const totalPriceUsd = calculatePriceUsd(slotId, days);
    const id = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    // Provider-agnostic MoR Checkout Link (Polar.sh / Creem.io / Paddle)
    const provider = (process.env.PAYMENT_PROVIDER || 'polar').toLowerCase();
    const baseCheckout = process.env.PAYMENT_CHECKOUT_URL || '';
    const checkoutUrl = baseCheckout
      ? `${baseCheckout}${baseCheckout.includes('?') ? '&' : '?'}metadata[submission_id]=${encodeURIComponent(id)}&request_id=${encodeURIComponent(id)}&customer_email=${encodeURIComponent(String(input.contact || ''))}`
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
      status: 'pending',
      paymentProvider: provider,
      paymentStatus: checkoutUrl ? 'awaiting_payment' : 'paid_demo',
      checkoutUrl,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };

    this.submissions.unshift(sub);
    if (this.submissions.length > 120) this.submissions.pop();
    this.save();
    return sub;
  }

  markSubmissionPaid(submissionId, orderId = '', provider = '') {
    const sub = this.submissions.find((s) => s.id === submissionId);
    if (!sub) return null;
    sub.paymentStatus = 'paid';
    sub.orderId = String(orderId || '');
    if (provider) sub.paymentProvider = provider;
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
