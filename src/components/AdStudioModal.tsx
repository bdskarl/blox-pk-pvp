import React, { useEffect, useState } from 'react';
import {
  X,
  Megaphone,
  BarChart3,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  CreditCard,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { AdAnalyticsSummary, AdBoardSlot, AdSubmission } from '../types';
import { Lang } from '../i18n';

declare global {
  interface Window {
    Paddle?: {
      Environment?: { set: (env: 'sandbox' | 'production') => void };
      Initialize: (opts: { token: string }) => void;
      Checkout: { open: (opts: { transactionId: string; customer?: { email: string } }) => void };
    };
  }
}

interface AdminTrafficStats {
  todayDate: string;
  realtime: {
    onlineCount: number;
    activeMatches: number;
    queued: number;
    peakOnlineToday: number;
    peakOnlineAllTime: number;
  };
  today: {
    visits: number;
    uniqueVisitors: number;
    matches: number;
    pvpMatches: number;
    botMatches: number;
  };
  totals: {
    visits: number;
    matches: number;
    pvpMatches: number;
    botMatches: number;
    realPlayers: number;
  };
  onlineUsers: Array<{ name: string; country: string; inMatch: boolean }>;
  dailyHistory: Array<{
    date: string;
    visits: number;
    uniqueVisitors: number;
    matches: number;
    pvpMatches: number;
    botMatches: number;
    peakOnline: number;
  }>;
  recentMatches: Array<{
    at: string;
    p1: string;
    p1Country: string;
    p2: string;
    p2Country: string;
    isBot: boolean;
    score: string;
    winner: string;
    reason: string;
  }>;
  supabase?: { readEnabled: boolean; writeEnabled: boolean } | null;
}

const FLAG_MAP: Record<string, string> = {
  KR: '🇰🇷', US: '🇺🇸', BR: '🇧🇷', GB: '🇬🇧', JP: '🇯🇵', DE: '🇩🇪', FR: '🇫🇷', ES: '🇪🇸',
  AR: '🇦🇷', PT: '🇵🇹', IT: '🇮🇹', MX: '🇲🇽', VN: '🇻🇳', TH: '🇹🇭', ID: '🇮🇩', CA: '🇨🇦',
};

interface AdStudioModalProps {
  lang: Lang;
  adBoards: AdBoardSlot[];
  adSummary: AdAnalyticsSummary;
  onClose: () => void;
  onBoardsUpdated: (boards: AdBoardSlot[], summary?: AdAnalyticsSummary) => void;
}

const SLOT_META: Record<string, { labelEn: string; labelKo: string; dailyUsd: number }> = {
  'tier3-left':   { labelEn: 'Skyline Giant Left',   labelKo: '3층 초대형 좌측',     dailyUsd: 16 },
  'tier3-center': { labelEn: 'Skyline MEGA Center',  labelKo: '3층 최상단 메가 중앙', dailyUsd: 29 },
  'tier3-right':  { labelEn: 'Skyline Giant Right',  labelKo: '3층 초대형 우측',     dailyUsd: 16 },
  'tier2-0':      { labelEn: 'Upper Left #1',        labelKo: '2층 좌측 외곽',       dailyUsd: 10 },
  'tier2-1':      { labelEn: 'Upper Goal Left #2',   labelKo: '2층 골대위 좌측',     dailyUsd: 18 },
  'tier2-2':      { labelEn: 'Upper Goal CENTER',    labelKo: '2층 골대 바로위 중앙', dailyUsd: 24 },
  'tier2-3':      { labelEn: 'Upper Goal Right #4',  labelKo: '2층 골대위 우측',     dailyUsd: 18 },
  'tier2-4':      { labelEn: 'Upper Right #5',       labelKo: '2층 우측 외곽',       dailyUsd: 10 },
  'tier1-0':      { labelEn: 'Pitch Left Outer',     labelKo: '1층 피치 좌측 외곽',  dailyUsd: 7 },
  'tier1-1':      { labelEn: 'Pitch Left Prime',     labelKo: '1층 골대옆 좌측',     dailyUsd: 12 },
  'tier1-3':      { labelEn: 'Pitch Right Prime',    labelKo: '1층 골대옆 우측',     dailyUsd: 12 },
  'tier1-4':      { labelEn: 'Pitch Right Outer',    labelKo: '1층 피치 우측 외곽',  dailyUsd: 7 },
};

function calcPriceUsd(slotId: string, days: number): number {
  const daily = SLOT_META[slotId]?.dailyUsd ?? 10;
  if (days === 7) return Math.round(daily * 7 * 0.8);
  if (days === 30) return Math.round(daily * 30 * 0.65);
  return daily;
}

export default function AdStudioModal({
  lang,
  adBoards,
  adSummary,
  onClose,
  onBoardsUpdated,
}: AdStudioModalProps) {
  const isKo = lang === 'ko';
  const isAdminMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('admin') === '1';
  const [tab, setTab] = useState<'book' | 'analytics' | 'admin'>('book');

  const [slotId, setSlotId] = useState('tier2-2');
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [brandName, setBrandName] = useState('MY INDIE GAME');
  const [tagline, setTagline] = useState(isKo ? '지금 무료 플레이해보세요! 🔥' : 'Play Free in Browser Now! 🔥');
  const [url, setUrl] = useState('https://example.com/mygame');
  const [contact, setContact] = useState('dev@example.com');
  const [bgColor, setBgColor] = useState('#1e1b4b');
  const [accentColor, setAccentColor] = useState('#38bdf8');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paddleConfig, setPaddleConfig] = useState<{
    enabled: boolean;
    clientToken: string;
    environment: 'sandbox' | 'production';
  }>({ enabled: false, clientToken: '', environment: 'production' });

  const [submitResult, setSubmitResult] = useState<{
    ok: boolean;
    msg: string;
    checkoutUrl?: string | null;
    paddleTransactionId?: string | null;
    submissionId?: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((cfg) => {
        if (cfg && cfg.enabled && cfg.clientToken) {
          setPaddleConfig(cfg);
          if (window.Paddle) {
            if (cfg.environment === 'sandbox') {
              window.Paddle.Environment?.set('sandbox');
            }
            window.Paddle.Initialize({ token: cfg.clientToken });
          }
        }
      })
      .catch(() => {});
  }, []);

  const [adminKey, setAdminKey] = useState(() => {
    if (typeof window === 'undefined' || !isAdminMode) return '';
    try {
      return window.sessionStorage.getItem('bloxpk_admin_key') || '';
    } catch {
      return '';
    }
  });
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminAuthed, setAdminAuthed] = useState(false);
  const [submissions, setSubmissions] = useState<AdSubmission[]>([]);
  const [adminStats, setAdminStats] = useState<AdminTrafficStats | null>(null);

  const totalPriceUsd = calcPriceUsd(slotId, days);
  const paidSlots = adBoards.filter((s) => !s.isChampionSlot);
  const tier3 = adBoards.filter((s) => s.tier === 3);
  const tier2 = adBoards.filter((s) => s.tier === 2);
  const tier1 = adBoards.filter((s) => s.tier === 1);

  const loadAdminData = async (key = adminKey) => {
    const trimmed = key.trim();
    if (!trimmed) {
      setAdminAuthed(false);
      setSubmissions([]);
      setAdminStats(null);
      return;
    }
    setAdminLoading(true);
    setAdminError(null);
    try {
      const resp = await fetch('/api/admin/ads', {
        headers: { 'X-Admin-Key': trimmed },
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAdminAuthed(false);
        setSubmissions([]);
        setAdminStats(null);
        try {
          window.sessionStorage.removeItem('bloxpk_admin_key');
        } catch {}
        setAdminError(data.error || 'Admin auth failed');
        return;
      }
      setAdminAuthed(true);
      try {
        window.sessionStorage.setItem('bloxpk_admin_key', trimmed);
      } catch {}
      setSubmissions(data.submissions || []);
      setAdminStats(data.stats || null);
    } catch {
      setAdminError('Network error');
    } finally {
      setAdminLoading(false);
    }
  };

  useEffect(() => {
    if (isAdminMode && tab === 'admin' && adminKey.trim()) {
      loadAdminData(adminKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, isAdminMode]);

  const handleSubmitAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitResult(null);
    try {
      const resp = await fetch('/api/ads/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slotId,
          days,
          brandName,
          tagline,
          url,
          contact,
          bgColor,
          accentColor,
          imageUrl,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setSubmitResult({ ok: false, msg: data.error || 'Booking failed' });
      } else {
        const sub = data.submission as AdSubmission;
        const txnId: string | null = data.paddleTransactionId || null;

        // Automatically open Paddle Overlay Checkout if configured!
        if (txnId && paddleConfig.enabled && window.Paddle) {
          if (paddleConfig.environment === 'sandbox') {
            window.Paddle.Environment?.set('sandbox');
          }
          window.Paddle.Initialize({ token: paddleConfig.clientToken });
          window.Paddle.Checkout.open({
            transactionId: txnId,
            ...(contact && contact.includes('@') ? { customer: { email: contact.trim() } } : {}),
          });
        }

        setSubmitResult({
          ok: true,
          checkoutUrl: sub.checkoutUrl,
          paddleTransactionId: txnId,
          submissionId: sub.id,
          msg: txnId
            ? isKo
              ? `Paddle 결제창이 열렸습니다 ($${sub.totalPriceUsd})! 결제 완료 시 Discord 알림 후 승인·송출됩니다.`
              : `Paddle Checkout opened ($${sub.totalPriceUsd})! Once paid, your LED ad enters fast admin review.`
            : sub.checkoutUrl
              ? isKo
                ? `예약 생성 완료 ($${sub.totalPriceUsd})! 아래 결제 버튼으로 카드/Apple Pay/Google Pay 결제를 완료하세요.`
                : `Booking created ($${sub.totalPriceUsd})! Complete global checkout below via Card / Apple Pay / Google Pay.`
              : isKo
                ? `예약 신청 완료 ($${sub.totalPriceUsd} · ID: ${sub.id}) — 관리자 승인 즉시 전 세계 3D 경기장에 송출됩니다.`
                : `Booked ($${sub.totalPriceUsd} · ID: ${sub.id}) — Goes live across all 3D stadiums right after admin review!`,
        });
      }
    } catch {
      setSubmitResult({ ok: false, msg: 'Server unreachable.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (submissionId: string, action: 'approve' | 'reject') => {
    setAdminError(null);
    try {
      const resp = await fetch('/api/admin/ads/review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Key': adminKey,
        },
        body: JSON.stringify({ submissionId, action }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAdminError(data.error || 'Review failed');
        return;
      }
      if (data.boards) onBoardsUpdated(data.boards, data.summary);
      await loadAdminData(adminKey);
    } catch {
      setAdminError('Request failed.');
    }
  };

  const renderSlotBtn = (slot: AdBoardSlot) => {
    const isChamp = Boolean(slot.isChampionSlot);
    const active = slot.id === slotId;
    const meta = SLOT_META[slot.id];
    return (
      <button
        type="button"
        key={slot.id}
        disabled={isChamp}
        onClick={() => setSlotId(slot.id)}
        style={{
          padding: slot.tier === 3 ? '9px 6px' : '7px 4px',
          borderRadius: 9,
          border: active
            ? '2px solid #38bdf8'
            : isChamp
              ? '1.5px solid #facc15'
              : '1.5px solid rgba(148,163,184,0.28)',
          background: active
            ? 'rgba(56,189,248,0.25)'
            : isChamp
              ? 'rgba(234,179,8,0.16)'
              : 'rgba(2,6,23,0.62)',
          color: '#f8fafc',
          cursor: isChamp ? 'not-allowed' : 'pointer',
          fontSize: 10,
          fontWeight: 800,
          overflow: 'hidden',
        }}
      >
        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {isChamp ? '👑 #1 Champ' : slot.tier === 3 ? `★ ${meta?.labelEn.replace('Skyline ', '')}` : slot.brandName.slice(0, 10)}
        </div>
        <div style={{ fontSize: 10, color: isChamp ? '#fde047' : '#38bdf8', marginTop: 2 }}>
          {isChamp ? (isKo ? '1위 무료' : 'Free') : `$${meta?.dailyUsd ?? 10}/d`}
        </div>
      </button>
    );
  };

  return (
    <div className="overlay-backdrop modal-top" onClick={onClose}>
      <div className="blox-panel modal-card" onClick={(e) => e.stopPropagation()} data-testid="ad-studio-modal">
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 900 }}>
              {isKo ? '📢 3단 메가 LED 광고판 마켓 (12슬롯 · USD)' : '📢 3-Tier Mega LED Ad Wall (12 Slots · USD)'}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
              {isKo
                ? 'Polar.sh · Creem.io · Paddle 글로벌 MoR 결제 지원 → 승인 즉시 전 세계 3D 경기장 송출'
                : 'Global MoR Checkout (Polar / Creem / Paddle) · Card / Apple Pay / Google Pay · Instant 3D Sync'}
            </p>
          </div>
          <button
            className="blox-btn"
            style={{ padding: 8, background: '#334155', color: '#f8fafc' }}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isAdminMode ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <button
            className="blox-btn"
            style={{ padding: '10px 8px', fontSize: 13, background: tab === 'book' ? '#7c3aed' : '#1e293b', color: '#ffffff' }}
            onClick={() => setTab('book')}
            data-testid="tab-ad-book"
          >
            <Megaphone size={15} />
            {isKo ? '광고 신청 (12슬롯)' : 'Book Ad (12)'}
          </button>
          <button
            className="blox-btn"
            style={{ padding: '10px 8px', fontSize: 13, background: tab === 'analytics' ? '#0284c7' : '#1e293b', color: '#ffffff' }}
            onClick={() => setTab('analytics')}
            data-testid="tab-ad-analytics"
          >
            <BarChart3 size={15} />
            {isKo ? '성과 리포트' : 'Analytics'}
          </button>
          {isAdminMode && (
            <button
              className="blox-btn"
              style={{ padding: '10px 8px', fontSize: 13, background: tab === 'admin' ? '#d97706' : '#1e293b', color: '#ffffff' }}
              onClick={() => setTab('admin')}
              data-testid="tab-ad-admin"
            >
              <ShieldCheck size={15} />
              {isKo ? '관리자 승인' : 'Admin'} {adSummary.pendingCount > 0 ? `(${adSummary.pendingCount})` : ''}
            </button>
          )}
        </div>

        {/* TAB 1: 3-TIER SELF-SERVE BOOKING */}
        {tab === 'book' && (
          <form onSubmit={handleSubmitAd} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {/* Interactive 3-Tier Mega Wall Map */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, background: 'rgba(2,6,23,0.45)', padding: 10, borderRadius: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', display: 'flex', justifyContent: 'space-between' }}>
                <span>{isKo ? '1. 3단 메가 LED 월 위치 선택' : '1. Pick Your Slot on the 3-Tier Mega LED Wall'}</span>
                <span style={{ color: '#38bdf8' }}>
                  {isKo ? SLOT_META[slotId]?.labelKo : SLOT_META[slotId]?.labelEn}
                </span>
              </div>
              {/* Tier 3: 3 Giant Screens */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr 1fr', gap: 5 }}>
                {tier3.map(renderSlotBtn)}
              </div>
              {/* Tier 2: 5 Upper Prime Screens (Above Goal Crossbar) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 5 }}>
                {tier2.map(renderSlotBtn)}
              </div>
              {/* Tier 1: 5 Pitch-Side Screens (Center = #1 Champ) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 5 }}>
                {tier1.map(renderSlotBtn)}
              </div>
            </div>

            {/* Live LED Preview */}
            <div
              style={{
                borderRadius: 12,
                padding: '12px 16px',
                background: `linear-gradient(135deg, ${bgColor}, #020617)`,
                borderTop: `4px solid ${accentColor}`,
                borderBottom: `4px solid ${accentColor}`,
                textAlign: 'center',
                position: 'relative',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: 7,
                  left: 10,
                  padding: '2px 7px',
                  borderRadius: 4,
                  background: accentColor,
                  color: '#09090b',
                  fontSize: 9,
                  fontWeight: 900,
                }}
              >
                LED PREVIEW
              </span>
              <div style={{ fontSize: 20, fontWeight: 900, color: '#ffffff', textShadow: `0 0 12px ${accentColor}` }}>
                {brandName || 'BRAND NAME'}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0', marginTop: 3 }}>
                {tagline || 'Your tagline here'}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 3 }}>
                  {isKo ? '브랜드 / 게임 / 채널명' : 'Brand / Game / Channel'}
                </label>
                <input className="text-input" value={brandName} maxLength={24} required onChange={(e) => setBrandName(e.target.value)} data-testid="ad-brand-input" />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 3 }}>
                  {isKo ? '한 줄 홍보 문구' : 'Short Tagline'}
                </label>
                <input className="text-input" value={tagline} maxLength={38} required onChange={(e) => setTagline(e.target.value)} data-testid="ad-tagline-input" />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 3 }}>
                  {isKo ? '클릭 이동 URL' : 'Destination URL'}
                </label>
                <input className="text-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 3 }}>
                  {isKo ? '이메일 (영수증/리포트용)' : 'Email (Receipt & Report)'}
                </label>
                <input className="text-input" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="you@domain.com" />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <label style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800 }}>{isKo ? '배경' : 'BG'}</label>
                <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
                <label style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800 }}>{isKo ? '네온' : 'Glow'}</label>
                <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
              </div>
              <input
                className="text-input"
                style={{ flex: 1, minWidth: 170, fontSize: 12, padding: '7px 10px' }}
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder={isKo ? '배너 이미지 URL (선택, https://...)' : 'Optional Banner Image URL (https://...)'}
              />
            </div>

            {/* Duration & USD Pricing */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {([1, 7, 30] as const).map((d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => setDays(d)}
                  style={{
                    padding: '9px 8px',
                    borderRadius: 11,
                    border: days === d ? '2px solid #a855f7' : '1.5px solid rgba(148,163,184,0.28)',
                    background: days === d ? 'rgba(168,85,247,0.22)' : 'rgba(2,6,23,0.55)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    fontWeight: 800,
                    fontSize: 12,
                  }}
                >
                  <div>{d === 1 ? (isKo ? '1일' : '1 Day') : d === 7 ? (isKo ? '7일 (20%↓)' : '7 Days (-20%)') : (isKo ? '30일 (35%↓)' : '30 Days (-35%)')}</div>
                  <div style={{ color: '#c084fc', marginTop: 2, fontSize: 15 }}>${calcPriceUsd(slotId, d)}</div>
                </button>
              ))}
            </div>

            {submitResult && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: submitResult.ok ? 'rgba(34,197,94,0.18)' : 'rgba(239,68,68,0.18)',
                  border: `1px solid ${submitResult.ok ? '#4ade80' : '#f87171'}`,
                  color: submitResult.ok ? '#bbf7d0' : '#fecaca',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
                data-testid="ad-submit-feedback"
              >
                <div>{submitResult.msg}</div>
                {submitResult.paddleTransactionId && window.Paddle && (
                  <button
                    type="button"
                    className="blox-btn"
                    style={{ padding: '9px 14px', background: '#22c55e', color: '#052e16', fontSize: 13 }}
                    onClick={() =>
                      window.Paddle?.Checkout.open({
                        transactionId: submitResult.paddleTransactionId!,
                        ...(contact && contact.includes('@') ? { customer: { email: contact.trim() } } : {}),
                      })
                    }
                  >
                    <CreditCard size={14} />
                    {isKo ? 'Paddle 결제창 다시 열기' : 'Re-open Paddle Checkout'}
                  </button>
                )}
                {!submitResult.paddleTransactionId && submitResult.checkoutUrl && (
                  <a
                    href={submitResult.checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="blox-btn"
                    style={{ padding: '9px 14px', background: '#22c55e', color: '#052e16', textDecoration: 'none', fontSize: 13 }}
                  >
                    <ExternalLink size={14} />
                    {isKo ? '글로벌 결제창 열기 (Card · Apple Pay)' : 'Proceed to Global Checkout'}
                  </a>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="blox-btn"
              style={{ padding: '12px', fontSize: 15, background: 'linear-gradient(135deg, #7c3aed, #db2777)', color: '#ffffff' }}
              data-testid="ad-submit-btn"
            >
              <CreditCard size={16} />
              {submitting
                ? isKo ? '처리 중...' : 'Processing...'
                : isKo
                  ? `$${totalPriceUsd} 글로벌 광고 슬롯 예약 (Card · Apple Pay · Google Pay)`
                  : `Book Ad Slot for $${totalPriceUsd} (Card · Apple Pay · Google Pay)`}
            </button>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
              <a href="/pricing" target="_blank" rel="noreferrer" style={{ color: '#94a3b8' }}>Pricing</a>
              <span>·</span>
              <a href="/terms" target="_blank" rel="noreferrer" style={{ color: '#94a3b8' }}>Terms</a>
              <span>·</span>
              <a href="/privacy" target="_blank" rel="noreferrer" style={{ color: '#94a3b8' }}>Privacy</a>
              <span>·</span>
              <a href="/refund" target="_blank" rel="noreferrer" style={{ color: '#94a3b8' }}>Refund Policy</a>
            </div>
          </form>
        )}

        {/* TAB 2: ANALYTICS REPORT */}
        {tab === 'analytics' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              <div style={{ background: 'rgba(2,6,23,0.6)', padding: 11, borderRadius: 12 }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>{isKo ? '누적 노출수' : 'Impressions'}</div>
                <div style={{ fontSize: 19, fontWeight: 900, color: '#38bdf8' }}>
                  {adSummary.totalImpressions.toLocaleString()}
                </div>
              </div>
              <div style={{ background: 'rgba(2,6,23,0.6)', padding: 11, borderRadius: 12 }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>{isKo ? '누적 클릭수' : 'Clicks'}</div>
                <div style={{ fontSize: 19, fontWeight: 900, color: '#4ade80' }}>
                  {adSummary.totalClicks.toLocaleString()}
                </div>
              </div>
              <div style={{ background: 'rgba(2,6,23,0.6)', padding: 11, borderRadius: 12 }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>{isKo ? '평균 CTR' : 'Avg CTR'}</div>
                <div style={{ fontSize: 19, fontWeight: 900, color: '#facc15' }}>{adSummary.avgCtr}%</div>
              </div>
              <div style={{ background: 'rgba(2,6,23,0.6)', padding: 11, borderRadius: 12 }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>{isKo ? '승인 매출' : 'Revenue'}</div>
                <div style={{ fontSize: 19, fontWeight: 900, color: '#c084fc' }}>
                  ${adSummary.approvedRevenueUsd.toLocaleString()}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 330, overflowY: 'auto' }}>
              {paidSlots.map((slot) => {
                const imp = slot.impressions || 0;
                const clk = slot.clicks || 0;
                const ctr = imp > 0 ? ((clk / imp) * 100).toFixed(2) : '0.00';
                return (
                  <div
                    key={slot.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '9px 12px',
                      borderRadius: 11,
                      background: 'rgba(2,6,23,0.55)',
                      borderLeft: `4px solid ${slot.accentColor}`,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 900 }}>
                        [T{slot.tier}] {slot.brandName}
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{slot.tagline}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 12, fontSize: 11, fontWeight: 800 }}>
                      <span>{isKo ? '노출' : 'Imp'} <b style={{ color: '#38bdf8' }}>{imp.toLocaleString()}</b></span>
                      <span>{isKo ? '클릭' : 'Clk'} <b style={{ color: '#4ade80' }}>{clk.toLocaleString()}</b></span>
                      <span>CTR <b style={{ color: '#facc15' }}>{ctr}%</b></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: ADMIN MODERATION (Hidden unless ?admin=1) */}
        {isAdminMode && tab === 'admin' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadAdminData(adminKey);
              }}
              style={{ display: 'flex', gap: 8, alignItems: 'center' }}
            >
              <input
                className="text-input"
                type="password"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                placeholder={isKo ? '관리자 시크릿 키 입력' : 'Enter Admin Secret Key'}
                autoComplete="current-password"
                style={{ flex: 1 }}
              />
              <button
                type="submit"
                className="blox-btn"
                style={{ padding: '10px 14px', background: '#334155', color: '#f8fafc', fontSize: 12 }}
              >
                <RefreshCw size={14} />
                {isKo ? '인증 / 조회' : 'Unlock'}
              </button>
            </form>

            {adminError && (
              <div style={{ padding: 10, borderRadius: 10, background: 'rgba(239,68,68,0.2)', color: '#fecaca', fontSize: 12 }}>
                ⚠️ {adminError}
              </div>
            )}

            {adminLoading ? (
              <div style={{ textAlign: 'center', padding: 20, color: '#94a3b8', fontSize: 13 }}>Loading...</div>
            ) : !adminAuthed ? (
              <div style={{ textAlign: 'center', padding: 24, color: '#94a3b8', fontSize: 13, background: 'rgba(2,6,23,0.45)', borderRadius: 12 }}>
                {isKo ? '🔒 관리자 시크릿 키를 입력한 뒤 인증 버튼을 눌러주세요.' : '🔒 Enter your Admin Secret Key to unlock moderation.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* LIVE TRAFFIC & GAMEPLAY STATS PANEL */}
                {adminStats && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      padding: 12,
                      borderRadius: 12,
                      background: 'rgba(15,23,42,0.75)',
                      border: '1px solid rgba(56,189,248,0.28)',
                    }}
                    data-testid="admin-traffic-stats"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#38bdf8' }}>
                        {isKo ? `📊 실시간 접속 & 플레이 현황 (${adminStats.todayDate} KST)` : `📊 Live Traffic & Play Stats (${adminStats.todayDate} KST)`}
                      </div>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: adminStats.supabase?.writeEnabled ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.2)',
                          color: adminStats.supabase?.writeEnabled ? '#86efac' : '#fde68a',
                        }}
                      >
                        {adminStats.supabase?.writeEnabled
                          ? isKo ? 'DB 영구저장 ON' : 'Supabase Persist ON'
                          : isKo ? 'DB 쓰기 미연결 (재시작 시 리셋)' : 'DB Write OFF'}
                      </span>
                    </div>

                    {/* 4 Key KPI Cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7 }}>
                      <div style={{ background: 'rgba(2,6,23,0.65)', padding: '9px 10px', borderRadius: 10 }}>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>{isKo ? '현재 동접' : 'Online Now'}</div>
                        <div style={{ fontSize: 18, fontWeight: 900, color: '#4ade80' }}>
                          {adminStats.realtime.onlineCount}
                        </div>
                        <div style={{ fontSize: 10, color: '#64748b' }}>
                          {isKo ? `경기 ${adminStats.realtime.activeMatches} · 최고 ${adminStats.realtime.peakOnlineAllTime}` : `Live ${adminStats.realtime.activeMatches} · Peak ${adminStats.realtime.peakOnlineAllTime}`}
                        </div>
                      </div>

                      <div style={{ background: 'rgba(2,6,23,0.65)', padding: '9px 10px', borderRadius: 10 }}>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>{isKo ? '오늘 방문자' : 'Today Visitors'}</div>
                        <div style={{ fontSize: 18, fontWeight: 900, color: '#38bdf8' }}>
                          {adminStats.today.uniqueVisitors.toLocaleString()}
                        </div>
                        <div style={{ fontSize: 10, color: '#64748b' }}>
                          {isKo ? `세션 ${adminStats.today.visits} · 누적 ${adminStats.totals.visits}` : `Sess ${adminStats.today.visits} · All ${adminStats.totals.visits}`}
                        </div>
                      </div>

                      <div style={{ background: 'rgba(2,6,23,0.65)', padding: '9px 10px', borderRadius: 10 }}>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>{isKo ? '오늘 게임 판수' : 'Today Matches'}</div>
                        <div style={{ fontSize: 18, fontWeight: 900, color: '#facc15' }}>
                          {adminStats.today.matches.toLocaleString()}
                        </div>
                        <div style={{ fontSize: 10, color: '#64748b' }}>
                          PvP {adminStats.today.pvpMatches} · AI {adminStats.today.botMatches}
                        </div>
                      </div>

                      <div style={{ background: 'rgba(2,6,23,0.65)', padding: '9px 10px', borderRadius: 10 }}>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>{isKo ? '누적 게임 / 유저' : 'Total Matches'}</div>
                        <div style={{ fontSize: 18, fontWeight: 900, color: '#c084fc' }}>
                          {adminStats.totals.matches.toLocaleString()}
                        </div>
                        <div style={{ fontSize: 10, color: '#64748b' }}>
                          {isKo ? `유저 ${adminStats.totals.realPlayers}명 · PvP ${adminStats.totals.pvpMatches}` : `Users ${adminStats.totals.realPlayers} · PvP ${adminStats.totals.pvpMatches}`}
                        </div>
                      </div>
                    </div>

                    {/* Currently Online Players */}
                    {adminStats.onlineUsers.length > 0 && (
                      <div style={{ fontSize: 11, color: '#cbd5e1', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <span style={{ color: '#94a3b8', fontWeight: 800 }}>{isKo ? '접속 중:' : 'Online:'}</span>
                        {adminStats.onlineUsers.slice(0, 12).map((u, idx) => (
                          <span
                            key={`${u.name}-${idx}`}
                            style={{
                              padding: '2px 7px',
                              borderRadius: 999,
                              background: u.inMatch ? 'rgba(34,197,94,0.18)' : 'rgba(148,163,184,0.16)',
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          >
                            {FLAG_MAP[u.country] || '🌍'} {u.name} {u.inMatch ? '⚽' : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Recent 7-Day Trend + Recent Matches */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div style={{ background: 'rgba(2,6,23,0.55)', padding: 9, borderRadius: 10 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', marginBottom: 5 }}>
                          {isKo ? '최근 일별 추이' : 'Recent Days'}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                          {adminStats.dailyHistory.slice(0, 5).map((d) => (
                            <div key={d.date} style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                              <span>{d.date.slice(5)}</span>
                              <span>
                                {isKo ? `방문 ${d.uniqueVisitors} · 판수 ${d.matches} · 최고 ${d.peakOnline}` : `Vis ${d.uniqueVisitors} · Games ${d.matches} · Peak ${d.peakOnline}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div style={{ background: 'rgba(2,6,23,0.55)', padding: 9, borderRadius: 10 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', marginBottom: 5 }}>
                          {isKo ? '최근 경기 기록' : 'Recent Matches'}
                        </div>
                        {adminStats.recentMatches.length === 0 ? (
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            {isKo ? '아직 완료된 경기가 없습니다.' : 'No completed matches yet.'}
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 10, maxHeight: 92, overflowY: 'auto' }}>
                            {adminStats.recentMatches.slice(0, 6).map((m, i) => (
                              <div key={`${m.at}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 6, color: '#cbd5e1' }}>
                                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {FLAG_MAP[m.p1Country] || '🌍'}{m.p1} vs {m.isBot ? '🤖' : (FLAG_MAP[m.p2Country] || '🌍')}{m.p2}
                                </span>
                                <b style={{ color: '#facc15', flexShrink: 0 }}>{m.score}</b>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* AD SUBMISSIONS QUEUE */}
                <div style={{ fontSize: 12, fontWeight: 900, color: '#f59e0b' }}>
                  {isKo ? `📢 광고 승인 대기열 (${submissions.length}건)` : `📢 Ad Moderation Queue (${submissions.length})`}
                </div>

                {submissions.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 18, color: '#94a3b8', fontSize: 13, background: 'rgba(2,6,23,0.45)', borderRadius: 12 }}>
                    {isKo ? '대기 중인 광고 신청이 없습니다.' : 'No ad bookings yet.'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {submissions.map((sub) => (
                      <div
                        key={sub.id}
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          background: 'rgba(2,6,23,0.6)',
                          border: `1.5px solid ${
                            sub.status === 'pending'
                              ? '#f59e0b'
                              : sub.status === 'approved'
                                ? '#22c55e'
                                : '#ef4444'
                          }66`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 900, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                padding: '2px 7px',
                                borderRadius: 999,
                                fontSize: 10,
                                background:
                                  sub.status === 'pending'
                                    ? '#f59e0b'
                                    : sub.status === 'approved'
                                      ? '#22c55e'
                                      : '#ef4444',
                                color: '#09090b',
                              }}
                            >
                              {sub.status.toUpperCase()}
                            </span>
                            <span
                              style={{
                                padding: '2px 7px',
                                borderRadius: 999,
                                fontSize: 10,
                                background: sub.paymentStatus === 'paid' ? '#38bdf8' : '#475569',
                                color: '#09090b',
                              }}
                            >
                              {sub.paymentProvider ? `${sub.paymentProvider}:` : ''}{sub.paymentStatus}
                            </span>
                            <span>{sub.brandName}</span>
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>({sub.slotLabel})</span>
                          </div>
                          <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 3 }}>
                            {sub.tagline} · {sub.days}d / ${sub.totalPriceUsd}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                            URL: {sub.url} · Contact: {sub.contact}
                          </div>
                        </div>

                        {sub.status === 'pending' && (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="blox-btn"
                              style={{ padding: '8px 12px', fontSize: 12, background: '#16a34a', color: '#ffffff' }}
                              onClick={() => handleReview(sub.id, 'approve')}
                            >
                              <CheckCircle2 size={14} />
                              {isKo ? '승인 & 송출' : 'Approve & Go Live'}
                            </button>
                            <button
                              className="blox-btn"
                              style={{ padding: '8px 10px', fontSize: 12, background: '#dc2626', color: '#ffffff' }}
                              onClick={() => handleReview(sub.id, 'reject')}
                            >
                              <XCircle size={14} />
                              {isKo ? '반려' : 'Reject'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
