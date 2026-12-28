import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Bot, ChevronRight, CreditCard, Info, Languages, Loader2, Lock, MessageSquare,
  Mic, MicOff, MessageCircle, Phone, PhoneOff, Play, RotateCcw, Send, Sparkles, Square, Volume2, VolumeX, Wand2, X,
  Timer, History, ShieldCheck,
} from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import KoreanTutorAvatar from '@/components/ai-tutor/KoreanTutorAvatar';
import VideoCallStage from '@/components/ai-tutor/VideoCallStage';
import ScheduledCallCard from '@/components/ai-tutor/ScheduledCallCard';
import UsageGuideButton from '@/components/help/UsageGuide';
import CallReplayModal from '@/components/ai-tutor/CallReplayModal';
import { Button } from '@/components/ui/button';
import {
  TUTOR_ENGINE_STATUS, TUTOR_SCENARIOS, analyzeKorean, buildOpening, buildTutorTurn,
  getScenario, loadTutorHistory, recordTutorTurn, resetTutorHistory,
} from '@/lib/koreanTutorEngine';
import { askGeminiTutor, consumeTrial, getGeminiStatus, loadTrialState, reasonMessage, resetTrialState } from '@/lib/geminiTutor';
import { askFastTutor } from '@/lib/fastTutor';
import { guardTutorReply, sanitizeChips } from '@/lib/tutorReplyGuard';
import { useI18n } from '@/i18n/I18nContext';
import { useAuth } from '@/lib/AuthContext';
import { isAdminEmail } from '@/lib/firebase';
import {
  createUtteranceListener, primeSpeech, recognitionSupported, speakTutor, speechOutputSupported, stopTutorSpeech, TUTOR_VOICE_KO, TUTOR_VOICE_KO_FEMALE,
} from '@/lib/koreanSpeech';
import { easyReasonOf, cleanEasyWhy } from '@/lib/easyCorrection';
import {
  SCENARIO_IDS, buildPhoneGreeting, loadSchedule, saveSchedule,
} from '@/lib/scheduledCall';
import { isLikelyEcho, rememberAiSpeech } from '@/lib/echoGuard';
import { getDeviceId, logCallEvent } from '@/lib/callTelemetry';
import {
  DEFAULT_CALL_MINUTES, assignmentToSchedule, bumpAiUsage, bumpCallStat,
  isAdminIdentity, myIdentity, myStatKey, registerDevice, saveCallReplay, subscribeMyAssignment,
} from '@/lib/callAssignment';
import { cn } from '@/lib/utils';

/**
 * AiTutorPage — 외국인 한국어 학습자를 위한 실시간 AI 아바타 대화 (/ai-tutor)
 *
 *  · 왼쪽(모바일 위): 사람 선생님 아바타 '민준' + 통화 컨트롤
 *  · 오른쪽(모바일 아래): 대화 기록 · 교정 카드 · 추천 문장 · 텍스트 입력
 *  · 음성은 성우 음성(younggo-voice-api · Edge-TTS, 한국어 남자 성우 '인준' ko-KR-InJoonNeural)으로 읽는다.
 *    네트워크 오류·타임아웃이면 브라우저 내장 음성(ko-KR)으로 자동 폴백한다(음성 요금 0원).
 *  · 대화는 실시간 Gemini(gemini-3.5-flash-lite)가 먼저 받아치고, 무료 체험 5회를 다 쓰거나
 *    호출이 실패하면 브라우저 내장 한국어 엔진으로 끊김 없이 이어진다.
 *  · 통화 모드에서는 선생님이 말을 마치면 자동으로 듣기 시작한다(핸즈프리).
 *
 *  📞 예약 전화(2026-12-13 탑재)
 *   · 예약(매일/주3회/요일 직접/1회) + 10초 테스트 전화 + 전체 화면 수신 + 성우 인사 + 자동 마이크
 *   · 에코(자문자답) 차단: 발화 중 인식 차단 + 발화 직후 550ms 잔향 가드 + 다시 듣기 550ms + 문장 유사도 필터(echoGuard)
 *   · 통화 연속성: 무음·일시 오류로 끊기지 않음(마이크 권한 거부만 예외)
 *   · 예약/배정 통화는 5회 체험 컷오프 없이 Gemini 티키타카, 관리자가 정한 5분 타이머로만 종료
 *   · 통화 대본 리플레이 + 관리자 화면 실시간 현황·사용량(가맹점 원장 화면과 같은 데이터)
 */

const TEMP_LABEL = { intro: '자기소개', cafe: '주문', direction: '이동', topik: '시험', daily: '일상', free: '자유' };

const CALL_TIP_KEY = 'malmun_tutor_call_tip_v1';
const SOUND_KEY = 'malmun_tutor_sound_v1';

let msgSeq = 0;
const nextId = () => {
  msgSeq += 1;
  return `m${Date.now().toString(36)}${msgSeq}`;
};

function tutorMessage(opening) {
  return { id: nextId(), role: 'tutor', ko: opening.ko, en: opening.en, chips: opening.chips || [] };
}

function readBool(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : raw === '1';
  } catch (e) {
    return fallback;
  }
}

function writeBool(key, value) {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch (e) {
    /* 저장 실패해도 화면은 동작 */
  }
}

function mmss(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function AiTutorPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = isAdminEmail(user?.email);
  const [scenarioId, setScenarioId] = useState('intro');
  const [messages, setMessages] = useState(() => [tutorMessage(buildOpening('intro'))]);
  const [input, setInput] = useState('');
  const [speaking, setSpeaking] = useState(false);
  // 지금 쓰는 음성 엔진 — api = 성우 음성(Edge-TTS), browser = 내장 음성 자동 폴백
  const [voiceEngine, setVoiceEngine] = useState('api');
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [interim, setInterim] = useState('');
  const [notice, setNotice] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [history, setHistory] = useState(() => loadTutorHistory());
  const [correctionOpen, setCorrectionOpen] = useState(true);
  const [aiStatus, setAiStatus] = useState({ connected: false, model: null });
  // 체험 횟수는 첫 렌더부터 localStorage 값으로 잡아, 이미 다 쓴 사용자가 잠깐이라도 입력할 수 없게 한다
  const [trial, setTrial] = useState(() => loadTrialState());
  const [paywallOpen, setPaywallOpen] = useState(false);

  /* ── 통화(예약 전화) ── */
  const [callActive, setCallActive] = useState(false);
  const [callState, setCallState] = useState('idle'); // idle | speaking | listening | thinking | paused
  const [callHeard, setCallHeard] = useState('');
  const [callTip, setCallTip] = useState(() => readBool(CALL_TIP_KEY, false));
  const [lastEngine, setLastEngine] = useState('');
  const [assignment, setAssignment] = useState(null);
  const [assignLoading, setAssignLoading] = useState(true);
  const [remainingSec, setRemainingSec] = useState(null);
  const [callLimitMin, setCallLimitMin] = useState(DEFAULT_CALL_MINUTES);
  const [timeUpNotice, setTimeUpNotice] = useState('');
  /* 화상통화 스테이지 — 통화 중에는 아바타를 크게 보여 준다 */
  const [callStageOpen, setCallStageOpen] = useState(false);
  const [callElapsed, setCallElapsed] = useState(0);
  const [speakLine, setSpeakLine] = useState({ ko: '', en: '' });
  const [lastReplay, setLastReplay] = useState(null);
  const [replayOpen, setReplayOpen] = useState(false);
  const [callAudioUrl, setCallAudioUrl] = useState('');
  const [callRecOn, setCallRecOn] = useState(false);

  const messagesRef = useRef(messages);
  const limitNoticeRef = useRef(false);
  const prevRemainingRef = useRef(null);
  const energyRef = useRef(0);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const recRef = useRef(null);
  const speakRef = useRef(null);
  /** 응답 지연 계측 — 말 끝 → Gemini → 첫 소리까지(ms). 화면·콘솔에 남기지 않고 window 에만 둔다 */
  const latencyRef = useRef({});
  const startListeningRef = useRef(() => {});
  const modeRef = useRef('text');
  const busyRef = useRef(false);
  const restartTimer = useRef(0);
  const mountedRef = useRef(true);

  /* 자문자답(에코 루프) 차단용 — AI 발화 중에는 어떤 인식 결과도 처리하지 않는다 */
  const isAiSpeakingRef = useRef(false);
  /** 발화가 '끝난 순간'부터 잠시(ms) — 폰 스피커의 잔향이 마이크로 들어오는 구간을 한 번 더 막는다 */
  const aiSpeechEndAtRef = useRef(0);
  /** [누르고 말하기] 를 누르고 있는 중인지 — 이 동안은 침묵 타이머가 돌지 않는다 */
  const holdToTalkRef = useRef(false);
  const aiSpeechRef = useRef([]);
  const resumeListeningSoonRef = useRef(null);
  const callRef = useRef({
    active: false, rec: null, timer: null, pauseTimer: null, token: 0, silentTurns: 0, echoDrop: false,
    source: null, startedAt: 0, scenario: 'intro', limitMin: DEFAULT_CALL_MINUTES, countdown: null,
    timeUpDone: false, recorder: null, studentKey: '',
  });
  const transcriptRef = useRef([]);
  const assignmentRef = useRef(null);
  const callRecRef = useRef(false);
  const timeUpRef = useRef(null);
  const callStateRef = useRef('idle');
  const callTipRef = useRef(callTip);
  const sendRef = useRef(null);
  const sendNowRef = useRef(null);
  const startHoldToTalkRef = useRef(null);
  const beginListeningRef = useRef(null);
  const endCallRef = useRef(null);
  const startCallRef = useRef(null);
  const scenarioRef = useRef(scenarioId);
  const autostartRef = useRef({ key: '', timer: null });
  const soundRef = useRef(autoSpeak);

  const identity = useMemo(() => myIdentity(), []);
  const adminMode = useMemo(() => isAdminIdentity(identity), [identity]);
  const paidAccess = !!assignment?.enabled || adminMode;
  const callMinutes = assignment?.minutes || DEFAULT_CALL_MINUTES;

  const scenario = useMemo(() => getScenario(scenarioId), [scenarioId]);
  const turnCount = useMemo(() => messages.filter((m) => m.role === 'learner').length, [messages]);
  // 무료 AI 체험을 다 쓰면 입력·통화를 잠그고 유료 플랜 안내를 띄운다 (관리자·배정 회원은 제한 없음)
  const locked = !paidAccess && Number(trial.remaining) <= 0;
  const ttsReady = speechOutputSupported();
  const sttReady = recognitionSupported();

  useEffect(() => { modeRef.current = callActive ? 'call' : 'text'; }, [callActive]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { soundRef.current = autoSpeak; writeBool(SOUND_KEY, autoSpeak); }, [autoSpeak]);
  useEffect(() => { callTipRef.current = callTip; writeBool(CALL_TIP_KEY, callTip); }, [callTip]);
  useEffect(() => { scenarioRef.current = scenarioId; }, [scenarioId]);
  useEffect(() => { assignmentRef.current = assignment; }, [assignment]);
  useEffect(() => { callRecRef.current = callRecOn; }, [callRecOn]);

  // 체험이 방금 0이 되었을 때만 유료 전환 안내를 자동으로 띄운다(이미 0인 재방문은 카드만 보여 준다)
  useEffect(() => {
    const prev = prevRemainingRef.current;
    prevRemainingRef.current = trial.remaining;
    if (prev !== null && prev > 0 && Number(trial.remaining) <= 0 && !paidAccess) setPaywallOpen(true);
  }, [trial.remaining, paidAccess]);

  // Firestore 설정에서 실시간 AI 연결 상태와 남은 무료 체험 횟수를 읽는다
  useEffect(() => {
    let alive = true;
    getGeminiStatus()
      .then((status) => {
        if (!alive) return;
        setAiStatus({ connected: status.connected, model: status.model });
        setTrial(status.trial);
      })
      .catch(() => { /* 설정을 못 읽으면 내장 엔진으로 동작 */ });
    return () => { alive = false; };
  }, []);

  /* 내 AI 전화 배정 — 관리자·원장이 배정하면 바로 화면에 반영된다 (+ 이 기기를 배정 목록에 등록) */
  useEffect(() => {
    let alive = true;
    registerDevice().catch(() => {});
    const unsub = subscribeMyAssignment((found) => {
      if (!alive) return;
      setAssignment(found);
      setAssignLoading(false);
    });
    const guard = window.setTimeout(() => { if (alive) setAssignLoading(false); }, 6000);
    return () => {
      alive = false;
      window.clearTimeout(guard);
      try { unsub(); } catch (e) { /* noop */ }
    };
  }, []);

  /* 배정받은 시간이 있으면 이 기기 예약에도 그대로 반영한다(예약 워처가 그 시간에 울리게) */
  useEffect(() => {
    if (!assignment?.enabled) return;
    const current = loadSchedule();
    const next = assignmentToSchedule(assignment, current);
    if (!next) return;
    const same = current.enabled === next.enabled
      && current.hour === next.hour
      && current.minute === next.minute
      && current.scenario === next.scenario
      && current.repeat === 'custom'
      && String(current.days) === String(next.days);
    if (!same) saveSchedule(next);
  }, [assignment]);

  useEffect(() => () => {
    mountedRef.current = false;
    stopTutorSpeech();
    try { recRef.current?.stop(); } catch (e) { /* noop */ }
    window.clearTimeout(restartTimer.current);
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, interim, thinking]);

  const setCallPhase = useCallback((phase) => {
    callStateRef.current = phase;
    setCallState(phase);
  }, []);

  const setAiSpeaking = useCallback((value) => {
    isAiSpeakingRef.current = !!value;
    setSpeaking(!!value);
  }, []);

  const markLatency = useCallback((patch) => {
    const next = { ...latencyRef.current, ...patch };
    latencyRef.current = next;
    if (typeof window !== 'undefined') window.__malmunTutorLatency = next;
  }, []);

  /* AI(민준)가 말하는 동안에는 마이크 인식을 멈춘다 — 아바타 목소리를 자기 말로 인식하지 않게 */
  const pauseMicForSpeech = useCallback(() => {
    const call = callRef.current;
    if (call.pauseTimer) { clearTimeout(call.pauseTimer); call.pauseTimer = null; }
    if (call.timer) { clearTimeout(call.timer); call.timer = null; }
    if (call.rec) {
      try { call.rec.abort(); } catch (e) { /* noop */ }
      call.rec = null;
    }
    if (recRef.current) {
      try { recRef.current.abort(); } catch (e) { /* noop */ }
      recRef.current = null;
      setListening(false);
    }
  }, []);

  const stopListening = useCallback(() => {
    window.clearTimeout(restartTimer.current);
    holdToTalkRef.current = false;
    try { recRef.current?.stop(); } catch (e) { /* noop */ }
    recRef.current = null;
    // 통화 중이면 통화용 인식기도 같이 멈춘다(보내지 않는다)
    const call = callRef.current;
    if (call.timer) { clearTimeout(call.timer); call.timer = null; }
    if (call.rec) {
      try { call.rec.stop(); } catch (e) { /* noop */ }
      call.rec = null;
    }
    setListening(false);
    setInterim('');
  }, []);

  /** 민준 선생님 발화 — 한국어(남자 성우 '인준' 우선)로 읽고, 끝나면 onDone */
  const speak = useCallback((text, onDone, meta = null) => {
    if (!text) {
      onDone?.();
      return;
    }
    speakRef.current?.cancel?.();
    pauseMicForSpeech();
    aiSpeechRef.current = rememberAiSpeech(aiSpeechRef.current, text);
    setAiSpeaking(true);
    setSpeakLine({ ko: '', en: '' });
    let firstChunk = true;
    speakRef.current = speakTutor({
      text,
      lang: 'ko-KR',
      voice: TUTOR_VOICE_KO,
      rate: 0.94,
      onEnergy: (energy) => { energyRef.current = energy; },
      onEngine: (engine) => {
        if (mountedRef.current) setVoiceEngine(engine);
        if (meta?.heardAt) markLatency({ ttsEngine: engine });
      },
      /* 문장(chunk) 단위로 자막을 바꿔 준다 — 화상통화 자막이 실제 소리와 같이 흐른다 */
      onChunk: (chunk) => {
        if (mountedRef.current) setSpeakLine({ ko: String(chunk || ''), en: '' });
        // 첫 소리가 나기 시작한 순간 — 말 끝 → Gemini → 성우 MP3 첫 재생까지의 지연
        if (firstChunk && meta?.heardAt) {
          firstChunk = false;
          markLatency({ firstAudioMs: Date.now() - meta.heardAt });
        }
      },
      onEnd: () => {
        if (!mountedRef.current) return;
        setAiSpeaking(false);
        aiSpeechEndAtRef.current = Date.now() + 550; // 잔향이 사라질 때까지 결과를 버린다 (2026-12-23 280→550ms)
        energyRef.current = 0;
        onDone?.();
      },
    });
  }, [markLatency, pauseMicForSpeech, setAiSpeaking]);

  /** 영어 교정 설명을 소리로 (통화 중 선택) — 기본은 꺼짐(한국어만) */
  const speakEnglishTip = useCallback((text, onDone) => {
    if (!text) { onDone?.(); return; }
    speakRef.current?.cancel?.();
    pauseMicForSpeech();
    aiSpeechRef.current = rememberAiSpeech(aiSpeechRef.current, text);
    setAiSpeaking(true);
    speakRef.current = speakTutor({
      text,
      lang: 'en-US',
      onEnergy: (energy) => { energyRef.current = energy; },
      onEngine: (engine) => { if (mountedRef.current) setVoiceEngine(engine); },
      onChunk: (chunk) => { if (mountedRef.current) setSpeakLine((prev) => ({ ko: prev.ko, en: String(chunk || '') })); },
      onEnd: () => {
        if (!mountedRef.current) return;
        setAiSpeaking(false);
        aiSpeechEndAtRef.current = Date.now() + 550; // 잔향이 사라질 때까지 결과를 버린다 (2026-12-23 280→550ms)
        energyRef.current = 0;
        onDone?.();
      },
    });
  }, [pauseMicForSpeech, setAiSpeaking]);

  /* 🔉 올바른 문장만 읽는다 — 교정 카드 [🔊 다시 듣기] · [🐢 천천히(0.75x)] 공용 (한국어 = ko-KR-SunHiNeural) */
  const speakCorrectSentence = useCallback((sentence, onDone, opts = {}) => {
    const text = String(sentence || '').trim();
    if (!text) { onDone?.(); return; }
    const slow = !!opts.slow;
    speakRef.current?.cancel?.();
    pauseMicForSpeech();
    aiSpeechRef.current = rememberAiSpeech(aiSpeechRef.current, text);
    setAiSpeaking(true);
    setSpeakLine({ ko: '', en: '' });
    let firstChunk = true;
    speakRef.current = speakTutor({
      text,
      lang: 'ko-KR',
      voice: TUTOR_VOICE_KO_FEMALE,
      apiRate: slow ? '-25%' : undefined, // 🐢 0.75x
      rate: slow ? 0.78 : 0.95,
      onEnergy: (energy) => { energyRef.current = energy; },
      onEngine: (engine) => {
        if (mountedRef.current) setVoiceEngine(engine);
        if (opts.meta?.heardAt) markLatency({ ttsEngine: engine });
      },
      onChunk: (chunk) => {
        if (mountedRef.current) setSpeakLine({ ko: String(chunk || ''), en: '' });
        if (firstChunk && opts.meta?.heardAt) {
          firstChunk = false;
          markLatency({ firstAudioMs: Date.now() - opts.meta.heardAt });
        }
      },
      onEnd: () => {
        if (!mountedRef.current) return;
        setAiSpeaking(false);
        aiSpeechEndAtRef.current = Date.now() + 550;
        energyRef.current = 0;
        onDone?.();
      },
    });
  }, [markLatency, pauseMicForSpeech, setAiSpeaking]);

  /* 자동 읊기 : "이렇게 말하면 더 자연스러워요." + 올바른 문장 → onDone — 앞 발화가 끝난 뒤에만 다음으로 간다 */
  const autoSpeakCorrection = useCallback((sentence, onDone) => {
    const text = String(sentence || '').trim();
    if (!text) { onDone?.(); return; }
    speakCorrectSentence(`이렇게 말하면 더 자연스러워요. ${text}`, onDone);
  }, [speakCorrectSentence]);

  /* 교정 카드의 [🔊 다시 듣기] · [🐢 천천히] — 누른 순간이 사용자 제스처라 자동재생이 막혀도 바로 재생된다 */
  const replayCorrection = useCallback((sentence, slow) => {
    primeSpeech();
    speakCorrectSentence(sentence, undefined, { slow });
  }, [speakCorrectSentence]);

  const stopSpeaking = useCallback(() => {
    speakRef.current?.cancel?.();
    speakRef.current = null;
    stopTutorSpeech();
    setAiSpeaking(false);
    aiSpeechEndAtRef.current = Date.now() + 550;
    energyRef.current = 0;
  }, [setAiSpeaking]);

  /* 통화 대본 1줄 기록 — 리플레이(다시 보기/듣기)의 원본 */
  const recordTurn = useCallback((entry) => {
    const call = callRef.current;
    if (!call.active) return;
    const at = Math.max(0, Math.round((Date.now() - (call.startedAt || Date.now())) / 1000));
    const list = transcriptRef.current;
    if (list.length >= 140) return;
    list.push({
      at,
      role: entry.role === 'student' ? 'student' : entry.role === 'tip' ? 'tip' : 'tutor',
      ko: String(entry.ko || entry.text || '').slice(0, 1200),
      en: String(entry.en || '').slice(0, 300),
      note: String(entry.note || '').slice(0, 300),
    });
  }, []);

  /* ── 통화 종료 ── */
  const endCall = useCallback(() => {
    const call = callRef.current;
    const wasActive = call.active;
    const wasScheduled = wasActive && call.source === 'scheduled';
    const durationMs = wasActive && call.startedAt ? Date.now() - call.startedAt : 0;
    const callScenario = call.scenario || scenarioRef.current;
    const startedAt = call.startedAt || 0;
    const limitMin = call.limitMin || DEFAULT_CALL_MINUTES;
    const turns = transcriptRef.current.slice();
    const recorder = call.recorder;
    call.active = false;
    call.token += 1;
    call.source = null;
    call.startedAt = 0;
    call.timeUpDone = false;
    call.recorder = null;
    if (call.countdown) { clearInterval(call.countdown); call.countdown = null; }
    if (call.timer) clearTimeout(call.timer);
    call.timer = null;
    if (call.pauseTimer) { clearTimeout(call.pauseTimer); call.pauseTimer = null; }
    if (call.rec) {
      const rec = call.rec;
      call.rec = null;
      try { rec.abort(); } catch (e) { /* noop */ }
    }
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch (e) { /* noop */ }
    }
    stopSpeaking();
    setCallActive(false);
    setCallStageOpen(false);
    setSpeakLine({ ko: '', en: '' });
    callStateRef.current = 'idle';
    setCallState('idle');
    setCallHeard('');
    setRemainingSec(null);
    transcriptRef.current = [];
    aiSpeechRef.current = []; // 다음 통화가 지난 통화의 문장과 비교되지 않게
    if (!wasActive || durationMs < 1500 || turns.length === 0) return;

    /* ① 대화 대본·교정 리포트 → 이 기기(바로 다시 듣기) + 서버(ai_call_replays) */
    const minutes = Math.max(1, Math.round(durationMs / 60000));
    const studentKey = call.studentKey || myStatKey() || `device:${getDeviceId()}`;
    const localId = `local-${Date.now()}`;
    const replayBase = {
      log_id: localId,
      student_name: identity.name,
      scenario: callScenario,
      started_at: startedAt,
      ended_at: Date.now(),
      minutes,
      turns,
    };
    setLastReplay(replayBase);
    logCallEvent('completed', {
      scenario: callScenario,
      durationMs,
      minutes,
      detail: `${wasScheduled ? 'scheduled' : 'manual'} call · limit ${limitMin}m · ${turns.length} turns`,
      transcriptSaved: true,
    })
      .then((res) => {
        const logId = res?.id || localId;
        saveCallReplay({
          logId,
          deviceId: getDeviceId(),
          studentName: identity.name,
          studentEmail: identity.email,
          studentKey,
          scenario: callScenario,
          startedAt,
          minutes,
        }, turns)
          .then((saved) => {
            if (saved?.ok) setLastReplay((prev) => (prev ? { ...prev, log_id: logId } : prev));
          })
          .catch(() => {});
      })
      .catch(() => {});
    /* ② 사용량·통화 통계 */
    bumpAiUsage({ minutes }).catch(() => {});
    bumpCallStat({ studentKey, studentName: identity.name, calls: 1, minutes }).catch(() => {});
  }, [identity, stopSpeaking]);
  endCallRef.current = endCall;

  /* ── 제한 시간(기본 5분)이 다 되면 민준이 마무리 인사를 하고 자동 종료 ── */
  const handleTimeUp = useCallback(() => {
    const call = callRef.current;
    if (!call.active || call.timeUpDone) return;
    call.timeUpDone = true;
    if (call.countdown) { clearInterval(call.countdown); call.countdown = null; }
    setRemainingSec(0);
    pauseMicForSpeech();
    setCallPhase('speaking');
    const mins = call.limitMin || DEFAULT_CALL_MINUTES;
    const line = `오늘 ${mins}분 한국어 연습 시간이 다 됐어요! 정말 잘했어요. 다음에 또 이야기해요.`;
    recordTurn({ role: 'tutor', ko: line, en: `Time's up for today's ${mins}-minute practice. Great job today!` });
    setTimeUpNotice(`오늘 ${mins}분 통화가 끝나 민준 선생님이 마무리 인사를 했어요.`);
    speak(line, () => { endCallRef.current?.(); });
  }, [pauseMicForSpeech, recordTurn, setCallPhase, speak]);
  timeUpRef.current = handleTimeUp;

  /* ── 통화 중 마이크 녹음(선택) — 실패하면 조용히 포기하고 통화는 계속 ── */
  const startCallRecording = useCallback(async () => {
    const call = callRef.current;
    if (!call.active || !callRecRef.current) return;
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    if (typeof window.MediaRecorder !== 'function') return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const mimeType = types.find((tp) => window.MediaRecorder.isTypeSupported?.(tp));
      const recorder = mimeType ? new window.MediaRecorder(stream, { mimeType }) : new window.MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        try { stream.getTracks().forEach((track) => track.stop()); } catch (e) { /* noop */ }
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size > 0) {
            setCallAudioUrl((prev) => {
              if (prev) { try { URL.revokeObjectURL(prev); } catch (e) { /* noop */ } }
              return URL.createObjectURL(blob);
            });
          }
        } catch (e) { /* noop */ }
      };
      call.recorder = recorder;
      recorder.start(1000);
    } catch (e) {
      /* 음성인식과 마이크를 함께 못 쓰는 기기 — 녹음만 포기한다 */
    }
  }, []);

  /* ── 처음부터 (같은 시나리오 다시 시작) ── */
  const resetScenario = useCallback((id) => {
    if (callRef.current.active) endCallRef.current?.();
    stopSpeaking();
    setScenarioId(id);
    scenarioRef.current = id;
    setNotice('');
    setInput('');
    setCallHeard('');
    setMessages([tutorMessage(buildOpening(id))]);
    setThinking(false);
  }, [stopSpeaking]);

  /* ── 통화 모드: 선생님이 말한 뒤 자동으로 듣기 ──
   *  · 인식 결과는 앞말을 덮어쓰지 않고 병합한다(안드로이드 크롬이 중간에 세션을 끊어도 앞말이 사라지지 않는다).
   *  · 자동 전송은 마지막 말 뒤 1.6초 이상 조용해졌을 때만 — 숨 고르기로 문장이 잘리지 않는다.
   *  · [누르고 말하기](opts.hold) 로 열면 누르고 있는 동안 침묵 타이머가 아예 돌지 않는다. */
  const beginListening = useCallback((opts = {}) => {
    const call = callRef.current;
    if (!call.active) return;
    if (opts?.hold) holdToTalkRef.current = true;
    // AI 가 아직 말하거나 답을 만드는 중이면 마이크를 켜지 않는다(자문자답 차단 — 끝난 뒤 다시 예약)
    if (isAiSpeakingRef.current || busyRef.current || Date.now() < aiSpeechEndAtRef.current) {
      resumeListeningSoonRef.current?.();
      return;
    }
    if (call.rec) { try { call.rec.abort(); } catch (e) { /* noop */ } call.rec = null; }
    if (!recognitionSupported()) {
      setCallPhase('paused');
      setNotice('이 브라우저는 음성 인식을 지원하지 않아요. 아래 입력창에 한국어로 써 주세요.');
      return;
    }
    const token = call.token;
    setNotice('');
    setCallHeard('');
    const listenedByHold = holdToTalkRef.current;
    // 앞말을 잃지 않는 인식기 — 세션이 여러 번 끊겨도 한 문장으로 모으고, 1.6초 침묵에만 보낸다.
    const listener = createUtteranceListener({
      // 라이브러리 차원의 2중 차단 — 발화 중·답변 작성 중·발화 직후 잔향 구간이면 인식기가 결과를 버린다
      isBlocked: () => isAiSpeakingRef.current || busyRef.current || Date.now() < aiSpeechEndAtRef.current,
      onState: (state) => {
        if (state === 'listening') {
          const c = callRef.current;
          if (c.active && c.token === token) setCallPhase('listening');
        }
      },
      onPartial: (text) => {
        const c = callRef.current;
        if (!c.active || c.token !== token) return;
        if (isAiSpeakingRef.current || busyRef.current) return;
        // 스피커 잔향(자문자답)은 화면에도 보여 주지 않는다
        if (!text || isLikelyEcho(text, aiSpeechRef.current)) return;
        c.silentTurns = 0;
        setCallHeard(text);
      },
      onCommit: (text) => {
        const c = callRef.current;
        holdToTalkRef.current = false;
        if (!c.active || c.token !== token) return;
        c.rec = null;
        const heard = String(text || '').trim();
        if (!heard) {
          // 아무 말도 못 들었다 — 계속 듣는다
          resumeListeningSoonRef.current?.(300);
          return;
        }
        // 스피커 잔향이면 학생 발화로 보지 않는다
        if (isLikelyEcho(heard, aiSpeechRef.current)) {
          if (typeof console !== 'undefined') console.info('[tutor][echo] 스피커 잔향 무시:', heard.slice(0, 60));
          c.echoDrop = true;
          setCallHeard('');
          resumeListeningSoonRef.current?.(550);
          return;
        }
        c.silentTurns = 0;
        setCallHeard(heard);
        setCallPhase('thinking');
        sendRef.current?.(heard, { fromCall: true });
      },
      onError: (message, code) => {
        const c = callRef.current;
        if (!c.active || c.token !== token) return;
        // 마이크 권한이 거부된 경우에만 멈춘다. 나머지 일시 오류는 다시 듣는다.
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setNotice(message);
          setCallPhase('paused');
          return;
        }
        c.silentTurns += 1;
        setNotice(c.silentTurns >= 4 ? message : '');
      },
    });
    call.rec = listener;
    if (!listener.start()) {
      call.rec = null;
      holdToTalkRef.current = false;
      setCallPhase('paused');
      return;
    }
    // 누르고 말하기로 열었으면 누르고 있는 동안 침묵 타이머를 잠근다
    if (listenedByHold) listener.holdStart?.();
    setCallPhase('listening');
  }, [setCallPhase]);
  beginListeningRef.current = beginListening;

  /** [누르고 말하기] 시작 — 누르고 있는 동안은 절대 자동 전송하지 않는다 */
  const startHoldToTalk = useCallback(() => {
    holdToTalkRef.current = true;
    const call = callRef.current;
    if (call.active) {
      if (call.rec && call.rec.isActive?.()) {
        call.rec.holdStart?.();
        setCallPhase('listening');
        return;
      }
      beginListeningRef.current?.({ hold: true });
      return;
    }
    startListeningRef.current?.({ hold: true });
  }, [setCallPhase]);
  startHoldToTalkRef.current = startHoldToTalk;

  /** [누르고 말하기] 손을 뗌 — 0초 대기로 바로 보낸다 */
  const endHoldToTalk = useCallback(() => {
    if (!holdToTalkRef.current) return;
    holdToTalkRef.current = false;
    const call = callRef.current;
    const listener = call.active ? call.rec : recRef.current;
    if (!listener) return;
    if (typeof listener.holdEnd === 'function') {
      listener.holdEnd();
      return;
    }
    listener.flush?.();
  }, []);

  /** 화면의 [말 끝 · 보내기] — 침묵을 기다리지 않고 지금까지 들린 말을 바로 보낸다 */
  const sendNow = useCallback(() => {
    const call = callRef.current;
    const listener = call.active ? call.rec : recRef.current;
    const heard = typeof listener?.getText === 'function' ? listener.getText() : '';
    if (!listener || typeof listener.flush !== 'function' || !heard) {
      // 아직 들린 말이 없으면 보내지 않는다 — 통화 중이면 듣기만 계속한다
      if (call.active && callStateRef.current !== 'listening') beginListeningRef.current?.();
      return;
    }
    setCallHeard(heard);
    listener.flush();
  }, []);
  sendNowRef.current = sendNow;

  /* 발화가 끝난 뒤 650ms 쉬었다가 다시 듣기 — 폰 스피커 잔향이 사라진 뒤에만 */
  const resumeListeningSoon = useCallback((delay = 550) => {
    const call = callRef.current;
    if (!call.active) return;
    const token = call.token;
    if (call.pauseTimer) clearTimeout(call.pauseTimer);
    call.pauseTimer = setTimeout(() => {
      call.pauseTimer = null;
      if (!callRef.current.active || callRef.current.token !== token) return;
      beginListeningRef.current?.();
    }, delay);
  }, []);
  resumeListeningSoonRef.current = resumeListeningSoon;

  /**
   * 통화 시작.
   * @param {{greeting?:string, source?:'manual'|'scheduled', minutes?:number}} opts
   */
  const startCall = useCallback((opts = {}) => {
    const greeting = typeof opts?.greeting === 'string' ? opts.greeting.trim() : '';
    const source = opts?.source === 'scheduled' ? 'scheduled' : 'manual';
    // 예약 전화·테스트 통화·배정 통화는 5회 체험 제한에 막히지 않고 항상 시작된다
    const isCallAllowed = source === 'scheduled' || !!opts?.greeting || paidAccess;
    if (!isCallAllowed && Number(trial.remaining) <= 0) {
      setPaywallOpen(true);
      return false;
    }
    primeSpeech();
    const opening = buildOpening(scenarioRef.current);
    const call = callRef.current;
    const limitOn = source === 'scheduled' || !!assignmentRef.current?.enabled;
    const limitMin = limitOn
      ? (Number(opts?.minutes) || Number(assignmentRef.current?.minutes) || DEFAULT_CALL_MINUTES)
      : 0;
    call.active = true;
    call.token += 1;
    call.silentTurns = 0;
    call.source = source;
    call.startedAt = Date.now();
    call.scenario = scenarioRef.current;
    call.limitMin = limitMin;
    call.timeUpDone = false;
    call.studentKey = myStatKey() || `device:${getDeviceId()}`;
    transcriptRef.current = [];
    setCallLimitMin(limitMin);
    setRemainingSec(limitOn ? limitMin * 60 : null);
    setTimeUpNotice('');
    setCallAudioUrl((prev) => {
      if (prev) { try { URL.revokeObjectURL(prev); } catch (e) { /* noop */ } }
      return '';
    });
    aiSpeechRef.current = [];
    if (call.timer) clearTimeout(call.timer);
    call.timer = null;
    if (call.countdown) clearInterval(call.countdown);
    call.countdown = limitOn ? setInterval(() => {
      const c = callRef.current;
      if (!c.active) return;
      const left = Math.max(0, Math.round((c.limitMin || DEFAULT_CALL_MINUTES) * 60 - (Date.now() - c.startedAt) / 1000));
      setRemainingSec(left);
      if (left <= 0 && !c.timeUpDone) timeUpRef.current?.();
    }, 500) : null;
    if (call.rec) { try { call.rec.abort(); } catch (e) { /* noop */ } call.rec = null; }
    setCallActive(true);
    setCallStageOpen(true);
    setCallElapsed(0);
    setSpeakLine({ ko: '', en: '' });
    setNotice(sttReady ? '' : '이 브라우저는 음성 인식을 지원하지 않아요. 아래 입력창에 한국어로 써 주세요.');
    setCallHeard('');
    setLastEngine('');
    setCallPhase('speaking');

    if (greeting) {
      // 예약 전화 — 인사와 시나리오 첫 문장을 '한 번의 발화'로 읽고, 끝난 뒤에만 마이크를 켠다
      const firstLine = (!opening.ko || greeting.includes(opening.ko)) ? greeting : `${greeting} ${opening.ko}`;
      setMessages((prev) => [...prev, {
        id: `t-greet-${Date.now()}`,
        role: 'tutor',
        ko: greeting,
        en: '',
        chips: [],
        phone: true,
      }]);
      recordTurn({ role: 'tutor', ko: greeting });
      speak(firstLine, () => {
        if (!callRef.current.active) return;
        resumeListeningSoonRef.current?.();
      });
    } else {
      recordTurn({ role: 'tutor', ko: opening.ko, en: opening.en });
      speak(opening.ko, () => {
        if (!callRef.current.active) return;
        resumeListeningSoonRef.current?.();
      });
    }
    if (callRecRef.current) window.setTimeout(() => { startCallRecording(); }, 900);
    return true;
  }, [paidAccess, recordTurn, speak, setCallPhase, startCallRecording, sttReady, trial.remaining]);
  startCallRef.current = startCall;

  /* ── 예약 전화 받기 → 자동 통화 시작 (#/ai-tutor?autostart_call=1&scenario=…) ── */
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('autostart_call') !== '1') return;
    const key = location.search;
    if (autostartRef.current.key === key) return;
    autostartRef.current.key = key;
    const requested = params.get('scenario');
    const id = SCENARIO_IDS.includes(requested) ? requested : 'intro';
    const isTest = params.get('test') === '1';
    resetScenario(id);
    if (autostartRef.current.timer) clearTimeout(autostartRef.current.timer);
    autostartRef.current.timer = setTimeout(() => {
      const started = startCallRef.current?.({
        // 인사 + 그 시나리오의 첫 문장을 합쳐 한 번의 발화로 — 이중 인사 제거
        greeting: buildPhoneGreeting(getScenario(id).title, getScenario(id).opener),
        source: 'scheduled',
      });
      if (started !== false) {
        logCallEvent('answered', { scenario: id, test: isTest, detail: 'scheduled call answered' });
      }
      navigate('/ai-tutor', { replace: true });
    }, 320);
  }, [location.search, navigate, resetScenario]);

  useEffect(() => () => {
    if (autostartRef.current.timer) clearTimeout(autostartRef.current.timer);
  }, []);

  /* 계측용 — `#/ai-tutor?debug=tutor` 로 열었을 때만, 한 턴을 보내고 지연(ms)을 콘솔에서 읽을 수 있게 한다 */
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const params = new URLSearchParams(location.search);
    if (params.get('debug') !== 'tutor') return undefined;
    window.__malmunTutorDebug = {
      send: (text) => sendRef.current?.(String(text || ''), { fromCall: false }),
      latency: () => latencyRef.current,
    };
    return () => {
      try { delete window.__malmunTutorDebug; } catch (e) { /* noop */ }
    };
  }, [location.search]);

  /**
   * Gemini 호출 — 일시 오류(네트워크·타임아웃·429·5xx)는 한 번 더 시도한다.
   * 「일반 대화도 무조건 티키타카」가 원칙이라, 한 번 실패로 바로 내장 엔진으로 내려가지 않는다.
   */
  const askGemini = useCallback(async (payload, attempts = 2) => {
    let last = null;
    for (let i = 0; i < attempts; i += 1) {
      const res = await askGeminiTutor(payload).catch(() => ({ ok: false, reason: 'network' }));
      if (res?.ok) return res;
      last = res;
      // 타임아웃은 '이미 7초를 기다렸다'는 뜻 — 다시 기다리면 체감 지연만 두 배가 되니 바로 내장 엔진으로 넘긴다.
      const retryable = ['network', 'unparsed'].includes(res?.reason)
        || /^http_(429|5\d\d)$/.test(String(res?.reason || ''));
      if (!retryable || i === attempts - 1) break;
      await new Promise((r) => window.setTimeout(r, 300));
    }
    return last || { ok: false, reason: 'network' };
  }, []);

  /** 학습자 발화 처리 — 실시간 AI(Gemini) 응답, 실패·한도 초과 시 내장 엔진으로 폴백 */
  const sendText = useCallback((raw, { fromVoice = false, fromCall = false } = {}) => {
    const text = String(raw || '').trim();
    const heardAt = Date.now();
    markLatency({ heardAt, chars: text.length, geminiMs: null, firstAudioMs: null, ttsEngine: null, source: null });
    if (!paidAccess && Number(trial.remaining) <= 0) {
      setPaywallOpen(true);
      return;
    }
    if (!text || busyRef.current) return;
    busyRef.current = true;
    if (fromCall) setCallPhase('thinking');
    stopListening();
    stopSpeaking();
    setNotice('');
    setInput('');
    setThinking(true);

    const analysis = analyzeKorean(text, { scenarioId });
    const hasIssues = analysis.issues.length > 0;
    const learnerMsg = {
      id: nextId(),
      role: 'learner',
      ko: text,
      fromVoice: fromVoice || fromCall,
      correction: hasIssues && analysis.corrected
        ? {
            corrected: analysis.corrected,
            issues: analysis.issues,
            tips: analysis.tips,
          }
        : null,
    };
    // Gemini 에는 방금 발화 직전까지의 대화(최근 8턴)를 역사(history)로 보낸다
    const historyForAi = messagesRef.current
      .filter((m) => (m.role === 'tutor' || m.role === 'learner') && m.ko)
      .map((m) => ({ role: m.role, ko: m.ko }));
    setMessages((prev) => [...prev, learnerMsg]);
    recordTurn({
      role: 'student',
      ko: text,
      note: hasIssues ? `→ ${analysis.corrected}` : '',
    });

    const startedAt = Date.now();
    (async () => {
      /* ① 초고속 경로 — younggo-voice-api /api/tutor (Groq, 실측 0.5~0.7초).
         통화에서 '말 끝 → 첫 소리'가 가장 짧은 길이라 이것을 먼저 탄다. */
      const allowAi = fromCall || paidAccess || Number(trial.remaining) > 0;
      let remote = null;
      if (allowAi) {
        const fast = await askFastTutor({
          scenarioTitle: scenario.title,
          level: scenario.level,
          history: historyForAi,
          userText: text,
        });
        if (fast?.ok) {
          remote = {
            ok: true,
            ko: fast.ko,
            en: fast.en,
            chips: fast.chips,
            corrected: fast.corrected,
            issues: fast.issues,
            tip: fast.tip,
            // 무료 체험 횟수는 어느 경로로 답했든 똑같이 센다(통화는 세지 않는다)
            trial: (fromCall || paidAccess) ? undefined : consumeTrial(trial.limit),
          };
        }
        markLatency({
          geminiMs: Date.now() - startedAt,
          source: fast?.ok ? 'fast' : (fast?.reason || 'local'),
        });
      }
      /* ② 느리거나 막히면 기존 Gemini 직접 호출 → ③ 내장 엔진 */
      if (!remote?.ok) {
        remote = await askGemini({
          scenarioTitle: scenario.title,
          level: scenario.level,
          history: historyForAi,
          userText: text,
          // 예약·배정·관리자 통화는 5회 체험 컷오프 없이 무조건 티키타카로 답한다
          bypassLimit: fromCall || paidAccess,
        });
        markLatency({
          geminiMs: Date.now() - startedAt,
          source: remote?.ok ? 'gemini' : (remote?.reason || 'local'),
        });
      }
      // 답이 빨리 와도 '답을 만들고 있어요' 표시를 아주 잠깐 유지한다(성우 음성 합성보다 길면 지연만 늘어난다)
      const rest = 180 - (Date.now() - startedAt);
      if (rest > 0) await new Promise((r) => window.setTimeout(r, rest));
      if (!mountedRef.current) return;

      const turnIndex = turnCount + 1;
      const local = buildTutorTurn({ scenarioId, turnIndex, userText: text, analysis });
      let tutorMsg;

      /* ✨ 교정 카드 — AI 가 찾은 교정(뜻이 안 맞는 말까지)을 내장 규칙보다 우선해 학생 말풍선에 붙인다.
         예: "나는 책상을 먹어요" → "저는 사과를 먹어요." + "먹다 뒤에는 먹을 수 있는 음식이 와요!" */
      const normText = (s) => String(s || '').trim().replace(/[.!?。]+$/, '').replace(/\s+/g, ' ');
      const remoteCorrected = String(remote?.corrected || '').trim();
      const remoteIssues = Array.isArray(remote?.issues) ? remote.issues : [];
      const remoteHasFix = Boolean(remote?.ok) && (remoteIssues.length > 0 || (remoteCorrected && normText(remoteCorrected) !== normText(text)));
      let finalCorrection = null;
      if (remoteHasFix) {
        finalCorrection = {
          corrected: remoteCorrected || analysis.corrected || text,
          issues: remoteIssues.length ? remoteIssues : analysis.issues,
          tips: [cleanEasyWhy(remote?.tip)].filter(Boolean),
        };
      } else if (hasIssues && analysis.corrected) {
        finalCorrection = { corrected: analysis.corrected, issues: analysis.issues, tips: analysis.tips };
      }
      if (finalCorrection) {
        setMessages((prev) => prev.map((m) => (m.id === learnerMsg.id ? { ...m, correction: finalCorrection } : m)));
      }

      if (remote?.ok) {
        // 후처리 가드 — 교정문 되풀이(동문서답)와 반말 이탈을 화면에 붙기 전에 막는다
        const guarded = guardTutorReply({
          ko: remote.ko,
          fallbackKo: local.ko,
          fallbackEn: local.en,
          learnerText: text,
          corrected: finalCorrection?.corrected || analysis.corrected || remote.corrected || '',
        });
        const remoteChips = sanitizeChips(remote.chips);
        tutorMsg = {
          id: nextId(),
          role: 'tutor',
          ko: guarded.ko,
          en: guarded.replaced ? local.en : (remote.en || local.en),
          chips: remoteChips.length ? remoteChips : sanitizeChips(local.chips),
          praise: hasIssues || analysis.isEnglish ? local.praise : null,
          tip: cleanEasyWhy(remote.tip) || null,
          fix: null,
          source: 'gemini',
        };
        if (remote.trial) setTrial(remote.trial);
        setLastEngine('gemini');
        // 사용량 게이지(관리자 화면) — 실패해도 대화는 계속된다(await 하지 않는다)
        bumpAiUsage({ turns: 1 }).catch(() => {});
        bumpCallStat({
          studentKey: callRef.current.studentKey || myStatKey(),
          studentName: identity.name,
          turns: 1,
        }).catch(() => {});
      } else {
        tutorMsg = {
          id: nextId(),
          role: 'tutor',
          ko: local.ko,
          en: local.en,
          chips: sanitizeChips(local.chips),
          praise: hasIssues || analysis.isEnglish ? local.praise : null,
          tip: hasIssues ? null : local.tip,
          fix: null,
          source: 'local',
        };
        setLastEngine('local');
        if (remote?.trial) setTrial(remote.trial);
        if (remote?.reason === 'limit_reached') {
          if (!limitNoticeRef.current && !fromCall) {
            limitNoticeRef.current = true;
            setNotice(reasonMessage('limit_reached'));
          }
        } else if (remote?.reason && remote.reason !== 'not_configured') {
          setNotice(reasonMessage(remote.reason));
        }
      }

      setMessages((prev) => [...prev, tutorMsg]);
      setThinking(false);
      setHistory(recordTutorTurn({ scenarioId, corrected: Boolean(finalCorrection) }));
      busyRef.current = false;
      recordTurn({ role: 'tutor', ko: tutorMsg.ko, en: tutorMsg.en, note: tutorMsg.tip || '' });

      /* ✨ 교정 카드가 떴으면 올바른 문장을 먼저 1번 읊어 준다 — "이렇게 말하면 더 자연스러워요." + 올바른 문장 → 본문 답변.
         앞 발화가 끝난 뒤에만 다음 발화를 시작해 두 목소리가 겹치지 않는다(순차 큐). */
      const correctionSentence = finalCorrection?.corrected && normText(finalCorrection.corrected) !== normText(text)
        ? String(finalCorrection.corrected).trim()
        : '';

      if (fromCall && callRef.current.active) {
        setCallPhase('speaking');
        const afterTutor = () => {
          if (!callRef.current.active) return;
          if (callTipRef.current && tutorMsg.en) {
            recordTurn({ role: 'tip', ko: tutorMsg.en });
            // 다시 듣기 650ms — 폰 스피커 잔향이 완전히 사라진 뒤에 마이크를 켠다(영고·플레이온과 같은 값)
            speakEnglishTip(tutorMsg.en, () => resumeListeningSoonRef.current?.(650));
          } else {
            resumeListeningSoonRef.current?.(650);
          }
        };
        if (correctionSentence) {
          autoSpeakCorrection(correctionSentence, () => {
            if (!callRef.current.active) return;
            speak(tutorMsg.ko, afterTutor, { heardAt });
          });
        } else {
          speak(tutorMsg.ko, afterTutor, { heardAt });
        }
      } else if (soundRef.current) {
        if (correctionSentence) {
          autoSpeakCorrection(correctionSentence, () => speak(tutorMsg.ko, null, { heardAt }));
        } else {
          speak(tutorMsg.ko, null, { heardAt });
        }
      }
    })();
  }, [askGemini, autoSpeakCorrection, identity.name, markLatency, paidAccess, recordTurn, scenario, scenarioId, setCallPhase, speak, speakEnglishTip, stopListening, stopSpeaking, trial.remaining, turnCount]);
  sendRef.current = sendText;

  /** 듣기 시작 — 통화 모드에서는 선생님이 말을 마치면 자동으로 들어간다 */
  const startListening = useCallback((opts = {}) => {
    if (!paidAccess && Number(trial.remaining) <= 0) {
      setPaywallOpen(true);
      return;
    }
    if (callRef.current.active) {
      beginListeningRef.current?.(opts);
      return;
    }
    if (!sttReady) {
      setNotice('이 브라우저는 음성 인식을 지원하지 않아요. 아래 입력창에 한국어로 써 주세요.');
      inputRef.current?.focus();
      return;
    }
    if (speaking || thinking || busyRef.current) return;
    try { recRef.current?.stop(); } catch (e) { /* noop */ }
    // 텍스트 입력창 옆 마이크 — 통화와 같은 원리: 말하는 도중에 자르지 않고 다 말한 뒤(1.6초 침묵)에 보낸다
    const listenedByHold = !!opts?.hold || holdToTalkRef.current;
    const listener = createUtteranceListener({
      isBlocked: () => isAiSpeakingRef.current || busyRef.current || Date.now() < aiSpeechEndAtRef.current,
      onState: (state) => {
        if (!mountedRef.current) return;
        if (state === 'committed' || state === 'stopped' || state === 'blocked') setListening(false);
      },
      onPartial: (text) => {
        if (!mountedRef.current) return;
        if (isAiSpeakingRef.current) return;
        const heard = String(text || '').trim();
        if (!heard) return;
        // 방금 선생님이 한 말이 그대로 돌아온 스피커 잔향은 버린다
        if (isLikelyEcho(heard, aiSpeechRef.current)) {
          if (typeof console !== 'undefined') console.info('[tutor][echo] 스피커 잔향 무시(마이크):', heard.slice(0, 60));
          return;
        }
        setInterim(heard);
      },
      onCommit: (text) => {
        if (!mountedRef.current) return;
        const heard = String(text || '').trim();
        recRef.current = null;
        holdToTalkRef.current = false;
        setInterim('');
        setListening(false);
        if (!heard) return;
        if (isLikelyEcho(heard, aiSpeechRef.current)) return;
        sendRef.current?.(heard, { fromVoice: true });
      },
      onError: (message) => {
        if (!mountedRef.current) return;
        setListening(false);
        setInterim('');
        setNotice(message);
      },
    });
    recRef.current = listener;
    primeSpeech();
    if (!listener.start()) {
      recRef.current = null;
      holdToTalkRef.current = false;
      setListening(false);
      return;
    }
    if (listenedByHold) listener.holdStart?.();
    setListening(true);
    setNotice('');
  }, [paidAccess, speaking, sttReady, thinking, trial.remaining]);

  useEffect(() => { startListeningRef.current = startListening; }, [startListening]);

  const startScenario = useCallback((id) => {
    const next = getScenario(id);
    stopListening();
    stopSpeaking();
    busyRef.current = false;
    setScenarioId(id);
    setMessages([tutorMessage(buildOpening(id))]);
    setNotice('');
    setThinking(false);
    if (autoSpeak) {
      primeSpeech();
      window.setTimeout(() => speak(next.opener, () => {
        if (modeRef.current === 'call') resumeListeningSoonRef.current?.();
      }), 120);
    }
  }, [autoSpeak, speak, stopListening, stopSpeaking]);

  const enterCallMode = useCallback(() => {
    const opening = [...messages].reverse().find((m) => m.role === 'tutor');
    const started = startCall({ minutes: assignment?.minutes });
    if (started === false) return;
    if (opening?.ko) {
      // 이미 나눈 첫 인사 대신, 통화는 자기소개부터 새로 시작한다
      setCallHeard('');
    }
  }, [assignment, messages, startCall]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!input.trim()) return;
    // 전송 버튼은 사용자 제스처 — 모바일에서 다음 자동 발화가 막히지 않게 오디오를 깨워 둔다
    primeSpeech();
    sendText(input);
    inputRef.current?.focus();
  };

  const handleResetHistory = () => {
    resetTutorHistory();
    setHistory(loadTutorHistory());
  };

  /* 통화 경과 시간 — 화상통화 스테이지 시계 */
  useEffect(() => {
    if (!callActive) { setCallElapsed(0); return undefined; }
    const started = callRef.current.startedAt || Date.now();
    const id = setInterval(() => {
      setCallElapsed(Math.max(0, Math.round((Date.now() - started) / 1000)));
    }, 500);
    return () => clearInterval(id);
  }, [callActive]);

  const avatarListening = listening || (callActive && callState === 'listening');
  const callStatusText = {
    speaking: '민준 선생님이 말하고 있어요…',
    listening: '듣고 있어요 — 다 말하고 1.6초 조용하면 자동 전송 ([말 끝]·[누르고 말하기]도 있어요)',
    thinking: '답을 생각하고 있어요…',
    paused: '마이크가 잠시 멈췄어요 (아래 버튼으로 다시 듣기)',
    idle: '',
  }[callState] || '';
  const engineBadge = lastEngine || (aiStatus.connected ? 'gemini' : 'local');

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <main>
        {/* 히어로 */}
        <section className="relative overflow-hidden bg-gradient-to-br from-blue-700 via-indigo-700 to-violet-800 pb-10 pt-9 text-white">
          <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 right-0 h-80 w-80 rounded-full bg-amber-300/20 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-4">
            <nav className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-100/80">
              <span className="flex items-center gap-1">
                <Link to="/" className="hover:text-white">홈</Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="text-white">AI 한국어 아바타 대화</span>
              </span>
              <UsageGuideButton guideId="ai-tutor" theme="dark" testId="ai-tutor-usage-guide" />
            </nav>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" /> NEW · 실시간 AI 아바타
              </span>
              <span className="rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-100">
                {paidAccess ? (adminMode ? '👑 관리자 테스트 모드' : `🎫 배정 회원 · ${callMinutes}분 통화`) : `무료 체험 ${trial.limit}회`}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-blue-50">📞 예약 전화 + 티키타카</span>
              {engineBadge === 'gemini' && (
                <span
                  data-testid="tikitaka-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-400/90 px-3 py-1 text-xs font-black text-emerald-950"
                >
                  실시간 AI 티키타카
                </span>
              )}
            </div>
            <h1 className="mt-4 break-keep text-3xl font-extrabold leading-tight md:text-4xl">
              한국어 선생님과 <span className="bg-gradient-to-r from-amber-300 to-yellow-200 bg-clip-text text-transparent">지금 바로 대화</span>
            </h1>
            <p className="mt-3 max-w-2xl break-keep text-sm leading-relaxed text-blue-50 md:text-base">
              자기소개부터 카페 주문, 길 묻기, TOPIK 말하기까지. 말하면 선생님이 발음·조사·높임말을 바로 고쳐 주고,
              다음 질문으로 대화를 이어 줍니다. 예약해 두면 민준 선생님이 먼저 전화해요.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-[11.5px] text-blue-100/85">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1"><Mic className="h-3.5 w-3.5" /> {sttReady ? '음성 인식 사용 가능' : '음성 인식 미지원 브라우저'}</span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1"><Volume2 className="h-3.5 w-3.5" /> {ttsReady ? '한국어 음성 읽기 사용 가능' : '음성 읽기 미지원 브라우저'}</span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1"><Bot className="h-3.5 w-3.5" /> {aiStatus.connected ? `실시간 AI 대화 · ${paidAccess ? '무제한' : t('p7.aiTutor.trial.badgeLeft', { remaining: trial.remaining, limit: trial.limit })}` : TUTOR_ENGINE_STATUS.short}</span>
            </div>
          </div>
        </section>

        {/* 시나리오 선택 */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-800">상황을 고르세요</h2>
                <p className="text-[11.5px] text-slate-500">Choose a situation — the teacher speaks first.</p>
              </div>
              <span className="hidden text-[11px] font-semibold text-slate-400 sm:block">{turnCount}턴 대화 · 교정 {history.corrections}회</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {TUTOR_SCENARIOS.map((s) => {
                const active = s.id === scenarioId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => startScenario(s.id)}
                    aria-pressed={active}
                    className={
                      'group flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition ' +
                      (active
                        ? 'border-blue-600 bg-blue-50 shadow-sm ring-1 ring-blue-200'
                        : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/50')
                    }
                  >
                    <span className="text-lg leading-none">{s.emoji}</span>
                    <span className={'mt-1 text-[12.5px] font-extrabold ' + (active ? 'text-blue-700' : 'text-slate-800')}>{s.title}</span>
                    <span className="text-[10px] font-medium text-slate-500">{s.title_en}</span>
                    <span className={'mt-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold ' + (active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600')}>{s.level}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-6">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
            {/* 왼쪽: 아바타 + 통화 컨트롤 */}
            <div className="space-y-3">
              <div className="relative">
                <KoreanTutorAvatar
                  speaking={speaking}
                  listening={avatarListening}
                  thinking={thinking || callState === 'thinking'}
                  energyRef={energyRef}
                  compact
                  className="aspect-[4/4.4] w-full shadow-xl shadow-slate-900/10"
                  subtitle={callActive ? '통화 중 · 말이 끝나면 자동으로 들어요' : '한국어 원어민 선생님 · 언제나 여기 있어요'}
                  topRight={
                    <span className="rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-bold text-white/80 backdrop-blur">
                      {TEMP_LABEL[scenario.id]}
                    </span>
                  }
                />
                {(thinking || callState === 'thinking') && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/70 px-3 py-1 text-[11px] font-bold text-white backdrop-blur">
                      <Loader2 className="h-3 w-3 animate-spin" /> 답을 준비하고 있어요…
                    </span>
                  </div>
                )}
              </div>

              {/* 음성 엔진 상태 — 성우 음성(Edge-TTS) / 내장 음성 자동 폴백 */}
              <div
                data-testid="tutor-voice-engine"
                data-engine={voiceEngine}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-sm"
              >
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-600">
                  <Volume2 className={'h-3.5 w-3.5 ' + (voiceEngine === 'browser' ? 'text-amber-500' : 'text-emerald-600')} />
                  {voiceEngine === 'browser' ? '내장 음성(자동 폴백)' : '성우 음성 · 민준'}
                </span>
                <span className="truncate text-[10px] font-semibold text-slate-400">
                  {voiceEngine === 'browser' ? '네트워크 지연 시 자동 전환' : 'ko-KR 인준 · 실시간 MP3'}
                </span>
              </div>

              {/* 통화 컨트롤 */}
              {callActive ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 shadow-sm" data-testid="tutor-call-panel">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="inline-flex min-w-0 items-center gap-1.5 rounded-lg bg-white px-2 py-1 text-[11px] font-extrabold text-emerald-700"
                        data-testid="tutor-call-state"
                      >
                        <span className={cn('h-2 w-2 shrink-0 rounded-full', callState === 'listening' ? 'animate-pulse bg-emerald-500' : 'bg-emerald-400')} />
                        <span className="truncate">{callStatusText || '연결 중…'}</span>
                      </span>
                      <span
                        data-testid="tutor-call-engine"
                        data-engine={engineBadge}
                        className={cn(
                          'inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-[10px] font-bold',
                          engineBadge === 'gemini'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-slate-500 ring-1 ring-inset ring-slate-200',
                        )}
                      >
                        {engineBadge === 'gemini' ? '실시간 AI 티키타카' : '내장 엔진'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={endCall}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-rose-700"
                      data-testid="tutor-call-end"
                    >
                      <PhoneOff className="h-3 w-3" /> 통화 끝내기
                    </button>
                  </div>

                  {callState === 'paused' && (
                    <button
                      type="button"
                      onClick={() => { callRef.current.silentTurns = 0; setNotice(''); beginListeningRef.current?.(); }}
                      className="mt-1.5 w-full rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-emerald-700"
                      data-testid="tutor-call-resume"
                    >
                      🎙 다시 듣기
                    </button>
                  )}

                  {callHeard && (
                    <p className="mt-1.5 rounded-lg bg-white px-2 py-1.5 text-[11px] leading-snug text-slate-600" data-testid="tutor-call-heard">
                      <span className="font-semibold text-emerald-700">내 말: </span> “{callHeard}”
                    </p>
                  )}

                  {/* ⏱ 남은 시간 — 관리자가 정한 제한 시간(기본 5분) */}
                  {remainingSec !== null && (
                    <div
                      data-testid="tutor-call-timer"
                      data-remaining={remainingSec}
                      className={cn(
                        'mt-1.5 flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[12px] font-black tabular-nums',
                        remainingSec <= 30
                          ? 'animate-pulse bg-rose-600 text-white'
                          : 'bg-white text-emerald-700 ring-1 ring-inset ring-emerald-200',
                      )}
                    >
                      <Timer className="h-3.5 w-3.5" /> ⏱ 남은 시간 {mmss(remainingSec)}
                      <span className="text-[9.5px] font-bold opacity-70">/ {callLimitMin}분</span>
                    </div>
                  )}

                  {/* 🎙️ 누르고 말하기 — 누르고 있는 동안은 침묵 타이머가 돌지 않아 길게 말해도 절대 끊기지 않는다 */}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
                      startHoldToTalk();
                    }}
                    onPointerUp={(e) => { e.preventDefault(); endHoldToTalk(); }}
                    onPointerCancel={() => endHoldToTalk()}
                    onLostPointerCapture={() => endHoldToTalk()}
                    onContextMenu={(e) => e.preventDefault()}
                    className="mt-1.5 flex h-12 w-full touch-none select-none items-center justify-center gap-2 rounded-xl bg-blue-600 text-[13px] font-extrabold text-white shadow-sm transition active:scale-[0.99] active:bg-blue-700"
                    data-testid="tutor-call-hold"
                  >
                    <Mic className="h-4 w-4" /> 누르고 말하기 <span className="text-[11px] font-bold text-blue-100">(손 떼면 바로 보내기)</span>
                  </button>
                  <p className="mt-1 text-center text-[10px] leading-snug text-blue-800/70">
                    길게 말할 때는 이 버튼을 <b>누른 채로</b> 말하세요 — 숨 고르기로 끊기지 않아요.
                  </p>

                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        holdToTalkRef.current = false;
                        if (callState === 'listening') { stopListening(); setCallPhase('paused'); } else beginListeningRef.current?.();
                      }}
                      className={cn(
                        'flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-[12px] font-extrabold text-white',
                        callState === 'listening' ? 'bg-sky-500 hover:bg-sky-400' : 'bg-blue-600 hover:bg-blue-500',
                      )}
                      data-testid="tutor-call-mic"
                    >
                      {callState === 'listening' ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      {callState === 'listening' ? '듣는 중… (눌러서 멈춤)' : '자동 듣기'}
                    </button>
                    <button
                      type="button"
                      onClick={sendNow}
                      disabled={!callHeard && callState !== 'listening'}
                      className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-[12px] font-extrabold text-white transition hover:bg-emerald-500 disabled:opacity-40"
                      data-testid="tutor-call-send-now"
                    >
                      <Send className="h-4 w-4" /> 말 끝 · 보내기
                    </button>                    <button
                      type="button"
                      onClick={stopSpeaking}
                      disabled={!speaking}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 disabled:opacity-40"
                      aria-label="선생님 말 멈추기"
                    >
                      <Square className="h-4 w-4" />
                    </button>
                  </div>

                  <label className="mt-1.5 flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={callTip}
                      onChange={(e) => setCallTip(e.target.checked)}
                      className="h-3 w-3 accent-emerald-600"
                      data-testid="tutor-call-tip-toggle"
                    />
                    영어 교정 설명도 소리로 듣기 (기본: 한국어만)
                  </label>
                  <label className="mt-1 flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={callRecOn}
                      onChange={(e) => setCallRecOn(e.target.checked)}
                      className="h-3 w-3 accent-emerald-600"
                      data-testid="tutor-call-rec-toggle"
                    />
                    🎙 내 목소리 녹음 (이 기기에만 저장)
                  </label>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 shadow-sm" data-testid="tutor-call-start-panel">
                  <button
                    type="button"
                    onClick={enterCallMode}
                    disabled={locked}
                    className={
                      'flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition ' +
                      (locked
                        ? 'cursor-not-allowed bg-slate-300'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400')
                    }
                    data-testid="tutor-call-start"
                  >
                    {locked ? <Lock className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                    {locked ? t('p7.aiTutor.trial.lockedCall') : '지금 전화로 대화하기'}
                  </button>
                  <p className="mt-1.5 text-center text-[10.5px] leading-relaxed text-slate-500">
                    {locked ? t('p7.aiTutor.trial.limitBody') : '핸즈프리로 대화해요. 선생님이 말을 마치면 자동으로 듣습니다.'}
                  </p>
                  <div className="mt-2 flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5">
                    <button type="button" onClick={() => setAutoSpeak((v) => !v)} className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-slate-600">
                      {autoSpeak ? <Volume2 className="h-3.5 w-3.5 text-blue-600" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
                      자동 읽기 {autoSpeak ? '켜짐' : '꺼짐'}
                    </button>
                    <button type="button" onClick={handleResetHistory} className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-600">
                      <RotateCcw className="h-3 w-3" /> 기록 초기화
                    </button>
                  </div>
                </div>
              )}

              {timeUpNotice && !callActive && (
                <p
                  data-testid="tutor-call-timeup"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-emerald-800"
                >
                  ⏱ {timeUpNotice}
                </p>
              )}

              {!callActive && lastReplay?.turns?.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReplayOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-2 text-[11.5px] font-bold text-blue-700 transition hover:border-blue-400 hover:bg-blue-50"
                  data-testid="tutor-call-replay-open"
                >
                  <History className="h-3.5 w-3.5" /> ▶ 다시 보기/듣기 (방금 통화 {lastReplay.turns.length}턴)
                </button>
              )}

              {/* 📞 예약 전화 */}
              <ScheduledCallCard
                assignment={assignment}
                adminMode={adminMode}
                assignLoading={assignLoading}
                callMinutes={callMinutes}
              />

              {/* 이번 상황 안내 */}
              <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-3">
                <p className="text-[11.5px] font-extrabold text-blue-800">{scenario.title} 목표</p>
                <p className="mt-0.5 break-keep text-[11.5px] leading-relaxed text-blue-900/80">{scenario.goal}</p>
                <p className="text-[10.5px] leading-relaxed text-blue-900/55">{scenario.goal_en}</p>
              </div>
            </div>

            {/* 오른쪽: 대화 */}
            <div className="flex min-h-[520px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-blue-600" />
                  <p className="text-[12.5px] font-extrabold text-slate-800">대화 기록</p>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">한국어 · English</span>
                </div>
                <div className="flex items-center gap-2">
                  <TrialBadge trial={trial} connected={aiStatus.connected} paidAccess={paidAccess} />
                  <button
                    type="button"
                    onClick={() => setCorrectionOpen((v) => !v)}
                    className={'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold transition ' + (correctionOpen ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500')}
                  >
                    <Wand2 className="h-3 w-3" /> 교정 카드
                  </button>
                  <button
                    type="button"
                    onClick={() => startScenario(scenarioId)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10.5px] font-bold text-slate-600 hover:bg-slate-200"
                  >
                    <RotateCcw className="h-3 w-3" /> 처음부터
                  </button>
                </div>
              </div>

              <div ref={listRef} className="max-h-[52vh] min-h-[320px] flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-4">
                {messages.map((m) => (
                  <MessageBubble
                    key={m.id}
                    message={m}
                    speaking={speaking}
                    onSpeak={() => { primeSpeech(); speak(m.ko); }}
                    onChip={(text) => { primeSpeech(); sendText(text); }}
                    onReplayCorrection={replayCorrection}
                    correctionOpen={correctionOpen}
                  />
                ))}
                {thinking && (
                  <div className="flex items-center gap-2 text-[11.5px] font-semibold text-slate-400">
                    <span className="flex gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300" style={{ animationDelay: '0ms' }} />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300" style={{ animationDelay: '120ms' }} />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300" style={{ animationDelay: '240ms' }} />
                    </span>
                    선생님이 답을 만들고 있어요
                  </div>
                )}
                {interim && !callActive && (
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-blue-50 px-3 py-2 text-[13px] text-blue-700">
                    {interim} <span className="text-[10px] text-blue-400">(듣는 중…)</span>
                  </div>
                )}
              </div>

              {notice && (
                <div className="mx-3 mb-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[11.5px] font-semibold text-amber-800">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {notice}
                </div>
              )}

              {/* 입력 — 무료 체험을 다 쓰면 잠기고 유료 플랜 안내로 바뀐다 */}
              {locked ? (
                <div className="border-t border-slate-100 bg-slate-50/70 p-3">
                  <PaywallCard
                    trial={trial}
                    isAdmin={isAdmin}
                    onReset={() => {
                      setTrial(resetTrialState(trial.limit));
                      setPaywallOpen(false);
                      limitNoticeRef.current = false;
                    }}
                  />
                </div>
              ) : (
              <form onSubmit={handleSubmit} className="border-t border-slate-100 bg-slate-50/70 p-2.5">
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => (listening ? stopListening() : startListening())}
                    className={'mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ' + (listening ? 'bg-sky-500 text-white' : 'bg-white text-blue-600 ring-1 ring-slate-200 hover:bg-blue-50')}
                    aria-label={listening ? '음성 인식 멈춤' : '음성으로 말하기'}
                  >
                    {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>
                  <input
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={interim || (callActive ? '통화 중에는 말로 답해 보세요 (입력도 가능)' : '한국어로 입력하거나 말하세요')}
                    lang="ko"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-800 outline-none transition placeholder:text-[12px] placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                  {listening && (
                    <button
                      type="button"
                      onClick={sendNow}
                      className="mb-0.5 h-10 shrink-0 rounded-xl bg-emerald-600 px-2.5 text-[11.5px] font-extrabold text-white transition hover:bg-emerald-500"
                      data-testid="tutor-mic-send-now"
                    >
                      말 끝
                    </button>
                  )}
                  <Button type="submit" disabled={!input.trim() || thinking} className="mb-0.5 h-10 rounded-xl bg-blue-600 px-3 text-sm font-bold text-white hover:bg-blue-700">
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
                <p className="mt-1.5 px-1 text-[10px] leading-relaxed text-slate-400">
                  팁: 짧게 말해도 괜찮아요. 생각보다 천천히 이어 말하면 다 들은 뒤에 한 문장으로 보내요. 급하면 [말 끝]을 누르세요.
                </p>
              </form>
              )}
            </div>
          </div>

          {/* 이용 안내 */}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <InfoCard
              icon={Languages}
              title="영어 해석이 함께 나와요"
              body="선생님의 모든 한국어 문장은 영어 뜻과 같이 표시됩니다. 추천 답변을 그대로 눌러 말해도 됩니다."
            />
            <InfoCard
              icon={Phone}
              title="예약하면 먼저 전화해요"
              body="매일·주 3회·원하는 요일과 시각을 정해 두면 민준 선생님이 먼저 전화합니다. 10초 테스트 전화로 바로 확인하세요."
            />
            <InfoCard
              icon={ShieldCheck}
              title="끊기지 않는 티키타카"
              body="스피커 잔향(자문자답)은 자동으로 걸러 내고, 무음·일시 오류로 통화가 끊기지 않습니다. 예약 통화는 5분 타이머로 마무리해요."
            />
          </div>

          <div className="mt-6 flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
            <div>
              <p className="text-sm font-extrabold text-slate-800">대화로 익힌 표현을 게임으로 확인해 볼까요?</p>
              <p className="text-[11.5px] text-slate-500">한국어 미로 방탈출에서 조사·문법·맞춤법 문제 191개가 기다리고 있어요.</p>
            </div>
            <Link to="/escape" className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:from-violet-500 hover:to-indigo-500">
              방탈출 도전 <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />

      {/* 🎥 화상통화 스테이지 — 통화 중에는 민준 선생님이 화면 가득, 입 모양은 실제 음성으로 움직인다 */}
      <VideoCallStage
        open={callActive && callStageOpen}
        onEnd={endCall}
        onMinimize={() => setCallStageOpen(false)}
        onSendNow={sendNow}
        onHoldStart={startHoldToTalk}
        onHoldEnd={endHoldToTalk}
        holdLabel="누르고 말하기"
        canSend={Boolean(callHeard) || callState === 'listening'}
        sendLabel="말 끝 · 보내기"
        avatar={(
          <KoreanTutorAvatar
            speaking={speaking}
            listening={avatarListening}
            thinking={thinking || callState === 'thinking'}
            energyRef={energyRef}
            name="민준 선생님"
            minimal
            className="h-full w-full rounded-3xl"
          />
        )}
        name="민준 선생님"
        subtitle="한국어 원어민 선생님 · 말이 끝나면 자동으로 들어오"
        energyRef={energyRef}
        speaking={speaking}
        listening={avatarListening}
        thinking={thinking || callState === 'thinking'}
        seconds={callElapsed}
        limitSeconds={remainingSec !== null ? callLimitMin * 60 : 0}
        engine={engineBadge === 'gemini' ? 'gemini' : 'local'}
        engineLabel="✨ 실시간 회화"
        localEngineLabel="내장 엔진"
        caption={speakLine.ko}
        captionKo={speakLine.en}
        heard={callHeard}
        micOn={sttReady}
        micLabel={sttReady ? '🎙 내 마이크 켜짐' : '마이크 미지원'}
        turns={messages.filter((m) => m.role === 'student').length}
        primaryColor="#10b981"
        labels={{
          speaking: '민준 선생님이 말하고 있어요',
          listening: '듣고 있어요 — 편하게 말해 보세요',
          thinking: '답을 생각하고 있어요…',
          heard: '내 말',
          end: '통화 종료',
          me: '나',
          minimize: '화면 접기 (통화는 계속)',
          tikitaka: '티키타카 진행 중',
          speakHint: '편하게 한국어로 말해 보세요. 다 들으면 선생님이 바로 답해요.',
          ready: '통화 중 · 말이 끝나면 자동으로 들어와요',
        }}
      />

      {/* 통화 대본 다시 보기/듣기 — 방금 통화(이 기기) */}
      <CallReplayModal
        open={replayOpen}
        onOpenChange={setReplayOpen}
        replay={lastReplay}
        title="▶ 다시 보기/듣기 — 방금 통화"
        audioUrl={callAudioUrl}
      />

      <PaywallModal
        open={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        trial={trial}
        isAdmin={isAdmin}
        onReset={() => {
          setTrial(resetTrialState(trial.limit));
          limitNoticeRef.current = false;
          setPaywallOpen(false);
        }}
      />
    </div>
  );
}

/* ✨ 교정 카드 — 주은 양 피드백: "어려운 설명 말고, 올바른 문장 1줄을 크게 보여 주고 한 번 읊어 줘" */
function CorrectionCard({ correction, original, messageId, onReplay }) {
  const corrected = String(correction?.corrected || '').trim();
  if (!corrected) return null;
  const said = String(original || '').trim();
  /* 💡 쉬운 이유 — 어려운 문법 용어(동사·목적어·조사·받침…)는 건너뛰고 아주 쉬운 한 줄만 보여 준다 */
  const reason = easyReasonOf(correction);
  return (
    <div className="mt-1.5 rounded-xl border-2 border-emerald-400 bg-white px-3 py-2.5 text-left shadow-sm" data-testid="tutor-correction">
      {said && (
        <p className="text-[11.5px] font-semibold text-rose-500" data-testid="tutor-correction-wrong">
          ❌ 내가 말한 것: <span className="line-through decoration-rose-400">{said}</span>
        </p>
      )}
      <p className="mt-1 text-[11px] font-extrabold text-emerald-700" data-testid="tutor-correction-label">
        ✅ 이렇게 말해요:
      </p>
      <p className="break-keep text-[18px] font-extrabold leading-snug text-emerald-800" data-testid="tutor-correction-sentence" lang="ko">
        {corrected}
      </p>
      {reason && (
        <p className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1 text-[12px] font-semibold leading-snug text-amber-800" data-testid="tutor-correction-reason">
          💡 쉬운 이유: {reason}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onReplay?.(corrected, false, messageId)}
          data-testid="tutor-correction-replay"
          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[12px] font-extrabold text-white transition hover:bg-emerald-500"
        >
          <Volume2 className="h-3.5 w-3.5" /> 다시 듣기
        </button>
        <button
          type="button"
          onClick={() => onReplay?.(corrected, true, messageId)}
          data-testid="tutor-correction-slow"
          className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-2.5 py-1.5 text-[12px] font-extrabold text-emerald-700 transition hover:bg-emerald-50"
        >
          🐢 천천히
        </button>
      </div>
    </div>
  );
}

function MessageBubble({ message, speaking, onSpeak, onChip, onReplayCorrection, correctionOpen }) {
  if (message.role === 'learner') {
    const c = message.correction;
    return (
      <div className="ml-auto max-w-[92%] sm:max-w-[85%]">
        <div className="rounded-2xl rounded-br-sm bg-blue-600 px-3.5 py-2.5 text-[13.5px] font-medium leading-relaxed text-white shadow-sm">
          {message.fromVoice && <Mic className="mr-1 inline h-3 w-3 opacity-70" />}
          {message.ko}
        </div>
        {correctionOpen && c && c.corrected && (
          <CorrectionCard
            correction={c}
            original={message.ko}
            messageId={message.id}
            onReplay={onReplayCorrection}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[95%] sm:max-w-[88%]">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-[13px] text-white shadow-sm">
          민
        </span>
        <div className="min-w-0">
          <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
            <p className="break-keep text-[14px] font-semibold leading-relaxed text-slate-900">{message.ko}</p>
            {message.en && <p className="mt-1 break-keep text-[11.5px] leading-relaxed text-slate-500">{message.en}</p>}
            <button
              type="button"
              onClick={onSpeak}
              className={'mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition ' + (speaking ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500 hover:bg-slate-200')}
            >
              <Volume2 className="h-3 w-3" /> 다시 듣기
            </button>
            {message.source === 'gemini' && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white" data-testid="tutor-msg-engine">
                <Sparkles className="h-2.5 w-2.5" /> 실시간 AI 티키타카
              </span>
            )}
            {message.source === 'local' && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                내장 엔진
              </span>
            )}
          </div>
          {message.fix && (
            <div className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-2.5 py-1.5">
              <p className="text-[11px] font-bold text-amber-900">
                ✏️ 선생님이 다듬은 문장:{' '}
                <span className="font-extrabold text-emerald-700">{message.fix.corrected}</span>
              </p>
              {message.fix.issues?.length > 0 && (
                <ul className="mt-0.5 space-y-0.5">
                  {message.fix.issues.map((issue, i) => (
                    <li key={`${issue.from}-${i}`} className="text-[10.5px] leading-relaxed text-amber-900/90">
                      <span className="rounded bg-white px-1 font-bold text-rose-600">{issue.from}</span>
                      {' → '}
                      <span className="rounded bg-white px-1 font-bold text-emerald-700">{issue.to}</span>
                      {issue.why ? ` · ${issue.why}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {message.praise && <p className="mt-1 px-1 text-[10.5px] font-semibold text-emerald-600">{message.praise}</p>}
          {message.tip && <p className="mt-0.5 px-1 text-[10.5px] leading-relaxed text-amber-700">💡 {message.tip}</p>}
        </div>
      </div>
      {message.chips?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-9">
          {message.chips.map((chip) => (
            <button
              key={chip.ko}
              type="button"
              onClick={() => onChip(chip.ko)}
              className="group rounded-full border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-left text-[11.5px] font-semibold text-blue-800 transition hover:border-blue-400 hover:bg-blue-100"
              title={chip.en}
            >
              {chip.ko}
              {chip.en ? (
                <span className="ml-1 hidden text-[10px] font-normal text-blue-500 sm:inline">· {chip.en}</span>
              ) : null}
              <Play className="ml-1 inline h-2.5 w-2.5 opacity-40 group-hover:opacity-90" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TrialBadge({ trial, connected, paidAccess = false }) {
  const { t } = useI18n();
  if (paidAccess) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white" data-testid="tutor-paid-badge">
        <ShieldCheck className="h-3 w-3" /> 배정 · 무제한
      </span>
    );
  }
  if (!connected) return null;
  const limit = Math.max(1, Number(trial?.limit) || 5);
  const remaining = Math.max(0, Number.isFinite(Number(trial?.remaining)) ? Number(trial.remaining) : limit);
  const done = remaining <= 0;
  return (
    <span
      className={
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ' +
        (done ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200')
      }
      title={done ? t('p7.aiTutor.trial.limitBody') : t('p7.aiTutor.trial.badgeLeft', { remaining, limit })}
    >
      <Sparkles className="h-3 w-3" />
      {done ? t('p7.aiTutor.trial.badgeDone') : t('p7.aiTutor.trial.badgeLeft', { remaining, limit })}
    </span>
  );
}

/** 무료 체험 종료 — 입력 영역에 남는 안내 카드 */
function PaywallCard({ trial, isAdmin = false, onReset }) {
  const { t } = useI18n();
  const limit = Math.max(1, Number(trial?.limit) || 5);
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5">
      <p className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-amber-900">
        <Lock className="h-4 w-4" /> {t('p7.aiTutor.trial.limitTitle', { limit })}
      </p>
      <p className="mt-1 break-keep text-[11.5px] leading-relaxed text-amber-900/85">{t('p7.aiTutor.trial.limitBody')}</p>
      <p className="mt-1 break-keep text-[11px] leading-relaxed text-amber-800/70">{t('p7.aiTutor.trial.limitHint')}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Link
          to="/premium"
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-[12px] font-extrabold text-white transition hover:bg-amber-500"
        >
          <CreditCard className="h-3.5 w-3.5" /> {t('p7.aiTutor.trial.planCta')}
        </Link>
        <Link
          to="/support"
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-[12px] font-bold text-amber-800 transition hover:bg-amber-100"
        >
          <MessageCircle className="h-3.5 w-3.5" /> {t('p7.aiTutor.trial.contactCta')}
        </Link>
        {isAdmin && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold text-amber-700/70 underline"
          >
            <RotateCcw className="h-3 w-3" /> 체험 {limit}회 초기화(관리자)
          </button>
        )}
      </div>
    </div>
  );
}

/** 무료 체험 종료 — 입력·통화를 눌렀을 때 띄우는 모달 */
function PaywallModal({ open, onClose, trial, isAdmin = false, onReset }) {
  const { t } = useI18n();

  // Esc 키 / 모달 바깥(오버레이) 클릭으로도 닫히게 한다.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  const limit = Math.max(1, Number(trial?.limit) || 5);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t('p7.aiTutor.trial.limitTitle', { limit })}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Lock className="h-5 w-5" />
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('p7.aiTutor.trial.notNow')}
            className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <h2 className="mt-2 break-keep text-base font-extrabold text-slate-900">
          {t('p7.aiTutor.trial.limitTitle', { limit })}
        </h2>
        <p className="mt-1.5 break-keep text-[12.5px] leading-relaxed text-slate-600">{t('p7.aiTutor.trial.limitBody')}</p>
        <p className="mt-1 break-keep text-[11.5px] leading-relaxed text-slate-500">{t('p7.aiTutor.trial.limitHint')}</p>
        <div className="mt-4 flex flex-col gap-2">
          <Link
            to="/premium"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-amber-500"
          >
            <CreditCard className="h-4 w-4" /> {t('p7.aiTutor.trial.planCta')}
          </Link>
          <Link
            to="/support"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <MessageCircle className="h-4 w-4" /> {t('p7.aiTutor.trial.contactCta')}
          </Link>
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-[12px] font-bold text-slate-500 hover:bg-slate-50">
            {t('p7.aiTutor.trial.notNow')}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center gap-1 rounded-xl px-4 py-2 text-[11px] font-bold text-amber-700 underline"
            >
              <RotateCcw className="h-3 w-3" /> 체험 {limit}회 초기화(관리자)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoCard({ icon: Icon, title, body }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
      <p className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-slate-800">
        <Icon className="h-4 w-4 text-blue-600" /> {title}
      </p>
      <p className="mt-1 break-keep text-[11.5px] leading-relaxed text-slate-500">{body}</p>
    </div>
  );
}
