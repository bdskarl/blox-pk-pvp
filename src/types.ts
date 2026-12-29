export type Direction = 'left' | 'center' | 'right';
export type TurnRole = 'kicker' | 'keeper';

export type MatchPhase =
  | 'lobby'
  | 'matching'
  | 'choosing'      // 10-second mind-game countdown
  | 'animating'     // kick & dive cinematic
  | 'round_result'  // goal / save banner & celebration
  | 'match_over';   // final match result

export type KickOutcome = 'goal' | 'saved';

export interface PatternRecord {
  direction: Direction;
  role: TurnRole; // what role they had when making this pick
  outcome: KickOutcome;
}

export interface DirectionStats {
  left: number;
  center: number;
  right: number;
  total: number;
  recent: Direction[]; // up to last 5
}

export interface AdBoardSlot {
  id: string;
  positionIndex: number; // 0, 1, 2(center champion), 3, 4
  isChampionSlot?: boolean;
  brandName: string;
  tagline: string;
  bgColor: string;
  accentColor: string;
  textColor: string;
  url: string;
  imageUrl?: string;
  pricePerDay?: string;
  impressions?: number;
  clicks?: number;
  expiresAt?: string | null;
}

export interface AdAnalyticsSummary {
  totalImpressions: number;
  totalClicks: number;
  avgCtr: number;
  pendingCount: number;
  approvedRevenueUsd: number;
}

export interface AdSubmission {
  id: string;
  slotId: string;
  slotLabel: string;
  brandName: string;
  tagline: string;
  bgColor: string;
  accentColor: string;
  url: string;
  imageUrl?: string;
  contact: string;
  days: number;
  totalPriceUsd: number;
  status: 'pending' | 'approved' | 'rejected';
  paymentStatus: string;
  checkoutUrl?: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  elo: number;
  streak: number;
  wins: number;
  losses: number;
  motto: string;
  jerseyColor: string;
  isPlayer?: boolean;
}

export interface MindGameTaunt {
  id: string;
  text: string;
  emoji: string;
  roleFilter?: TurnRole;
}

export interface RoundSummary {
  roundNumber: number; // 1..5, 6+ sudden death
  turnIndex: number;
  playerRole: TurnRole;
  kickerDir: Direction;
  keeperDir: Direction;
  outcome: KickOutcome;
  playerScored?: boolean;
  opponentScored?: boolean;
}

export const DIRECTION_LABELS: Record<Direction, string> = {
  left: '왼쪽',
  center: '가운데',
  right: '오른쪽',
};

export const TAUNT_PRESETS: MindGameTaunt[] = [
  { id: 't1', text: '왼쪽 꽂는다 😏', emoji: '😏' },
  { id: 't2', text: '가운데 정면승부!', emoji: '🔥' },
  { id: 't3', text: '오른쪽 비었네 👀', emoji: '👀' },
  { id: 't4', text: '다 읽었어 ㅋㅋ', emoji: '🧠' },
  { id: 't5', text: '블러핑이지? 🤔', emoji: '🤔' },
  { id: 't6', text: '쫄았냐? 🧤', emoji: '🧤' },
];

export const DEFAULT_AD_BOARDS: AdBoardSlot[] = [
  {
    id: 'ad-left-outer',
    positionIndex: 0,
    brandName: 'HYPER KICK',
    tagline: '초경량 축구화 30% OFF',
    bgColor: '#0f172a',
    accentColor: '#38bdf8',
    textColor: '#ffffff',
    url: 'https://example.com/hyperkick',
    pricePerDay: '₩9,900/일',
  },
  {
    id: 'ad-left-inner',
    positionIndex: 1,
    brandName: 'INDIE DEV LAB',
    tagline: '내 게임 여기서 홍보하기 →',
    bgColor: '#1e1b4b',
    accentColor: '#a855f7',
    textColor: '#ffffff',
    url: 'https://example.com/indiedev',
    pricePerDay: '₩14,900/일',
  },
  {
    id: 'ad-center-champ',
    positionIndex: 2,
    isChampionSlot: true,
    brandName: '👑 1위: KICK_GOD_KR',
    tagline: '12연승 중 · "가운데만 10번 찬다"',
    bgColor: '#451a03',
    accentColor: '#facc15',
    textColor: '#fef08a',
    url: '#ranking',
    pricePerDay: '1위 전용 (무료)',
  },
  {
    id: 'ad-right-inner',
    positionIndex: 3,
    brandName: 'PIXEL CAFE',
    tagline: '크리에이터 채널 광고 슬롯',
    bgColor: '#064e3b',
    accentColor: '#34d399',
    textColor: '#ffffff',
    url: 'https://example.com/pixelcafe',
    pricePerDay: '₩14,900/일',
  },
  {
    id: 'ad-right-outer',
    positionIndex: 4,
    brandName: 'BLOX ENERGY',
    tagline: '심리전 집중력 부스터 ⚡',
    bgColor: '#4c0519',
    accentColor: '#fb7185',
    textColor: '#ffffff',
    url: 'https://example.com/bloxenergy',
    pricePerDay: '₩9,900/일',
  },
];

export const INITIAL_LEADERBOARD: LeaderboardEntry[] = [
  { rank: 1, name: 'KICK_GOD_KR', elo: 1840, streak: 12, wins: 48, losses: 9, motto: '가운데만 10번 찬다', jerseyColor: '#eab308' },
  { rank: 2, name: 'YASHIN_BLOX', elo: 1765, streak: 7, wins: 39, losses: 11, motto: '오른쪽은 절대 안 뚫림', jerseyColor: '#ef4444' },
  { rank: 3, name: 'MIND_READER', elo: 1690, streak: 5, wins: 31, losses: 12, motto: '니 패턴 다 보인다', jerseyColor: '#8b5cf6' },
  { rank: 4, name: 'SONNY_777', elo: 1610, streak: 4, wins: 27, losses: 14, motto: '감아차기 장인', jerseyColor: '#0ea5e9' },
  { rank: 5, name: 'PANENKA_BOY', elo: 1520, streak: 2, wins: 22, losses: 15, motto: '심장 쫄깃한 맛', jerseyColor: '#10b981' },
];
