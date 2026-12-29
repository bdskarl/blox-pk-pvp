import { Direction } from './types';

export type Lang = 'en' | 'vi' | 'ko';

export function detectInitialLang(): Lang {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
    if (param === 'en' || param === 'vi' || param === 'ko') {
      try {
        localStorage.setItem('bloxpk_lang', param);
      } catch {
        // ignore
      }
      return param;
    }
  }
  try {
    const saved = localStorage.getItem('bloxpk_lang');
    if (saved === 'en' || saved === 'vi' || saved === 'ko') return saved;
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined') {
    const nl = navigator.language?.toLowerCase() || '';
    if (nl.startsWith('vi')) return 'vi';
    if (nl.startsWith('ko')) return 'ko';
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
  vi: [
    { id: 't1', text: 'Sút góc trái nhé 😏' },
    { id: 't2', text: 'Đóng giữa luôn! 🔥' },
    { id: 't3', text: 'Góc phải trống kìa 👀' },
    { id: 't4', text: 'Bắt bài rồi haha 🧠' },
    { id: 't5', text: 'Lừa tình à? 🤔' },
    { id: 't6', text: 'Run tay chưa? 🧤' },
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
  vi: { left: 'Trái', center: 'Giữa', right: 'Phải' },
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
  vi: {
    adMarketBtn: 'Đặt Biển LED',
    liveOnline: (n: number) => `TRỰC TIẾP · ${n} Online`,
    reconnecting: 'Đang kết nối lại...',
    kickerRole: '⚽ LƯỢT SÚT — Chọn góc & đánh lừa thủ môn!',
    keeperRole: '🧤 LƯỢT BẮT — Đọc vị đối thủ & đổ người!',
    oppLocked: '⚡ Đối thủ đã chốt!',
    oppThinking: 'Đối thủ đang cân não... 👀',
    patternTitle: '🧠 Thói quen đối thủ (Góc nhìn của bạn)',
    samples: (n: number) => `${n} lượt`,
    oppDiveTendency: (name: string) => `Xu hướng đổ người của ${name}`,
    oppKickTendency: (name: string) => `Xu hướng sút của ${name}`,
    recentFive: '5 lượt gần nhất',
    firstMatchData: 'Đang thu thập dữ liệu trận đầu...',
    myExposedPattern: 'Thói quen bạn đang lộ',
    shoot: 'Sút',
    dive: 'Bắt',
    lockedWaiting: 'Đã chốt! Đang chờ đối thủ...',
    lockDir: (dir: string) => `Chốt ${dir} (Space)`,
    pickPrompt: 'Chọn hướng (được đổi thoải mái trong 10s)',
    lobbyTag: 'ĐÁ LUÂN LƯU 3D PvP · ĐẤU TRÍ 1v1',
    lobbySub1: 'Trái · Giữa · Phải — Thuần đấu trí tâm lý 10 giây!',
    lobbySub2: 'Lộ thói quen đối thủ, đấu PvP trực tuyến & phòng solo bạn bè (không cần tải).',
    nicknameLabel: 'Tên người chơi',
    mottoLabel: 'Khẩu hiệu Top 1 Bảng LED',
    quickMatch: 'Tìm Trận PvP Nhanh',
    createRoom: 'Tạo Phòng Solo Bạn',
    joinPlaceholder: 'Nhập mã phòng bạn bè (vd: AB12C)',
    joinBtn: 'Vào Phòng',
    rankingTitle: 'Bảng Xếp Hạng Thế Giới',
    allTimeTab: '🏆 Top ELO Toàn Cầu',
    dailyTab: '🔥 Top Thắng Hôm Nay',
    adMarketBannerBtn: 'Đặt Biển Quảng Cáo LED Sân Vận Động ($7/ngày~)',
    rematch: 'Đá Trận Mới',
    backLobby: 'Sảnh / BXH',
    winTitle: 'CHIẾN THẮNG!',
    winForfeit: 'ĐỐI THỦ THOÁT · THẮNG!',
    loseTitle: 'THẤT BẠI!',
    sponsorVisit: 'Xem ngay',
    sponsorBook: 'Đặt biển',
    cancelMatch: 'Hủy tìm trận',
    roundLabel: (r: number, base: number, sd: boolean) =>
      sd ? `Cái Chết Bất Ngờ #${r}` : `Lượt ${r} / ${base}`,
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
