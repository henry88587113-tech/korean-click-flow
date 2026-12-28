import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Check, Copy, Crown, DoorOpen,
  KeyRound, Loader2, Lock, LogOut, Play, Radio, RotateCcw, Sparkles, Timer, Trophy, User, Users, Wifi, X,
} from 'lucide-react';
import {
  ESCAPE_COURSES, buildEscapeLevel, canWalk, doorAt, dirFromKey, escapeCourse,
  formatEscapeClock, formatEscapeKorean, nextStepToward, sortEscapePlayers, stepOf,
} from '@/lib/escapeMaze';
import {
  buildEscapeDeck, drawBossMission, drawEscapeQuestion, drawMissionQuestion, escapeMissionPlan,
  ESCAPE_QUESTION_TOTAL, missionKindForDoor,
} from '@/lib/escapeQuiz';
import {
  MISSION_BOSS, MISSION_CHOICE, MISSION_ORDER, MISSION_TYPING,
  bossProgress, isMissionCorrect, missionSeconds,
} from '@/lib/escapeMissions';
import {
  ESCAPE_MAX_PLAYERS, clearEscapeProgress, createEscapeRoom, escapeRoomTransport,
  finishEscapePlayer, getEscapePid, getEscapeRoom, joinEscapeRoom, leaveEscapeRoom, loadEscapeProgress,
  hasTabPid, normalizeEscapeCode, pinEscapePid, purgeStaleEscapeRooms, rotateEscapePid, saveEscapeProgress, startEscapeRoom, updateEscapeProgress,
  clearSoloEscape, loadSoloEscape, saveSoloEscape,
} from '@/lib/escapeRooms';
import EscapeMazeCanvas from '@/components/escape/EscapeMazeCanvas';
import { trackLiveActivity } from '@/lib/liveActivityTracker';
import EscapeCelebration from '@/components/escape/EscapeCelebration';
import { useTypingFocusGate } from '@/lib/typingFocus';
import { useEscapeFocusMode } from '@/lib/escapeFocus';
import { recordWrongAnswers } from '@/lib/wrongAnswerNotebook';
import { base44 } from '@/api/base44Client';

const SCORE_CORRECT = 100;
const SCORE_WRONG = -25;
const WRONG_LOCK_MS = 1500; // 오답 시 문 잠금 1.5초 — 오답 피드백 창이 닫히는 시간과 같게 맞춰 바로 다시 도전할 수 있다
const BEST_KEY = 'malmun_escape_best_v1';
const NAME_KEY = 'malmun_escape_name_v1';
// 이름은 한글·영문·숫자·공백만 받는다 — 이동키(d)·하이픈 같은 잔여 입력이나 브라우저 자동완성이
// 이름 뒤에 붙어 저장되는 일을 막는다(뮤즈 재검수 FAIL: 시작 화면 이름란에 '-d'가 붙어 미리 채워짐).
const NAME_BLOCKED = /[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ\s]/g;
// 저장된 이름으로 인정하는 모양 — 한글·영문·숫자·공백만(1~12자).
const NAME_OK = /^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ ]{1,12}$/;
function cleanName(value) {
  return String(value ?? '').replace(NAME_BLOCKED, '').replace(/\s+/g, ' ').replace(/^\s+/, '').slice(0, 12);
}

const MODES = [
  { id: 'solo', label: '혼자 공부 · 연습', icon: User, desc: '공부용 · 로그인 없이 바로 · 틀린 문제 해설 + 오답노트' },
];

/* 친구들과의 팀 대결(2:2 · 3:3)·방 만들기·중계·순위표는 배틀링고 방탈출 대회에서 한다.
   말문클릭 안에서는 혼자 테스트만 기본 흐름으로 두고, 대결은 이 링크로 넘긴다. */
const BATTLELINGO_ESCAPE_URL = 'https://henry88587113-tech.github.io/battlelingo-app/escape';

function buzz() {
  try {
    if (navigator.vibrate) navigator.vibrate(30);
  } catch (e) { /* noop */ }
}

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {};
  } catch (e) {
    return {};
  }
}

function saveBest(course, ms) {
  try {
    const best = loadBest();
    if (!best[course] || ms < best[course]) {
      best[course] = ms;
      localStorage.setItem(BEST_KEY, JSON.stringify(best));
      return true;
    }
  } catch (e) { /* noop */ }
  return false;
}

function loadName() {
  try {
    const raw = String(localStorage.getItem(NAME_KEY) || '');
    const trimmed = raw.trim();
    if (!trimmed) return '';
    // 이름에 쓸 수 없는 문자(-, 구두점, 이모지 등)가 섞여 저장된 값은 미리 채우지 않고 지운다.
    // (뮤즈 재검수 FAIL: 다른 사이트에서 쓰던 이름 뒤에 '-d'가 붙어 시작 화면에 미리 채워졌다)
    if (!NAME_OK.test(trimmed)) {
      localStorage.removeItem(NAME_KEY);
      return '';
    }
    return trimmed.slice(0, 12);
  } catch (e) {
    return '';
  }
}

function saveName(name) {
  try {
    const clean = cleanName(name);
    if (NAME_OK.test(clean)) localStorage.setItem(NAME_KEY, clean);
    else localStorage.removeItem(NAME_KEY);
  } catch (e) { /* noop */ }
}

/**
 * EscapeGame — 한국어 미로 방탈출 (혼자 · 1:1 · 다인원 방)
 *
 * · 내 아바타로 미로를 걸어 잠긴 문에 닿으면 한국어 4지선다 문제가 열린다.
 *   정답 = 열쇠 획득 + 문 열림 + 100점 / 오답 = 1.5초 문 잠금 + 25점 감점.
 * · 문제는 문제 은행(466문항)에서 코스 난이도에 맞게 Fisher-Yates 셔플로 뽑고, 한 판에 같은 문제가 두 번 나오지 않는다.
 * · 방장은 인원수와 코스를 정해 방 코드를 만들고, 대기실에서 모이면 '시작' → 모두 3·2·1 뒤 각자 미로에서 출발.
 * · HUD는 캔버스 바깥에 두어 모바일에서도 아바타를 가리지 않는다.
 */
export default function EscapeGame({ initialJoinCode = '', courseRequest = null }) {
  const [myPid, setMyPid] = useState(() => getEscapePid());
  const roomLinkOf = (code) => {
    if (!code) return '';
    const { origin, pathname } = window.location;
    return `${origin}${pathname}#/escape?room=${code}`;
  };

  const [screen, setScreen] = useState('setup'); // setup | lobby | play | result
  // 게임 집중 모드(2026-12-28) — 플레이 중에는 사이트 헤더·플로팅 버튼을 덮고 화면을 딱 고정한다.
  useEscapeFocusMode(screen === 'play');
  const screenRef = useRef('setup');
  const [mode, setMode] = useState(initialJoinCode ? 'class' : 'solo');
  const [course, setCourse] = useState('입문');
  const [nickname, setNickname] = useState(() => loadName() || '학습자 1');
  const [capacity, setCapacity] = useState(30);
  const [joinCode, setJoinCode] = useState(initialJoinCode ? normalizeEscapeCode(initialJoinCode) : '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [best, setBest] = useState(() => loadBest());
  const [transport, setTransport] = useState('unknown');

  const [room, setRoom] = useState(null);
  const roomRef = useRef(null);
  const [level, setLevel] = useState(null);
  const levelRef = useRef(null);
  // 혼자 테스트(방 없이) 시드 — 새로고침해도 같은 미로를 다시 만들어 자리·문을 살린다.
  const soloRef = useRef(null); // { seed, course }

  /* 다른 참가자의 실시간 위치 — 미로 위에 다른 색 마커 + 닉네임으로만 그린다.
     내 HUD·위치·열린 문은 내 값만 쓰므로 상대 기록과 섞이지 않는다. */
  const [peers, setPeers] = useState([]);
  const peersListRef = useRef([]);
  useEffect(() => {
    const list = (room?.players || [])
      .filter((p) => !p.left && p.pid !== myPid)
      .map((p) => ({
        pid: p.pid,
        name: p.name,
        px: Number(p.px) || 0,
        py: Number(p.py) || 0,
        escaped: Number(p.escaped_ms) > 0,
      }));
    peersListRef.current = list;
    setPeers(list);
  }, [room, myPid]);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const posRef = useRef({ x: 0, y: 0 });
  const [openIds, setOpenIds] = useState([]);
  const openRef = useRef(new Set());
  const [doorsDone, setDoorsDone] = useState(0);
  const doorsRef = useRef(0);
  const [correct, setCorrect] = useState(0);
  const correctRef = useRef(0);
  const [wrong, setWrong] = useState(0);
  const wrongRef = useRef(0);
  const [quiz, setQuiz] = useState(null);
  const quizRef = useRef(null);
  const [cooldowns, setCooldowns] = useState({});
  const cooldownRef = useRef({});
  const [wrongFlash, setWrongFlash] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [startAtLocal, setStartAtLocal] = useState(0);
  const startRef = useRef(0);
  const [finished, setFinished] = useState(null);
  const finishedRef = useRef(null);
  const [showRank, setShowRank] = useState(false);
  const [canvasSize, setCanvasSize] = useState(340);
  const canvasWrapRef = useRef(null);
  const lastStepRef = useRef(0);
  const lastSyncRef = useRef(0);
  const lastSigRef = useRef('');
  const usedIdsRef = useRef(new Set());
  const deckRef = useRef([]);
  const holdRef = useRef(null);
  const touchRef = useRef(null);
  // 이번 판에서 푼 문제 기록 — 결과 화면 '오답지'(틀린 문제·맞힌 문제)에 그대로 쓴다.
  const [answerLog, setAnswerLog] = useState([]);
  const answerLogRef = useRef([]);
  const [reviewTab, setReviewTab] = useState('wrong');
  // 혼자 공부(솔로)에서 같은 문을 다시 열면 같은 문제로 다시 도전하게 캐시해 둔다(대결방은 캐시 안 함).
  const soloSlotRef = useRef({});

  /* 시간이 지나면 사라져야 하는 안내(문 잠금) — 같은 문구일 때만 스스로 지운다. */
  const noticeTimerRef = useRef(0);
  const flashNotice = useCallback((text, ms = 0) => {
    setNotice(text);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = 0;
    if (ms > 0) {
      noticeTimerRef.current = window.setTimeout(() => {
        setNotice((cur) => (cur === text ? '' : cur));
        noticeTimerRef.current = 0;
      }, ms);
    }
  }, []);
  useEffect(() => () => { if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current); }, []);

  const deck = useMemo(() => buildEscapeDeck(course, levelRef.current?.seed || 1), [course]);
  useEffect(() => { deckRef.current = deck; }, [deck]);
  // 페이지 아래 '코스 안내' 카드를 눌러도 같은 코스가 선택되도록 — 설정 화면으로 올려 준다.
  // 게임 진행 중에 다른 코스 카드를 누르면 확인을 받은 뒤 그 코스의 새 미로로 바로 시작한다
  // (예전에는 배경만 바뀌고 진행 중인 미로는 그대로라 코스가 바뀌지 않았다).
  useEffect(() => {
    if (!courseRequest || !courseRequest.course) return;
    const next = courseRequest.course;
    const cur = screenRef.current;
    const scrollToSetup = () => requestAnimationFrame(() => {
      const el = document.getElementById('escape-setup');
      if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    if (cur === 'setup') {
      setCourse(next);
      const id = requestAnimationFrame(() => {
        const el = document.getElementById('escape-setup');
        if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return () => cancelAnimationFrame(id);
    }
    if (cur === 'play') {
      if (roomRef.current?.code) {
        flashNotice('방에서는 방 코드로 만든 코스가 유지돼요. 코스를 바꾸려면 나가기를 눌러 주세요.', 4000);
        return;
      }
      const ok = typeof window !== 'undefined' && typeof window.confirm === 'function'
        ? window.confirm(`‘${next}’ 코스로 바꾸면 지금 진행 중인 미로가 새로 시작돼요. 바꿀까요?`)
        : true;
      if (!ok) return;
      setCourse(next);
      const seed = Math.floor(Math.random() * 1e9);
      deckRef.current = buildEscapeDeck(next, seed);
      beginPlay(buildEscapeLevel(next, seed), Date.now());
      return;
    }
    if (cur === 'result') {
      setCourse(next);
      exitToSetup();
      scrollToSetup();
      return;
    }
    if (cur === 'lobby') {
      flashNotice('대기실에서는 코스를 바꿀 수 없어요. 나가기 후 다시 골라 주세요.', 4000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseRequest?.nonce]);
  useEffect(() => { screenRef.current = screen; }, [screen]);
  useEffect(() => { roomRef.current = room; }, [room]);

  useEffect(() => {
    try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) { /* noop */ }
  }, [screen]);

  useEffect(() => {
    saveName(nickname);
  }, [nickname]);

  useEffect(() => {
    if (screen !== 'play') return undefined;
    const t = setInterval(() => setNow(Date.now()), 150);
    return () => clearInterval(t);
  }, [screen]);

  useEffect(() => {
    if (screen !== 'play') return undefined;
    // 풀스크린 무대(esc-stage) 안에서 미로가 차지할 수 있는 실제 높이를 잰다 —
    // 가상 키보드가 올라오면 visualViewport 가 줄고 무대도 함께 줄어 다시 잰다.
    const measure = () => {
      const el = canvasWrapRef.current;
      const w = el?.clientWidth || 340;
      const h = el?.clientHeight || Math.max(240, (window.visualViewport?.height || window.innerHeight || 800) - 220);
      setCanvasSize(Math.floor(Math.max(160, Math.min(460, Math.min(w - 4, h - 4)))));
    };
    measure();
    const t = setTimeout(measure, 250);
    window.addEventListener('resize', measure);
    let ro = null;
    if (typeof ResizeObserver !== 'undefined' && canvasWrapRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(canvasWrapRef.current);
    }
    return () => {
      window.removeEventListener('resize', measure);
      clearTimeout(t);
      if (ro) ro.disconnect();
    };
  }, [screen]);

  const isHost = !!(room && room.host_pid === myPid);
  const score = Math.max(0, correct * SCORE_CORRECT + wrong * SCORE_WRONG);
  const countdownLeft = startAtLocal ? startAtLocal - now : 0;
  const frozen = screen === 'play' && countdownLeft > 0;
  const elapsedMs = startAtLocal ? Math.max(0, (finished ? startAtLocal + finished.ms : now) - startAtLocal) : 0;

  /** 방 문서가 내 최신 상태보다 늦을 수 있어, 내 줄만 화면의 실제 값으로 덮어 보여 준다. */
  const mergeSelf = useCallback((list) => (list || []).map((p) => {
    if (p.pid !== myPid) return p;
    const done = Number.isFinite(p.escaped_ms) && p.escaped_ms > 0 ? p.escaped_ms : (finished?.ms || null);
    return {
      ...p,
      doors: Math.max(p.doors || 0, doorsDone),
      correct: Math.max(p.correct || 0, correct),
      wrong: Math.max(p.wrong || 0, wrong),
      score: Math.max(p.score || 0, score),
      escaped_ms: done,
      open: Array.isArray(p.open) && p.open.length ? p.open : openIds,
      px: Number.isFinite(p.px) && (p.px || p.py) ? p.px : pos.x,
      py: Number.isFinite(p.py) && (p.px || p.py) ? p.py : pos.y,
    };
  }), [myPid, finished, doorsDone, correct, wrong, score, openIds, pos]);

  /* ---------------- 판 준비 ---------------- */

  const beginPlay = useCallback((levelObj, startLocal) => {
    levelRef.current = levelObj;
    setLevel(levelObj);
    posRef.current = levelObj.start;
    setPos(levelObj.start);
    openRef.current = new Set();
    setOpenIds([]);
    doorsRef.current = 0;
    setDoorsDone(0);
    correctRef.current = 0;
    setCorrect(0);
    wrongRef.current = 0;
    setWrong(0);
    cooldownRef.current = {};
    setCooldowns({});
    finishedRef.current = null;
    setFinished(null);
    quizRef.current = null;
    setQuiz(null);
    usedIdsRef.current = new Set();
    soloSlotRef.current = {};
    answerLogRef.current = [];
    setAnswerLog([]);
    setReviewTab('wrong');
    lastSyncRef.current = 0;
    lastSigRef.current = '';
    startRef.current = startLocal;
    setStartAtLocal(startLocal);
    setNow(Date.now());
    setNotice('');
    setScreen('play');
  }, []);

  /* 게임 중 새로고침 — 방에 저장된 내 진행도(없으면 기기에 남긴 백업)로 그 자리에서 이어 간다. */
  const resumePlay = useCallback((levelObj, startLocal, saved) => {
    levelRef.current = levelObj;
    setLevel(levelObj);
    const open = Array.isArray(saved?.open)
      ? saved.open.filter((id) => (levelObj.doors || []).some((d) => d.id === id))
      : [];
    openRef.current = new Set(open);
    setOpenIds([...openRef.current]);
    doorsRef.current = open.length;
    setDoorsDone(open.length);
    correctRef.current = Number(saved?.correct) || 0;
    setCorrect(correctRef.current);
    wrongRef.current = Number(saved?.wrong) || 0;
    setWrong(wrongRef.current);
    cooldownRef.current = {};
    setCooldowns({});
    const inside = (x, y) => Number.isFinite(x) && Number.isFinite(y)
      && x >= 0 && y >= 0 && x < levelObj.cols && y < levelObj.rows;
    const at = inside(Number(saved?.px), Number(saved?.py))
      ? { x: Number(saved.px), y: Number(saved.py) }
      : { ...levelObj.start };
    posRef.current = at;
    setPos(at);
    const ms = Number(saved?.escaped_ms) > 0 ? Number(saved.escaped_ms) : 0;
    finishedRef.current = ms ? { ms } : null;
    setFinished(finishedRef.current);
    quizRef.current = null;
    setQuiz(null);
    usedIdsRef.current = new Set();
    soloSlotRef.current = {};
    const savedLog = Array.isArray(saved?.log) ? saved.log : [];
    answerLogRef.current = savedLog;
    setAnswerLog(savedLog);
    setReviewTab('wrong');
    lastSyncRef.current = 0;
    lastSigRef.current = '';
    startRef.current = startLocal;
    setStartAtLocal(startLocal);
    setNow(Date.now());
    setNotice('');
    setScreen(ms ? 'result' : 'play');
  }, []);

  const startSolo = () => {
    const seed = Math.floor(Math.random() * 1e9);
    const lvl = buildEscapeLevel(course, seed);
    const d = buildEscapeDeck(course, seed);
    deckRef.current = d;
    setTransport('solo');
    beginPlay(lvl, Date.now());
  };

  /* 혼자 테스트 새로고침 복원 — 방 코드가 없어도 같은 시드로 미로를 다시 만들어 자리·열린 문·점수를 살린다.
     (뮤즈 검수 FAIL: 솔로 1/3 진행 후 새로고침하면 설정 화면으로 돌아가고 코스도 초급으로 초기화)
     경과 타이머는 저장해 둔 실제 플레이 시간(elapsed_ms)만큼만 되감는다 —
     예전엔 저장된 start_ms 를 그대로 써서 자리 비운 시간까지 더해져 73:32 처럼 불어났다. */
  const soloResumeTriedRef = useRef(false);
  useEffect(() => {
    if (soloResumeTriedRef.current) return;
    soloResumeTriedRef.current = true;
    if (initialJoinCode) return;
    const saved = loadSoloEscape();
    if (!saved) return;
    if (!ESCAPE_COURSES.some((c) => c.id === saved.course)) return;
    try {
      const lvl = buildEscapeLevel(saved.course, saved.seed);
      deckRef.current = buildEscapeDeck(saved.course, saved.seed);
      setCourse(saved.course);
      setTransport('solo');
      const playedMs = Math.max(0, Number(saved.elapsed_ms) || 0);
      const resumedStart = playedMs > 0 ? Date.now() - playedMs : Number(saved.start_ms) || Date.now();
      resumePlay(lvl, resumedStart, saved);
      setNotice('이어서 계속합니다 — 처음부터 하려면 결과 화면에서 "새 미로로 다시 도전"을 눌러 주세요.');
    } catch (e) { /* 복원에 실패하면 평소처럼 설정 화면에서 시작한다 */ }
  }, [initialJoinCode, resumePlay]);

  /* 혼자 판 진행 저장 — 새로고침 직전 상태까지 남긴다(방 모드는 방 문서·진행도 백업을 따로 쓴다). */
  useEffect(() => {
    if (screen !== 'play' && screen !== 'result') return;
    if (roomRef.current?.code) return;
    const lvl = levelRef.current;
    if (!lvl?.seed) return;
    saveSoloEscape({
      course: lvl.course,
      seed: lvl.seed,
      start_ms: startRef.current,
      // 지금까지 실제로 뛴 시간 — 다시 열었을 때 자리 비운 시간이 붙지 않게 이 값을 쓴다.
      elapsed_ms: finished?.ms || Math.max(0, Date.now() - startRef.current),
      px: pos.x,
      py: pos.y,
      open: openIds,
      doors: doorsDone,
      correct,
      wrong,
      escaped_ms: finished?.ms || null,
      // 이번 판 오답지 — 새로고침해도 결과 화면에서 다시 볼 수 있게 함께 남긴다.
      log: answerLogRef.current,
    });
  }, [screen, pos, openIds, doorsDone, correct, wrong, finished, answerLog]);

  /* 방 코드를 주소에 남긴다 — 새로고침해도 같은 방으로 다시 들어와 방장 자리·참가자 신원을 잃지 않는다. */
  const syncRoomUrl = useCallback((code) => {
    try {
      // 이 탭이 '두 번째 참가자'(&newPlayer=1)로 열렸다면 그 표시를 주소에서 지우지 않는다 —
      // 지우면 새로고침 뒤 기기 참가자 id 로 바뀌어 방의 내 칸을 못 찾는다.
      const tabPlayer = /[?&]newPlayer=1(&|$)/.test(window.location.hash || '');
      const next = code
        ? `#/escape?room=${normalizeEscapeCode(code)}${tabPlayer ? '&newPlayer=1' : ''}`
        : '#/escape';
      if (window.location.hash !== next) window.history.replaceState(null, '', next);
    } catch (e) { /* 주소를 못 바꿔도 게임은 그대로 된다 */ }
  }, []);

  const makeRoom = async (roomMode = mode) => {
    setBusy(true);
    setNotice('');
    try {
      await purgeStaleEscapeRooms();
      const seed = Math.floor(Math.random() * 1e9);
      const lvl = buildEscapeLevel(course, seed);
      deckRef.current = buildEscapeDeck(course, seed);
      const cap = roomMode === 'duel' ? 2 : Math.max(2, Math.min(ESCAPE_MAX_PLAYERS, capacity));
      const created = await createEscapeRoom({
        course, capacity: cap, mode: roomMode, nickname: nickname.trim() || '학습자 1',
        doorTotal: lvl.doorTotal, seed,
      });
      levelRef.current = lvl;
      setLevel(lvl);
      pinEscapePid(myPid); // 이 탭은 이 참가자 — 새로고침해도 방장 자리를 잃지 않는다
      setRoom(created);
      setTransport(escapeRoomTransport());
      setScreen('lobby');
      syncRoomUrl(created.code);
    } catch (e) {
      setNotice(e?.message || '방을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    }
    setBusy(false);
  };

  const enterRoom = async () => {
    const code = normalizeEscapeCode(joinCode);
    if (code.length !== 6) {
      setNotice('방 코드 6자리를 입력해 주세요.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const name = nickname.trim() || '학습자';
      // 같은 기기·같은 브라우저에서 '다른 이름'으로 들어오면 새 참가자로 본다 —
      // 방장의 위치·진행도·타이머를 물려받지 않고 출발점에서 새로 시작한다. (뮤즈 검수 FAIL)
      let pidForJoin = myPid;
      try {
        const before = await getEscapeRoom(code);
        const mineBefore = (before?.players || []).find((p) => p.pid === myPid && !p.left);
        // 이 기기의 참가자가 이미 이 방에 있는데 (a) 이 탭이 처음이거나 (b) 다른 이름으로 들어오면
        // '두 번째 참가자'로 본다 — 방장 위치·진행도·타이머를 물려받지 않는다. (뮤즈 검수 FAIL)
        if (mineBefore && (!hasTabPid() || (mineBefore.name && name && mineBefore.name !== name))) {
          pidForJoin = rotateEscapePid();
          setMyPid(pidForJoin);
        } else {
          pinEscapePid(pidForJoin); // 새로고침해도 같은 참가자로 이어지게
        }
      } catch (e) { /* 방을 미리 못 읽으면 그냥 평소처럼 입장한다 */ }
      const res = await joinEscapeRoom(code, name, pidForJoin);
      if (res?.error === 'not_found') { setNotice('그 코드의 방을 찾지 못했어요. 코드를 다시 확인해 주세요.'); setBusy(false); return; }
      if (res?.error === 'already_started') { setNotice('이미 시작된 방이에요. 방장에게 새 방을 부탁해 주세요.'); setBusy(false); return; }
      if (res?.error === 'full') { setNotice('방이 가득 찼어요.'); setBusy(false); return; }
      const fresh = res.room;
      const lvl = buildEscapeLevel(fresh.course, fresh.seed);
      levelRef.current = lvl;
      deckRef.current = buildEscapeDeck(fresh.course, fresh.seed);
      setLevel(lvl);
      setCourse(fresh.course);
      setRoom(fresh);
      setTransport(escapeRoomTransport());
      syncRoomUrl(fresh.code);
      if (res.rejoined) {
        // 게임 중 새로고침/재입장 — 문·위치·점수를 되살려 그 자리에서 계속한다.
        // ⏹ 새로고침 화면에서는 카운트다운을 다시 돌리지 않는다(즉시 이동 가능 + 경과 시간 이어짐).
        const mine = (fresh.players || []).find((p) => p.pid === myPid);
        const backup = loadEscapeProgress(fresh.code, myPid);
        const serverHas = !!mine && ((Number(mine.doors) || 0) > 0 || (mine.open || []).length > 0);
        const saved = serverHas ? mine : (backup || mine || {});
        const startBase = fresh.start_ms || fresh.start_ms_pending || Date.now();
        resumePlay(lvl, Math.min(startBase + (fresh.start_delay_ms || 3000), Date.now()), saved);
        setBusy(false);
        return;
      }
      setScreen('lobby');
    } catch (e) {
      setNotice('입장에 실패했어요. 잠시 뒤 다시 시도해 주세요.');
    }
    setBusy(false);
  };

  const startRoom = async () => {
    if (!room?.code) return;
    setBusy(true);
    try {
      await startEscapeRoom(room.code);
    } catch (e) {
      setNotice('시작하지 못했어요. 다시 눌러 주세요.');
    }
    setBusy(false);
  };

  /* 초대 링크(#/escape?room=CODE)로 들어오면 방 코드를 한 번 더 누르지 않아도 바로 입장한다. */
  const autoJoinRef = useRef(false);
  useEffect(() => {
    if (!initialJoinCode || initialJoinCode.length !== 6 || autoJoinRef.current) return;
    autoJoinRef.current = true;
    enterRoom();
  }, [initialJoinCode]);

  const exitToSetup = async () => {
    if (room?.code) {
      // 방장이 나가도 남은 참가자가 있으면 방은 유지하고 방장만 넘긴다(leaveEscapeRoom 이 판단).
      // 남는 사람이 없으면 방 문서가 지워진다(빈 방 정리).
      await leaveEscapeRoom(room.code, myPid);
    }
    if (room?.code) clearEscapeProgress(room.code, myPid);
    else clearSoloEscape(); // 혼자 판을 그만두면 이어하기도 지운다
    setRoom(null);
    setLevel(null);
    setScreen('setup');
    setNotice('');
    setJoinCode('');
    syncRoomUrl('');
  };

  const leaveToSetup = async () => {
    if (room?.code) await leaveEscapeRoom(room.code, myPid);
    else clearSoloEscape();
    setRoom(null);
    setScreen('setup');
    syncRoomUrl('');
  };

  /* ---------------- 대기실 → 3·2·1 동시 출발 ---------------- */

  useEffect(() => {
    if (!room?.code) return undefined;
    if (!['lobby', 'play', 'result'].includes(screen)) return undefined;
    let stop = false;
    const gap = screen === 'lobby' ? 900 : 3500; // 읽기 요금을 아끼려 대기실은 0.9초(시작 감지는 최대 0.9초 늦음)
    const tick = async () => {
      try {
        const fresh = await getEscapeRoom(room.code);
        if (stop) return;
        if (!fresh) {
          setNotice('방이 닫혔어요.');
          setRoom(null);
          setScreen('setup');
          return;
        }
        setRoom(fresh);
        if (fresh.status === 'playing' && screenRef.current === 'lobby') {
          const lvl = levelRef.current || buildEscapeLevel(fresh.course, fresh.seed);
          const startBase = fresh.start_ms || fresh.start_ms_pending || Date.now();
          // 3·2·1 은 '내 화면'이 시작을 확인한 순간부터 최대 3초 — 시계 오차로 더 오래 막히지 않게 한다.
          beginPlay(lvl, Math.min(
            startBase + (fresh.start_delay_ms || 3000),
            Date.now() + (fresh.start_delay_ms || 3000),
          ));
        }
      } catch (e) { /* 폴링 실패는 다음 주기에 재시도 */ }
    };
    tick();
    const t = setInterval(tick, gap);
    return () => { stop = true; clearInterval(t); };
  }, [room?.code, screen]);

  /* ---------------- 진행도 가벼운 동기화 (요금 폭탄 방지) ---------------- */

  /* 진행도 로컬 백업 — 서버 쓰기가 늦거나 실패해도 새로고침 뒤 내 자리로 돌아오게 한다. */
  useEffect(() => {
    const code = roomRef.current?.code;
    if (!code || screen !== 'play') return;
    saveEscapeProgress(code, myPid, {
      name: nickname,
      px: pos.x, py: pos.y, open: openIds, doors: doorsDone, correct, wrong,
      escaped_ms: finished?.ms || null,
    });
  }, [screen, pos, openIds, doorsDone, correct, wrong, finished, myPid, nickname]);

  const pushSnapshot = useCallback((force = false) => {
    const code = roomRef.current?.code;
    if (!code || finishedRef.current) return;
    const sig = `${posRef.current.x},${posRef.current.y},${doorsRef.current},${openRef.current.size}`;
    const t = Date.now();
    if (!force && sig === lastSigRef.current && t - lastSyncRef.current < 15000) return;
    if (!force && t - lastSyncRef.current < 3000) return;
    lastSigRef.current = sig;
    lastSyncRef.current = t;
    updateEscapeProgress(code, myPid, {
      doors: doorsRef.current,
      correct: correctRef.current,
      wrong: wrongRef.current,
      score: Math.max(0, correctRef.current * SCORE_CORRECT + wrongRef.current * SCORE_WRONG),
      px: posRef.current.x,
      py: posRef.current.y,
      open: [...openRef.current],
    }).catch(() => {});
  }, [myPid]);

  useEffect(() => {
    if (screen !== 'play' || !roomRef.current?.code) return undefined;
    const t = setInterval(() => pushSnapshot(false), 900);
    return () => clearInterval(t);
  }, [screen, pushSnapshot]);

  /* ---------------- 탈출 ---------------- */

  const endRun = useCallback(() => {
    if (finishedRef.current) return;
    const ms = Math.max(0, Date.now() - startRef.current);
    finishedRef.current = { ms };
    setFinished({ ms });
    setQuiz(null);
    quizRef.current = null;
    setScreen('result');
    // 👥 관제탑 「실제 사람 실시간 활동」 — 방탈출 탈출 성공 = 완주 1건 (화면당 세션 1번 · QA·로봇 제외)
    try { trackLiveActivity('game_complete'); } catch (e) { /* 무시 */ }
    const code = roomRef.current?.code;
    const finalScore = Math.max(0, correctRef.current * SCORE_CORRECT + wrongRef.current * SCORE_WRONG);
    if (code) {
      finishEscapePlayer(code, myPid, {
        doors: doorsRef.current,
        correct: correctRef.current,
        wrong: wrongRef.current,
        score: finalScore,
        escaped_ms: Math.round(ms),
        px: posRef.current.x,
        py: posRef.current.y,
        open: [...openRef.current],
      }).catch(() => {});
    } else if (saveBest(levelRef.current?.course || course, ms)) {
      setBest(loadBest());
    }
    // 숙제 분석용 탈출 기록 — 로그인 사용자만, 실패해도 게임 화면은 막지 않는다.
    (async () => {
      try {
        if (!(await base44.auth.isAuthenticated())) return;
        await base44.functions.invoke('recordEscapePlay', {
          course: levelRef.current?.course || course,
          mode: roomRef.current?.mode || 'solo',
          escaped: true,
          score: finalScore,
          doors_opened: doorsRef.current,
          duration_ms: Math.round(ms),
          room_code: code || '',
          players_count: (roomRef.current?.players || []).length || 1,
          played_at: new Date().toISOString(),
        });
      } catch (e) {
        /* 기록 실패는 조용히 무시(게임 결과는 이미 화면에 표시) */
      }
    })();
  }, [course, myPid]);

  /* ---------------- 문제(잠긴 문) ---------------- */

  /**
   * 잠긴 문 문제 열기 — 문 번호에 따라 미션 종류가 정해진다.
   *   일반 문: 객관식 · 한국어 타이핑(⌨️) · 문장 나열(🧩)
   *   마지막 문: 보스 미션(👑 3~5문제 연속으로 맞히기)
   */
  const openQuiz = useCallback((door) => {
    const courseId = levelRef.current?.course || course;
    const baseSeconds = levelRef.current?.meta?.quizSeconds || 60;
    const kind = missionKindForDoor(courseId, door.id);
    const inRoom = !!roomRef.current?.code; // 대결방(실시간 방·팀전) = 대회용 · 방 없음 = 혼자 공부
    // 혼자 공부(솔로): 같은 문을 다시 열면 방금 본 같은 문제로 다시 도전한다(정답·해설을 읽고 다시 풀게).
    if (!inRoom && soloSlotRef.current[door.id]) {
      const cached = soloSlotRef.current[door.id];
      const first = cached.items[0];
      if (first) {
        const seconds = missionSeconds(first.type, baseSeconds);
        const st = {
          doorId: door.id, boss: !!cached.boss, need: cached.need, streak: 0, step: 0,
          mission: cached.items, q: first, result: '', choice: '', seconds,
          deadline: Date.now() + seconds * 1000,
        };
        quizRef.current = st;
        setQuiz(st);
        return;
      }
    }
    /** 문제은행에서 못 당겨도 문이 '그냥 안 열리는' 일은 없게 — 이 코스 묶음에서 이번에 안 낸 걸 먼저 뽑는다 */
    const fallbackOne = () => {
      const pool = deckRef.current || [];
      if (!pool.length) return null;
      const fresh = pool.filter((row) => !usedIdsRef.current.has(row.id));
      const source = fresh.length ? fresh : pool;
      const picked = source[Math.floor(Math.random() * source.length)];
      if (picked) usedIdsRef.current.add(picked.id);
      return picked ? { ...picked, type: MISSION_CHOICE } : null;
    };
    if (kind === MISSION_BOSS) {
      const items = drawBossMission(courseId, deckRef.current, usedIdsRef.current);
      if (items.length) {
        if (!inRoom) soloSlotRef.current[door.id] = { boss: true, need: items.length, items };
        const first = items[0];
        const seconds = missionSeconds(first.type, baseSeconds);
        const st = {
          doorId: door.id, boss: true, need: items.length, streak: 0, step: 0,
          mission: items, q: first, result: '', choice: '', seconds,
          deadline: Date.now() + seconds * 1000,
        };
        quizRef.current = st;
        setQuiz(st);
        return;
      }
      // 보스 묶음을 못 만들었으면 일반 문제로 대체 — 잠긴 문이 영영 안 열리지 않게
    }
    let q = null;
    if (kind === MISSION_TYPING || kind === MISSION_ORDER) {
      q = drawMissionQuestion(courseId, kind, usedIdsRef.current);
    } else {
      const picked = drawEscapeQuestion(deckRef.current, usedIdsRef.current);
      q = picked ? { ...picked, type: MISSION_CHOICE } : null;
    }
    if (!q) q = fallbackOne();
    if (!q) return;
    if (!inRoom) soloSlotRef.current[door.id] = { boss: false, need: 1, items: [q] };
    const seconds = missionSeconds(q.type, baseSeconds);
    const st = {
      doorId: door.id, boss: false, need: 1, streak: 0, step: 0, mission: [q], q,
      result: '', choice: '', seconds, deadline: Date.now() + seconds * 1000,
    };
    quizRef.current = st;
    setQuiz(st);
  }, [course]);

  /** 제한 시간 초과 — 오답으로 치지 않는다(감점·잠금 없음). 같은 문에서 다시 도전. */
  const timeoutQuiz = useCallback(() => {
    const st = quizRef.current;
    if (!st || st.result) return;
    quizRef.current = null;
    setQuiz(null);
    cooldownRef.current[st.doorId] = 0;
    setNotice('⏱ 시간 초과! 감점 없이 바로 다시 도전할 수 있어요 — 문을 다시 눌러 주세요.');
  }, []);

  /* 혼자 공부(솔로 연습)에서 오답 창의 [확인]을 눌렀을 때 — 창을 닫고 문 잠금을 바로 풀어 다시 도전하게 한다.
     (대결방은 1.5초 뒤 자동으로 닫히므로 이 경로를 타지 않는다) */
  const confirmStudyWrong = useCallback(() => {
    const st = quizRef.current;
    if (!st || st.result !== 'wrong') return;
    if (cooldownRef.current[st.doorId]) {
      cooldownRef.current[st.doorId] = 0;
      setCooldowns({ ...cooldownRef.current });
    }
    quizRef.current = null;
    setQuiz(null);
  }, []);

  const answerQuiz = useCallback((choice) => {
    const st = quizRef.current;
    if (!st || st.result) return;
    const ok = isMissionCorrect(st.q, choice);
    const streak = ok ? (st.streak || 0) + 1 : 0;
    const inRoom = !!roomRef.current?.code;
    const q = st.q;
    const myAnswer = Array.isArray(choice) ? choice.join(' ') : String(choice ?? '');
    const prompt = q.q || q.prompt || '';
    const why = q.why || q.explanation || '';

    // 이번 판 오답지 기록 (맞힌 문제·틀린 문제 모두 — 내 답·정답·해설)
    const entry = {
      id: q.id,
      type: q.type || MISSION_CHOICE,
      prompt,
      passage: q.passage || '',
      myAnswer,
      answer: q.answer || '',
      why,
      ok,
      at: Date.now(),
    };
    const nextLog = [...answerLogRef.current, entry];
    answerLogRef.current = nextLog;
    setAnswerLog(nextLog);
    // 방탈출에서 틀린 모든 문제는 오답노트(+망각곡선 FSRS)에 바로 저장 — 마이페이지에서 다시 공부
    if (!ok) {
      try {
        recordWrongAnswers([{
          prompt,
          userAnswer: myAnswer,
          correctAnswer: entry.answer,
          isCorrect: false,
          explanation: why,
          options: Array.isArray(q.options) ? q.options : [],
          gameType: 'escape',
        }], { gameType: 'escape' });
      } catch (e) { /* 오답노트 저장 실패해도 게임은 계속 */ }
    }

    const nextState = { ...st, result: ok ? 'correct' : 'wrong', choice, streak };
    quizRef.current = nextState;
    setQuiz(nextState);
    if (ok) {
      correctRef.current += 1;
      setCorrect(correctRef.current);
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(20);
      // 보스 미션 — 남은 문제가 있으면 정답 피드백을 잠깐 보여 준 뒤 다음 미션으로 넘어간다(문은 아직 잠김)
      if (st.boss && streak < st.need) {
        const curStep = st.step || 0;
        const nextStep = curStep + 1;
        const nextQ = st.mission[nextStep];
        if (nextQ) {
          const baseSeconds = levelRef.current?.meta?.quizSeconds || 60;
          const seconds = missionSeconds(nextQ.type, baseSeconds);
          // 정답 순간에 다음 문제를 바로 끼워 넣으면 이전 문제의 '정답 표시·해설'(result/choice)이
          // 다음 문제 위에 그대로 겹쳐 답을 미리 알 수 있다(뮤즈 검수) →
          // 피드백 1.1초 동안은 지금 문제를 그대로 두고, 다음 문제로 넘어갈 때
          // 문제·단계·채점 상태·입력값을 한 번에 초기화하고 제한시간을 새로 시작한다.
          setTimeout(() => {
            const cur = quizRef.current;
            if (!cur || cur.doorId !== st.doorId || (cur.step || 0) !== curStep || cur.result !== 'correct') return;
            const next = {
              ...cur, step: nextStep, q: nextQ, seconds,
              result: '', choice: '', deadline: Date.now() + seconds * 1000,
            };
            quizRef.current = next;
            setQuiz(next);
          }, 1100);
          return;
        }
      }
      // 문 통과·문 수는 정답을 맞힌 즉시 반영한다 — 정답 창을 읽는 동안 상단 ‘0/3문’이 남지 않게.
      // (뮤즈 재검수 FAIL: 정답 창이 떠 있는 동안 상단 문 수가 이전 값으로 남았다)
      delete soloSlotRef.current[st.doorId]; // 문을 열었으니 이 문의 캐시는 지운다
      openRef.current.add(st.doorId);
      setOpenIds([...openRef.current]);
      doorsRef.current = openRef.current.size;
      setDoorsDone(doorsRef.current);
      pushSnapshot(true);
      setTimeout(() => {
        const lvl = levelRef.current;
        quizRef.current = null;
        setQuiz(null);
        const door = lvl?.doors.find((d) => d.id === st.doorId);
        if (door) {
          lastStepRef.current = Date.now();
          posRef.current = { x: door.x, y: door.y };
          setPos({ x: door.x, y: door.y });
          pushSnapshot(true);
          if (door.x === lvl.exit.x && door.y === lvl.exit.y) endRun();
        }
      }, 950);
    } else {
      wrongRef.current += 1;
      setWrong(wrongRef.current);
      setWrongFlash(Date.now());
      buzz();
      pushSnapshot(true);
      if (inRoom) {
        // 대회(실시간 대결방·팀전): 정답 비공개 + 1.5초 뒤 잠금 해제 + 다시 문을 열면 '다른 새 문제'.
        // (문제는 열 때마다 usedIds 를 피해 뽑으므로 방금 틀린 문제는 다시 나오지 않는다)
        const lockUntil = Date.now() + WRONG_LOCK_MS;
        cooldownRef.current[st.doorId] = lockUntil;
        setCooldowns({ ...cooldownRef.current });
        setTimeout(() => {
          // 오답 피드백 창이 닫히는 순간 문 잠금도 같이 풀린다 — 창이 닫히자마자 바로 다시 도전할 수 있다.
          if (cooldownRef.current[st.doorId] === lockUntil) {
            cooldownRef.current[st.doorId] = 0;
            setCooldowns({ ...cooldownRef.current });
          }
          quizRef.current = null;
          setQuiz(null);
        }, WRONG_LOCK_MS);
      }
      // 혼자 공부(솔로 연습)는 자동으로 닫지 않는다 — 정답·해설을 다 읽고 [확인]을 누를 때까지 유지.
    }
  }, [endRun, pushSnapshot]);

  /* ---------------- 이동 ---------------- */

  /* 미로·문이 비어 있으면 방에 적힌 (코스, 시드)로 다시 만든다 — 문이 하나도 안 보이는 판 방지 */
  const healLevel = useCallback(() => {
    const cur = levelRef.current;
    if (cur && Array.isArray(cur.doors) && cur.doors.length) return cur;
    const roomNow = roomRef.current;
    if (!roomNow?.code) return cur;
    const rebuilt = buildEscapeLevel(roomNow.course, roomNow.seed);
    levelRef.current = rebuilt;
    setLevel(rebuilt);
    return rebuilt;
  }, []);

  const move = useCallback((dir, force = false) => {
    if (screenRef.current !== 'play') return;
    if (finishedRef.current || quizRef.current) return;
    if (Date.now() < startRef.current) return;
    if (!force && Date.now() - lastStepRef.current < 70) return;
    const lvl = healLevel();
    if (!lvl) return;
    const cur = posRef.current;
    if (!canWalk(lvl, cur.x, cur.y, dir)) return;
    const nxt = stepOf(cur.x, cur.y, dir);
    const door = doorAt(lvl, nxt.x, nxt.y);
    if (door && !openRef.current.has(door.id)) {
      const until = cooldownRef.current[door.id] || 0;
      if (until > Date.now()) {
        const left = until - Date.now();
        flashNotice('🔒 문이 잠겼어요 · 잠시 후 다시 도전하세요', left + 400);
        return;
      }
      lastStepRef.current = Date.now();
      openQuiz(door);
      return;
    }
    lastStepRef.current = Date.now();
    posRef.current = nxt;
    setPos(nxt);
    if (nxt.x === lvl.exit.x && nxt.y === lvl.exit.y) endRun();
  }, [endRun, openQuiz, flashNotice, healLevel]);

  /* 입력을 잃지 않는 이동 — 두 번 연속 눌렀을 때 두 번째가 버려지지 않도록 마지막 입력을 잡아 둔다 */
  const pendingDirRef = useRef('');
  const pendingTimerRef = useRef(0);
  const queueMove = useCallback((dir) => {
    const since = Date.now() - lastStepRef.current;
    if (since >= 70) { move(dir); return; }
    pendingDirRef.current = dir;
    if (pendingTimerRef.current) return;
    pendingTimerRef.current = window.setTimeout(() => {
      pendingTimerRef.current = 0;
      const dir2 = pendingDirRef.current;
      pendingDirRef.current = '';
      if (dir2) move(dir2);
    }, Math.max(10, 70 - since + 4));
  }, [move]);
  useEffect(() => () => { if (pendingTimerRef.current) window.clearTimeout(pendingTimerRef.current); }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing) return;
      // ⌨️ 입력 중에는 이동 키를 절대 가로채지 않는다 — 타이핑 문제에서 w·a·s·d 가 입력되지 않던 치명 버그
      const t = e.target;
      const tag = String(t?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return;
      if (t?.closest && t.closest('[data-testid="escape-quiz"]')) return;
      const dir = dirFromKey(e.key);
      if (!dir) return;
      if (screen !== 'play') return;
      if (quiz || quizRef.current) return; // 문제 모달이 열려 있으면 이동도 막는다
      e.preventDefault(); // 화살표로 화면이 스크롤되지 않게
      queueMove(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, quiz, queueMove]);

  const startHold = (dir) => {
    // 한 번 콕 누르면 반드시 한 칸 — 간격 제한(70ms)에 걸려 첫 입력이 삼켜지지 않게 한다.
    // (예전에는 길게 눌러야만 조금씩 움직여 '단타로는 안 움직인다'는 지적 — 뮤즈 검수 FAIL)
    move(dir, true);
    stopHold();
    holdRef.current = setInterval(() => queueMove(dir), 110);
  };
  const stopHold = () => {
    if (holdRef.current) clearInterval(holdRef.current);
    holdRef.current = null;
  };
  useEffect(() => () => stopHold(), []);

  /* 스와이프 이동 (모바일) */
  const onTouchStart = (e) => {
    const t = e.touches?.[0];
    if (t) touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    const start = touchRef.current;
    const t = e.changedTouches?.[0];
    touchRef.current = null;
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'e' : 'w', true);
    else move(dy > 0 ? 's' : 'n', true);
  };

  /* 마우스 드래그 이동 — 캔버스를 잡고 끌면 그 방향으로 걷는다 (마우스 스와이프 무반응 지적) */
  const dragRef = useRef({ active: false, x: 0, y: 0, dir: '', at: 0 });
  const onDragStart = (e) => {
    if (e.pointerType === 'touch') return; // 터치는 위 스와이프가 처리
    dragRef.current = { active: true, x: e.clientX, y: e.clientY, dir: '', at: 0 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  };
  const onDragMove = (e) => {
    const d = dragRef.current;
    if (!d.active) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) < 18) return;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
    const now = Date.now();
    if (dir !== d.dir || now - d.at > 90) {
      queueMove(dir);
      d.dir = dir;
      d.at = now;
    }
    // 기준점을 당긴 위치로 옮겨 계속 끌면 같은 방향으로 이어서 걷는다
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const onDragEnd = () => { dragRef.current.active = false; };

  /* 검수용 최소 API — 화면 조작 없이 현재 상태·미로를 읽고 방향 이동을 지시할 수 있다 */
  useEffect(() => {
    window.malmunEscape = {
      state: () => ({
        screen: screenRef.current,
        pos: { ...posRef.current },
        doors: doorsRef.current,
        total: levelRef.current?.doorTotal ?? 0,
        opened: [...openRef.current],
        correct: correctRef.current,
        wrong: wrongRef.current,
        score: Math.max(0, correctRef.current * SCORE_CORRECT + wrongRef.current * SCORE_WRONG),
        escapedMs: finishedRef.current?.ms ?? null,
        roomCode: roomRef.current?.code || '',
        study: !roomRef.current?.code,
        log: answerLogRef.current.map((it) => ({ id: it.id, type: it.type, prompt: it.prompt, myAnswer: it.myAnswer, answer: it.answer, ok: it.ok })),
        countdownLeft: Math.max(0, startRef.current - Date.now()),
        startAt: startRef.current,
        elapsedMs: startRef.current
          ? Math.max(0, (finishedRef.current ? startRef.current + finishedRef.current.ms : Date.now()) - startRef.current)
          : 0,
        peers: peersListRef.current.map((p) => ({ pid: p.pid, name: p.name, px: p.px, py: p.py })),
        quiz: quizRef.current
          ? {
              id: quizRef.current.q.id,
              type: quizRef.current.q.type || 'choice',
              prompt: quizRef.current.q.q || quizRef.current.q.prompt,
              options: quizRef.current.q.options,
              tokens: quizRef.current.q.tokens,
              answer: quizRef.current.q.answer,
              result: quizRef.current.result,
              seconds: quizRef.current.seconds,
              deadline: quizRef.current.deadline,
              boss: !!quizRef.current.boss,
              need: quizRef.current.need,
              streak: quizRef.current.streak,
              step: quizRef.current.step,
            }
          : null,
      }),
      level: () => levelRef.current,
      peers: () => peersListRef.current,
      move,
      queueMove,
      answer: (choice) => answerQuiz(choice),
      nextStep: (target) => nextStepToward(
        levelRef.current,
        posRef.current,
        target,
        (x, y) => {
          const d = doorAt(levelRef.current, x, y);
          return !!(d && !openRef.current.has(d.id));
        },
      ),
      questionTotal: ESCAPE_QUESTION_TOTAL,
      missionPlan: () => escapeMissionPlan(levelRef.current?.course || course),
    };
  }, [move, queueMove, answerQuiz]);
  // 검수 API 는 화면이 살아 있는 동안 항상 있어야 한다 — 콜백이 바뀔 때 잠깐 사라지면 검사가 흔들린다.
  useEffect(() => () => { delete window.malmunEscape; }, []);

  /* ---------------- 화면 ---------------- */

  if (screen === 'lobby') {
    const players = (room?.players || []).filter((p) => !p.left);
    const cap = room?.capacity || capacity;
    const canStart = mode === 'duel' ? players.length >= 2 : players.length >= 1;
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div data-testid="escape-lobby" className="rounded-2xl border border-white/10 bg-[#0b1226] p-4 text-white sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[13px] font-bold text-indigo-200">
              <Radio className="h-4 w-4" /> 대기실 · {room?.course} 미로 · {room?.mode === 'duel' ? '1:1 대결' : '다인원 방'}
            </p>
            <button type="button" onClick={exitToSetup} className="text-[11.5px] font-semibold text-white/50 hover:text-white/80">
              나가기
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/40">방 코드</p>
              <div className="flex items-center gap-2">
                <p data-testid="escape-room-code" className="font-mono text-[34px] font-black leading-none tracking-[0.12em] text-amber-300">
                  {room?.code}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(room?.code || '');
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    } catch (e) { /* noop */ }
                  }}
                  className="rounded-lg bg-white/10 p-2 text-white/70 hover:bg-white/20"
                  aria-label="방 코드 복사"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  data-testid="escape-copy-link"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(roomLinkOf(room?.code));
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    } catch (e) { /* noop */ }
                  }}
                  className="rounded-lg bg-white/10 px-2.5 py-2 text-[11px] font-bold text-white/70 hover:bg-white/20"
                >
                  초대 링크 복사
                </button>
              </div>
            </div>
            <p data-testid="escape-lobby-count" className="rounded-xl bg-white/10 px-3 py-2 text-[15px] font-black">
              {players.length} / {cap}명 입장
            </p>
          </div>

          <p className="mt-2 text-[11.5px] leading-relaxed text-white/45">
            방 코드를 친구에게 알려 주세요. 모이면 방장이 <b className="text-white/70">시작</b>을 누르고,
            모두 화면의 3·2·1 카운트다운 뒤 각자 미로에서 동시에 출발합니다.
          </p>
          {transport === 'local' && (
            <p className="mt-2 rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200">
              지금은 서버 방 권한이 막혀 있어 이 브라우저 안에서만 방이 열립니다. (혼자 도전은 정상 작동)
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {players.length === 0 ? (
              <span className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[11.5px] text-white/40">아직 입장한 사람이 없어요</span>
            ) : (
              players.map((p) => (
                <span key={p.pid} data-testid={`escape-lobby-player-${p.name}`} className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11.5px] font-semibold">
                  {p.pid === room?.host_pid ? <Crown className="h-3 w-3 text-amber-300" /> : null}
                  {p.name}
                  {p.pid === myPid ? <span className="text-[10px] font-bold text-emerald-300">나</span> : null}
                </span>
              ))
            )}
          </div>

          {isHost ? (
            <button
              type="button"
              data-testid="escape-lobby-start"
              disabled={busy || !canStart}
              onClick={startRoom}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-3 text-[14px] font-black text-white shadow-lg shadow-indigo-900/40 transition disabled:opacity-40"
            >
              <Play className="h-4 w-4" /> 시작 {mode === 'duel' && players.length < 2 ? '(친구를 기다리는 중)' : `(${players.length}명)`}
            </button>
          ) : (
            <p data-testid="escape-lobby-wait" className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-white/5 px-4 py-3 text-[12.5px] font-bold text-white/60">
              <Loader2 className="h-4 w-4 animate-spin" /> 방장이 시작하면 3·2·1 카운트다운이 시작됩니다
            </p>
          )}
          {notice ? <p className="mt-2 text-center text-[11.5px] font-semibold text-rose-300">{notice}</p> : null}
        </div>
      </div>
    );
  }

  if (screen === 'play') {
    const players = sortEscapePlayers(mergeSelf((room?.players || []).filter((p) => !p.left)));
    const myRank = players.findIndex((p) => p.pid === myPid) + 1;
    const cd = Math.max(0, Math.ceil(countdownLeft / 1000));
    return (
      <div className="esc-stage bg-[#071021]" data-testid="escape-stage">
        <div data-testid="escape-play" className="flex h-full min-h-0 w-full flex-col gap-0 lg:flex-row lg:gap-4 lg:p-4">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col px-2 pb-2 pt-[max(8px,env(safe-area-inset-top))] text-white sm:px-4 lg:px-3">
            {/* HUD — 캔버스 바깥 */}
            <div data-testid="escape-hud" className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <div className="flex items-center gap-1">
                <span className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold">{level?.course || course}</span>
                <span data-testid="escape-hud-doors" className="flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-1 text-[11.5px] font-black text-amber-200">
                  <KeyRound className="h-3.5 w-3.5" /> {doorsDone}/{level?.doorTotal ?? 0}문
                </span>
                <span data-testid="escape-hud-time" className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 font-mono text-[11.5px] font-black tabular-nums">
                  <Timer className="h-3.5 w-3.5" /> {formatEscapeClock(elapsedMs)}
                </span>
                <span data-testid="escape-hud-score" className="rounded-lg bg-emerald-400/15 px-2 py-1 text-[11.5px] font-black text-emerald-200">
                  {score}점
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {room?.code ? (
                  <span className="font-mono text-[11px] font-bold tracking-widest text-amber-300/80">{room.code}</span>
                ) : (
                  <span className="hidden text-[10.5px] font-semibold text-white/35 min-[380px]:inline">혼자 도전 · 이 기기에만</span>
                )}
                <button
                  type="button"
                  onClick={() => setShowRank((v) => !v)}
                  data-testid="escape-rank-toggle"
                  className="rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-bold text-white/70 lg:hidden"
                >
                  <Trophy className="mr-0.5 inline h-3 w-3" />{room?.code ? '순위' : '기록'}
                </button>
                {/* 나가기 — 풀스크린 집중 모드에서도 항상 보이는 자리 */}
                <button
                  type="button"
                  onClick={leaveToSetup}
                  data-testid="escape-exit"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-bold text-white/70 hover:bg-rose-500/30 hover:text-white"
                >
                  <LogOut className="h-3 w-3" /> 나가기
                </button>
              </div>
            </div>

            <div
              ref={canvasWrapRef}
              className="relative flex min-h-0 flex-1 touch-none select-none items-center justify-center py-1.5"
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
              onPointerDown={onDragStart}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
              onPointerLeave={onDragEnd}
              data-testid="escape-canvas-wrap"
            >
              <EscapeMazeCanvas
                level={level}
                pos={pos}
                openedDoors={openIds}
                cooldownUntil={cooldowns}
                frozen={frozen}
                wrongFlash={wrongFlash}
                peers={peers}
                size={canvasSize}
              />
              {cd > 0 ? (
                <div data-testid="escape-countdown" className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-black/55 backdrop-blur-[1px]">
                  <p className="text-[74px] font-black leading-none text-white drop-shadow-[0_6px_24px_rgba(99,102,241,0.8)]">{cd}</p>
                  <p className="mt-2 text-[12.5px] font-bold text-white/70">곧 출발합니다…</p>
                </div>
              ) : null}
            </div>

            {/* 모바일 조작 */}
            <div className="flex shrink-0 items-center justify-between gap-3">
              <div className="grid grid-cols-3 gap-1.5" data-testid="escape-dpad">
                <span />
                <button
                  type="button"
                  data-testid="escape-dpad-up"
                  onPointerDown={(e) => { e.preventDefault(); startHold('n'); }}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-white active:bg-indigo-500/60"
                  aria-label="위로"
                >
                  <ArrowUp className="h-5 w-5" />
                </button>
                <span />
                <button
                  type="button"
                  data-testid="escape-dpad-left"
                  onPointerDown={(e) => { e.preventDefault(); startHold('w'); }}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-white active:bg-indigo-500/60"
                  aria-label="왼쪽"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  data-testid="escape-dpad-down"
                  onPointerDown={(e) => { e.preventDefault(); startHold('s'); }}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-white active:bg-indigo-500/60"
                  aria-label="아래로"
                >
                  <ArrowDown className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  data-testid="escape-dpad-right"
                  onPointerDown={(e) => { e.preventDefault(); startHold('e'); }}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-white active:bg-indigo-500/60"
                  aria-label="오른쪽"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>
              <div className="min-w-0 flex-1 text-right">
                <p className="text-[11px] leading-relaxed text-white/45">
                  PC는 <b className="text-white/70">방향키·WASD</b>, 폰은 <b className="text-white/70">십자 버튼·스와이프</b>.<br />
                  잠긴 문(🔒)에 닿으면 한국어 문제가 열립니다.
                </p>
              </div>
            </div>
            {notice ? (
              <p data-testid="escape-notice" className="mt-1.5 flex shrink-0 items-center gap-1 rounded-lg bg-amber-400/10 px-2 py-1.5 text-[11.5px] font-bold text-amber-200">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {notice}
              </p>
            ) : null}
          </div>

          {/* 오른쪽: 실시간 순위 / 내 기록 — 데스크톱은 오른쪽 기둥, 폰은 「순위」 버튼으로 무대 위에 펼친다 */}
          <div data-testid="escape-rank-panel" className={`esc-stage-scroll absolute inset-x-2 bottom-2 top-14 z-30 rounded-2xl border border-white/10 bg-[#0b1226]/95 p-3 text-white shadow-2xl lg:static lg:inset-auto lg:z-auto lg:w-[280px] lg:shrink-0 lg:bg-[#0b1226] lg:shadow-none ${showRank ? 'block' : 'hidden'} lg:block`}>
            <p className="flex items-center justify-between text-[12px] font-bold text-indigo-200">
              <span className="flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5" /> {room?.code ? '실시간 순위' : '내 기록'}</span>
              {room?.code ? <span className="text-[10.5px] font-semibold text-white/40">{players.length}명</span> : null}
            </p>
            {room?.code ? (
              <ul data-testid="escape-live-rank" className="mt-2 max-h-[300px] space-y-1 overflow-y-auto">
                {players.map((p, i) => (
                  <li key={p.pid} className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11.5px] ${p.pid === myPid ? 'bg-indigo-500/25 font-bold' : 'bg-white/5'}`}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className={`w-4 text-center font-black ${i === 0 ? 'text-amber-300' : 'text-white/40'}`}>{i + 1}</span>
                      <span className="truncate">{p.name}{p.pid === myPid ? ' (나)' : ''}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px] text-white/60">
                      {p.escaped_ms ? `🚪 ${formatEscapeClock(p.escaped_ms)}` : `${p.doors || 0}문`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-2 space-y-1.5 text-[11.5px] text-white/60">
                <p className="flex items-center justify-between rounded-lg bg-white/5 px-2 py-1.5">
                  <span className="flex items-center gap-1.5"><DoorOpen className="h-3.5 w-3.5" /> 연 문</span>
                  <b className="text-white">{doorsDone} / {level?.doorTotal ?? 0}</b>
                </p>
                <p className="flex items-center justify-between rounded-lg bg-white/5 px-2 py-1.5">
                  <span className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-300" /> 정답</span>
                  <b className="text-emerald-300">{correct}문제</b>
                </p>
                <p className="flex items-center justify-between rounded-lg bg-white/5 px-2 py-1.5">
                  <span className="flex items-center gap-1.5"><X className="h-3.5 w-3.5 text-rose-300" /> 오답</span>
                  <b className="text-rose-300">{wrong}문제</b>
                </p>
                {best?.[level?.course || course] ? (
                  <p className="flex items-center justify-between rounded-lg bg-amber-400/10 px-2 py-1.5 text-amber-200">
                    <span>최고 기록</span>
                    <b>{formatEscapeClock(best[level?.course || course])}</b>
                  </p>
                ) : null}
              </div>
            )}
            <p className="mt-2 text-[10px] leading-relaxed text-white/30">
              문제는 {ESCAPE_QUESTION_TOTAL}문항에서 매 판 새로 뽑습니다. 같은 문제가 반복되지 않아요.
            </p>
          </div>
        </div>

        {myRank > 0 && players.length > 1 ? (
          <p className="mt-2 text-center text-[11px] font-semibold text-white/50 lg:hidden">현재 {myRank}위 · {players.length}명 참가</p>
        ) : null}

        {quiz ? (
          <QuizModal
            quiz={quiz}
            onAnswer={answerQuiz}
            onTimeout={timeoutQuiz}
            onConfirmWrong={confirmStudyWrong}
            study={!room?.code}
          />
        ) : null}
      </div>
    );
  }

  if (screen === 'result') {
    const ms = finished?.ms || 0;
    const isBest = best?.[level?.course || course] === ms;
    // 결과 화면 '오답지' — 이번 판에서 맞힌 문제·틀린 문제를 내 답·정답·해설과 함께 바로 펴 본다.
    const log = answerLog || [];
    const correctLog = log.filter((it) => it.ok);
    const wrongLog = log.filter((it) => !it.ok);
    const effectiveTab = reviewTab === 'wrong' && wrongLog.length === 0 && correctLog.length > 0 ? 'correct' : reviewTab;
    const shownLog = effectiveTab === 'wrong' ? wrongLog : correctLog;
    const typeText = (type) => (type === MISSION_TYPING ? '⌨️ 타이핑' : type === MISSION_ORDER ? '🧩 문장 나열' : '객관식');
    return (
      <div className="mx-auto w-full max-w-xl">
        <div data-testid="escape-result" className="overflow-hidden rounded-3xl border border-white/10 bg-[#0b1226] text-white shadow-2xl">
          <EscapeCelebration isBest={isBest} />
          <div className="bg-gradient-to-r from-emerald-500/20 to-indigo-500/20 px-5 py-6 text-center">
            <p className="text-[12px] font-bold tracking-widest text-emerald-300">ESCAPED · 탈출 성공</p>
            <p className="mt-2 font-mono text-[44px] font-black leading-none">{formatEscapeClock(ms)}</p>
            <p className="mt-1 text-[12px] text-white/60">{formatEscapeKorean(ms)} 만에 탈출했어요</p>
            {isBest && <p className="mt-2 inline-block rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-bold text-amber-200">🏆 새 최고 기록!</p>}
          </div>
          <div className="grid grid-cols-3 gap-2 px-4 py-4 text-center">
            <div className="rounded-xl bg-white/5 py-2">
              <p className="text-[10px] font-bold text-white/40">연 문</p>
              <p className="text-[18px] font-black">{doorsDone}/{level?.doorTotal ?? 0}</p>
            </div>
            <div className="rounded-xl bg-white/5 py-2">
              <p className="text-[10px] font-bold text-white/40">정답</p>
              <p className="text-[18px] font-black text-emerald-300">{correct}</p>
            </div>
            <div className="rounded-xl bg-white/5 py-2">
              <p className="text-[10px] font-bold text-white/40">점수</p>
              <p className="text-[18px] font-black text-amber-300">{score}</p>
            </div>
          </div>
          {!room?.code ? (
            <div data-testid="escape-review-sheet" className="mx-4 mb-1 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-indigo-200">
                  <BookOpen className="h-4 w-4" /> 오답지
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    data-testid="escape-review-tab-wrong"
                    aria-pressed={effectiveTab === 'wrong'}
                    onClick={() => setReviewTab('wrong')}
                    className={'rounded-full px-2.5 py-1 text-[11px] font-black transition ' + (effectiveTab === 'wrong' ? 'bg-rose-500 text-white' : 'bg-white/10 text-white/60 hover:bg-white/20')}
                  >
                    틀린 문제 {wrongLog.length}
                  </button>
                  <button
                    type="button"
                    data-testid="escape-review-tab-correct"
                    aria-pressed={effectiveTab === 'correct'}
                    onClick={() => setReviewTab('correct')}
                    className={'rounded-full px-2.5 py-1 text-[11px] font-black transition ' + (effectiveTab === 'correct' ? 'bg-emerald-500 text-white' : 'bg-white/10 text-white/60 hover:bg-white/20')}
                  >
                    맞힌 문제 {correctLog.length}
                  </button>
                </div>
              </div>
              <p className="mt-1 text-[10.5px] text-white/45">이번 판에서 푼 문제를 다시 봅니다. 틀린 문제는 마이페이지 오답노트에 자동 저장돼요.</p>
              {shownLog.length === 0 ? (
                <p className="mt-3 rounded-xl bg-white/5 px-3 py-4 text-center text-[11.5px] font-semibold text-white/50">
                  이번 판에 기록된 문제가 없어요
                </p>
              ) : (
                <ul className="mt-2 space-y-2" data-testid="escape-review-list">
                  {shownLog.map((it, i) => (
                    <li
                      key={`${it.id}-${i}-${it.at}`}
                      data-testid="escape-review-item"
                      data-correct={it.ok ? 'true' : 'false'}
                      className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                    >
                      <p className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-white/50">
                        <span className={'rounded-md px-1.5 py-0.5 text-[10px] font-black text-white ' + (it.ok ? 'bg-emerald-500' : 'bg-rose-500')}>
                          {it.ok ? '✓' : '✗'}
                        </span>
                        <span>{typeText(it.type)}</span>
                      </p>
                      <p className="mt-1 break-keep text-[12.5px] font-bold leading-relaxed text-white">{it.prompt}</p>
                      {it.passage ? <p className="mt-0.5 break-keep text-[11px] leading-relaxed text-white/55">{it.passage}</p> : null}
                      <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
                        <p className="rounded-lg bg-rose-500/15 px-2 py-1 text-[11.5px] font-semibold text-rose-200">
                          <span className="font-black">내 답</span> {it.myAnswer || '—'}
                        </p>
                        <p className="rounded-lg bg-emerald-500/15 px-2 py-1 text-[11.5px] font-semibold text-emerald-100">
                          <span className="font-black">정답</span> {it.answer}
                        </p>
                      </div>
                      {it.why ? (
                        <p className="mt-1 break-keep text-[11.5px] leading-relaxed text-white/70">
                          <span className="font-black text-white/80">해설</span> {it.why}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to="/wrong-notebook"
                  data-testid="escape-review-to-notebook"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-2 text-[12px] font-bold text-white hover:bg-indigo-400"
                >
                  <BookOpen className="h-3.5 w-3.5" /> 오답노트에서 다시 공부하기 →
                </Link>
                <Link
                  to="/my-learning"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-[12px] font-bold text-white/80 hover:bg-white/10"
                >
                  마이페이지로
                </Link>
              </div>
            </div>
          ) : null}
          {room?.code ? (
            <div className="px-4">
              <p className="text-[11px] font-bold text-white/40">방 순위</p>
              <ul className="mt-1 space-y-1">
                {sortEscapePlayers(mergeSelf((room.players || []).filter((p) => !p.left))).map((p, i) => (
                  <li key={p.pid} className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11.5px] ${p.pid === myPid ? 'bg-indigo-500/25 font-bold' : 'bg-white/5'}`}>
                    <span>{i + 1}. {p.name}{p.pid === myPid ? ' (나)' : ''}</span>
                    <span className="font-mono text-white/60">{p.escaped_ms ? formatEscapeClock(p.escaped_ms) : `${p.doors || 0}문`}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex flex-col gap-2 px-4 pb-5 pt-4">
            <button
              type="button"
              onClick={() => {
                const seed = Math.floor(Math.random() * 1e9);
                deckRef.current = buildEscapeDeck(course, seed);
                beginPlay(buildEscapeLevel(course, seed), Date.now());
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-3 text-[14px] font-black text-white"
            >
              <RotateCcw className="h-4 w-4" /> 새 미로로 다시 도전
            </button>
            <button
              type="button"
              onClick={exitToSetup}
              className="rounded-xl bg-white/10 px-4 py-2.5 text-[12.5px] font-bold text-white/70 hover:bg-white/15"
            >
              코스 바꾸기 · 처음 화면으로
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- 설정 화면 ---------------- */
  const meta = escapeCourse(course);
  return (
    <div id="escape-setup" className="mx-auto w-full max-w-4xl scroll-mt-24" data-testid="escape-setup">
      <div className="rounded-3xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-800">
            <DoorOpen className="h-5 w-5 text-indigo-600" /> 오늘의 미로
          </h2>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700">문제 {ESCAPE_QUESTION_TOTAL}문항 · 랜덤 출제</span>
        </div>

        {/* 모드 — ① 말문클릭 안에서는 혼자 테스트(기본) ② 친구들과 팀 대결은 배틀링고로 */}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`escape-mode-${m.id}`}
                onClick={() => setMode(m.id)}
                aria-pressed={active}
                className={'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ' + (active ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-200' : 'border-slate-200 hover:border-indigo-300')}
              >
                <span className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ' + (active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500')}>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0">
                  <span className={'block text-[12.5px] font-extrabold ' + (active ? 'text-indigo-700' : 'text-slate-800')}>
                    {m.label}
                    <span className="ml-1.5 rounded-full bg-indigo-600 px-1.5 py-0.5 align-middle text-[9px] font-black text-white">기본</span>
                  </span>
                  <span className="block text-[10.5px] text-slate-500">{m.desc}</span>
                </span>
              </button>
            );
          })}

          <a
            data-testid="escape-battlelingo"
            href={BATTLELINGO_ESCAPE_URL}
            target="_blank"
            rel="noreferrer"
            className="group flex items-center gap-2.5 rounded-xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 via-white to-amber-50 px-3 py-2.5 text-left shadow-sm transition hover:border-amber-500 hover:shadow-md"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-white">
              <Trophy className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0 break-keep break-words">
              <span className="block break-keep break-words text-[12.5px] font-extrabold text-slate-800">🏆 친구들과 대결 · 2:2 / 3:3 팀전은 배틀링고에서!</span>
              <span className="block break-keep break-words text-[10.5px] text-slate-500">방 만들기·초대 코드·중계 화면·순위표가 있는 배틀링고 방탈출 대회로 이동합니다.</span>
              <span className="mt-0.5 inline-flex break-keep break-words items-center gap-1 text-[11px] font-black text-amber-700 group-hover:underline">
                <Users className="h-3 w-3" /> 배틀링고에서 대결하기 →
              </span>
            </span>
          </a>
        </div>

        {/* 코스 */}
        <p className="mt-4 text-[12px] font-extrabold text-slate-700">코스 선택</p>
        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ESCAPE_COURSES.map((c) => {
            const active = c.id === course;
            return (
              <button
                key={c.id}
                type="button"
                data-testid={`escape-course-${c.id}`}
                onClick={() => setCourse(c.id)}
                aria-pressed={active}
                className={'rounded-xl border px-3 py-2 text-left transition ' + (active ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-200' : 'border-slate-200 hover:border-indigo-300')}
              >
                <span className={'flex items-center gap-1 text-[12.5px] font-extrabold ' + (active ? 'text-indigo-700' : 'text-slate-800')}>
                  {c.fog ? <Lock className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {c.label}
                </span>
                <span className={'mt-0.5 block break-keep break-words text-[10px] font-semibold text-slate-500'}>{c.tagline}</span>
                <span className={'mt-0.5 block break-keep break-words text-[10px] leading-snug text-slate-400'}>{c.desc}</span>
              </button>
            );
          })}
        </div>

        {/* 이름 */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11.5px] font-bold text-slate-600">이름 (순위표에 표시)</span>
            <input
              value={nickname}
              onChange={(e) => setNickname(cleanName(e.target.value))}
              maxLength={12}
              autoComplete="off"
              name="escape-nickname"
              spellCheck={false}
              data-testid="escape-nickname"
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-[13px] outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              placeholder="예: 마리"
            />
          </label>
          <div className="flex items-end">
            <p className="text-[11px] leading-relaxed text-slate-500">로그인 없이 바로 시작해요. 기록은 이 기기에만 저장됩니다. 친구들과의 팀 대결은 위의 배틀링고에서 열어요.</p>
          </div>
        </div>

        <button
          type="button"
          data-testid="escape-solo-start"
          onClick={startSolo}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3.5 text-[15px] font-black text-white shadow-lg shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-violet-500"
        >
          <Play className="h-5 w-5" /> 혼자 테스트 시작
        </button>

        {/* 예전 초대 링크·방 코드 — 기존 1:1·다인원 방을 계속 쓸 수 있게 작게 접어 둔다.
            초대 링크(#/escape?room=CODE)로 들어오면 위 흐름과 상관없이 자동 입장한다. */}
        <details className="group mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11.5px] font-extrabold text-slate-700">
            <Wifi className="h-3.5 w-3.5 text-indigo-600" /> 방 코드로 입장 · 방 만들기
            <span className="ml-auto text-[11px] text-slate-400 group-open:hidden">펼치기</span>
            <span className="ml-auto hidden text-[11px] text-slate-400 group-open:inline">접기</span>
          </summary>
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
            예전에 받은 초대 링크나 6자리 방 코드가 있으면 여기서 들어갈 수 있어요. (1:1·다인원 방 시험용)
          </p>
          <div className="mt-2 flex items-center gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(normalizeEscapeCode(e.target.value))}
              placeholder="방 코드 6자리"
              maxLength={6}
              className="h-11 flex-1 rounded-xl border border-slate-200 px-3 font-mono text-[15px] font-bold tracking-[0.2em] outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="button"
              data-testid="escape-join-room"
              disabled={busy || joinCode.length !== 6}
              onClick={enterRoom}
              className="h-11 rounded-xl bg-slate-800 px-4 text-[13px] font-extrabold text-white disabled:opacity-40"
            >
              입장
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="block text-[10.5px] font-bold text-slate-600">최대 인원</span>
              <select
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="mt-1 h-10 rounded-xl border border-slate-200 bg-white px-3 text-[13px] outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              >
                {[2, 5, 10, 20, 30].map((n) => <option key={n} value={n}>{n}명</option>)}
              </select>
            </label>
            <button
              type="button"
              data-testid="escape-create-room"
              disabled={busy}
              onClick={() => { setMode('class'); makeRoom('class'); }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-[12.5px] font-extrabold text-slate-800 hover:border-indigo-400 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4 text-indigo-600" />} 방 만들기 (방 코드 발급)
            </button>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-slate-500">
            같은 기기에서 두 사람(1:1)로 시험하려면{' '}
            <a
              data-testid="escape-new-player-link"
              className="font-bold text-indigo-600 underline"
              href={`${window.location.origin}${window.location.pathname}#/escape?newPlayer=1${joinCode.length === 6 ? `&room=${joinCode}` : ''}`}
              target="_blank"
              rel="noreferrer"
            >
              두 번째 참가자로 열기
            </a>
            {' '}— 이 탭만 새 참가자가 됩니다.
          </p>
        </details>

        {notice ? <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] font-semibold text-amber-800">{notice}</p> : null}

        <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="text-[11px] font-bold text-slate-600">{meta.label} 코스 규칙</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            미로 {meta.cols}×{meta.rows} · 잠긴 문 {meta.doors}개 ·
            정답 +100점 / 오답 −25점 · {meta.levels.join('·')} 문제 출제
            <br />혼자 공부: 오답은 정답·해설을 보고 <b>[확인]</b>을 누를 때까지 유지 · 끝나면 오답지 + 마이페이지 오답노트
            <br />대결방(대회): 오답은 정답 비공개, 1.5초 잠금 뒤 <b>새 문제</b>로 출제
          </p>
          {/* 제한시간은 문제 종류마다 다르다 — 안내 숫자와 실제 타이머가 어긋나지 않게 실제 값을 그대로 적는다 */}
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            문제 제한시간 — 4지선다 <b>{missionSeconds(MISSION_CHOICE, meta.quizSeconds)}초</b> ·
            ⌨️ 타이핑 <b>{missionSeconds(MISSION_TYPING, meta.quizSeconds)}초</b> ·
            🧩 문장 나열 <b>{missionSeconds(MISSION_ORDER, meta.quizSeconds)}초</b>
            (👑 보스 미션도 문제 종류마다 같은 시간)
          </p>
          <p className="mt-1 text-[11px] font-semibold leading-relaxed text-indigo-600">
            ⌨️ 타이핑 · 🧩 문장 나열 · 4지선다가 골고루 섞이고, 마지막 문은 👑 보스 미션(연속 3~5문제)이에요.
          </p>
        </div>
      </div>
    </div>
  );
}

/** 잠긴 문 문제 모달 — 객관식 · 한국어 타이핑(⌨️) · 문장 나열(🧩) · 보스 미션(👑) */
function QuizModal({ quiz, onAnswer, onTimeout, onConfirmWrong, study = true }) {
  const [now, setNow] = useState(Date.now());
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
    setNow(Date.now()); // 새 문제(보스 다음 문제 포함)는 가득 찬 시간에서 다시 센다
  }, [quiz.deadline]);

  useEffect(() => {
    if (quiz.result) return undefined;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [quiz.result, quiz.deadline]);

  useEffect(() => {
    if (quiz.result || firedRef.current) return;
    if (now >= quiz.deadline) {
      firedRef.current = true;
      onTimeout();
    }
  }, [now, quiz.deadline, quiz.result, onTimeout]);

  const q = quiz.q;
  const type = q.type || 'choice';
  const isBoss = !!quiz.boss;
  const need = quiz.need || 1;
  const streak = quiz.streak || 0;
  // 진행 라벨은 '지금 몇 번째 문제인지'(step+1)를 보여 준다 — 완료 개수(streak)를 쓰면 1 작게 보인다.
  const questionNo = Math.max(1, Math.min(need, (quiz.step || 0) + 1));
  const progressLabel = bossProgress(questionNo, need);
  const prompt = q.q || q.prompt || '';
  const why = q.why || q.explanation || '';
  // 대결방(대회)에서 오답이면 정답·해설을 보여 주지 않는다 — "틀렸어요!"만 안내하고 새 문제로 바꾼다.
  const hideAnswer = !study && quiz.result === 'wrong';

  /* 타이핑 입력값 · 나열 칩 — 다음 문제로 넘어가면 비운다 */
  const [typed, setTyped] = useState('');
  // 이동키를 누른 채 문이 열리면 남은 키가 입력창에 먼저 들어간다 → 키가 조용해진 뒤에 포커스한다.
  const typingInputRef = useTypingFocusGate(type === MISSION_TYPING && !quiz.result, `${quiz.doorId}:${quiz.step || 0}`, () => setTyped(''));
  const [placed, setPlaced] = useState([]);
  useEffect(() => {
    setTyped('');
    setPlaced([]);
  }, [q.id, quiz.step]);

  const chips = (q.tokens || []).map((word, i) => ({ id: i, word }));
  const placedWords = placed.map((id) => chips[id]?.word).filter((w) => w !== undefined);
  const remaining = chips.filter((c) => !placed.includes(c.id));
  const canSubmitTyping = !quiz.result && typed.trim().length > 0;
  const canSubmitOrder = !quiz.result && chips.length > 0 && placed.length === chips.length;

  const left = Math.max(0, Math.ceil((quiz.deadline - now) / 1000));
  const pct = Math.max(0, Math.min(100, ((quiz.deadline - now) / (quiz.seconds * 1000)) * 100));

  return (
    <div className="esc-quiz-wrap" data-testid="escape-quiz">
      <div className="esc-quiz-card rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-white">
          <p className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-extrabold"><Lock className="h-4 w-4 shrink-0" /> <span className="truncate">잠긴 문 · 한국어 문제</span></p>
          <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            {isBoss ? (
              <span data-testid="escape-quiz-boss-badge" className="rounded-full bg-amber-300/25 px-2 py-0.5 text-[10.5px] font-black text-amber-100">
                👑 보스 미션 {progressLabel}
              </span>
            ) : null}
            {type === MISSION_TYPING ? (
              <span data-testid="escape-quiz-type" data-type={type} className="rounded-full bg-white/20 px-2 py-0.5 text-[10.5px] font-bold">⌨️ 타이핑</span>
            ) : type === MISSION_ORDER ? (
              <span data-testid="escape-quiz-type" data-type={type} className="rounded-full bg-white/20 px-2 py-0.5 text-[10.5px] font-bold">🧩 문장 나열</span>
            ) : null}
            <span data-testid="escape-quiz-time" data-left={left} data-total={quiz.seconds} className="flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5 font-mono text-[11.5px] font-bold">
              <Timer className="h-3.5 w-3.5" /> {left}초
            </span>
          </div>
        </div>
        <div className="h-1 bg-indigo-100">
          <div className={'h-1 transition-all ' + (pct < 30 ? 'bg-rose-500' : 'bg-indigo-500')} style={{ width: `${pct}%` }} />
        </div>

        <div className="esc-quiz-body px-4 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {isBoss ? (
              <span data-testid="escape-quiz-boss-progress" data-streak={streak} data-need={need} className="flex items-center gap-1">
                {Array.from({ length: need }).map((_, i) => (
                  <span key={i} className={'h-2 w-2 rounded-full ' + (i < streak ? 'bg-amber-500' : 'bg-slate-300')} />
                ))}
                <span className="ml-1 text-[11px] font-black text-amber-700">{progressLabel}</span>
              </span>
            ) : null}
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">{q.cat === 'typing' ? '타이핑' : q.cat === 'order' ? '문장 나열' : q.cat}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">{q.level}</span>
          </div>
          {isBoss && !quiz.result ? (
            <p className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1 text-[10.5px] font-bold text-amber-800" data-testid="escape-quiz-boss-intro">
              {need}개를 연속으로 맞히면 문이 열립니다. 하나라도 틀리면 진행도가 0으로 돌아가요!
            </p>
          ) : null}
          <p className="mt-2 break-keep text-[15px] font-extrabold leading-relaxed text-slate-900" data-testid="escape-quiz-prompt">{prompt}</p>
          {q.hint ? <p className="mt-1 text-[11px] font-semibold text-slate-500" data-testid="escape-quiz-hint">힌트 · {q.hint}</p> : null}

          {/* ⌨️ 한국어 타이핑 */}
          {type === MISSION_TYPING ? (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (canSubmitTyping) onAnswer(typed);
              }}
            >
              <input
                ref={typingInputRef}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={!!quiz.result}
                autoComplete="off"
                spellCheck={false}
                lang="ko"
                aria-label="한국어 타이핑"
                data-testid="escape-quiz-typing-input"
                placeholder="한국어로 입력하세요"
                className={
                  'esc-quiz-input min-w-0 flex-1 rounded-xl border px-3 py-2.5 text-[16px] font-semibold outline-none transition '
                  + (quiz.result
                    ? (quiz.result === 'correct' ? 'border-emerald-400 bg-emerald-50 text-emerald-800' : 'border-rose-300 bg-rose-50 text-rose-700')
                    : 'border-slate-200 bg-white text-slate-800 focus:border-indigo-400')
                }
              />
              <button
                type="submit"
                disabled={!canSubmitTyping}
                data-testid="escape-quiz-submit"
                className="shrink-0 rounded-xl bg-slate-900 px-3.5 py-2.5 text-[12.5px] font-extrabold text-white disabled:opacity-40"
              >
                확인
              </button>
            </form>
          ) : null}

          {/* 🧩 문장 순서 나열 */}
          {type === MISSION_ORDER ? (
            <div className="mt-3">
              <div
                data-testid="escape-quiz-order-answer"
                className={
                  'flex min-h-[52px] flex-wrap items-center gap-1.5 rounded-xl border-2 border-dashed px-2 py-2 '
                  + (quiz.result
                    ? (quiz.result === 'correct' ? 'border-emerald-400 bg-emerald-50/60' : 'border-rose-300 bg-rose-50/60')
                    : 'border-slate-200 bg-slate-50')
                }
              >
                {placedWords.length === 0 ? (
                  <span className="px-1 text-[11.5px] text-slate-400">단어 칩을 눌러 문장을 만드세요. 놓은 칩을 다시 누르면 돌아옵니다.</span>
                ) : placedWords.map((word, i) => (
                  <button
                    key={`placed-${placed[i]}`}
                    type="button"
                    disabled={!!quiz.result}
                    onClick={() => setPlaced((cur) => cur.filter((id) => id !== placed[i]))}
                    data-testid="escape-quiz-order-placed"
                    className="rounded-lg bg-indigo-600 px-2 py-1 text-[12.5px] font-bold text-white"
                  >
                    {word}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5" data-testid="escape-quiz-order-pool">
                {remaining.map((chip) => (
                  <button
                    key={`chip-${chip.id}`}
                    type="button"
                    disabled={!!quiz.result}
                    onClick={() => setPlaced((cur) => [...cur, chip.id])}
                    data-testid="escape-quiz-order-chip"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] font-bold text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50/60"
                  >
                    {chip.word}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!canSubmitOrder}
                onClick={() => onAnswer(placedWords)}
                data-testid="escape-quiz-submit"
                className="mt-2 w-full rounded-xl bg-slate-900 px-3 py-2.5 text-[12.5px] font-extrabold text-white disabled:opacity-40"
              >
                확인
              </button>
            </div>
          ) : null}

          {/* 4지선다 */}
          {type !== MISSION_TYPING && type !== MISSION_ORDER ? (
            <div className="mt-3 grid gap-2">
              {(q.options || []).map((opt) => {
                const chosen = quiz.choice === opt;
                const isAnswer = q.answer === opt;
                const answered = !!quiz.result;
                // 대결방 오답은 정답 위치를 표시하지 않는다 — 고른 보기만 빨간 X
                const showAnswer = answered && !hideAnswer;
                return (
                  <button
                    key={opt}
                    type="button"
                    data-testid="escape-quiz-option"
                    data-is-answer={showAnswer && isAnswer ? 'true' : 'false'}
                    disabled={answered}
                    onClick={() => onAnswer(opt)}
                    className={
                      'flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-[13.5px] font-semibold transition '
                      + (showAnswer && isAnswer
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                        : answered && chosen
                          ? 'border-rose-400 bg-rose-50 text-rose-700'
                          : answered
                            ? 'border-slate-200 bg-white text-slate-400 opacity-60'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:bg-indigo-50/60')
                    }
                  >
                    <span className="break-keep">{opt}</span>
                    {showAnswer && isAnswer && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                    {answered && chosen && !isAnswer && <X className="h-4 w-4 shrink-0 text-rose-500" />}
                  </button>
                );
              })}
            </div>
          ) : null}

          {quiz.result && (
            <div className={'mt-3 rounded-xl px-3 py-2 ' + (quiz.result === 'correct' ? 'bg-emerald-50' : 'bg-rose-50')} data-testid="escape-quiz-result">
              {hideAnswer ? (
                <p className="text-[12.5px] font-extrabold text-rose-700" data-testid="escape-quiz-duel-wrong">틀렸어요!</p>
              ) : (
                <>
                  <p className={'text-[12.5px] font-extrabold ' + (quiz.result === 'correct' ? 'text-emerald-700' : 'text-rose-700')}>
                    {quiz.result === 'correct'
                      ? (isBoss
                        ? (streak >= need ? '보스 미션 성공! 문이 열립니다.' : `정답! 다음 문제로 → ${bossProgress(questionNo, need)}`)
                        : '정답! 문이 열립니다.')
                      : (isBoss ? '보스 미션 실패 — 진행도가 0으로 돌아갑니다.' : '아쉬워요! 정답과 해설을 확인하고 [확인]을 눌러 주세요.')}
                  </p>
                  {quiz.result === 'wrong' ? (
                    <p className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-800" data-testid="escape-quiz-answer">정답: {q.answer}</p>
                  ) : null}
                  <p className="mt-0.5 break-keep text-[11.5px] leading-relaxed text-slate-600">{why}</p>
                </>
              )}
              {quiz.result === 'wrong' && study ? (
                <button
                  type="button"
                  data-testid="escape-quiz-confirm"
                  onClick={() => { if (onConfirmWrong) onConfirmWrong(); }}
                  className="mt-2 w-full rounded-xl bg-slate-900 px-3 py-2.5 text-[12.5px] font-extrabold text-white transition hover:bg-slate-800"
                >
                  확인 (계속하기)
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
