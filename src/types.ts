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
  role: TurnRole;
  outcome: KickOutcome;
}

export interface DirectionStats {
  left: number;
  center: number;
  right: number;
  total: number;
  recent: Direction[];
}

export interface AdBoardSlot {
  id: string;
  tier: 1 | 2 | 3;
  positionIndex: number; // 0..12 (3 top + 5 upper + 5 pitch-side)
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
  paymentProvider?: string;
  paymentStatus: string;
  checkoutUrl?: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  country?: string;
  elo: number;
  streak: number;
  wins: number;
  losses: number;
  motto: string;
  jerseyColor: string;
  isPlayer?: boolean;
}

export interface CountryOption {
  code: string;
  flag: string;
  label: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'KR', flag: '🇰🇷', label: 'Korea' },
  { code: 'US', flag: '🇺🇸', label: 'USA' },
  { code: 'BR', flag: '🇧🇷', label: 'Brazil' },
  { code: 'GB', flag: '🇬🇧', label: 'UK' },
  { code: 'JP', flag: '🇯🇵', label: 'Japan' },
  { code: 'DE', flag: '🇩🇪', label: 'Germany' },
  { code: 'FR', flag: '🇫🇷', label: 'France' },
  { code: 'ES', flag: '🇪🇸', label: 'Spain' },
  { code: 'AR', flag: '🇦🇷', label: 'Argentina' },
  { code: 'PT', flag: '🇵🇹', label: 'Portugal' },
  { code: 'IT', flag: '🇮🇹', label: 'Italy' },
  { code: 'MX', flag: '🇲🇽', label: 'Mexico' },
  { code: 'VN', flag: '🇻🇳', label: 'Vietnam' },
  { code: 'TH', flag: '🇹🇭', label: 'Thailand' },
  { code: 'ID', flag: '🇮🇩', label: 'Indonesia' },
  { code: 'CA', flag: '🇨🇦', label: 'Canada' },
];

export function getFlagEmoji(code?: string): string {
  const found = COUNTRY_OPTIONS.find((c) => c.code === code);
  return found ? found.flag : '🌍';
}

export interface MindGameTaunt {
  id: string;
  text: string;
  emoji: string;
  roleFilter?: TurnRole;
}

export interface RoundSummary {
  roundNumber: number;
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
  { id: 'tier3-left', tier: 3, positionIndex: 0, brandName: 'SKYLINE GIANT', tagline: 'Wide Top Billboard · $16/day', bgColor: '#0c4a6e', accentColor: '#38bdf8', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$16/day' },
  { id: 'tier3-center', tier: 3, positionIndex: 1, brandName: 'MEGA BILLBOARD', tagline: 'Biggest Center Screen · $29/day', bgColor: '#3b0764', accentColor: '#e879f9', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$29/day' },
  { id: 'tier3-right', tier: 3, positionIndex: 2, brandName: 'LAUNCH YOUR GAME', tagline: 'Promote to Global Players · $16/day', bgColor: '#064e3b', accentColor: '#34d399', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$16/day' },

  { id: 'tier2-0', tier: 2, positionIndex: 3, brandName: 'YOUR AD HERE', tagline: 'Upper Tier Slot · $10/day', bgColor: '#0f172a', accentColor: '#60a5fa', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$10/day' },
  { id: 'tier2-1', tier: 2, positionIndex: 4, brandName: 'INDIE DEV SPOT', tagline: 'Above Goal Prime · $18/day', bgColor: '#1e1b4b', accentColor: '#a855f7', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$18/day' },
  { id: 'tier2-2', tier: 2, positionIndex: 5, brandName: 'PRIME CENTER LED', tagline: 'Every Kick Looks Right Here · $24/day', bgColor: '#4c0519', accentColor: '#fb7185', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$24/day' },
  { id: 'tier2-3', tier: 2, positionIndex: 6, brandName: 'CREATOR PROMO', tagline: 'YouTube / Twitch / X · $18/day', bgColor: '#134e4a', accentColor: '#2dd4bf', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$18/day' },
  { id: 'tier2-4', tier: 2, positionIndex: 7, brandName: 'AI TOOL / SAAS', tagline: 'Self-Serve Slot · $10/day', bgColor: '#172554', accentColor: '#38bdf8', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$10/day' },

  { id: 'tier1-0', tier: 1, positionIndex: 8, brandName: 'BLOX KICKS', tagline: 'Pitch-Side Slot · $7/day', bgColor: '#0f172a', accentColor: '#38bdf8', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$7/day' },
  { id: 'tier1-1', tier: 1, positionIndex: 9, brandName: 'BOOK THIS BOARD', tagline: 'Next to Goalpost · $12/day', bgColor: '#1e1b4b', accentColor: '#818cf8', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$12/day' },
  { id: 'tier1-2-champ', tier: 1, positionIndex: 10, isChampionSlot: true, brandName: '👑 #1: KICK_GOD_KR', tagline: '12 Win Streak · "Unstoppable"', bgColor: '#451a03', accentColor: '#facc15', textColor: '#fef08a', url: '#ranking', pricePerDay: '#1 Free' },
  { id: 'tier1-3', tier: 1, positionIndex: 11, brandName: 'YOUR BRAND HERE', tagline: 'Next to Goalpost · $12/day', bgColor: '#064e3b', accentColor: '#34d399', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$12/day' },
  { id: 'tier1-4', tier: 1, positionIndex: 12, brandName: 'BLOX ENERGY', tagline: 'Pitch-Side Slot · $7/day', bgColor: '#4c0519', accentColor: '#f43f5e', textColor: '#ffffff', url: '#ad-market', pricePerDay: '$7/day' },
];

export const INITIAL_LEADERBOARD: LeaderboardEntry[] = [
  { rank: 1, name: 'KICK_GOD_KR', country: 'KR', elo: 1840, streak: 12, wins: 48, losses: 9, motto: 'Center 10 times in a row', jerseyColor: '#eab308' },
  { rank: 2, name: 'YASHIN_BLOX', country: 'DE', elo: 1765, streak: 7, wins: 39, losses: 11, motto: 'Right side is a wall', jerseyColor: '#ef4444' },
  { rank: 3, name: 'MIND_READER', country: 'US', elo: 1690, streak: 5, wins: 31, losses: 12, motto: 'I read every move', jerseyColor: '#8b5cf6' },
  { rank: 4, name: 'SONNY_777', country: 'GB', elo: 1610, streak: 4, wins: 27, losses: 14, motto: 'Top bins only', jerseyColor: '#0ea5e9' },
  { rank: 5, name: 'PANENKA_BOY', country: 'BR', elo: 1520, streak: 2, wins: 22, losses: 15, motto: 'Joga Bonito!', jerseyColor: '#10b981' },
];
