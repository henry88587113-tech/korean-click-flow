import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { normalizeThursdayCode, rankThursdayPlayers, slotById } from "@/lib/thursdayEscape";
import { getThursdayRoom } from "@/lib/thursdayEscapeService";

/**
 * 📺 목요일 방탈출 16:9 중계 화면 (#/thursday-escape/relay?room=CODE&lang=ko)
 *   · 줌 화면 공유용 — 초급반/중급반 방 제목·코드·LIVE 표시 · 참여 학생 진행/점수 실시간 열공 랭킹
 *   · 1.5초 폴링(문서 1건 읽기) · 강사가 [종료]를 누르면 ENDED 와 최종 순위
 */
export default function ThursdayEscapeRelayPage() {
  const [searchParams] = useSearchParams();
  const code = normalizeThursdayCode(searchParams.get("room") || "");
  const { t } = useI18n();
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!code) { setRoom(null); setLoading(false); return; }
    const r = await getThursdayRoom(code);
    setRoom(r);
    setLoading(false);
  }, [code]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 1500);
    return () => clearInterval(timer);
  }, [load]);

  const ranking = useMemo(() => rankThursdayPlayers(room?.players || {}), [room]);
  const totalQ = room?.questions?.length || 5;
  const slot = slotById(room?.slot || "beginner");
  const joined = ranking.length;
  const finished = ranking.filter((p) => p.finishedAt).length;

  return (
    <div className="flex min-h-screen items-center justify-center overflow-hidden bg-[#060b1a] p-3 text-white md:p-5">
      <div
        data-testid="thu-relay"
        data-code={code}
        data-status={room?.status || (loading ? "loading" : "notfound")}
        className="relative aspect-video w-full max-w-[1280px] overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0b1535] via-[#101c46] to-[#1a1140] shadow-2xl"
      >
        {/* 배경 장식 */}
        <div className="pointer-events-none absolute -left-20 top-0 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl" />

        {/* 상단 바 */}
        <div className="relative flex items-center justify-between gap-3 px-[3.2%] pt-[2.6%]">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-white/10 px-3 py-1 text-[clamp(10px,1.1vw,16px)] font-black tracking-widest text-amber-200">KOREANCLICK · 2027</span>
            <span className="text-[clamp(12px,1.5vw,22px)] font-black text-white/90">🚪 {t("p16.thuEscape.relayTitle")}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-[clamp(10px,1.1vw,16px)] font-black ${room?.status === "ended" ? "bg-slate-500/40 text-slate-200" : "bg-rose-500 text-white"}`} data-testid="thu-relay-status">
              {room?.status === "ended" ? `■ ${t("p16.thuEscape.relayEnded")}` : `● ${t("p16.thuEscape.relayLive")}`}
            </span>
            <span className="rounded-full bg-white/10 px-3 py-1 font-mono text-[clamp(10px,1.1vw,16px)] font-black tracking-[0.2em] text-white/80">#{code || "----"}</span>
          </div>
        </div>

        {loading ? (
          <div className="flex h-[70%] items-center justify-center text-[clamp(14px,1.6vw,24px)] font-black text-white/50">{t("p16.thuEscape.loading")}</div>
        ) : !room ? (
          <div className="flex h-[70%] flex-col items-center justify-center text-center">
            <p className="text-[clamp(28px,4vw,64px)]">🚪</p>
            <p className="mt-2 text-[clamp(14px,1.8vw,28px)] font-black text-amber-200">{t("p16.thuEscape.waitingTitle")}</p>
            <p className="mt-1 text-[clamp(10px,1.1vw,16px)] font-bold text-white/50">{t("p16.thuEscape.waitingDesc")}</p>
          </div>
        ) : (
          <div className="relative grid h-[calc(100%-11%)] grid-cols-[1.05fr_1.4fr] gap-[2.2%] px-[3.2%] pb-[2%] pt-[2%]">
            {/* 왼쪽: 방 정보 */}
            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.05] p-[4%]">
              <div>
                <p className="text-[clamp(11px,1.2vw,18px)] font-black text-indigo-200/70">{slot.emoji} {slot.timeLabel}</p>
                <h1 className="mt-1 text-[clamp(18px,2.8vw,44px)] font-black leading-tight text-white">
                  {t(room.slot === "intermediate" ? "p16.thuEscape.slotIntermediate" : "p16.thuEscape.slotBeginner")}
                </h1>
                <p className="mt-2 break-keep text-[clamp(10px,1.05vw,15px)] font-bold text-white/55">
                  {t("p16.thuEscape.relaySub", { n: totalQ })}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/[0.07] p-3 text-center">
                    <p className="text-[clamp(9px,0.9vw,13px)] font-black text-white/50">{t("p16.thuEscape.relayPlayers")}</p>
                    <p className="text-[clamp(20px,2.6vw,40px)] font-black text-amber-300" data-testid="thu-relay-players">{joined}</p>
                  </div>
                  <div className="rounded-xl bg-white/[0.07] p-3 text-center">
                    <p className="text-[clamp(9px,0.9vw,13px)] font-black text-white/50">{t("p16.thuEscape.relayFinished")}</p>
                    <p className="text-[clamp(20px,2.6vw,40px)] font-black text-emerald-300" data-testid="thu-relay-finished">{finished}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {room.questions.map((q, i) => (
                    <span key={q.id || i} className="rounded-lg bg-white/10 px-2 py-1 text-[clamp(9px,0.85vw,12px)] font-black text-white/60">
                      {i + 1}. {q.type === "choice" ? "4지선다" : q.type === "order" ? "문장 나열" : "타이핑"}
                      {q.source === "wrong" ? " · 오답" : q.source === "course" ? " · 코스" : " · 보충"}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-xl bg-amber-400/10 p-2.5 text-center">
                <p className="text-[clamp(9px,0.9vw,13px)] font-bold text-amber-100/70">{t("p16.thuEscape.relayJoinHint")}</p>
                <p className="mt-0.5 font-mono text-[clamp(11px,1.2vw,18px)] font-black tracking-widest text-amber-200">thursday-escape?room={room.code}</p>
              </div>
            </div>

            {/* 오른쪽: 열공 랭킹 */}
            <div className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-[3.5%]">
              <div className="flex items-center justify-between">
                <h2 className="text-[clamp(13px,1.5vw,24px)] font-black text-white/90">🏆 {t("p16.thuEscape.relayRank")}</h2>
                <span className="text-[clamp(9px,0.9vw,13px)] font-black text-white/40">{t("p16.thuEscape.relayScore")}</span>
              </div>
              <div className="mt-2 flex-1 overflow-hidden" data-testid="thu-relay-rows">
                {ranking.length === 0 ? (
                  <p className="mt-6 text-center text-[clamp(11px,1.1vw,17px)] font-bold text-white/40">{t("p16.thuEscape.relayEmpty")}</p>
                ) : (
                  <ul className="space-y-[0.6%]">
                    {ranking.slice(0, 8).map((p, i) => {
                      const pct = Math.round(((Number(p.answered) || 0) / Math.max(1, totalQ)) * 100);
                      return (
                        <li key={p.pid} data-testid="thu-relay-row" className={`flex items-center gap-2 rounded-xl px-3 py-1.5 ${i === 0 ? "bg-amber-400/20" : "bg-white/[0.05]"}`}>
                          <span className={`w-7 text-center text-[clamp(11px,1.2vw,18px)] font-black ${i === 0 ? "text-amber-300" : "text-white/50"}`}>{i + 1}</span>
                          <span className="w-[26%] truncate text-[clamp(11px,1.25vw,19px)] font-black text-white/90">{p.name}</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                            <div className={`h-full rounded-full ${p.finishedAt ? "bg-emerald-400" : "bg-indigo-400"}`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="w-[16%] text-right text-[clamp(9px,0.95vw,14px)] font-black text-white/50">{p.answered}/{totalQ}</span>
                          <span className="w-[14%] text-right text-[clamp(11px,1.3vw,20px)] font-black text-amber-200">{p.score}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 하단 푸터 */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/25 px-[3.2%] py-[1.2%] text-[clamp(8px,0.85vw,12px)] font-black text-white/35">
          <span>KOREANCLICK AUTOMATIC LEARNING 2027 · THURSDAY ESCAPE</span>
          <span>{room?.weekStart || ""}</span>
        </div>
      </div>
    </div>
  );
}
