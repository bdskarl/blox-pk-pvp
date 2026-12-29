import { Direction } from './types';

export type Lang = 'en' | 'ko';

export function detectInitialLang(): Lang {
  try {
    const saved = localStorage.getItem('bloxpk_lang');
    if (saved === 'en' || saved === 'ko') return saved;
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ko')) {
    return 'ko';
  }
  return 'en';
}

export const TAUNTS_BY_LANG: Record<Lang, Array<{ id: string; text: string }>> = {
  en: [
    { id: 't1', text: 'Going left 😏' },
    { id: 't2', text: 'Straight middle 🔥' },
    { id: 't3', text: 'Right is wide open 👀' },
    { id: 't4', text: 'Read you like a book 🧠' },
    { id: 't5', text: 'Nice bluff 🤔' },
    { id: 't6', text: 'Scared? 🧤' },
  ],
  ko: [
    { id: 't1', text: '왼쪽 꽂는다 😏' },
    { id: 't2', text: '가운데 정면승부! 🔥' },
    { id: 't3', text: '오른쪽 비었네 👀' },
    { id: 't4', text: '다 읽었어 ㅋㅋ 🧠' },
    { id: 't5', text: '블러핑이지? 🤔' },
    { id: 't6', text: '쫄았냐? 🧤' },
  ],
};

export const DIR_LABEL_BY_LANG: Record<Lang, Record<Direction, string>> = {
  en: { left: 'Left', center: 'Center', right: 'Right' },
  ko: { left: '왼쪽', center: '가운데', right: '오른쪽' },
};

export const UI_TEXT = {
  en: {
    adMarketBtn: 'Ad Market',
    liveOnline: (n: number) => `LIVE · ${n} Online`,
    reconnecting: 'Reconnecting...',
    kickerRole: '⚽ YOUR KICK — Pick a corner & outsmart the keeper!',
    keeperRole: '🧤 YOUR SAVE — Read the pattern & dive!',
    oppLocked: '⚡ Opponent locked in!',
    oppThinking: 'Opponent thinking... 👀',
    patternTitle: '🧠 Opponent Pattern (Your View)',
    samples: (n: number) => `${n} picks`,
    oppDiveTendency: (name: string) => `${name}'s dive tendency`,
    oppKickTendency: (name: string) => `${name}'s kick tendency`,
    recentFive: 'Last 5 Picks',
    firstMatchData: 'Collecting first match data...',
    myExposedPattern: 'Your visible pattern',
    shoot: 'Shoot',
    dive: 'Dive',
    lockedWaiting: 'Locked in! Waiting for opponent...',
    lockDir: (dir: string) => `Lock ${dir} (Space)`,
    pickPrompt: 'Pick a direction (free to switch within 10s)',
    lobbyTag: 'GLOBAL 3D PvP · MIND GAME PENALTY',
    lobbySub1: 'Pure Left · Center · Right Rock-Paper-Scissors mind games!',
    lobbySub2: '10s countdown, exposed opponent patterns, live PvP (3.5s smart AI fallback).',
    nicknameLabel: 'Nickname',
    mottoLabel: '#1 Billboard Motto',
    quickMatch: 'Quick PvP Match',
    createRoom: 'Friend Room',
    joinPlaceholder: 'Friend Room Code (e.g. AB12C)',
    joinBtn: 'Join',
    rankingTitle: 'Global PvP Ranking',
    allTimeTab: '🏆 All-Time ELO',
    dailyTab: '🔥 Daily Wins',
    adMarketBannerBtn: 'Book Stadium LED Ad Board (From $7/day)',
    rematch: 'Play Again',
    backLobby: 'Lobby / Rank',
    winTitle: 'VICTORY!',
    winForfeit: 'OPPONENT LEFT · WIN!',
    loseTitle: 'DEFEAT!',
    sponsorVisit: 'Visit',
    sponsorBook: 'Book Ad',
    cancelMatch: 'Cancel',
    roundLabel: (r: number, base: number, sd: boolean) =>
      sd ? `Sudden Death #${r}` : `Round ${r} / ${base}`,
  },
  ko: {
    adMarketBtn: '광고판 마켓',
    liveOnline: (n: number) => `LIVE · ${n}명 접속`,
    reconnecting: '서버 재연결 중...',
    kickerRole: '⚽ 키커 차례 — 골대 구석을 노려라!',
    keeperRole: '🧤 골키퍼 차례 — 슛 방향을 예측해 막아라!',
    oppLocked: '⚡ 상대 선택 완료!',
    oppThinking: '상대 고민 중... 👀',
    patternTitle: '🧠 상대 패턴 분석 (내 화면 기준)',
    samples: (n: number) => `${n}회 누적`,
    oppDiveTendency: (name: string) => `${name}의 골키퍼 다이빙 성향`,
    oppKickTendency: (name: string) => `${name}의 키커 슈팅 성향`,
    recentFive: '최근 5구 히스토리',
    firstMatchData: '첫 경기 데이터 수집 중...',
    myExposedPattern: '내 노출 패턴',
    shoot: '슛',
    dive: '다이빙',
    lockedWaiting: '선택 확정! 상대 대기 중...',
    lockDir: (dir: string) => `${dir} 확정하기 (Space)`,
    pickPrompt: '방향을 선택하세요 (10초 내 변경 가능)',
    lobbyTag: '글로벌 3D PvP · 심리전 승부차기',
    lobbySub1: '왼쪽 · 가운데 · 오른쪽 순수 가위바위보 심리전!',
    lobbySub2: '10초 기싸움, 상대 패턴 분석, 실시간 PvP (3.5초 미매칭 시 패턴 AI 폴백).',
    nicknameLabel: '내 닉네임',
    mottoLabel: '1위 전광판 한마디',
    quickMatch: '빠른 PvP 매칭 시작',
    createRoom: '친구 방 만들기',
    joinPlaceholder: '친구 방 코드 입력 (예: AB12C)',
    joinBtn: '방 입장',
    rankingTitle: '글로벌 PvP 랭킹',
    allTimeTab: '🏆 전체 ELO 랭킹',
    dailyTab: '🔥 오늘의 일간 랭킹',
    adMarketBannerBtn: '골대 뒤 LED 광고판 입점 ($7/일~)',
    rematch: '바로 재도전',
    backLobby: '로비 / 랭킹',
    winTitle: '승부차기 승리!',
    winForfeit: '상대 기권 · 부전승!',
    loseTitle: '아쉬운 패배!',
    sponsorVisit: '방문',
    sponsorBook: '광고 문의',
    cancelMatch: '매칭 취소',
    roundLabel: (r: number, base: number, sd: boolean) =>
      sd ? `서든데스 ${r}구` : `${r} / ${base} 라운드`,
  },
} as const;
