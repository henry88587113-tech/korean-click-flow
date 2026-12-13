import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Bot, CheckCircle2, ChevronRight, CreditCard, Info, Languages, Loader2, Lock, MessageSquare,
  Mic, MicOff, MessageCircle, PhoneOff, Play, RotateCcw, Send, Sparkles, Square, Volume2, VolumeX, Wand2, X,
} from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import KoreanTutorAvatar from '@/components/ai-tutor/KoreanTutorAvatar';
import { Button } from '@/components/ui/button';
import {
  TUTOR_ENGINE_STATUS, TUTOR_SCENARIOS, analyzeKorean, buildOpening, buildTutorTurn, externalEngineAdapter,
  getScenario, loadTutorHistory, recordTutorTurn, resetTutorHistory,
} from '@/lib/koreanTutorEngine';
import { getGeminiStatus, loadTrialState, reasonMessage, resetTrialState } from '@/lib/geminiTutor';
import { useI18n } from '@/i18n/I18nContext';
import { useAuth } from '@/lib/AuthContext';
import { isAdminEmail } from '@/lib/firebase';
import {
  createRecognizer, primeSpeech, recognitionSupported, speakTutor, stopTutorSpeech, TUTOR_VOICE_KO, ttsSupported,
} from '@/lib/koreanSpeech';

/**
 * AiTutorPage — 외국인 한국어 학습자를 위한 실시간 AI 아바타 대화 (/ai-tutor)
 *
 *  · 왼쪽(모바일 위): 사람 선생님 아바타 '하늘' + 통화 컨트롤
 *  · 오른쪽(모바일 아래): 대화 기록 · 교정 카드 · 추천 문장 · 텍스트 입력
 *  · 음성은 성우 음성(younggo-voice-api · Edge-TTS, 한국어 '선희' ko-KR-SunHiNeural)으로 읽는다.
 *    네트워크 오류·타임아웃이면 브라우저 내장 음성(ko-KR)으로 자동 폴백한다(음성 요금 0원).
 *  · 대화는 실시간 Gemini(gemini-3.5-flash-lite)가 먼저 받아치고, 무료 체험 5회를 다 쓰거나
 *    호출이 실패하면 브라우저 내장 한국어 엔진으로 끊김 없이 이어진다.
 *  · 통화 모드에서는 선생님이 말을 마치면 자동으로 듣기 시작한다(핸즈프리).
 */

const TEMP_LABEL = { intro: '첫 만남', cafe: '주문', direction: '이동', topik: '시험', daily: '일상', free: '자유' };

let msgSeq = 0;
const nextId = () => {
  msgSeq += 1;
  return `m${Date.now().toString(36)}${msgSeq}`;
};

function tutorMessage(opening) {
  return { id: nextId(), role: 'tutor', ko: opening.ko, en: opening.en, chips: opening.chips || [] };
}

export default function AiTutorPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isAdmin = isAdminEmail(user?.email);
  const [scenarioId, setScenarioId] = useState('intro');
  const [messages, setMessages] = useState(() => [tutorMessage(buildOpening('intro'))]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('text'); // text | call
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

  const messagesRef = useRef(messages);
  const limitNoticeRef = useRef(false);
  const prevRemainingRef = useRef(null);
  const energyRef = useRef(0);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const recRef = useRef(null);
  const speakRef = useRef(null);
  const startListeningRef = useRef(() => {});
  const modeRef = useRef(mode);
  const busyRef = useRef(false);
  const restartTimer = useRef(0);
  const mountedRef = useRef(true);

  const scenario = useMemo(() => getScenario(scenarioId), [scenarioId]);
  const turnCount = useMemo(() => messages.filter((m) => m.role === 'learner').length, [messages]);
  // 무료 AI 체험을 다 쓰면 입력·통화를 잠그고 유료 플랜 안내를 띄운다
  const locked = Number(trial.remaining) <= 0;
  const ttsReady = ttsSupported();
  const sttReady = recognitionSupported();

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  // 체험이 방금 0이 되었을 때만 유료 전환 안내를 자동으로 띄운다(이미 0인 재방문은 카드만 보여 준다)
  useEffect(() => {
    const prev = prevRemainingRef.current;
    prevRemainingRef.current = trial.remaining;
    if (prev !== null && prev > 0 && Number(trial.remaining) <= 0) setPaywallOpen(true);
  }, [trial.remaining]);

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

  const stopListening = useCallback(() => {
    window.clearTimeout(restartTimer.current);
    try { recRef.current?.stop(); } catch (e) { /* noop */ }
    setListening(false);
    setInterim('');
  }, []);

  const speak = useCallback((text, onDone) => {
    if (!text) {
      onDone?.();
      return;
    }
    try { recRef.current?.stop(); } catch (e) { /* noop */ }
    setListening(false);
    window.clearTimeout(restartTimer.current);
    speakRef.current?.cancel?.();
    setSpeaking(true);
    const handle = speakTutor({
      text,
      lang: 'ko-KR',
      voice: TUTOR_VOICE_KO, // 아바타 '하늘' — ko-KR-SunHiNeural
      rate: 0.94,
      onEnergy: (energy) => { energyRef.current = energy; },
      onEngine: (engine) => { if (mountedRef.current) setVoiceEngine(engine); },
      onEnd: () => {
        if (!mountedRef.current) return;
        setSpeaking(false);
        energyRef.current = 0;
        onDone?.();
      },
    });
    speakRef.current = handle;
  }, []);

  const stopSpeaking = useCallback(() => {
    speakRef.current?.cancel?.();
    speakRef.current = null;
    stopTutorSpeech();
    setSpeaking(false);
    energyRef.current = 0;
  }, []);

  /** AI 발화가 끝난 뒤 200ms 쉬었다가 다시 듣기 시작 — 오디오 잔향으로 자기 목소리를 인식하지 않게 */
  const resumeListeningSoon = useCallback(() => {
    window.clearTimeout(restartTimer.current);
    restartTimer.current = window.setTimeout(() => {
      restartTimer.current = 0;
      if (!mountedRef.current || modeRef.current !== 'call') return;
      startListeningRef.current?.();
    }, 220);
  }, []);

  /** 학습자 발화 처리 — 실시간 AI(Gemini) 응답, 실패·한도 초과 시 내장 엔진으로 폴백 */
  const sendText = useCallback((raw, { fromVoice = false } = {}) => {
    const text = String(raw || '').trim();
    if (locked) {
      setPaywallOpen(true);
      return;
    }
    if (!text || busyRef.current) return;
    busyRef.current = true;
    stopListening();
    stopSpeaking();
    setNotice('');
    setInput('');

    const analysis = analyzeKorean(text, { scenarioId });
    const hasIssues = analysis.issues.length > 0;
    const learnerMsg = {
      id: nextId(),
      role: 'learner',
      ko: text,
      fromVoice,
      correction: hasIssues || analysis.tips.length
        ? {
            corrected: hasIssues ? analysis.corrected : '',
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
    setThinking(true);

    const startedAt = Date.now();
    (async () => {
      const remote = await externalEngineAdapter({
        scenarioTitle: scenario.title,
        level: scenario.level,
        history: historyForAi,
        userText: text,
      }).catch(() => ({ ok: false, reason: 'network' }));
      // 답이 빨리 와도 '답을 만들고 있어요' 표시를 잠깐 유지한다
      const rest = 620 - (Date.now() - startedAt);
      if (rest > 0) await new Promise((r) => window.setTimeout(r, rest));
      if (!mountedRef.current) return;

      const turnIndex = turnCount + 1;
      const local = buildTutorTurn({ scenarioId, turnIndex, userText: text, analysis });
      let tutorMsg;

      if (remote?.ok) {
        const correctedKo = remote.corrected && remote.corrected !== analysis.corrected ? remote.corrected : '';
        tutorMsg = {
          id: nextId(),
          role: 'tutor',
          ko: remote.ko,
          en: remote.en || local.en,
          chips: remote.chips?.length ? remote.chips : local.chips,
          praise: hasIssues || analysis.isEnglish ? local.praise : null,
          tip: remote.tip || null,
          fix: correctedKo && remote.issues?.length ? { corrected: correctedKo, issues: remote.issues } : null,
          source: 'gemini',
        };
        if (remote.trial) setTrial(remote.trial);
      } else {
        tutorMsg = {
          id: nextId(),
          role: 'tutor',
          ko: local.ko,
          en: local.en,
          chips: local.chips || [],
          praise: hasIssues || analysis.isEnglish ? local.praise : null,
          tip: hasIssues ? null : local.tip,
          fix: null,
          source: 'local',
        };
        if (remote?.trial) setTrial(remote.trial);
        if (remote?.reason === 'limit_reached') {
          if (!limitNoticeRef.current) {
            limitNoticeRef.current = true;
            setNotice(reasonMessage('limit_reached'));
          }
        } else if (remote?.reason && remote.reason !== 'not_configured') {
          setNotice(reasonMessage(remote.reason));
        }
      }

      setMessages((prev) => [...prev, tutorMsg]);
      setThinking(false);
      setHistory(recordTutorTurn({ scenarioId, corrected: analysis.hasIssues || Boolean(tutorMsg.fix) }));
      busyRef.current = false;
      const shouldSpeak = autoSpeak || modeRef.current === 'call';
      if (shouldSpeak) {
        speak(tutorMsg.ko, () => {
          if (modeRef.current === 'call') resumeListeningSoon();
        });
      }
    })();
  }, [autoSpeak, locked, resumeListeningSoon, scenario, scenarioId, speak, stopListening, stopSpeaking, turnCount]);

  /** 듣기 시작 — 통화 모드 핸즈프리 */
  const startListening = useCallback(() => {
    if (locked) {
      setPaywallOpen(true);
      return;
    }
    if (!sttReady) {
      setNotice('이 브라우저는 음성 인식을 지원하지 않아요. 아래 입력창에 한국어로 써 주세요.');
      inputRef.current?.focus();
      return;
    }
    if (speaking || thinking || busyRef.current) return;
    try { recRef.current?.stop(); } catch (e) { /* noop */ }
    const rec = createRecognizer({
      continuous: false,
      onResult: (text, isFinal) => {
        if (!mountedRef.current) return;
        setInterim(text);
        if (isFinal && text.trim()) {
          setInterim('');
          sendText(text, { fromVoice: true });
        }
      },
      onEnd: () => {
        if (!mountedRef.current) return;
        setListening(false);
        setInterim('');
      },
      onError: (message) => {
        if (!mountedRef.current) return;
        setListening(false);
        setInterim('');
        setNotice(message);
      },
    });
    if (!rec) return;
    recRef.current = rec;
    try {
      primeSpeech();
      rec.start();
      setListening(true);
      setNotice('');
    } catch (e) {
      setNotice('마이크를 켜지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    }
  }, [locked, sendText, speaking, sttReady, thinking]);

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
    if (modeRef.current === 'call' || autoSpeak) {
      primeSpeech();
      window.setTimeout(() => speak(next.opener, () => {
        if (modeRef.current === 'call') resumeListeningSoon();
      }), 120);
    }
  }, [autoSpeak, resumeListeningSoon, speak, stopListening, stopSpeaking]);

  const enterCallMode = useCallback(() => {
    if (locked) {
      setPaywallOpen(true);
      return;
    }
    setMode('call');
    modeRef.current = 'call';
    primeSpeech();
    const lastTutor = [...messages].reverse().find((m) => m.role === 'tutor');
    if (lastTutor) speak(lastTutor.ko, () => resumeListeningSoon());
    else startListeningRef.current?.();
  }, [messages, resumeListeningSoon, speak]);

  const exitCallMode = useCallback(() => {
    setMode('text');
    modeRef.current = 'text';
    stopListening();
    stopSpeaking();
  }, [stopListening, stopSpeaking]);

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

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <main>
        {/* 히어로 */}
        <section className="relative overflow-hidden bg-gradient-to-br from-blue-700 via-indigo-700 to-violet-800 pb-10 pt-9 text-white">
          <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 right-0 h-80 w-80 rounded-full bg-amber-300/20 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-4">
            <nav className="flex items-center gap-1 text-xs text-blue-100/80">
              <Link to="/" className="hover:text-white">홈</Link>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-white">AI 한국어 아바타 대화</span>
            </nav>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" /> NEW · 실시간 AI 아바타
              </span>
              <span className="rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-100">무료 체험 {trial.limit}회</span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-blue-50">음성 통화 + 텍스트</span>
            </div>
            <h1 className="mt-4 break-keep text-3xl font-extrabold leading-tight md:text-4xl">
              한국어 선생님과 <span className="bg-gradient-to-r from-amber-300 to-yellow-200 bg-clip-text text-transparent">지금 바로 대화</span>
            </h1>
            <p className="mt-3 max-w-2xl break-keep text-sm leading-relaxed text-blue-50 md:text-base">
              자기소개부터 카페 주문, 길 묻기, TOPIK 말하기까지. 말하면 선생님이 발음·조사·높임말을 바로 고쳐 주고,
              다음 질문으로 대화를 이어 줍니다. 영어 해석이 함께 나와서 처음 배우는 분도 멈추지 않아요.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-[11.5px] text-blue-100/85">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1"><Mic className="h-3.5 w-3.5" /> {sttReady ? '음성 인식 사용 가능' : '음성 인식 미지원 브라우저'}</span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1"><Volume2 className="h-3.5 w-3.5" /> {ttsReady ? '한국어 음성 읽기 사용 가능' : '음성 읽기 미지원 브라우저'}</span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1"><Bot className="h-3.5 w-3.5" /> {aiStatus.connected ? `Gemini 실시간 대화 · ${t('p7.aiTutor.trial.badgeLeft', { remaining: trial.remaining, limit: trial.limit })}` : TUTOR_ENGINE_STATUS.short}</span>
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
                  listening={listening}
                  thinking={thinking}
                  energyRef={energyRef}
                  compact
                  className="aspect-[4/4.4] w-full shadow-xl shadow-slate-900/10"
                  subtitle={mode === 'call' ? '통화 중 · 말이 끝나면 자동으로 들어요' : '한국어 원어민 선생님 · 언제나 여기 있어요'}
                  topRight={
                    <span className="rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-bold text-white/80 backdrop-blur">
                      {TEMP_LABEL[scenario.id]}
                    </span>
                  }
                />
                {thinking && (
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
                  {voiceEngine === 'browser' ? '내장 음성(자동 폴백)' : '성우 음성 · 하늘'}
                </span>
                <span className="truncate text-[10px] font-semibold text-slate-400">
                  {voiceEngine === 'browser' ? '네트워크 지연 시 자동 전환' : 'ko-KR 선희 · 실시간 MP3'}
                </span>
              </div>

              {/* 통화 컨트롤 */}
              {mode === 'call' ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-[12px] font-extrabold text-emerald-700">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> 음성 통화 중
                    </p>
                    <span className="font-mono text-[11px] font-bold text-slate-400">{turnCount}턴</span>
                  </div>
                  <div className="mt-2 min-h-[54px] rounded-xl bg-slate-900 px-3 py-2 text-[12px] font-medium text-white/90">
                    {interim ? (
                      <span className="text-emerald-300">{interim}</span>
                    ) : speaking ? (
                      <span className="text-white/60">선생님이 말하고 있어요…</span>
                    ) : listening ? (
                      <span className="text-sky-300">듣고 있어요. 편하게 말해 보세요.</span>
                    ) : (
                      <span className="text-white/50">마이크 버튼을 누르거나, 선생님이 말을 마치면 자동으로 들어요.</span>
                    )}
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (listening ? stopListening() : startListening())}
                      className={
                        'flex h-12 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition ' +
                        (listening ? 'bg-sky-500 text-white hover:bg-sky-400' : 'bg-blue-600 text-white hover:bg-blue-500')
                      }
                    >
                      {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                      {listening ? '듣는 중… (눌러서 멈춤)' : '말하기'}
                    </button>
                    <button
                      type="button"
                      onClick={stopSpeaking}
                      disabled={!speaking}
                      className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                      aria-label="선생님 말 멈추기"
                    >
                      <Square className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={exitCallMode}
                      className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500 text-white transition hover:bg-rose-400"
                      aria-label="통화 끝내기"
                    >
                      <PhoneOff className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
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
                  >
                    {locked ? <Lock className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    {locked ? t('p7.aiTutor.trial.lockedCall') : '음성 통화로 시작하기'}
                  </button>
                  <p className="mt-1.5 text-center text-[10.5px] leading-relaxed text-slate-500">
                    {locked ? t('p7.aiTutor.trial.limitBody') : '핸즈프리로 대화해요. 선생님이 말을 마치면 자동으로 듣습니다.'}
                  </p>
                  <div className="mt-2 flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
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
                  <TrialBadge trial={trial} connected={aiStatus.connected} />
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
                {interim && mode === 'text' && (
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
                    placeholder={interim || '한국어로 입력하거나 마이크를 눌러 말하세요'}
                    lang="ko"
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                  <Button type="submit" disabled={!input.trim() || thinking} className="mb-0.5 h-10 rounded-xl bg-blue-600 px-3 text-sm font-bold text-white hover:bg-blue-700">
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
                <p className="mt-1.5 px-1 text-[10px] leading-relaxed text-slate-400">
                  팁: 짧게 말해도 괜찮아요. 선생님이 고쳐 주고 다음 질문을 이어 갑니다. (자동번역·자동번역 확장은 꺼 두세요)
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
              icon={Wand2}
              title="조사·높임말·철자를 바로 교정"
              body="은/는, 이/가, 을/를 같은 조사와 자주 틀리는 철자를 받침 규칙으로 잡아 줍니다. 틀린 부분과 이유를 함께 보여 줘요."
            />
            <InfoCard
              icon={Bot}
              title="무료 체험 · 설치 없이"
              body={`${TUTOR_ENGINE_STATUS.detail} 앱으로 설치하면 홈 화면에서 바로 열 수 있어요.`}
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

function MessageBubble({ message, speaking, onSpeak, onChip, correctionOpen }) {
  if (message.role === 'learner') {
    const c = message.correction;
    return (
      <div className="ml-auto max-w-[92%] sm:max-w-[85%]">
        <div className="rounded-2xl rounded-br-sm bg-blue-600 px-3.5 py-2.5 text-[13.5px] font-medium leading-relaxed text-white shadow-sm">
          {message.fromVoice && <Mic className="mr-1 inline h-3 w-3 opacity-70" />}
          {message.ko}
        </div>
        {correctionOpen && c && (
          <div className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2">
            {c.corrected && c.issues?.length > 0 && (
              <p className="text-[12px] font-semibold text-amber-900">
                <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />
                이렇게 말하면 더 자연스러워요:{' '}
                <span className="font-extrabold text-emerald-700">{c.corrected}</span>
              </p>
            )}
            {c.issues?.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {c.issues.map((issue, i) => (
                  <li key={`${issue.from}-${i}`} className="text-[11px] leading-relaxed text-amber-900/90">
                    <span className="rounded bg-white px-1 font-bold text-rose-600">{issue.from}</span>
                    {' → '}
                    <span className="rounded bg-white px-1 font-bold text-emerald-700">{issue.to}</span>
                    {' · '}
                    {issue.why}
                  </li>
                ))}
              </ul>
            )}
            {c.tips?.map((tip, i) => (
              <p key={i} className="mt-1 text-[11px] leading-relaxed text-amber-800/90">💡 {tip}</p>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[95%] sm:max-w-[88%]">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-[13px] text-white shadow-sm">
          하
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
              <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                <Sparkles className="h-2.5 w-2.5" /> Gemini 실시간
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
              <span className="ml-1 hidden text-[10px] font-normal text-blue-500 sm:inline">· {chip.en}</span>
              <Play className="ml-1 inline h-2.5 w-2.5 opacity-40 group-hover:opacity-90" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TrialBadge({ trial, connected }) {
  const { t } = useI18n();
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
  if (!open) return null;
  const limit = Math.max(1, Number(trial?.limit) || 5);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t('p7.aiTutor.trial.limitTitle', { limit })}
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
