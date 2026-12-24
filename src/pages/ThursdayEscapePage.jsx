import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import {
  ESCAPE_SET_MAX,
  gradeThursdayQuestion,
  normalizeThursdayCode,
  rankThursdayPlayers,
  scoreForCorrect,
  slotById,
} from "@/lib/thursdayEscape";
import {
  finishThursdayPlayer,
  getThursdayRoom,
  joinThursdayRoom,
  saveThursdayProgress,
} from "@/lib/thursdayEscapeService";
import { appendLearningLog } from "@/lib/autoStudyService";
import { kstDay, normalizeLogEntry } from "@/lib/autoStudy";

const PID_KEY = "kcf.thursday_escape_pid.v1";
const NAME_KEY = "kcf.thursday_escape_name.v1";

function getPid(rotate = false) {
  try {
    if (!rotate) {
      const saved = localStorage.getItem(PID_KEY);
      if (saved) return saved;
    }
    const pid = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(PID_KEY, pid);
    return pid;
  } catch (e) {
    return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }
}

function fmtMs(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * 🚪 목요일 방탈출 학생 화면 (#/thursday-escape?room=CODE&lang=ko)
 *   · 강사가 연 방(최대 5문항)에 이름만 넣고 입장 → 4지선다·타이핑·문장 나열 풀기
 *   · 답할 때마다 내 진행도 저장(출석) · 완주하면 점수·시간 기록(열공 랭킹)
 *   · 로그인 학생은 learning_logs 에도 자동 합산
 */
export default function ThursdayEscapePage() {
  const [searchParams] = useSearchParams();
  const code = normalizeThursdayCode(searchParams.get("room") || "");
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();

  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState("join"); // join | playing | done | ended | notfound
  const [pid, setPid] = useState(() => getPid(false));
  const [name, setName] = useState(() => {
    try { return localStorage.getItem(NAME_KEY) || ""; } catch (e) { return ""; }
  });
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [player, setPlayer] = useState(null);
  const [qIndex, setQIndex] = useState(0);
  const [selected, setSelected] = useState("");
  const [input, setInput] = useState("");
  const [picked, setPicked] = useState([]);
  const [feedback, setFeedback] = useState(null); // { ok, answer }
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { correct, total, score, durationMs }
  const startMsRef = useRef(0);

  useEffect(() => {
    if (!name && isAuthenticated && user?.full_name && user.full_name !== user.email) setName(String(user.full_name).slice(0, 20));
  }, [name, isAuthenticated, user]);

  const refresh = useCallback(async () => {
    setError("");
    if (!code) {
      setLoading(false);
      setRoom(null);
      setPhase("notfound");
      return;
    }
    setLoading(true);
    try {
      const r = await getThursdayRoom(code);
      setRoom(r);
      if (!r) {
        setPhase("notfound");
      } else if (r.status === "ended") {
        setPhase("ended");
      } else {
        const me = r.players[pid];
        if (me && me.finishedAt) {
          setResult({ correct: me.correct, total: me.total || r.questions.length, score: me.score, durationMs: me.durationMs });
          setPhase("done");
        } else if (me) {
          setPlayer(me);
          setQIndex(Math.min(me.answered || 0, Math.max(0, r.questions.length - 1)));
          setPhase("playing");
        } else {
          setPhase("join");
        }
      }
    } catch (e) {
      setPhase("notfound");
    } finally {
      setLoading(false);
    }
  }, [code, pid]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // 방이 열려 있는 동안 상태 폴링(강사가 종료하면 알려 준다)
  useEffect(() => {
    if (!code || phase === "notfound" || phase === "join") return undefined;
    const timer = setInterval(async () => {
      const r = await getThursdayRoom(code);
      if (r) {
        setRoom(r);
        if (r.status === "ended" && phase !== "done") setPhase("ended");
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [code, phase]);

  const questions = room?.questions || [];
  const question = questions[qIndex] || null;
  const slot = slotById(room?.slot || "beginner");
  const chips = useMemo(() => (question ? (question.tokens || []).map((token, i) => ({ token, key: `${i}:${token}` })) : []), [question]);
  const usedKeys = useMemo(() => new Set(picked.map((p) => p.key)), [picked]);
  const available = chips.filter((c) => !usedKeys.has(c.key));

  const handleJoin = async () => {
    if (joining) return;
    const nick = name.trim();
    if (!nick) return;
    setJoining(true);
    setError("");
    try {
      try { localStorage.setItem(NAME_KEY, nick); } catch (e) { /* noop */ }
      const res = await joinThursdayRoom(code, { pid, name: nick, uid: isAuthenticated ? user?.id || "" : "" });
      if (!res.ok) {
        setError(res.error === "ended" ? t("p16.thuEscape.endedDesc") : t("p16.thuEscape.joinError"));
        if (res.error === "ended") setPhase("ended");
        return;
      }
      setRoom(res.room);
      setPlayer(res.player);
      setQIndex(Math.min(res.player.answered || 0, Math.max(0, (res.room.questions || []).length - 1)));
      startMsRef.current = Date.now();
      setPhase("playing");
    } finally {
      setJoining(false);
    }
  };

  const submitAnswer = (value) => {
    if (!question || feedback || busy) return;
    const ok = gradeThursdayQuestion(question, value);
    setFeedback({ ok, answer: question.answer });
  };

  const nextQuestion = async () => {
    if (!feedback || !question || busy) return;
    setBusy(true);
    const wasCorrect = feedback.ok;
    const nextCorrect = (player?.correct || 0) + (wasCorrect ? 1 : 0);
    const nextAnswered = (player?.answered || 0) + 1;
    const total = questions.length || ESCAPE_SET_MAX;
    const score = scoreForCorrect(nextCorrect);
    const nextPlayer = {
      ...(player || {}),
      pid,
      name: name.trim() || player?.name || "Guest",
      uid: isAuthenticated ? user?.id || "" : "",
      total,
      answered: nextAnswered,
      correct: nextCorrect,
      score,
      progress: Math.min(1, nextAnswered / Math.max(1, total)),
      lastCorrect: wasCorrect,
    };
    setPlayer(nextPlayer);

    if (nextAnswered >= total) {
      const durationMs = Math.max(1000, Date.now() - (startMsRef.current || Number(nextPlayer.joinedAt) || Date.now()));
      await finishThursdayPlayer(code, pid, { correct: nextCorrect, total, durationMs, name: nextPlayer.name, uid: nextPlayer.uid });
      if (isAuthenticated && user?.id) {
        const entry = normalizeLogEntry({
          id: `thu:${room?.weekStart || kstDay()}:${room?.slot || "beginner"}:${user.id}`,
          at: new Date().toISOString(),
          date: kstDay(),
          source: "game",
          game: "thursday_escape",
          area: "",
          level: room?.slot === "intermediate" ? "intermediate" : "beginner",
          total,
          correct: nextCorrect,
          accuracy: total ? Math.round((nextCorrect / total) * 100) : 0,
          score: Math.round((nextCorrect / Math.max(1, total)) * 100),
          minutes: Math.max(1, Math.round(durationMs / 60000)),
        });
        if (entry) await appendLearningLog(user.id, entry).catch(() => null);
      }
      setResult({ correct: nextCorrect, total, score, durationMs });
      setPhase("done");
      getThursdayRoom(code).then((r) => { if (r) setRoom(r); }).catch(() => {});
      setBusy(false);
      return;
    }

    await saveThursdayProgress(code, pid, { ...nextPlayer, answered: nextAnswered });
    setQIndex(nextAnswered);
    setSelected("");
    setInput("");
    setPicked([]);
    setFeedback(null);
    setBusy(false);
  };

  const ranking = useMemo(() => rankThursdayPlayers(room?.players || {}), [room]);
  const myRank = ranking.findIndex((p) => p.pid === pid) + 1;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#070d1c] text-white">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-8 md:py-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/my-learning" className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-black text-white/80 hover:bg-white/20">
            ← {t("p16.thuEscape.backMyLearning")}
          </Link>
          {code ? <span className="rounded-full bg-white/10 px-3 py-1 font-mono text-xs font-black tracking-widest text-amber-200">ROOM {code}</span> : null}
        </div>

        <div className="mt-4 text-center">
          <h1 className="text-2xl font-black tracking-tight md:text-3xl">🚪 {t("p16.thuEscape.title")}</h1>
          <p className="mt-2 break-keep text-sm font-semibold text-indigo-100/80">
            {room ? `${slot.emoji} ${t("p16.thuEscape.title")} · ${t(room.slot === "intermediate" ? "p16.thuEscape.slotIntermediate" : "p16.thuEscape.slotBeginner")} · ${slot.timeLabel}` : t("p16.thuEscape.subtitle")}
          </p>
        </div>

        {loading ? (
          <div data-testid="thu-loading" className="mt-8 rounded-3xl border border-white/10 bg-white/5 p-6 text-center text-sm font-bold text-white/70">
            {t("p16.thuEscape.loading")}
          </div>
        ) : null}

        {!loading && phase === "notfound" ? (
          <div data-testid="thu-notfound" className="mt-8 rounded-3xl border border-amber-300/40 bg-amber-400/10 p-6 text-center">
            <p className="text-3xl">🚪</p>
            <p className="mt-2 text-lg font-black text-amber-200">{code ? t("p16.thuEscape.waitingTitle") : t("p16.thuEscape.notFoundTitle")}</p>
            <p className="mt-2 break-keep text-sm font-semibold text-white/70">{t("p16.thuEscape.waitingDesc")}</p>
            {code ? <p className="mt-2 font-mono text-xs font-bold text-white/50">{code}</p> : null}
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" data-testid="thu-refresh" onClick={refresh} className="min-h-[48px] rounded-2xl bg-amber-500 px-5 text-sm font-black text-white">🔄 {t("p16.thuEscape.refresh")}</button>
              <Link to="/my-learning" className="flex min-h-[48px] items-center rounded-2xl border border-white/20 px-5 text-sm font-black text-white/80">{t("p16.thuEscape.backMyLearning")}</Link>
            </div>
          </div>
        ) : null}

        {!loading && phase === "join" && room ? (
          <div data-testid="thu-join" className="mt-8 rounded-3xl border-2 border-indigo-400/40 bg-white/5 p-5 md:p-6">
            <h2 className="text-lg font-black">{t("p16.thuEscape.joinTitle")}</h2>
            <p className="mt-1 break-keep text-xs font-bold text-white/60">{t("p16.thuEscape.joinDesc", { n: questions.length })}</p>
            <label className="mt-4 block text-xs font-black text-white/70" htmlFor="thu-name">{t("p16.thuEscape.nameLabel")}</label>
            <input
              id="thu-name"
              data-testid="thu-name-input"
              value={name}
              maxLength={20}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleJoin(); }}
              placeholder={t("p16.thuEscape.namePlaceholder")}
              className="mt-1 min-h-[52px] w-full rounded-2xl border-2 border-white/20 bg-white/10 px-4 text-base font-bold text-white outline-none placeholder:text-white/40 focus:border-amber-400"
            />
            <button
              type="button"
              data-testid="thu-join-btn"
              onClick={handleJoin}
              disabled={joining || !name.trim()}
              className="mt-3 flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 text-base font-black text-white shadow-md disabled:opacity-50"
            >
              {joining ? t("p16.thuEscape.joining") : `🚪 ${t("p16.thuEscape.join")}`}
            </button>
            {error ? <p className="mt-2 text-center text-xs font-black text-rose-300">{error}</p> : null}
          </div>
        ) : null}

        {!loading && phase === "playing" && room && question ? (
          <div data-testid="thu-playing" data-qindex={qIndex} data-total={questions.length} className="mt-6">
            {/* 진행 불빛 */}
            <div className="flex items-center justify-center gap-1.5" data-testid="thu-progress">
              {questions.map((qq, i) => (
                <span key={qq.id || i} className={`h-2.5 flex-1 rounded-full ${i < qIndex ? "bg-emerald-400" : i === qIndex ? "bg-amber-400" : "bg-white/15"}`} />
              ))}
            </div>
            <p className="mt-2 text-center text-xs font-black text-white/70" data-testid="thu-progress-text">
              {t("p16.thuEscape.progress", { n: qIndex + 1, total: questions.length })} · {name || player?.name || ""}
            </p>

            <div className="mt-4 rounded-3xl border-2 border-indigo-300/30 bg-white p-4 text-slate-900 md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-black text-indigo-700">
                  {question.source === "wrong" ? `🔴 ${t("p16.thuEscape.sourceWrong")}` : question.source === "course" ? `🟡 ${t("p16.thuEscape.sourceCourse")}` : `⚪ ${t("p16.thuEscape.sourceBank")}`}
                </span>
                <span className="text-[11px] font-black text-slate-500">
                  {question.type === "choice" ? `① ${t("p16.thuEscape.typeChoice")}` : question.type === "order" ? `② ${t("p16.thuEscape.typeOrder")}` : `③ ${t("p16.thuEscape.typeTyping")}`}
                </span>
              </div>

              {/* 문제 본문 */}
              {question.type === "choice" ? (
                <>
                  <p className="mt-2 break-keep text-lg font-black leading-relaxed text-slate-900" data-testid="thu-choice-prompt">{question.prompt}</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {(question.options || []).map((opt, i) => (
                      <button
                        key={`${i}:${opt}`}
                        type="button"
                        data-testid="thu-choice-option"
                        disabled={!!feedback || busy}
                        onClick={() => { setSelected(opt); submitAnswer(opt); }}
                        className={`min-h-[52px] rounded-2xl border-2 px-4 py-2 text-left text-base font-black transition ${
                          feedback && opt === question.answer
                            ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                            : selected === opt
                              ? "border-rose-400 bg-rose-50 text-rose-800"
                              : "border-slate-200 bg-white text-slate-800 hover:border-indigo-400"
                        } disabled:opacity-80`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {question.type === "typing" ? (
                <>
                  {question.imageUrl ? (
                    <div className="mt-2 flex min-h-[140px] items-center justify-center overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200">
                      <img src={question.imageUrl} alt="" className="mx-auto max-h-52 min-h-[110px] w-full object-contain" />
                    </div>
                  ) : null}
                  <p className="mt-2 break-keep text-lg font-black leading-relaxed text-slate-900" data-testid="thu-typing-prompt" dir="auto">{question.prompt}</p>
                  {question.hint ? <p className="mt-1 break-keep text-xs font-bold text-slate-500">{question.hint} {question.meaning ? <span className="text-slate-400" lang="en">({question.meaning})</span> : null}</p> : null}
                  {Array.isArray(question.hintWords) && question.hintWords.length ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {question.hintWords.map((w) => <span key={w} className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-black text-amber-900 ring-1 ring-amber-200">{w}</span>)}
                    </div>
                  ) : null}
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      data-testid="thu-typing-input"
                      value={input}
                      dir="auto"
                      disabled={!!feedback || busy}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter" && input.trim()) submitAnswer(input); }}
                      placeholder={t("p16.thuEscape.answerPlaceholder")}
                      className="min-h-[52px] flex-1 rounded-2xl border-2 border-slate-200 px-4 text-base font-bold outline-none focus:border-amber-400 disabled:bg-slate-50"
                    />
                    <button type="button" data-testid="thu-typing-submit" onClick={() => submitAnswer(input)} disabled={!input.trim() || !!feedback || busy} className="min-h-[52px] rounded-2xl bg-amber-500 px-6 text-base font-black text-white disabled:opacity-50">
                      {t("p16.thuEscape.check")}
                    </button>
                  </div>
                </>
              ) : null}

              {question.type === "order" ? (
                <>
                  {question.meaning ? <p className="mt-2 break-keep text-xs font-bold text-slate-500" lang="en">({question.meaning})</p> : null}
                  <div className="mt-2 flex min-h-[64px] flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/50 p-2.5">
                    {picked.length === 0 ? <span className="text-xs font-bold text-slate-400">{t("p16.levelExam.orderEmptyHint")}</span> : picked.map((p, i) => (
                      <button key={p.key} type="button" onClick={() => !feedback && setPicked((prev) => prev.filter((_, j) => j !== i))} className="rounded-xl bg-sky-500 px-3 py-2 text-sm font-black text-white">{p.token}</button>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {available.map((c) => (
                      <button key={c.key} type="button" data-testid="thu-order-chip" disabled={!!feedback || busy} onClick={() => setPicked((prev) => [...prev, c])} className="min-h-[44px] rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-black text-slate-700 disabled:opacity-50">
                        {c.token}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={!picked.length || !!feedback || busy} onClick={() => setPicked([])} className="min-h-[48px] rounded-2xl border-2 border-slate-200 px-4 text-sm font-black text-slate-600 disabled:opacity-40">{t("p16.levelExam.clear")}</button>
                    <button type="button" data-testid="thu-order-submit" disabled={picked.length !== chips.length || !!feedback || busy} onClick={() => submitAnswer(picked.map((p) => p.token))} className="min-h-[48px] flex-1 rounded-2xl bg-sky-500 px-6 text-base font-black text-white disabled:opacity-50">{t("p16.thuEscape.check")}</button>
                  </div>
                </>
              ) : null}

              {/* 정답/오답 */}
              {feedback ? (
                <div data-testid="thu-feedback" data-correct={feedback.ok ? "1" : "0"} className={`mt-3 rounded-2xl px-4 py-3 text-sm font-black ${feedback.ok ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-1 ring-rose-200"}`}>
                  {feedback.ok ? `✅ ${t("p16.thuEscape.correctMsg")}` : `✏️ ${t("p16.thuEscape.wrongMsg", { answer: feedback.answer })}`}
                  <button type="button" data-testid="thu-next" onClick={nextQuestion} disabled={busy} className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-black text-white disabled:opacity-60">
                    {qIndex >= questions.length - 1 ? `🏁 ${t("p16.thuEscape.finish")}` : `${t("p16.thuEscape.next")} →`}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {!loading && phase === "done" ? (
          <div data-testid="thu-done" data-score={result?.score ?? 0} data-correct={result?.correct ?? 0} className="mt-8 rounded-3xl border-2 border-emerald-400/40 bg-gradient-to-br from-emerald-500/15 via-white/5 to-sky-500/10 p-5 text-center md:p-6">
            <p className="text-4xl">🎉</p>
            <h2 className="mt-1 text-xl font-black text-emerald-200">{t("p16.thuEscape.doneTitle")}</h2>
            <p className="mt-1 text-sm font-bold text-white/70">
              {t("p16.thuEscape.doneCorrect", { correct: result?.correct ?? 0, total: result?.total ?? (questions.length || ESCAPE_SET_MAX) })}
              {" · "}{t("p16.thuEscape.doneScore", { score: result?.score ?? 0 })}
              {" · ⏱️ "}{fmtMs(result?.durationMs)}
            </p>
            {myRank > 0 ? <p className="mt-2 text-base font-black text-amber-200">{t("p16.thuEscape.myRank", { rank: myRank, total: Math.max(1, ranking.length) })}</p> : null}
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button type="button" data-testid="thu-again" onClick={async () => { const np = getPid(true); setPid(np); setPlayer(null); setResult(null); setFeedback(null); setQIndex(0); setPhase("join"); const r = await getThursdayRoom(code); if (r) setRoom(r); }} className="min-h-[48px] rounded-2xl border-2 border-white/25 px-5 text-sm font-black text-white/85">
                🔁 {t("p16.thuEscape.againBtn")}
              </button>
              <Link to="/my-learning" className="flex min-h-[48px] items-center rounded-2xl bg-emerald-500 px-5 text-sm font-black text-white">{t("p16.thuEscape.backMyLearning")}</Link>
            </div>
          </div>
        ) : null}

        {!loading && (phase === "done" || phase === "ended") && ranking.length ? (
          <div className="mt-4 rounded-3xl border border-white/10 bg-white/5 p-4" data-testid="thu-ranking">
            <h3 className="text-sm font-black text-white/80">🏆 {t("p16.thuEscape.relayRank")}</h3>
            <ul className="mt-2 space-y-1">
              {ranking.map((p, i) => (
                <li key={p.pid} className={`flex items-center justify-between rounded-xl px-3 py-1.5 text-xs font-black ${p.pid === pid ? "bg-amber-400/20 text-amber-100" : "text-white/70"}`}>
                  <span>{i + 1}. {p.name} {p.finishedAt ? "" : `· ${p.answered}/${p.total || questions.length}`}</span>
                  <span>{p.score}점</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {!loading && phase === "ended" ? (
          <div data-testid="thu-ended" className="mt-8 rounded-3xl border border-white/15 bg-white/5 p-5 text-center">
            <p className="text-3xl">🏁</p>
            <p className="mt-2 text-lg font-black text-white/85">{t("p16.thuEscape.endedTitle")}</p>
            <p className="mt-1 break-keep text-sm font-bold text-white/60">{t("p16.thuEscape.endedDesc")}</p>
            <Link to="/my-learning" className="mt-4 inline-flex min-h-[48px] items-center rounded-2xl bg-white/10 px-5 text-sm font-black text-white/85">{t("p16.thuEscape.backMyLearning")}</Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
