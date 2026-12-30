const ALL_DIRS = ['left', 'center', 'right'];

const BOT_POOL = [
  {
    name: 'ROBLOX_RONALDO',
    country: 'PT',
    elo: 1495,
    streak: 3,
    jerseyColor: '#ef4444',
    jerseyNumber: '7',
    motto: 'SIUUU! Right corner!',
    persona: 'right_lover',
  },
  {
    name: 'LEFT_SNIPER_99',
    country: 'BR',
    elo: 1565,
    streak: 5,
    jerseyColor: '#0ea5e9',
    jerseyNumber: '99',
    motto: 'Top left every time',
    persona: 'left_sniper',
  },
  {
    name: 'PANENKA_KING',
    country: 'FR',
    elo: 1625,
    streak: 4,
    jerseyColor: '#9333ea',
    jerseyNumber: '10',
    motto: 'Ice cold down the middle',
    persona: 'center_bold',
  },
  {
    name: 'COUNTER_GENIUS',
    country: 'JP',
    elo: 1705,
    streak: 6,
    jerseyColor: '#10b981',
    jerseyNumber: '8',
    motto: 'Already read your pattern',
    persona: 'mind_counter',
  },
];

function pickWeighted(weights) {
  const total = weights.left + weights.center + weights.right;
  const r = Math.random() * total;
  if (r < weights.left) return 'left';
  if (r < weights.left + weights.center) return 'center';
  return 'right';
}

function seedHistory(persona, isKick) {
  const weights =
    persona === 'right_lover'
      ? isKick ? { left: 20, center: 20, right: 60 } : { left: 30, center: 20, right: 50 }
      : persona === 'left_sniper'
        ? isKick ? { left: 58, center: 22, right: 20 } : { left: 50, center: 20, right: 30 }
        : persona === 'center_bold'
          ? isKick ? { left: 25, center: 50, right: 25 } : { left: 32, center: 36, right: 32 }
          : { left: 34, center: 33, right: 33 };
  const arr = [];
  for (let i = 0; i < 8; i++) arr.push(pickWeighted(weights));
  return arr;
}

export function createServerBot() {
  const base = BOT_POOL[Math.floor(Math.random() * BOT_POOL.length)];
  return {
    ...base,
    isBot: true,
    kickHistory: seedHistory(base.persona, true),
    keepHistory: seedHistory(base.persona, false),
  };
}

export function pickBotWorldMove(bot, botRole, humanHistoryOppositeRole) {
  const weights =
    bot.persona === 'right_lover'
      ? { left: 22, center: 22, right: 56 }
      : bot.persona === 'left_sniper'
        ? { left: 56, center: 22, right: 22 }
        : bot.persona === 'center_bold'
          ? { left: 26, center: 48, right: 26 }
          : { left: 33, center: 34, right: 33 };

  if (humanHistoryOppositeRole.length >= 2) {
    const counts = { left: 0, center: 0, right: 0 };
    for (const d of humanHistoryOppositeRole) counts[d] = (counts[d] || 0) + 1;
    const favDir = ALL_DIRS.reduce((a, b) => (counts[a] >= counts[b] ? a : b));

    if (botRole === 'keeper') {
      weights[favDir] += bot.persona === 'mind_counter' ? 35 : 16;
    } else {
      for (const d of ALL_DIRS) {
        if (d !== favDir) weights[d] += bot.persona === 'mind_counter' ? 22 : 10;
      }
    }
  }

  const ownHist = botRole === 'kicker' ? bot.kickHistory : bot.keepHistory;
  const lastTwo = ownHist.slice(-2);
  if (lastTwo.length === 2 && lastTwo[0] === lastTwo[1]) {
    weights[lastTwo[0]] = Math.max(10, weights[lastTwo[0]] - 20);
  }
  return pickWeighted(weights);
}

const BOT_TAUNTS = {
  en: {
    replies: [
      'Total bluff 😏',
      'Really going there? Good luck 👀',
      'Mind games already? 🤔',
      'Read your pattern completely 🧠',
    ],
    kicker: [
      'Top corner incoming ⚽',
      'Panenka down the middle...? 🤔',
      'Left side looks wide open 👀',
      'Try stopping this one 😏',
    ],
    keeper: [
      'Your eyes say right corner 🧤',
      'Go middle and I catch it 🔥',
      'I know your next pick 🧠',
      'Take your best shot! 💪',
    ],
  },
  vi: {
    replies: [
      'Lừa tình thôi đúng không 😏',
      'Thật không đó? Coi chừng hớ 👀',
      'Bắt đầu đấu tâm lý rồi à 🤔',
      'Đọc vị hết rồi nhé 🧠',
    ],
    kicker: [
      'Đóng góc chết luôn nhé ⚽',
      'Sút Panenka vào giữa nhỉ...? 🤔',
      'Góc trái trống quá kìa 👀',
      'Bắt nổi quả này không 😏',
    ],
    keeper: [
      'Nhìn mắt là biết sút góc phải 🧤',
      'Đóng giữa là ôm gọn luôn 🔥',
      'Biết thừa bạn định sút đâu rồi 🧠',
      'Sút mạnh lên xem nào! 💪',
    ],
  },
  ko: {
    replies: [
      '그거 완전 블러핑이네 😏',
      '진짜 거기? 후회할 텐데 ㅋ',
      '심리전 들어오네 👀',
      '아~ 패턴 딱 읽혔다 🧠',
    ],
    kicker: [
      '구석으로 꽂아줄게 ⚽',
      '이번엔 가운데 갈까...? 🤔',
      '왼쪽 비어보이는데 👀',
      '막을 수 있으면 막아봐 😏',
    ],
    keeper: [
      '니 눈빛 보니까 오른쪽이다 🧤',
      '가운데 차면 바로 잡음 ㅋ',
      '어디로 찰지 다 안다 🧠',
      '자신 있으면 차봐 🔥',
    ],
  },
};

export function getBotTaunt(botRole, replyToText, lang = 'en') {
  const pack = BOT_TAUNTS[lang] || BOT_TAUNTS.en;
  if (replyToText) {
    return pack.replies[Math.floor(Math.random() * pack.replies.length)];
  }
  const pool = botRole === 'kicker' ? pack.kicker : pack.keeper;
  return pool[Math.floor(Math.random() * pool.length)];
}
