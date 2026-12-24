import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { ensureBankKey } from "@/api/migratedBank";
import { getMigratedBank } from "@/api/questions";
import { adminLoadStudyProgress } from "@/lib/autoStudyService";
import {
  THURSDAY_SLOTS,
  ESCAPE_SET_MAX,
  extractThursdayQuestions,
  kstWeekRange,
  kstWeekStart,
  makeThursdayRoomCode,
  nextThursdayKey,
  rankThursdayPlayers,
  slotById,
  weekRangeLabel,
} from "@/lib/thursdayEscape";
import {
  adminLoadThursdayRooms,
  endThursdayRoom,
  loadThursdayRecords,
  startThursdayRoom,
} from "@/lib/thursdayEscapeService";

const BANK_KEYS = ["image_word_typing", "sentence_transform", "sentence_order", "fill_blank", "verb_typing", "wrong_sentence"];

async function loadBanksForEscape() {
  await Promise.all(BANK_KEYS.map((k) => ensureBankKey(k)));
  return {
    iwBeginner: (getMigratedBank("image_word_typing") || {}).beginner || [],
    stBeginner: (getMigratedBank("sentence_transform") || {}).beginner || [],
    stIntermediate: (getMigratedBank("sentence_transform") || {}).intermediate_advanced || [],
    soBeginner: (getMigratedBank("sentence_order") || {}).beginner || [],
    soIntermediate: (getMigratedBank("sentence_order") || {}).intermediate || [],
    fb: getMigratedBank("fill_blank") || {},
    so: getMigratedBank("sentence_order") || {},
    vb: getMigratedBank("verb_typing") || {},
    ws: getMigratedBank("wrong_sentence") || {},
  };
}

function fmtTime(ms) {
  const n = Number(ms) || 0;
  if (!n) return "—";
  try { return new Date(n).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return "—"; }
}

function fmtMs(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const SOURCE_LABEL = { wrong: "🔴 오답", course: "🟡 코스", bank: "⚪ 보충" };
const TYPE_LABEL = { choice: "4지선다", typing: "타이핑", order: "문장 나열" };

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch (e) { /* fallback */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
    return true;
  } catch (e) { return false; }
}

/**
 * 🚪 목요일 저녁 Zoom 수업용 — 초급반 / 중급반 방탈출 시작 (관리자)
 *   · 고정 슬롯 2개: 초급반 방(20:00~21:00) · 중급반 방(21:00~22:00)
 *   · [🚀 방탈출 시작] → 그 주 학생들 오답·코스 문항(오답 우선) 최대 5문항 자동 추출 → 방 열기 + 링크 2개(학생 입장 · 16:9 중계)
 *   · 실시간 진행·종료 시 출석·점수·열공 랭킹이 이번 주 기록으로 자동 저장된다
 */
export default function AdminThursdayEscapeSection() {
  const { user } = useAuth();
  const [nowMs] = useState(() => Date.now());
  const weekStart = useMemo(() => kstWeekStart(nowMs), [nowMs]);
  const weekDates = useMemo(() => kstWeekRange(weekStart), [weekStart]);
  const [state, setState] = useState({ loading: true, error: "", students: [], rooms: {}, records: [] });
  const [banks, setBanks] = useState(null);
  const [busySlot, setBusySlot] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const [progress, rooms, records] = await Promise.all([
        adminLoadStudyProgress(),
        adminLoadThursdayRooms(weekStart),
        loadThursdayRecords(weekStart),
      ]);
      setState({ loading: false, error: "", students: progress.students || [], rooms: rooms || {}, records: records || [] });
    } catch (e) {
      setState((prev) => ({ ...prev, loading: false, error: "방탈출 현황을 불러오지 못했습니다." }));
    }
    loadBanksForEscape().then((b) => setBanks(b)).catch(() => setBanks({}));
  }, [weekStart]);

  useEffect(() => { load(); }, [load]);

  // 슬롯별 자동 추출 미리보기(오답 우선 → 이번 주 코스 → 문제은행 보충, 최대 5문항)
  const previews = useMemo(() => {
    const out = {};
    THURSDAY_SLOTS.forEach((s) => {
      const code = makeThursdayRoomCode(weekStart, s.id);
      if (!banks) {
        out[s.id] = { code, questions: [], sources: { wrong: 0, course: 0, bank: 0 }, matchedStudents: 0, totalStudents: 0 };
        return;
      }
      const res = extractThursdayQuestions({
        level: s.level,
        weekDates,
        students: state.students,
        banks,
        seed: `${weekStart}|${s.id}`,
      });
      out[s.id] = { code, ...res };
    });
    return out;
  }, [banks, weekStart, weekDates, state.students]);

  const baseUrl = useMemo(() => {
    try { return `${window.location.origin}${window.location.pathname}`; } catch (e) { return ""; }
  }, []);

  const handleStart = async (slot) => {
    if (busySlot) return;
    const s = slotById(slot);
    const preview = previews[slot];
    if (!preview) return;
    if (preview.questions.length === 0) {
      setNotice("추출된 문항이 없습니다. 학생 학습 기록·문제은행을 확인해 주세요.");
      return;
    }
    const existing = state.rooms[slot]?.room;
    if (existing && existing.status === "live" && !window.confirm(`${s.course}반 방탈출이 이미 열려 있습니다. 새로 시작하면 학생 진행도가 초기화됩니다. 계속할까요?`)) return;
    setBusySlot(slot);
    setNotice("");
    try {
      const res = await startThursdayRoom({
        weekStart,
        slot,
        questions: preview.questions,
        sources: preview.sources,
        studentCount: preview.matchedStudents || preview.totalStudents || 0,
        createdBy: user?.email || "",
      });
      if (!res.ok) {
        setNotice(`시작 실패: ${res.error}`);
        return;
      }
      setNotice(`🚀 ${s.course}반 방탈출을 열었습니다! 방 코드 ${res.code} · ${preview.questions.length}문항 · 링크를 줌 채팅에 붙여 넣으세요.`);
      await load();
    } finally {
      setBusySlot("");
    }
  };

  const handleEnd = async (slot) => {
    if (busySlot) return;
    const code = state.rooms[slot]?.code || previews[slot]?.code;
    if (!code) return;
    if (!window.confirm("방탈출을 종료할까요? 학생 화면과 16:9 중계 화면에 최종 순위가 표시됩니다.")) return;
    setBusySlot(slot);
    try {
      const res = await endThursdayRoom(code);
      if (!res.ok) setNotice(`종료 실패: ${res.error}`);
      else setNotice("🏁 방탈출을 종료했습니다. 출석·점수·열공 랭킹이 저장되었습니다.");
      await load();
    } finally {
      setBusySlot("");
    }
  };

  const handleCopy = async (key, text) => {
    const ok = await copyText(text);
    if (ok) { setCopied(key); setTimeout(() => setCopied(""), 1600); }
  };

  return (
    <div data-testid="admin-thu-escape" data-loaded={state.loading ? "0" : "1"} className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-800">🚪 목요일 저녁 Zoom · 초급반 / 중급반 방탈출</h3>
            <p className="mt-0.5 break-keep text-xs text-slate-500">
              이번 주({weekRangeLabel(weekStart)}) 학생들이 주 3회 코스·오답노트에서 푼 문항을 <b className="text-rose-600">오답 우선</b>으로 최대 {ESCAPE_SET_MAX}문항 자동 추출해 방을 엽니다.
              누르면 학생 입장 링크(?room=코드&amp;lang=ko)와 16:9 중계 링크가 바로 만들어집니다.
            </p>
          </div>
          <button type="button" data-testid="admin-thu-refresh" onClick={load} disabled={state.loading} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
            🔄 새로고침
          </button>
        </div>
        <p className="mt-2 text-[11px] font-bold text-slate-400">
          다음 모임: 목요일 {nextThursdayKey(nowMs)} · 초급반 20:00–21:00 · 중급반 21:00–22:00 · 오늘 {nowMs ? new Date(nowMs).toLocaleDateString("ko-KR") : ""}
        </p>
      </div>

      {notice ? <p data-testid="admin-thu-notice" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{notice}</p> : null}
      {state.error ? <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{state.error}</p> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {THURSDAY_SLOTS.map((s) => {
          const preview = previews[s.id] || { code: makeThursdayRoomCode(weekStart, s.id), questions: [], sources: {} };
          const code = state.rooms[s.id]?.code || preview.code;
          const room = state.rooms[s.id]?.room || null;
          const live = room?.status === "live";
          const ended = room?.status === "ended";
          const joinUrl = `${baseUrl}#/thursday-escape?room=${code}&lang=ko`;
          const relayUrl = `${baseUrl}#/thursday-escape/relay?room=${code}&lang=ko`;

          // 출석·점수·열공 랭킹: 이번 주 기록 + 지금 방의 진행도(players) 합쳐 보여 준다
          const recordByPid = {};
          (state.records || []).filter((r) => r.slot === s.id).forEach((r) => { recordByPid[r.pid] = r; });
          const players = Object.values(room?.players || {});
          const playerByPid = {};
          players.forEach((p) => { playerByPid[p.pid] = p; });
          const pids = [...new Set([...Object.keys(recordByPid), ...Object.keys(playerByPid)])];
          const rows = pids.map((pid) => {
            const rec = recordByPid[pid] || null;
            const pl = playerByPid[pid] || null;
            const name = (pl && pl.name) || (rec && rec.name) || "—";
            return {
              pid,
              name,
              attended: true,
              answered: pl ? pl.answered : rec ? rec.total : 0,
              total: (room?.questions?.length) || (rec && rec.total) || ESCAPE_SET_MAX,
              correct: Math.max(Number(pl?.correct) || 0, Number(rec?.correct) || 0),
              score: Math.max(Number(pl?.score) || 0, Number(rec?.score) || 0),
              durationMs: Number(pl?.durationMs) || Number(rec?.durationMs) || 0,
              finished: !!(pl && pl.finishedAt) || !!(rec && rec.finishedAt),
              attempts: Number(rec?.attempts) || 1,
            };
          }).sort((a, b) => (b.score - a.score) || (b.correct - a.correct) || (a.durationMs - b.durationMs));

          return (
            <div key={s.id} data-testid={`thu-slot-${s.id}`} data-status={room ? room.status : "none"} className={`rounded-2xl border-2 bg-white p-4 ${live ? "border-rose-300 shadow-md" : ended ? "border-slate-300" : "border-slate-200"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black text-slate-800">{s.emoji} {s.course}반 방 · {s.timeLabel}</h4>
                  <p className="mt-0.5 text-[11px] font-bold text-slate-400">이번 주 {weekRangeLabel(weekStart)}</p>
                </div>
                <span data-testid={`thu-status-${s.id}`} className={`rounded-full px-2.5 py-1 text-[11px] font-black ${live ? "bg-rose-500 text-white" : ended ? "bg-slate-200 text-slate-600" : "bg-slate-100 text-slate-500"}`}>
                  {live ? "● 진행 중" : ended ? "■ 종료됨" : "○ 대기"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black text-slate-500">방 코드</span>
                <span data-testid={`thu-room-code-${s.id}`} className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-sm font-black tracking-widest text-amber-300">{code}</span>
                <span className="text-[11px] font-bold text-slate-400">이번 주 이 반 학생 {preview.matchedStudents || 0}명 · 추출 {preview.questions.length}문항</span>
              </div>

              {/* 자동 추출 문항 미리보기 */}
              <div className="mt-2 rounded-xl bg-slate-50 p-2 ring-1 ring-slate-200" data-testid={`thu-questions-${s.id}`}>
                <p className="text-[11px] font-black text-slate-500">
                  🎯 자동 추출 문항 (오답 {preview.sources?.wrong || 0} · 코스 {preview.sources?.course || 0} · 보충 {preview.sources?.bank || 0})
                </p>
                {banks === null ? (
                  <p className="mt-1 text-[11px] font-bold text-slate-400">문제은행을 불러오는 중…</p>
                ) : preview.questions.length === 0 ? (
                  <p className="mt-1 text-[11px] font-bold text-slate-400">이번 주 학습 기록이 있는 학생이 없어 추출할 문항이 없습니다.</p>
                ) : (
                  <ol className="mt-1 space-y-1" data-testid={`thu-question-list-${s.id}`}>
                    {preview.questions.map((q, i) => (
                      <li key={q.id || i} data-testid={`thu-question-${s.id}-${i}`} data-source={q.source} data-type={q.type} className="flex items-start gap-1.5 rounded-lg bg-white px-2 py-1 text-[11px] ring-1 ring-slate-200">
                        <span className="font-black text-slate-400">{i + 1}</span>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-600">{TYPE_LABEL[q.type] || q.type}</span>
                        <span className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-black text-rose-600">{SOURCE_LABEL[q.source] || q.source}</span>
                        <span className="min-w-0 flex-1 truncate font-bold text-slate-700">{q.prompt || q.meaning || q.answer}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {/* 버튼 */}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid={`thu-start-${s.id}`}
                  onClick={() => handleStart(s.id)}
                  disabled={busySlot === s.id || state.loading || !banks}
                  className="min-h-[48px] flex-1 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 px-4 text-sm font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-50"
                >
                  {busySlot === s.id ? "여는 중…" : live ? "🔄 방탈출 다시 시작" : "🚀 방탈출 시작"}
                </button>
                {live ? (
                  <button type="button" data-testid={`thu-end-${s.id}`} onClick={() => handleEnd(s.id)} disabled={busySlot === s.id} className="min-h-[48px] rounded-2xl border-2 border-slate-300 bg-white px-4 text-sm font-black text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    ⏹ 종료
                  </button>
                ) : null}
              </div>

              {/* 링크 2개 */}
              <div className="mt-3 space-y-2">
                <div className="rounded-xl bg-slate-50 p-2 ring-1 ring-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-black text-slate-500">👩‍🎓 학생 입장 링크 (?room={code}&amp;lang=ko)</span>
                    <div className="flex gap-1">
                      <button type="button" data-testid={`thu-copy-join-${s.id}`} onClick={() => handleCopy(`join-${s.id}`, joinUrl)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-black text-slate-600">{copied === `join-${s.id}` ? "복사됨 ✓" : "📋 복사"}</button>
                      <a href={joinUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-black text-indigo-600">열기 ↗</a>
                    </div>
                  </div>
                  <p data-testid={`thu-join-link-${s.id}`} className="mt-1 break-all font-mono text-[10px] text-slate-500">{joinUrl}</p>
                </div>
                <div className="rounded-xl bg-slate-900 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-black text-amber-200">📺 16:9 중계 링크 (줌 화면 공유)</span>
                    <div className="flex gap-1">
                      <button type="button" data-testid={`thu-copy-relay-${s.id}`} onClick={() => handleCopy(`relay-${s.id}`, relayUrl)} className="rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[10.5px] font-black text-white">{copied === `relay-${s.id}` ? "복사됨 ✓" : "📋 복사"}</button>
                      <a href={relayUrl} target="_blank" rel="noreferrer" className="rounded-lg bg-amber-400 px-2 py-1 text-[10.5px] font-black text-slate-900">열기 ↗</a>
                    </div>
                  </div>
                  <p data-testid={`thu-relay-link-${s.id}`} className="mt-1 break-all font-mono text-[10px] text-white/50">{relayUrl}</p>
                </div>
              </div>

              {/* 출석·점수·열공 랭킹 */}
              <div className="mt-3">
                <p className="text-[11px] font-black text-slate-500">📊 출석 · 점수 · 열공 랭킹 (이번 주 {rows.length}명)</p>
                {rows.length === 0 ? (
                  <p data-testid={`thu-rank-empty-${s.id}`} className="mt-1 rounded-xl border border-dashed border-slate-200 px-3 py-3 text-center text-[11px] font-bold text-slate-400">아직 입장한 학생이 없습니다.</p>
                ) : (
                  <div className="mt-1 overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[420px] text-left text-[11px]">
                      <thead className="bg-slate-50 text-[10px] font-black text-slate-500">
                        <tr>
                          <th className="px-2 py-1.5">순위</th>
                          <th className="px-2 py-1.5">이름</th>
                          <th className="px-2 py-1.5">출석</th>
                          <th className="px-2 py-1.5">진행</th>
                          <th className="px-2 py-1.5">점수</th>
                          <th className="px-2 py-1.5">시간</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, i) => (
                          <tr key={r.pid} data-testid={`thu-rank-row-${s.id}-${i}`} className="border-t border-slate-100">
                            <td className="px-2 py-1.5 font-black text-slate-500">{i + 1}</td>
                            <td className="px-2 py-1.5 font-black text-slate-800">{r.name}{r.finished ? " ✓" : ""}</td>
                            <td className="px-2 py-1.5 font-black text-emerald-600">✓</td>
                            <td className="px-2 py-1.5 font-bold text-slate-600">{r.answered}/{r.total}</td>
                            <td className="px-2 py-1.5 font-black text-amber-700">{r.score}</td>
                            <td className="px-2 py-1.5 font-bold text-slate-500">{fmtMs(r.durationMs)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {room ? (
                <p className="mt-2 text-[10.5px] font-bold text-slate-400">
                  열림 {fmtTime(room.startedAt)}{room.endedAt ? ` · 종료 ${fmtTime(room.endedAt)}` : ""} · 지금 {players.filter((p) => !p.finishedAt).length}명 풀이 중 · 완료 {players.filter((p) => p.finishedAt).length}명
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
