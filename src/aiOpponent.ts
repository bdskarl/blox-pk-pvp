import { Direction, DirectionStats } from './types';

export interface OpponentProfile {
  name: string;
  elo: number;
  streak: number;
  jerseyColor: string;
  shortsColor: string;
  skinColor: string;
  persona: 'right_lover' | 'left_sniper' | 'center_bold' | 'mind_counter';
  personaLabel: string;
  // Seeded historical tendencies so pattern HUD is immediately meaningful on Turn 1!
  kickHistory: Direction[];
  keepHistory: Direction[];
}

const OPPONENT_POOL: Array<Omit<OpponentProfile, 'kickHistory' | 'keepHistory'>> = [
  {
    name: 'ROBLOX_RONALDO',
    elo: 1480,
    streak: 3,
    jerseyColor: '#ef4444',
    shortsColor: '#1e293b',
    skinColor: '#f1c27d',
    persona: 'right_lover',
    personaLabel: '우측 강슛 성향',
  },
  {
    name: 'LEFT_SNIPER_99',
    elo: 1560,
    streak: 5,
    jerseyColor: '#2563eb',
    shortsColor: '#ffffff',
    skinColor: '#ffdbac',
    persona: 'left_sniper',
    personaLabel: '좌측 구석 집착',
  },
  {
    name: 'PANENKA_KING',
    elo: 1620,
    streak: 4,
    jerseyColor: '#9333ea',
    shortsColor: '#0f172a',
    skinColor: '#e0ac69',
    persona: 'center_bold',
    personaLabel: '강심장 가운데파',
  },
  {
    name: 'COUNTER_GENIUS',
    elo: 1710,
    streak: 6,
    jerseyColor: '#10b981',
    shortsColor: '#064e3b',
    skinColor: '#f5cfa0',
    persona: 'mind_counter',
    personaLabel: '역심리 수읽기형',
  },
];

const ALL_DIRS: Direction[] = ['left', 'center', 'right'];

function pickWeighted(weights: Record<Direction, number>): Direction {
  const total = weights.left + weights.center + weights.right;
  const r = Math.random() * total;
  if (r < weights.left) return 'left';
  if (r < weights.left + weights.center) return 'center';
  return 'right';
}

function generateSeedHistory(persona: OpponentProfile['persona'], isKick: boolean): Direction[] {
  const weights: Record<Direction, number> =
    persona === 'right_lover'
      ? isKick ? { left: 20, center: 20, right: 60 } : { left: 30, center: 20, right: 50 }
      : persona === 'left_sniper'
      ? isKick ? { left: 58, center: 22, right: 20 } : { left: 50, center: 20, right: 30 }
      : persona === 'center_bold'
      ? isKick ? { left: 25, center: 50, right: 25 } : { left: 32, center: 36, right: 32 }
      : { left: 34, center: 33, right: 33 };

  const out: Direction[] = [];
  for (let i = 0; i < 8; i++) {
    out.push(pickWeighted(weights));
  }
  return out;
}

export function createSmartOpponent(): OpponentProfile {
  const base = OPPONENT_POOL[Math.floor(Math.random() * OPPONENT_POOL.length)];
  return {
    ...base,
    kickHistory: generateSeedHistory(base.persona, true),
    keepHistory: generateSeedHistory(base.persona, false),
  };
}

export function computeDirectionStats(history: Direction[]): DirectionStats {
  const total = history.length;
  if (total === 0) {
    return { left: 33, center: 34, right: 33, total: 0, recent: [] };
  }
  let l = 0;
  let c = 0;
  let r = 0;
  for (const d of history) {
    if (d === 'left') l++;
    else if (d === 'center') c++;
    else r++;
  }
  return {
    left: Math.round((l / total) * 100),
    center: Math.round((c / total) * 100),
    right: Math.round((r / total) * 100),
    total,
    recent: history.slice(-5),
  };
}

export function chooseOpponentMove(
  opponent: OpponentProfile,
  opponentRole: 'kicker' | 'keeper',
  playerHistoryInOppositeRole: Direction[],
): Direction {
  // Mind-game AI: blends persona tendency with player pattern reading
  const weights: Record<Direction, number> =
    opponent.persona === 'right_lover'
      ? { left: 22, center: 22, right: 56 }
      : opponent.persona === 'left_sniper'
      ? { left: 56, center: 22, right: 22 }
      : opponent.persona === 'center_bold'
      ? { left: 26, center: 48, right: 26 }
      : { left: 33, center: 34, right: 33 };

  // If player has repeated a move or favors a side, counter-read!
  if (playerHistoryInOppositeRole.length >= 2) {
    const pStats = computeDirectionStats(playerHistoryInOppositeRole);
    const favDir = ALL_DIRS.reduce((a, b) => (pStats[a] >= pStats[b] ? a : b));

    if (opponentRole === 'keeper') {
      // Opponent wants to MATCH player's likely kick direction
      weights[favDir] += opponent.persona === 'mind_counter' ? 35 : 16;
    } else {
      // Opponent wants to AVOID player's favorite dive direction
      for (const d of ALL_DIRS) {
        if (d !== favDir) {
          weights[d] += opponent.persona === 'mind_counter' ? 22 : 10;
        }
      }
    }
  }

  // Slight anti-streak jitter so it feels human
  const ownHistory = opponentRole === 'kicker' ? opponent.kickHistory : opponent.keepHistory;
  const lastTwo = ownHistory.slice(-2);
  if (lastTwo.length === 2 && lastTwo[0] === lastTwo[1]) {
    weights[lastTwo[0]] = Math.max(10, weights[lastTwo[0]] - 20);
  }

  return pickWeighted(weights);
}

export function getOpponentMindGameTaunt(
  opponentRole: 'kicker' | 'keeper',
  playerTaunt?: string,
): string {
  if (playerTaunt) {
    const replies = [
      '그거 완전 블러핑이네 😏',
      '진짜 거기? 후회할 텐데 ㅋ',
      '심리전 들어오네 👀',
      '아~ 패턴 딱 읽혔다 🧠',
    ];
    return replies[Math.floor(Math.random() * replies.length)];
  }
  const kickerLines = [
    '구석으로 꽂아줄게 ⚽',
    '이번엔 가운데 갈까...? 🤔',
    '왼쪽 비어보이는데 👀',
    '막을 수 있으면 막아봐 😏',
  ];
  const keeperLines = [
    '니 눈빛 보니까 오른쪽이다 🧤',
    '가운데 차면 바로 잡음 ㅋ',
    '어디로 찰지 다 안다 🧠',
    '자신 있으면 차봐 🔥',
  ];
  const pool = opponentRole === 'kicker' ? kickerLines : keeperLines;
  return pool[Math.floor(Math.random() * pool.length)];
}
