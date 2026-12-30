import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Trophy,
  Megaphone,
  Volume2,
  VolumeX,
  Users,
  Swords,
  Lock,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
  RotateCcw,
  Shield,
  Target,
  X,
  Wifi,
  WifiOff,
  DoorOpen,
  Globe,
  Share2,
} from 'lucide-react';
import {
  AdAnalyticsSummary,
  AdBoardSlot,
  COUNTRY_OPTIONS,
  DEFAULT_AD_BOARDS,
  Direction,
  INITIAL_LEADERBOARD,
  KickOutcome,
  LeaderboardEntry,
  MatchPhase,
  RoundSummary,
  TurnRole,
  getFlagEmoji,
} from './types';
import { DIR_LABEL_BY_LANG, Lang, TAUNTS_BY_LANG, UI_TEXT, detectInitialLang } from './i18n';
import AdStudioModal from './components/AdStudioModal';
import { computeDirectionStats } from './aiOpponent';
import { soundEngine } from './sound';
import { StadiumScene } from './three/StadiumScene';
import { PvpClient, ServerEvent, ServerOpponent } from './net/pvpClient';

const TURN_SECONDS = 10;
const BASE_ROUNDS = 5;

// Coordinate conversion so player ALWAYS chooses relative to their current camera screen!
function screenToWorld(dir: Direction, role: TurnRole): Direction {
  if (role === 'kicker' || dir === 'center') return dir;
  return dir === 'left' ? 'right' : 'left';
}

function worldToScreen(dir: Direction, role: TurnRole): Direction {
  return screenToWorld(dir, role);
}

function dirArrow(dir: Direction): string {
  if (dir === 'left') return '⬅️';
  if (dir === 'center') return '⬆️';
  return '➡️';
}

function getInitialNickname(): string {
  try {
    const saved = localStorage.getItem('bloxpk_name');
    if (saved && saved.trim()) return saved.trim().slice(0, 14);
  } catch {
    // ignore storage errors
  }
  return `STRIKER_${Math.floor(100 + Math.random() * 900)}`;
}

function getInitialCountry(): string {
  if (typeof window !== 'undefined') {
    const lp = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
    if (lp === 'vi') return 'VN';
    if (lp === 'ko') return 'KR';
  }
  try {
    const saved = localStorage.getItem('bloxpk_country');
    if (saved && COUNTRY_OPTIONS.some((c) => c.code === saved)) return saved;
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined') {
    const lang = navigator.language?.toLowerCase() || '';
    if (lang.startsWith('ko')) return 'KR';
    if (lang.startsWith('ja')) return 'JP';
    if (lang.startsWith('pt')) return 'BR';
    if (lang.startsWith('de')) return 'DE';
    if (lang.startsWith('fr')) return 'FR';
    if (lang.startsWith('es')) return 'ES';
    if (lang.startsWith('vi')) return 'VN';
    if (lang.startsWith('th')) return 'TH';
  }
  return 'US';
}

const JERSEY_PRESETS = [
  '#2563eb', // Blue
  '#ef4444', // Red
  '#10b981', // Green
  '#eab308', // Gold
  '#9333ea', // Purple
  '#f97316', // Orange
  '#0f172a', // Black
  '#f8fafc', // White
];

function getInitialJerseyColor(): string {
  try {
    const saved = localStorage.getItem('bloxpk_jersey_color');
    if (saved && /^#[0-9a-fA-F]{6}$/.test(saved)) return saved;
  } catch {
    // ignore
  }
  return '#2563eb';
}

function getInitialJerseyNumber(): string {
  try {
    const saved = localStorage.getItem('bloxpk_jersey_number');
    if (saved && /^[0-9]{1,2}$/.test(saved)) return saved;
  } catch {
    // ignore
  }
  return '10';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<StadiumScene | null>(null);
  const clientRef = useRef<PvpClient | null>(null);

  // Language (Global EN default + KO toggle)
  const [lang, setLang] = useState<Lang>(detectInitialLang);
  const t = UI_TEXT[lang];
  const dirLabels = DIR_LABEL_BY_LANG[lang];
  const taunts = TAUNTS_BY_LANG[lang];

  // Connection & live server stats
  const [connected, setConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);

  // Player profile & ranking
  const [playerName, setPlayerName] = useState<string>(getInitialNickname);
  const [playerCountry, setPlayerCountry] = useState<string>(getInitialCountry);
  const [playerMotto, setPlayerMotto] = useState('Mind game champion');
  const [playerJerseyColor, setPlayerJerseyColor] = useState<string>(getInitialJerseyColor);
  const [playerJerseyNumber, setPlayerJerseyNumber] = useState<string>(getInitialJerseyNumber);
  const [playerElo, setPlayerElo] = useState(1500);
  const [playerStreak, setPlayerStreak] = useState(0);
  const [rankingTab, setRankingTab] = useState<'all' | 'daily'>('all');
  const [leaderboardAll, setLeaderboardAll] = useState<LeaderboardEntry[]>(INITIAL_LEADERBOARD);
  const [leaderboardDaily, setLeaderboardDaily] = useState<LeaderboardEntry[]>(INITIAL_LEADERBOARD);

  // Ad board monetization state (synced from server)
  const [adBoards, setAdBoards] = useState<AdBoardSlot[]>(DEFAULT_AD_BOARDS);
  const [adSummary, setAdSummary] = useState<AdAnalyticsSummary>({
    totalImpressions: 16100,
    totalClicks: 655,
    avgCtr: 4.07,
    pendingCount: 0,
    approvedRevenueUsd: 0,
  });
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [activeSponsorIdx, setActiveSponsorIdx] = useState(0);

  // Sound & Invite Room helpers
  const [muted, setMuted] = useState(false);
  const [patternExpanded, setPatternExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [hostedRoomCode, setHostedRoomCode] = useState<string | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomError, setRoomError] = useState<string | null>(null);

  // Match state (server-authoritative)
  const [phase, setPhase] = useState<MatchPhase>('lobby');
  const [matchStatusText, setMatchStatusText] = useState('');
  const [isBotMatch, setIsBotMatch] = useState(false);
  const [opponent, setOpponent] = useState<ServerOpponent>({
    name: 'ROBLOX_RONALDO',
    elo: 1500,
    streak: 0,
    motto: '',
    jerseyColor: '#ef4444',
    isBot: true,
    kickHistory: [],
    keepHistory: [],
  });

  const [turnIndex, setTurnIndex] = useState(0);
  const [roundNumber, setRoundNumber] = useState(1);
  const [playerRole, setPlayerRole] = useState<TurnRole>('kicker');
  const [playerShots, setPlayerShots] = useState<KickOutcome[]>([]);
  const [oppShots, setOppShots] = useState<KickOutcome[]>([]);
  const [playerKickHistory, setPlayerKickHistory] = useState<Direction[]>([]);
  const [playerKeepHistory, setPlayerKeepHistory] = useState<Direction[]>([]);

  // 10-second mind-game turn state
  const [timeLeft, setTimeLeft] = useState(TURN_SECONDS);
  const [selectedScreenDir, setSelectedScreenDir] = useState<Direction | null>(null);
  const [playerLocked, setPlayerLocked] = useState(false);
  const [opponentLocked, setOpponentLocked] = useState(false);
  const [playerBubble, setPlayerBubble] = useState<string | null>(null);
  const [opponentBubble, setOpponentBubble] = useState<string | null>(null);

  const [lastRound, setLastRound] = useState<RoundSummary | null>(null);
  const [winner, setWinner] = useState<'you' | 'opponent' | null>(null);
  const [matchEndReason, setMatchEndReason] = useState<string | undefined>(undefined);
  const [lastEloDelta, setLastEloDelta] = useState(0);
  const [finalScores, setFinalScores] = useState<{ you: number; opp: number }>({ you: 0, opp: 0 });

  // Refs for fresh state inside WS event listener
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const playerCountryRef = useRef(playerCountry);
  playerCountryRef.current = playerCountry;
  const playerMottoRef = useRef(playerMotto);
  playerMottoRef.current = playerMotto;
  const playerJerseyColorRef = useRef(playerJerseyColor);
  playerJerseyColorRef.current = playerJerseyColor;
  const playerJerseyNumberRef = useRef(playerJerseyNumber);
  playerJerseyNumberRef.current = playerJerseyNumber;
  const opponentRef = useRef(opponent);
  opponentRef.current = opponent;
  const selectedDirRef = useRef<Direction | null>(null);
  selectedDirRef.current = selectedScreenDir;
  const pendingAutoJoinRoomRef = useRef<string | null>(null);

  const isSuddenDeath = roundNumber > BASE_ROUNDS;

  // Save nickname, country & custom uniform locally
  useEffect(() => {
    try {
      if (playerName.trim()) localStorage.setItem('bloxpk_name', playerName.trim());
      localStorage.setItem('bloxpk_country', playerCountry);
      localStorage.setItem('bloxpk_jersey_color', playerJerseyColor);
      if (playerJerseyNumber) localStorage.setItem('bloxpk_jersey_number', playerJerseyNumber);
    } catch {
      // ignore
    }
  }, [playerName, playerCountry, playerJerseyColor, playerJerseyNumber]);

  // Live 3D uniform preview in lobby whenever user changes jersey color or number
  useEffect(() => {
    if (phase === 'lobby') {
      sceneRef.current?.setTeamColors(
        playerJerseyColor,
        opponentRef.current.jerseyColor || '#ef4444',
        playerJerseyNumber || '10',
        opponentRef.current.jerseyNumber || '1',
      );
    }
  }, [phase, playerJerseyColor, playerJerseyNumber]);

  // Detect ?room=XXXXX invite query parameter on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code && code.trim()) {
      const normalized = code.trim().toUpperCase();
      setJoinCodeInput(normalized);
      pendingAutoJoinRoomRef.current = normalized;
    }
  }, []);

  // Mount Three.js 3D Roblox Stadium once
  useEffect(() => {
    if (!mountRef.current) return;
    const stadium = new StadiumScene(mountRef.current, adBoards);
    sceneRef.current = stadium;
    return () => {
      stadium.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync LED ad boards into 3D scene
  useEffect(() => {
    sceneRef.current?.setAdBoards(adBoards);
  }, [adBoards]);

  // Rotate featured sponsor card every 8 seconds across all 12 paid LED slots
  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveSponsorIdx((prev) => (prev + 1) % 12);
    }, 8000);
    return () => window.clearInterval(id);
  }, []);

  // Connect WebSocket PvP Client
  useEffect(() => {
    const handleEvent = (ev: ServerEvent) => {
      if (ev.type === 'server_state') {
        setOnlineCount(ev.onlineCount);
        setLeaderboardAll(ev.leaderboardAll);
        setLeaderboardDaily(ev.leaderboardDaily);
        if (ev.adBoards && ev.adBoards.length > 0) {
          setAdBoards(ev.adBoards);
        } else if (ev.champion) {
          setAdBoards((prev) =>
            prev.map((slot) =>
              slot.isChampionSlot
                ? {
                    ...slot,
                    brandName: `👑 #1: ${ev.champion.name}`,
                    tagline: `${ev.champion.streak} Win Streak · "${ev.champion.motto}"`,
                  }
                : slot,
            ),
          );
        }
        if (ev.adSummary) {
          setAdSummary(ev.adSummary);
        }
        return;
      }

      if (ev.type === 'profile_sync') {
        setPlayerElo(ev.profile.elo);
        setPlayerStreak(ev.profile.streak);
        setPlayerKickHistory(ev.profile.kickHistory || []);
        setPlayerKeepHistory(ev.profile.keepHistory || []);
        return;
      }

      if (ev.type === 'match_status') {
        const curT = UI_TEXT[langRef.current];
        if (ev.status === 'cancelled') {
          setHostedRoomCode(null);
          setPhase('lobby');
        } else {
          if (ev.status === 'searching') setMatchStatusText(curT.searchingStatus);
          else if (ev.status === 'bot_fallback') setMatchStatusText(curT.botFallbackStatus);
          else if (ev.status === 'found' && ev.opponentName) setMatchStatusText(curT.foundStatus(ev.opponentName));
          else setMatchStatusText(ev.message);
          setPhase('matching');
        }
        return;
      }

      if (ev.type === 'room_created') {
        const curT = UI_TEXT[langRef.current];
        setRoomError(null);
        setHostedRoomCode(ev.code);
        setMatchStatusText(curT.roomCreatedStatus(ev.code));
        setPhase('matching');
        return;
      }

      if (ev.type === 'room_error') {
        const curT = UI_TEXT[langRef.current];
        if (ev.errorCode === 'not_found') setRoomError(curT.roomNotFoundErr(ev.roomCode || ''));
        else if (ev.errorCode === 'self_join') setRoomError(curT.roomSelfErr);
        else if (ev.errorCode === 'host_left') setRoomError(curT.roomHostLeftErr);
        else setRoomError(ev.message);
        setHostedRoomCode(null);
        setPhase('lobby');
        return;
      }

      if (ev.type === 'match_start') {
        setHostedRoomCode(null);
        setRoomError(null);
        setIsBotMatch(ev.isBot);
        setOpponent(ev.opponent);
        setTurnIndex(ev.turnIndex);
        setRoundNumber(ev.roundNumber);
        setPlayerRole(ev.yourRole);
        setPlayerShots([]);
        setOppShots([]);
        setPlayerKickHistory(ev.yourProfile.kickHistory || []);
        setPlayerKeepHistory(ev.yourProfile.keepHistory || []);
        setTimeLeft(ev.timeLeft);
        setSelectedScreenDir(null);
        setPlayerLocked(false);
        setOpponentLocked(false);
        setPlayerBubble(null);
        setOpponentBubble(null);
        setLastRound(null);
        setWinner(null);
        setMatchEndReason(undefined);

        const myColor = ev.yourProfile.jerseyColor || playerJerseyColorRef.current || '#2563eb';
        const myNum = ev.yourProfile.jerseyNumber || playerJerseyNumberRef.current || '10';
        const oppColor = ev.opponent.jerseyColor || '#ef4444';
        const oppNum = ev.opponent.jerseyNumber || '7';
        if (ev.yourRole === 'kicker') {
          sceneRef.current?.setTeamColors(myColor, oppColor, myNum, oppNum);
        } else {
          sceneRef.current?.setTeamColors(oppColor, myColor, oppNum, myNum);
        }
        sceneRef.current?.resetForNextTurn(ev.yourRole);
        soundEngine.playWhistle();
        setPhase('choosing');
        return;
      }

      if (ev.type === 'turn_start') {
        setTurnIndex(ev.turnIndex);
        setRoundNumber(ev.roundNumber);
        setPlayerRole(ev.yourRole);
        setTimeLeft(ev.timeLeft);
        setSelectedScreenDir(null);
        setPlayerLocked(false);
        setOpponentLocked(false);
        setPlayerBubble(null);
        setOpponentBubble(null);
        setPlayerKickHistory(ev.yourKickHistory || []);
        setPlayerKeepHistory(ev.yourKeepHistory || []);
        setOpponent((prev) => ({
          ...prev,
          kickHistory: ev.opponentKickHistory || [],
          keepHistory: ev.opponentKeepHistory || [],
        }));

        const myColor = playerJerseyColorRef.current || '#2563eb';
        const myNum = playerJerseyNumberRef.current || '10';
        const oppColor = opponentRef.current.jerseyColor || '#ef4444';
        const oppNum = opponentRef.current.jerseyNumber || '7';
        if (ev.yourRole === 'kicker') {
          sceneRef.current?.setTeamColors(myColor, oppColor, myNum, oppNum);
        } else {
          sceneRef.current?.setTeamColors(oppColor, myColor, oppNum, myNum);
        }
        sceneRef.current?.resetForNextTurn(ev.yourRole);
        soundEngine.playWhistle();
        setPhase('choosing');
        return;
      }

      if (ev.type === 'timer_tick') {
        setTimeLeft(ev.timeLeft);
        if (ev.timeLeft > 0) {
          soundEngine.playTick(ev.timeLeft <= 3);
        }
        return;
      }

      if (ev.type === 'opponent_locked') {
        setOpponentLocked(true);
        return;
      }

      if (ev.type === 'opponent_taunt') {
        setOpponentBubble(ev.text);
        soundEngine.playTauntPop();
        return;
      }

      if (ev.type === 'turn_result') {
        setPhase('animating');
        sceneRef.current?.playKick({
          kickerWorldDir: ev.kickerWorldDir,
          keeperWorldDir: ev.keeperWorldDir,
          outcome: ev.outcome,
          onImpact: () => {
            soundEngine.playKick();
          },
          onComplete: () => {
            if (ev.outcome === 'goal') soundEngine.playGoal();
            else soundEngine.playSave();

            setPlayerShots(ev.yourShots);
            setOppShots(ev.opponentShots);
            setLastRound({
              roundNumber: ev.roundNumber,
              turnIndex: ev.turnIndex,
              playerRole: ev.yourRole,
              kickerDir: ev.kickerWorldDir,
              keeperDir: ev.keeperWorldDir,
              outcome: ev.outcome,
            });
            setPhase('round_result');
          },
        });
        return;
      }

      if (ev.type === 'match_over') {
        setWinner(ev.winner);
        setMatchEndReason(ev.reason);
        setLastEloDelta(ev.eloDelta);
        setPlayerElo(ev.newElo);
        setPlayerStreak(ev.newStreak);
        setFinalScores({ you: ev.yourScore, opp: ev.opponentScore });
        setPhase('match_over');
      }
    };

    const client = new PvpClient(handleEvent, (isConn) => {
      setConnected(isConn);
      if (isConn) {
        client.hello(
          playerNameRef.current,
          playerMottoRef.current,
          playerCountryRef.current,
          playerJerseyColorRef.current,
          playerJerseyNumberRef.current,
          langRef.current,
        );
        if (pendingAutoJoinRoomRef.current) {
          const code = pendingAutoJoinRoomRef.current;
          pendingAutoJoinRoomRef.current = null;
          client.joinRoom(
            code,
            playerNameRef.current,
            playerMottoRef.current,
            playerCountryRef.current,
            playerJerseyColorRef.current,
            playerJerseyNumberRef.current,
            langRef.current,
          );
        }
      }
    });
    clientRef.current = client;

    return () => {
      client.dispose();
      clientRef.current = null;
    };
  }, []);

  // Keyboard shortcuts (A / S / D or Arrow keys, Space to lock)
  useEffect(() => {
    if (phase !== 'choosing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (adModalOpen) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') handlePickDirection('left');
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') handlePickDirection('center');
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') handlePickDirection('right');
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleLockChoice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, playerLocked, selectedScreenDir, playerRole, adModalOpen]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.muted = next;
  };

  const syncIdentityToServer = (
    overrides?: Partial<{
      name: string;
      motto: string;
      country: string;
      jerseyColor: string;
      jerseyNumber: string;
      lang: Lang;
    }>,
  ) => {
    clientRef.current?.hello(
      overrides?.name ?? playerName,
      overrides?.motto ?? playerMotto,
      overrides?.country ?? playerCountry,
      overrides?.jerseyColor ?? playerJerseyColor,
      overrides?.jerseyNumber ?? (playerJerseyNumber || '10'),
      overrides?.lang ?? lang,
    );
  };

  const toggleLang = () => {
    soundEngine.playClick();
    const next: Lang = lang === 'en' ? 'vi' : lang === 'vi' ? 'ko' : 'en';
    setLang(next);
    try {
      localStorage.setItem('bloxpk_lang', next);
    } catch {
      // ignore
    }
    syncIdentityToServer({ lang: next });
  };

  const handleQuickMatch = () => {
    soundEngine.playClick();
    setRoomError(null);
    setHostedRoomCode(null);
    setMatchStatusText(t.joiningQueueStatus);
    setPhase('matching');
    clientRef.current?.quickMatch(
      playerName,
      playerMotto,
      playerCountry,
      playerJerseyColor,
      playerJerseyNumber || '10',
      lang,
    );
  };

  const handleCreateRoom = () => {
    soundEngine.playClick();
    setRoomError(null);
    setMatchStatusText(t.creatingRoomStatus);
    setPhase('matching');
    clientRef.current?.createRoom(
      playerName,
      playerMotto,
      playerCountry,
      playerJerseyColor,
      playerJerseyNumber || '10',
      lang,
    );
  };

  const handleJoinRoomByCode = () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    soundEngine.playClick();
    setRoomError(null);
    setMatchStatusText(t.joiningRoomStatus(code));
    setPhase('matching');
    clientRef.current?.joinRoom(
      code,
      playerName,
      playerMotto,
      playerCountry,
      playerJerseyColor,
      playerJerseyNumber || '10',
      lang,
    );
  };

  const handleCancelMatch = () => {
    soundEngine.playClick();
    clientRef.current?.cancelMatch();
    setHostedRoomCode(null);
    setPhase('lobby');
  };

  const handleReturnLobby = () => {
    soundEngine.playClick();
    if (phase === 'choosing' || phase === 'animating' || phase === 'round_result') {
      clientRef.current?.leaveMatch();
    } else if (phase === 'matching') {
      clientRef.current?.cancelMatch();
    }
    setHostedRoomCode(null);
    setPhase('lobby');
  };

  const handleCopyRoomLink = (code: string) => {
    const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    soundEngine.playClick();
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handlePickDirection = (screenDir: Direction) => {
    if (phase !== 'choosing' || playerLocked) return;
    soundEngine.playClick();
    setSelectedScreenDir(screenDir);
    const worldDir = screenToWorld(screenDir, playerRole);
    sceneRef.current?.setSelectedZone(worldDir);
    clientRef.current?.sendPick(worldDir, false);
  };

  const handleLockChoice = () => {
    if (phase !== 'choosing' || playerLocked) return;
    const dir = selectedDirRef.current;
    if (!dir) return;
    soundEngine.playLock();
    setPlayerLocked(true);
    const worldDir = screenToWorld(dir, playerRole);
    clientRef.current?.sendPick(worldDir, true);
  };

  const handleSendTaunt = (text: string) => {
    if (phase !== 'choosing') return;
    soundEngine.playTauntPop();
    setPlayerBubble(text);
    clientRef.current?.sendTaunt(text);
  };

  // Convert opponent's stored world-direction history into PLAYER'S CURRENT SCREEN VIEW!
  const oppRelevantWorldHistory =
    playerRole === 'kicker' ? opponent.keepHistory : opponent.kickHistory;
  const oppScreenHistory = useMemo(
    () => oppRelevantWorldHistory.map((wd) => worldToScreen(wd, playerRole)),
    [oppRelevantWorldHistory, playerRole],
  );
  const oppStats = useMemo(() => computeDirectionStats(oppScreenHistory), [oppScreenHistory]);

  const myRelevantWorldHistory =
    playerRole === 'kicker' ? playerKickHistory : playerKeepHistory;
  const myScreenHistory = useMemo(
    () => myRelevantWorldHistory.map((wd) => worldToScreen(wd, playerRole)),
    [myRelevantWorldHistory, playerRole],
  );
  const myStats = useMemo(() => computeDirectionStats(myScreenHistory), [myScreenHistory]);

  const paidAdSlots = useMemo(() => adBoards.filter((s) => !s.isChampionSlot), [adBoards]);
  const featuredSponsor = paidAdSlots[activeSponsorIdx % paidAdSlots.length];

  const handleTrackSponsorClick = (slotId: string) => {
    fetch('/api/ads/click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slotId }),
    }).catch(() => {});
  };

  const activeLeaderboard = rankingTab === 'all' ? leaderboardAll : leaderboardDaily;
  const playerScore = playerShots.filter((s) => s === 'goal').length;
  const oppScore = oppShots.filter((s) => s === 'goal').length;
  const displayDots = Math.max(BASE_ROUNDS, playerShots.length, oppShots.length);

  // Build Wordle-style viral result share card text
  const myFlag = getFlagEmoji(playerCountry);
  const oppFlag = getFlagEmoji(opponent.country);
  const formatShotEmojiRow = (shots: KickOutcome[]) => {
    const len = Math.max(BASE_ROUNDS, shots.length);
    return Array.from({ length: len })
      .map((_, i) => (shots[i] === 'goal' ? '🟢' : shots[i] === 'saved' ? '🔴' : '⬜'))
      .join('');
  };
  const shareResultText = useMemo(() => {
    const header = winner === 'you' ? `🏆 BLOX PK WIN (${finalScores.you}:${finalScores.opp})` : `⚽ BLOX PK (${finalScores.you}:${finalScores.opp})`;
    const pRow = `${myFlag} ${formatShotEmojiRow(playerShots)}`;
    const oRow = `${oppFlag} ${formatShotEmojiRow(oppShots)} vs ${opponent.name}`;
    const streakLine = playerStreak > 0 ? `🔥 ${playerStreak} Win Streak · ELO ${playerElo}` : `⚡ ELO ${playerElo}`;
    const playUrl = typeof window !== 'undefined' ? window.location.origin : 'https://blox-pk-pvp.onrender.com';
    return `${header}\n${pRow}\n${oRow}\n${streakLine}\n1v1 me 👉 ${playUrl}`;
  }, [winner, finalScores, myFlag, oppFlag, playerShots, oppShots, opponent.name, playerStreak, playerElo]);

  const handleCopyShareResult = () => {
    navigator.clipboard?.writeText(shareResultText).catch(() => {});
    setCopiedShare(true);
    soundEngine.playClick();
    window.setTimeout(() => setCopiedShare(false), 2200);
  };

  return (
    <div className="game-shell">
      {/* 3D Roblox Stadium WebGL Canvas */}
      <div ref={mountRef} className="canvas-mount" />

      {/* TOP BAR */}
      <div className="top-hud">
        {/* Left: Brand & Quick Actions */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="blox-btn"
            style={{ padding: '9px 14px', background: '#1e293b', color: '#f8fafc', fontSize: 13 }}
            onClick={handleReturnLobby}
            title={t.returnLobbyTitle}
          >
            ⚽ BLOX PK
          </button>
            <button
            className="blox-btn"
            style={{ padding: '9px 13px', background: '#7c3aed', color: '#ffffff', fontSize: 12 }}
            onClick={() => {
              soundEngine.playClick();
              setAdModalOpen(true);
            }}
            data-testid="open-ad-studio-btn"
          >
            <Megaphone size={15} />
            {t.adMarketBtn} {adSummary.pendingCount > 0 ? `(${adSummary.pendingCount})` : ''}
          </button>
          <div
            className="blox-panel"
            style={{
              padding: '6px 11px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              color: connected ? '#4ade80' : '#f87171',
            }}
            data-testid="connection-badge"
          >
            {connected ? <Wifi size={13} /> : <WifiOff size={13} />}
            {connected ? t.liveOnline(onlineCount) : t.reconnecting}
          </div>
        </div>

        {/* Center: Live Scoreboard (visible in match) */}
        {phase !== 'lobby' && phase !== 'matching' && (
          <div className="blox-panel scoreboard">
            <div className="team-col">
              <div className="team-name" style={{ color: '#60a5fa' }}>
                <span>{myFlag} {playerName}</span>
                {playerRole === 'kicker' && <span style={{ fontSize: 11 }}>⚽</span>}
              </div>
              <div className="dots-row">
                {Array.from({ length: displayDots }).map((_, i) => (
                  <div key={i} className={`shot-dot ${playerShots[i] ?? ''}`}>
                    {playerShots[i] === 'goal' ? 'O' : playerShots[i] === 'saved' ? 'X' : ''}
                  </div>
                ))}
              </div>
            </div>

            <div className="score-center">
              <div className="score-nums">
                {playerScore} : {oppScore}
              </div>
              <div style={{ display: 'flex', gap: 5, alignItems: 'center', marginTop: 4 }}>
                <span className={`round-badge ${isSuddenDeath ? 'sudden' : ''}`} style={{ marginTop: 0 }}>
                  {t.roundLabel(roundNumber, BASE_ROUNDS, isSuddenDeath)}
                </span>
                <span
                  className="round-badge"
                  style={{
                    marginTop: 0,
                    background: isBotMatch ? 'rgba(148,163,184,0.22)' : 'rgba(34,197,94,0.25)',
                    color: isBotMatch ? '#cbd5e1' : '#86efac',
                  }}
                  data-testid="match-mode-badge"
                >
                  {isBotMatch ? '🤖 PATTERN AI' : '⚡ LIVE PvP'}
                </span>
              </div>
            </div>

            <div className="team-col right">
              <div className="team-name" style={{ color: '#fb7185' }}>
                {playerRole === 'keeper' && <span style={{ fontSize: 11 }}>⚽</span>}
                <span>{opponent.name} {oppFlag}</span>
              </div>
              <div className="dots-row">
                {Array.from({ length: displayDots }).map((_, i) => (
                  <div key={i} className={`shot-dot ${oppShots[i] ?? ''}`}>
                    {oppShots[i] === 'goal' ? 'O' : oppShots[i] === 'saved' ? 'X' : ''}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Right: Language & Sound Toggle */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="blox-btn"
            style={{ padding: '9px 11px', background: '#1e293b', color: '#e2e8f0', fontSize: 12 }}
            onClick={toggleLang}
            data-testid="lang-toggle-btn"
          >
            <Globe size={15} />
            {lang === 'en' ? 'EN' : lang === 'vi' ? 'VI' : 'KO'}
          </button>
          <button
            className="blox-btn"
            style={{ padding: '9px 12px', background: '#1e293b', color: '#e2e8f0' }}
            onClick={toggleMute}
            aria-label="Toggle Sound"
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      </div>

      {/* IN-MATCH 10-SECOND MIND GAME HUD */}
      {phase === 'choosing' && (
        <>
          <div className="countdown-center">
            <div className={`role-pill ${playerRole}`} data-testid="role-banner">
              {playerRole === 'kicker' ? t.kickerRole : t.keeperRole}
            </div>
            <div className={`timer-ring ${timeLeft <= 3 ? 'urgent' : ''}`}>
              <div className="timer-num">{timeLeft}s</div>
              <div className="timer-sub">
                {opponentLocked ? t.oppLocked : t.oppThinking}
              </div>
            </div>
          </div>

          {/* Speech bubbles */}
          {opponentBubble && (
            <div className="taunt-bubble opponent" data-testid="opponent-taunt-bubble">
              <span style={{ fontSize: 11, color: '#e11d48', marginRight: 6 }}>{opponent.name}:</span>
              {opponentBubble}
            </div>
          )}
          {playerBubble && (
            <div className="taunt-bubble player">
              <span style={{ fontSize: 11, color: '#0284c7', marginRight: 6 }}>{t.meLabel}:</span>
              {playerBubble}
            </div>
          )}

          {/* RIGHT PANEL: Compact top-right Sponsor Link Card (clears behind-goal LED boards) */}
          {featuredSponsor && (
            <div className="blox-panel sponsor-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 10, fontWeight: 900, color: featuredSponsor.accentColor }}>
                  SPONSOR
                </span>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>
                  {(featuredSponsor.impressions ?? adSummary.totalImpressions).toLocaleString()} views
                </span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 900, marginBottom: 2 }}>{featuredSponsor.brandName}</div>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 7, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {featuredSponsor.tagline}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <a
                  href={featuredSponsor.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => handleTrackSponsorClick(featuredSponsor.id)}
                  className="blox-btn"
                  style={{
                    flex: 1,
                    padding: '5px 8px',
                    fontSize: 11,
                    background: featuredSponsor.accentColor,
                    color: '#09090b',
                    textDecoration: 'none',
                  }}
                >
                  {t.sponsorVisit} <ExternalLink size={12} />
                </a>
                <button
                  className="blox-btn"
                  style={{ padding: '5px 8px', fontSize: 11, background: '#334155', color: '#f8fafc' }}
                  onClick={() => setAdModalOpen(true)}
                >
                  {t.sponsorBook}
                </button>
              </div>
            </div>
          )}

          {/* ULTRA-SLIM PATTERN STRIP: keeps behind-goal LED ad boards 100% unobstructed! */}
          <div className="bottom-dock">
            <div className="blox-panel pattern-strip" data-testid="pattern-strip">
              <button
                type="button"
                className="pattern-strip-summary"
                onClick={() => setPatternExpanded((v) => !v)}
                title={t.togglePatternTitle}
              >
                <span className="pattern-strip-label">
                  🧠 {playerRole === 'kicker' ? t.oppDiveShort : t.oppKickShort}
                </span>
                <span className="pattern-strip-pcts">
                  <span style={{ color: '#38bdf8' }}>⬅️{oppStats.left}%</span>
                  <span style={{ color: '#facc15' }}>⬆️{oppStats.center}%</span>
                  <span style={{ color: '#fb7185' }}>➡️{oppStats.right}%</span>
                </span>
                {oppStats.recent.length > 0 && (
                  <span className="pattern-strip-recent">
                    {oppStats.recent.map((d, i) => (
                      <span key={i}>{dirArrow(d)}</span>
                    ))}
                  </span>
                )}
                <span className="pattern-strip-toggle">{patternExpanded ? '▼' : '▲'}</span>
              </button>

              {patternExpanded && (
                <div className="pattern-strip-detail">
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 6, display: 'flex', justifyContent: 'space-between' }}>
                    <span>
                      {playerRole === 'kicker'
                        ? t.oppDiveTendency(opponent.name)
                        : t.oppKickTendency(opponent.name)}
                    </span>
                    <span style={{ color: '#94a3b8' }}>{t.samples(oppStats.total)}</span>
                  </div>
                  {(['left', 'center', 'right'] as Direction[]).map((d) => {
                    const pct = oppStats[d];
                    const color = d === 'left' ? '#38bdf8' : d === 'center' ? '#facc15' : '#fb7185';
                    return (
                      <div key={d} className="pattern-bar-row">
                        <span>{dirArrow(d)} {dirLabels[d]}</span>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${pct}%`, background: color }} />
                        </div>
                        <span style={{ textAlign: 'right', color }}>{pct}%</span>
                      </div>
                    );
                  })}
                  {myStats.total > 0 && (
                    <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid rgba(148,163,184,0.2)', fontSize: 11, color: '#94a3b8' }}>
                      {t.myExposedPattern}: ⬅️{myStats.left}% · ⬆️{myStats.center}% · ➡️{myStats.right}%
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="taunt-bar">
              {taunts.map((item) => (
                <button
                  key={item.id}
                  className="taunt-chip-btn"
                  onClick={() => handleSendTaunt(item.text)}
                  data-testid={`taunt-${item.id}`}
                >
                  {item.text}
                </button>
              ))}
            </div>

            <div className="direction-row">
              {(['left', 'center', 'right'] as Direction[]).map((dir) => {
                const isSelected = selectedScreenDir === dir;
                const keyHint = dir === 'left' ? 'A / ←' : dir === 'center' ? 'S / ↑' : 'D / →';
                return (
                  <button
                    key={dir}
                    className={`blox-btn dir-btn ${isSelected ? (playerLocked ? 'locked' : 'selected') : ''}`}
                    disabled={playerLocked}
                    onClick={() => handlePickDirection(dir)}
                    data-testid={`dir-${dir}`}
                  >
                    <span style={{ fontSize: 20 }}>{dirArrow(dir)}</span>
                    <span>
                      {dirLabels[dir]} {playerRole === 'kicker' ? t.shoot : t.dive}
                    </span>
                    <span className="dir-key-hint" style={{ fontSize: 11, opacity: 0.72 }}>{keyHint}</span>
                  </button>
                );
              })}
            </div>

            <div className="lock-btn-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, width: '100%' }}>
              <button
                className="blox-btn lock-btn"
                disabled={!selectedScreenDir || playerLocked}
                onClick={handleLockChoice}
                data-testid="lock-choice-btn"
              >
                <Lock size={16} />
                {playerLocked
                  ? t.lockedWaiting
                  : selectedScreenDir
                    ? t.lockDir(dirLabels[selectedScreenDir])
                    : t.pickPrompt}
              </button>
            </div>
          </div>
        </>
      )}

      {/* ROUND RESULT BANNER */}
      {phase === 'round_result' && lastRound && (
        <div className={`result-banner ${lastRound.outcome}`}>
          <div style={{ fontSize: 44, fontWeight: 900, letterSpacing: '0.04em' }}>
            {lastRound.outcome === 'goal' ? 'GOAL!! ⚽🔥' : 'SUPER SAVE!! 🧤💥'}
          </div>
          <div style={{ fontSize: 15, fontWeight: 800, marginTop: 6 }}>
            {lastRound.playerRole === 'kicker'
              ? lastRound.outcome === 'goal'
                ? t.kickerGoalMsg
                : t.kickerSavedMsg
              : lastRound.outcome === 'saved'
                ? t.keeperSavedMsg
                : t.keeperGoalMsg}
          </div>
        </div>
      )}

      {/* MATCHMAKING / FRIEND ROOM WAITING OVERLAY */}
      {phase === 'matching' && (
        <div className="overlay-backdrop">
          <div className="blox-panel" style={{ padding: 28, textAlign: 'center', width: 420 }}>
            <Swords size={42} color="#38bdf8" style={{ marginBottom: 12 }} />
            <h2 style={{ margin: '0 0 8px', fontSize: 22 }}>
              {hostedRoomCode ? t.waitingFriendRoom : t.searchingPvp}
            </h2>
            <p style={{ margin: '0 0 16px', color: '#cbd5e1', fontSize: 14, fontWeight: 600 }}>
              {matchStatusText}
            </p>

            {hostedRoomCode && (
              <div style={{ background: 'rgba(2,6,23,0.65)', padding: 16, borderRadius: 14, marginBottom: 16, border: '1.5px solid rgba(56,189,248,0.45)' }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800 }}>{t.roomCodeLabel}</div>
                <div
                  style={{ fontSize: 34, fontWeight: 900, letterSpacing: '0.18em', color: '#38bdf8', margin: '6px 0 12px' }}
                  data-testid="hosted-room-code"
                >
                  {hostedRoomCode}
                </div>
                <button
                  className="blox-btn"
                  style={{ width: '100%', padding: '11px', fontSize: 14, background: '#0284c7', color: '#ffffff' }}
                  onClick={() => handleCopyRoomLink(hostedRoomCode)}
                >
                  {copiedLink ? <Check size={16} /> : <Copy size={16} />}
                  {copiedLink ? t.inviteLinkCopied : t.copyInviteLink(hostedRoomCode)}
                </button>
              </div>
            )}

            <button
              className="blox-btn"
              style={{ padding: '10px 22px', fontSize: 13, background: '#334155', color: '#f8fafc' }}
              onClick={handleCancelMatch}
            >
              {t.cancelMatch}
            </button>
          </div>
        </div>
      )}

      {/* LOBBY OVERLAY */}
      {phase === 'lobby' && (
        <div className="overlay-backdrop">
          <div className="lobby-grid">
            {/* Left: Start, Friend Room & Rules */}
            <div className="blox-panel" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: 'rgba(168,85,247,0.22)', color: '#d8b4fe', fontSize: 12, fontWeight: 800, marginBottom: 10 }}>
                  <Sparkles size={13} /> {t.lobbyTag}
                </div>
                <h1 style={{ margin: 0, fontSize: 32, fontWeight: 900, lineHeight: 1.12 }}>
                  BLOX PK <span style={{ color: '#38bdf8' }}>PENALTY PvP</span>
                </h1>
                <p style={{ margin: '8px 0 0', fontSize: 14, color: '#cbd5e1', lineHeight: 1.5 }}>
                  <b>{t.lobbySub1}</b>
                  <br />
                  {t.lobbySub2}
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '112px 1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 4 }}>
                    {t.countryLabel}
                  </label>
                  <select
                    className="text-input"
                    style={{ padding: '10px 8px', cursor: 'pointer' }}
                    value={playerCountry}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPlayerCountry(next);
                      syncIdentityToServer({ country: next });
                    }}
                    data-testid="country-select"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code} style={{ background: '#0f172a', color: '#f8fafc' }}>
                        {c.flag} {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 4 }}>
                    {t.nicknameLabel}
                  </label>
                  <input
                    className="text-input"
                    value={playerName}
                    maxLength={14}
                    onChange={(e) => setPlayerName(e.target.value)}
                    onBlur={() => syncIdentityToServer()}
                    data-testid="nickname-input"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 4 }}>
                    {t.mottoLabel}
                  </label>
                  <input
                    className="text-input"
                    value={playerMotto}
                    maxLength={22}
                    onChange={(e) => setPlayerMotto(e.target.value)}
                    onBlur={() => syncIdentityToServer()}
                  />
                </div>
              </div>

              {/* Custom Jersey Color & Number Picker */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  background: 'rgba(2,6,23,0.45)',
                  padding: '9px 11px',
                  borderRadius: 12,
                }}
                data-testid="uniform-customizer"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, marginRight: 2 }}>
                    👕 {t.uniformLabel}
                  </span>
                  {JERSEY_PRESETS.map((hex) => {
                    const active = playerJerseyColor.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setPlayerJerseyColor(hex);
                          syncIdentityToServer({ jerseyColor: hex });
                        }}
                        aria-label={`Jersey color ${hex}`}
                        data-testid={`jersey-color-${hex.slice(1)}`}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: hex,
                          border: active ? '2.5px solid #38bdf8' : '1.5px solid rgba(255,255,255,0.35)',
                          boxShadow: active ? '0 0 0 2px rgba(56,189,248,0.4)' : 'none',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={playerJerseyColor}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPlayerJerseyColor(next);
                      syncIdentityToServer({ jerseyColor: next });
                    }}
                    title={t.uniformLabel}
                    data-testid="jersey-color-custom"
                    style={{
                      width: 24,
                      height: 24,
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <label
                    htmlFor="jersey-number-input"
                    style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800 }}
                  >
                    #{t.jerseyNumberLabel}
                  </label>
                  <input
                    id="jersey-number-input"
                    className="text-input"
                    style={{ width: 54, padding: '6px 8px', textAlign: 'center', fontWeight: 900, fontSize: 14 }}
                    value={playerJerseyNumber}
                    maxLength={2}
                    inputMode="numeric"
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                      setPlayerJerseyNumber(cleaned);
                    }}
                    onBlur={() => {
                      const finalNum = playerJerseyNumber || '10';
                      setPlayerJerseyNumber(finalNum);
                      syncIdentityToServer({ jerseyNumber: finalNum });
                    }}
                    data-testid="jersey-number-input"
                  />
                </div>
              </div>

              {roomError && (
                <div style={{ padding: '9px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.2)', border: '1px solid #ef4444', color: '#fecaca', fontSize: 12, fontWeight: 700 }}>
                  ⚠️ {roomError}
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className="blox-btn"
                  style={{ flex: 1, minWidth: 190, padding: '15px 18px', fontSize: 17, background: 'linear-gradient(180deg, #22c55e, #16a34a)', color: '#ffffff' }}
                  onClick={handleQuickMatch}
                  disabled={!connected}
                  data-testid="start-match-btn"
                >
                  <Swords size={20} />
                  {t.quickMatch}
                </button>
                <button
                  className="blox-btn"
                  style={{ padding: '15px 16px', fontSize: 14, background: '#0284c7', color: '#ffffff' }}
                  onClick={handleCreateRoom}
                  disabled={!connected}
                  data-testid="create-room-btn"
                >
                  <Users size={17} />
                  {t.createRoom}
                </button>
              </div>

              {/* Direct Friend Room Code Join */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(2,6,23,0.45)', padding: 10, borderRadius: 12 }}>
                <input
                  className="text-input"
                  style={{ flex: 1, padding: '8px 11px', fontSize: 13, textTransform: 'uppercase' }}
                  value={joinCodeInput}
                  maxLength={6}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder={t.joinPlaceholder}
                  data-testid="join-code-input"
                />
                <button
                  className="blox-btn"
                  style={{ padding: '9px 14px', fontSize: 13, background: '#334155', color: '#f8fafc' }}
                  disabled={!connected || !joinCodeInput.trim()}
                  onClick={handleJoinRoomByCode}
                  data-testid="join-room-btn"
                >
                  <DoorOpen size={15} />
                  {t.joinBtn}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 12, color: '#cbd5e1' }}>
                <div style={{ background: 'rgba(2,6,23,0.45)', padding: 10, borderRadius: 12 }}>
                  <Target size={16} color="#38bdf8" />
                  <div style={{ fontWeight: 800, marginTop: 4 }}>{t.feat1Title}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{t.feat1Sub}</div>
                </div>
                <div style={{ background: 'rgba(2,6,23,0.45)', padding: 10, borderRadius: 12 }}>
                  <Shield size={16} color="#fbbf24" />
                  <div style={{ fontWeight: 800, marginTop: 4 }}>{t.feat2Title}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{t.feat2Sub}</div>
                </div>
                <div style={{ background: 'rgba(2,6,23,0.45)', padding: 10, borderRadius: 12 }}>
                  <Megaphone size={16} color="#c084fc" />
                  <div style={{ fontWeight: 800, marginTop: 4 }}>{t.feat3Title}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{t.feat3Sub}</div>
                </div>
              </div>
            </div>

            {/* Right: Live All-time / Daily PvP Ranking Board */}
            <div className="blox-panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 900, fontSize: 16 }}>
                  <Trophy size={19} color="#facc15" />
                  {t.rankingTitle}
                </div>
                <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>
                  ELO: <b style={{ color: '#38bdf8' }}>{playerElo}</b> ({playerStreak}🔥)
                </span>
              </div>

              {/* All-time vs Daily Tabs */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button
                  className="blox-btn"
                  style={{
                    padding: '7px 10px',
                    fontSize: 12,
                    background: rankingTab === 'all' ? '#2563eb' : '#1e293b',
                    color: '#ffffff',
                  }}
                  onClick={() => setRankingTab('all')}
                >
                  {t.allTimeTab}
                </button>
                <button
                  className="blox-btn"
                  style={{
                    padding: '7px 10px',
                    fontSize: 12,
                    background: rankingTab === 'daily' ? '#ea580c' : '#1e293b',
                    color: '#ffffff',
                  }}
                  onClick={() => setRankingTab('daily')}
                >
                  {t.dailyTab}
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {activeLeaderboard.slice(0, 6).map((entry) => {
                  const isMe = entry.name.toLowerCase() === playerName.trim().toLowerCase();
                  return (
                    <div
                      key={`${rankingTab}-${entry.name}-${entry.rank}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 11px',
                        borderRadius: 12,
                        background: isMe
                          ? 'rgba(37, 99, 235, 0.35)'
                          : entry.rank === 1
                            ? 'rgba(234, 179, 8, 0.16)'
                            : 'rgba(2, 6, 23, 0.45)',
                        border: isMe
                          ? '1.5px solid #60a5fa'
                          : entry.rank === 1
                            ? '1.5px solid rgba(250, 204, 21, 0.45)'
                            : '1px solid rgba(148,163,184,0.16)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <span style={{ width: 22, fontWeight: 900, color: entry.rank === 1 ? '#facc15' : '#94a3b8' }}>
                          #{entry.rank}
                        </span>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 800 }}>
                            {entry.rank === 1 && '👑 '}
                            {getFlagEmoji(entry.country)} {entry.name}
                          </div>
                          <div style={{ fontSize: 10, color: '#94a3b8' }}>
                            {rankingTab === 'daily' ? t.winsToday(entry.wins) : t.winsLosses(entry.wins, entry.losses)} · {entry.streak}🔥
                          </div>
                        </div>
                      </div>
                      <div style={{ fontWeight: 900, fontSize: 14, color: '#38bdf8' }}>{entry.elo}</div>
                    </div>
                  );
                })}
              </div>

              <button
                className="blox-btn"
                style={{ marginTop: 'auto', padding: '11px 14px', fontSize: 13, background: 'linear-gradient(135deg, #7c3aed, #db2777)', color: '#ffffff' }}
                onClick={() => {
                  soundEngine.playClick();
                  setAdModalOpen(true);
                }}
              >
                <Megaphone size={16} />
                {t.adMarketBannerBtn}
              </button>

              {/* Paddle Domain Approval Legal & Pricing Footer Links */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  fontSize: 11,
                  color: '#94a3b8',
                  paddingTop: 6,
                  borderTop: '1px solid rgba(148,163,184,0.16)',
                }}
              >
                <a href="/pricing" style={{ color: '#94a3b8', textDecoration: 'none' }}>Pricing</a>
                <span>·</span>
                <a href="/terms" style={{ color: '#94a3b8', textDecoration: 'none' }}>Terms</a>
                <span>·</span>
                <a href="/privacy" style={{ color: '#94a3b8', textDecoration: 'none' }}>Privacy</a>
                <span>·</span>
                <a href="/refund" style={{ color: '#94a3b8', textDecoration: 'none' }}>Refund Policy</a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MATCH OVER OVERLAY */}
      {phase === 'match_over' && winner && (
        <div className="overlay-backdrop">
          <div className="blox-panel" style={{ padding: 28, width: 420, textAlign: 'center' }}>
            <div style={{ fontSize: 46, marginBottom: 6 }}>
              {winner === 'you' ? '🏆' : '😵'}
            </div>
            <h2 style={{ margin: 0, fontSize: 28, fontWeight: 900, color: winner === 'you' ? '#4ade80' : '#fb7185' }}>
              {winner === 'you'
                ? matchEndReason === 'opponent_left'
                  ? t.winForfeit
                  : t.winTitle
                : t.loseTitle}
            </h2>
            <div style={{ fontSize: 32, fontWeight: 900, margin: '10px 0' }}>
              {finalScores.you} : {finalScores.opp}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 16, fontSize: 13, color: '#cbd5e1', marginBottom: 14 }}>
              <span>
                ELO: <b>{playerElo}</b>{' '}
                <span style={{ color: lastEloDelta >= 0 ? '#4ade80' : '#f87171', fontWeight: 900 }}>
                  ({lastEloDelta >= 0 ? `+${lastEloDelta}` : lastEloDelta})
                </span>
              </span>
              <span>
                {lang === 'ko'
                  ? `연승: ${playerStreak}연승`
                  : lang === 'vi'
                    ? `Chuỗi thắng: ${playerStreak}🔥`
                    : `Streak: ${playerStreak}🔥`}
              </span>
            </div>

            {/* Wordle-Style Viral Share Result Card */}
            <div
              style={{
                background: 'rgba(2, 6, 23, 0.72)',
                border: '1.5px solid rgba(56, 189, 248, 0.45)',
                borderRadius: 12,
                padding: '10px 12px',
                marginBottom: 12,
                textAlign: 'left',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: 12,
                lineHeight: 1.55,
                whiteSpace: 'pre-line',
                color: '#e2e8f0',
              }}
              data-testid="share-card-preview"
            >
              {shareResultText}
            </div>

            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              <button
                className="blox-btn"
                style={{ flex: 1, padding: '10px 10px', fontSize: 12, background: '#0284c7', color: '#ffffff' }}
                onClick={handleCopyShareResult}
                data-testid="copy-share-btn"
              >
                {copiedShare ? <Check size={15} /> : <Share2 size={15} />}
                {copiedShare
                  ? (lang === 'ko' ? '복사됨!' : lang === 'vi' ? 'Đã sao chép!' : 'Copied!')
                  : (lang === 'ko' ? '결과 카드 복사' : lang === 'vi' ? 'Sao chép kết quả' : 'Copy Card')}
              </button>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                  lang === 'vi' ? 'https://blox-pk-pvp.onrender.com/?lang=vi' : 'https://blox-pk-pvp.onrender.com/',
                )}&quote=${encodeURIComponent(shareResultText)}`}
                target="_blank"
                rel="noreferrer"
                className="blox-btn"
                style={{ padding: '10px 12px', fontSize: 12, background: '#1877f2', color: '#ffffff', textDecoration: 'none' }}
              >
                FB
              </a>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareResultText)}`}
                target="_blank"
                rel="noreferrer"
                className="blox-btn"
                style={{ padding: '10px 12px', fontSize: 12, background: '#0f172a', color: '#f8fafc', border: '1.5px solid rgba(148,163,184,0.35)', textDecoration: 'none' }}
              >
                𝕏
              </a>
            </div>

            {featuredSponsor && (
              <a
                href={featuredSponsor.url}
                target="_blank"
                rel="noreferrer"
                onClick={() => handleTrackSponsorClick(featuredSponsor.id)}
                style={{
                  display: 'block',
                  textDecoration: 'none',
                  color: 'inherit',
                  background: 'rgba(2,6,23,0.55)',
                  padding: 12,
                  borderRadius: 12,
                  marginBottom: 18,
                  textAlign: 'left',
                  border: `1px solid ${featuredSponsor.accentColor}55`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, fontWeight: 900, color: featuredSponsor.accentColor }}>
                  <span>{t.officialSponsor}</span>
                  <span>{t.visitLink}</span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>{featuredSponsor.brandName}</div>
                <div style={{ fontSize: 12, color: '#cbd5e1' }}>{featuredSponsor.tagline}</div>
              </a>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="blox-btn"
                style={{ flex: 1, padding: '13px', fontSize: 15, background: '#22c55e', color: '#ffffff' }}
                onClick={handleQuickMatch}
              >
                <RotateCcw size={16} />
                {t.rematch}
              </button>
              <button
                className="blox-btn"
                style={{ padding: '13px 16px', fontSize: 14, background: '#334155', color: '#f8fafc' }}
                onClick={() => setPhase('lobby')}
              >
                <Users size={16} />
                {t.backLobby}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AD BOARD MONETIZATION MARKET & ADMIN MODAL */}
      {adModalOpen && (
        <AdStudioModal
          lang={lang}
          adBoards={adBoards}
          adSummary={adSummary}
          onClose={() => setAdModalOpen(false)}
          onBoardsUpdated={(boards, summary) => {
            setAdBoards(boards);
            if (summary) setAdSummary(summary);
          }}
        />
      )}
    </div>
  );
}
