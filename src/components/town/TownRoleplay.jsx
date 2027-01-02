import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { judgeReply, micSupported, speakKorean, TOWN_MIN_CONFIDENCE, TOWN_PASS_SCORE } from "@/lib/town";
import { TOWN_PENALTY_RICE, TOWN_REWARD_RICE } from "@/data/townData";
import TownExploreOverlay from "@/components/town/TownExploreOverlay";

// 🗣️ 마을 건물 롤플레잉(서울 카페 · 편의점 · 병원) — 무료 마이크 한국어 말하기 + 텍스트·선택지 폴백
//   · v1.1.99 풀블리드 오버레이: 화면 가득 찬 방 그림 위에 반투명 플로팅 UI
//     - 상단 벽: 다크 틸 NPC 말풍선(rgba(38,62,72,0.88) · 이름 골드 · 본문 화이트) + 원형 듣기 + 버튼 접기/펼치기
//     - 하단 바닥: 1·2·3단계 칩 · "이렇게 말해요" 유리 카드(듣기 + 0.7배속 느리게) · 굵은 골드 🎤 말해 보기 (+15 쌀알)
//     - 버튼을 접으면 온전히 방 그림만 크게 감상할 수 있다(다시 누르면 펼쳐짐)
//   · v1.2.0 결과 상태 수리: +15🍚 / -5🍚 결과가 떠 있으면 1·2·3단계 칩과 "이렇게 말해요" 카드를 자동으로 숨기고
//     하단에 슬림한 1층 결과 카드(점수·정답/오답·내가 말한 것·지금 쌀알·다음 상황/다시 연습)만 띄운다
//     → 화면 상단~중앙 65%+ 가 바리스타·캐릭터·배경으로 시원하게 보인다 (짧은 화면은 TOWN_CSS 미디어 쿼리로 컴팩트)
//   · v1.2.1 깐깐 채점: rules 핵심 표현 + 모범 문장 글자 일치율 75% 이상 + (마이크 신뢰도가 들어오면) 0.55 이상 → +15🍚
//     결과 카드에 작은 배지로 일치율 % 표시(정답 "일치율 94%" · 아쉬움 "일치율 52% · 기준 75%" · 흐릿함 "조금 더 또박또박 말해 보세요!")
//     · 오답·낮은 일치율(wrong) = -5🍚 · 인식 신뢰도만 낮아 흐릿하게 들린 경우(unclear) = -0🍚 재도전 안내 · 정답 보기 제출은 그대로 100% 통과
//   · 🎤 말해 보기 → Web Speech API(ko-KR · 무료 · 서버 0) → judgeReply 채점
//   · 성공 +15🍚 · 아쉬움 -5🍚 (쌀알은 0 아래로 내려가지 않는다 · onSuccess/onFail 이 기존 미니룸 상태에 반영)
//   · 마이크 미지원·권한 거부·무음이면 직접 쓰기 입력과 보기(선택지)로 그대로 연습할 수 있다.
//   · 🔊 듣기 · 🐢 0.7배속 느리게 듣기 = 브라우저 내장 음성(speechSynthesis)만 사용 · 추가 비용 ₩0

//   · v1.3.2 자유 탐험 + 질문 탭 좌우 스크롤: 접으면 그림 위 반짝이는 물건 핫스팟(TownExploreOverlay)으로 가격·문장을 배우고,
//     펼치면 시나리오 선택 칩을 한 줄 좌우 스와이프(overflow-x-auto · snap · 좌우 화살표 힌트)로 6~8개 중에 고른다.
export default function TownRoleplay({
  building,
  rice,
  onSuccess,
  onFail,
  collapsed = false,
  onToggleCollapsed,
  topOffset = 60,
  safeTop = true,
  charSprite = "sprite-hanbok.png",
  doneKeys = [],
  onExploreReward,
}) {
  const scenarios = Array.isArray(building.scenarios) ? building.scenarios : [];
  const [idx, setIdx] = useState(0);
  const sc = scenarios[idx] || scenarios[0] || { title: "", npc: "", model: "", rules: [], choices: [] };
  const [result, setResult] = useState(null); // { ok, said, amount, rice }
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [showFallback, setShowFallback] = useState(false);
  const recRef = useRef(null);
  const timerRef = useRef(null);
  const resultRef = useRef(null);
  const submitRef = useRef(null);
  const chipsRef = useRef(null);
  const [chipNav, setChipNav] = useState({ left: false, right: false });
  const supported = useMemo(() => micSupported(), []);

  // v1.3.2 — 질문 탭 좌우 스크롤: 지금 화면에 더 볼 칩(왼쪽/오른쪽)이 있는지 계산해 화살표·페이드 힌트를 켠다
  const syncChipNav = useCallback(() => {
    const el = chipsRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setChipNav((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    syncChipNav();
    const el = chipsRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(syncChipNav);
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncChipNav, scenarios.length, collapsed]);

  // 고른 상황이 화면 밖이면 그 칩이 보이게 살짝 밀어 준다 (다음 상황·뒤로 고르기 모두)
  useLayoutEffect(() => {
    const el = chipsRef.current;
    if (!el) return;
    const btn = el.querySelector(`[data-testid="town-scenario-${idx}"]`);
    if (!btn) return;
    const b = btn.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    if (b.left < c.left + 4) el.scrollTo({ left: el.scrollLeft + (b.left - c.left) - 8, behavior: "smooth" });
    else if (b.right > c.right - 4) el.scrollTo({ left: el.scrollLeft + (b.right - c.right) + 8, behavior: "smooth" });
    syncChipNav();
  }, [idx, syncChipNav]);

  const nudgeChips = (dir) => {
    const el = chipsRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(96, el.clientWidth * 0.7), behavior: "smooth" });
  };

  resultRef.current = result;

  // 마이크 안내가 뜨면(미지원·권한 거부·무음) 직접 쓰기·보기 폴백을 자동으로 펼쳐 준다
  useEffect(() => {
    if (note) setShowFallback(true);
  }, [note]);

  const clearMic = () => {
    const rec = recRef.current;
    recRef.current = null;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {
        /* noop */
      }
    }
    setListening(false);
  };

  useEffect(() => () => clearMic(), []);

  // 채점(v1.2.1 깐깐 개편) → 통과(+15🍚) · 오답(-5🍚) · 흐릿함(unclear · -0🍚 재도전)
  //   · confidence = Web Speech API res.confidence(0~1) — 없으면(미지원 기기·직접 쓰기) 신뢰도 검사 생략
  const submit = (raw, confidence) => {
    if (resultRef.current) return;
    const value = String(raw ?? "").trim();
    const j = judgeReply(sc, value, confidence === undefined || confidence === null ? undefined : { confidence });
    if (j.reason === "empty") {
      setNote("한 글자라도 말하거나 써 주세요!");
      return;
    }
    setNote("");
    const said = value.slice(0, 80);
    const base = { said, score: j.score ?? 0, confidencePct: j.confidencePct };
    if (j.ok) {
      const r = onSuccess?.(building, `${sc.title} 성공`) || { amount: TOWN_REWARD_RICE, rice };
      const next = { ...base, ok: true, reason: "ok", amount: r.amount, rice: r.rice };
      resultRef.current = next;
      setResult(next);
    } else if (j.reason === "unclear") {
      // 마이크 인식 신뢰도만 낮아 소리가 흐릿하게 들린 경우 — 쌀알 차감 없이 다시 말하기 안내
      const next = { ...base, ok: false, reason: "unclear", amount: 0, rice };
      resultRef.current = next;
      setResult(next);
    } else {
      const r = onFail?.(building, `${sc.title} 다시 도전`) || { amount: 0, rice };
      const next = { ...base, ok: false, reason: "wrong", amount: r.amount, rice: r.rice };
      resultRef.current = next;
      setResult(next);
    }
    setText("");
  };
  submitRef.current = submit;

  const startMic = () => {
    if (resultRef.current) return;
    if (listening) {
      clearMic();
      return;
    }
    setNote("");
    const Ctor = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
    if (!Ctor) {
      setNote("이 기기에서는 마이크를 쓸 수 없어요. 아래에 직접 쓰거나 보기를 눌러 주세요 👇");
      return;
    }
    let rec = null;
    try {
      rec = new Ctor();
    } catch {
      setNote("이 기기에서는 마이크를 쓸 수 없어요. 아래에 직접 쓰거나 보기를 눌러 주세요 👇");
      return;
    }
    rec.lang = "ko-KR";
    rec.interimResults = false;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (recRef.current === rec) recRef.current = null;
      setListening(false);
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {
        /* noop */
      }
    };
    rec.onresult = (ev) => {
      const res = ev && ev.results && ev.results[0];
      const alt = res && res[0];
      const said = (alt && alt.transcript) || "";
      // 인식 신뢰도(0~1) — 실제 숫자(> 0)로 들어온 기기에서만 채점에 반영 · 미제공 기기는 undefined
      const conf = alt && typeof alt.confidence === "number" && Number.isFinite(alt.confidence) && alt.confidence > 0 ? alt.confidence : undefined;
      finish();
      submitRef.current?.(said, conf);
    };
    rec.onerror = (ev) => {
      const code = (ev && ev.error) || "unknown";
      finish();
      setNote(
        code === "not-allowed" || code === "service-not-allowed"
          ? "마이크 권한이 꺼져 있어요. 아래에 직접 쓰거나 보기를 눌러 주세요 👇"
          : code === "no-speech"
            ? "잘 안 들렸어요. 한 번 더 말하거나 아래 보기를 눌러 주세요 👇"
            : "마이크를 쓰기 어려워요. 아래에 직접 쓰거나 보기를 눌러 주세요 👇",
      );
    };
    rec.onend = () => {
      if (done) return;
      finish();
      setNote((prev) => prev || "잘 안 들렸어요. 한 번 더 말하거나 아래 보기를 눌러 주세요 👇");
    };
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      finish();
      setNote("마이크를 시작하지 못했어요. 아래에 직접 쓰거나 보기를 눌러 주세요 👇");
      return;
    }
    timerRef.current = setTimeout(() => {
      if (done) return;
      finish();
      setNote((prev) => prev || "잘 안 들렸어요. 한 번 더 말하거나 아래 보기를 눌러 주세요 👇");
    }, 9000);
  };

  const pickScenario = (i) => {
    if (i === idx) return;
    clearMic();
    resultRef.current = null;
    setResult(null);
    setIdx(i);
    setText("");
    setNote("");
  };
  const retry = () => {
    clearMic();
    resultRef.current = null;
    setResult(null);
    setText("");
    setNote("");
  };

  const npcLine = result && result.ok && sc.reply ? sc.reply : sc.npc;
  const fallbackOpen = showFallback || Boolean(note);
  const resultReason = result ? result.reason || (result.ok ? "ok" : "wrong") : null;
  const resultUnclear = resultReason === "unclear";
  const scoreBadge = !result
    ? ""
    : result.ok
      ? `일치율 ${result.score ?? 0}%`
      : resultUnclear
        ? "조금 더 또박또박 말해 보세요!"
        : `일치율 ${result.score ?? 0}% · 기준 ${TOWN_PASS_SCORE}%`;

  const collapseBtn = (
    <button
      type="button"
      data-testid="town-overlay-collapse"
      aria-expanded={!collapsed}
      onClick={onToggleCollapsed}
      className="inline-flex min-h-[32px] items-center rounded-full border border-white/70 bg-white/80 px-3 text-[11.5px] font-black text-slate-500 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.6)] backdrop-blur active:scale-95"
    >
      {collapsed ? "버튼 펼치기" : "버튼 접기"}
    </button>
  );

  return (
    <div data-testid="town-roleplay" data-building={building.id} className="pointer-events-none absolute inset-0 z-20">
      {/* ── 상단 벽 영역: 다크 틸 반투명 NPC 말풍선 + 원형 듣기 + 버튼 접기 ── */}
      {/*    v1.2.0 — 고정 상단 바(← 마을로 | 건물명 | 🍚) 아래에 안전하게 자리잡도록 safe-area 반영 */}
      <div
        data-top-offset={topOffset}
        data-safe-top={safeTop ? "1" : "0"}
        className="kcf-rp-top pointer-events-auto absolute inset-x-3"
        style={{ top: safeTop ? `calc(${topOffset}px + env(safe-area-inset-top, 0px))` : `${topOffset}px` }}
      >
        {collapsed ? (
          <div className="flex justify-end">{collapseBtn}</div>
        ) : (          <>
            <div className="flex items-center gap-2">
              <div className="kcf-rp-npc min-w-0 flex-1 rounded-[20px] border-2 border-sky-100/70 bg-[rgba(38,62,72,0.88)] px-3.5 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.85)] backdrop-blur-[2px]">
                <p className="text-[12px] font-black leading-none text-amber-300">{building.npcName}</p>
                <p data-testid="town-npc-line" className="mt-1.5 break-keep text-[15px] font-black leading-snug text-white">
                  {npcLine}
                </p>
              </div>
              <button
                type="button"
                data-testid="town-npc-listen"
                aria-label="점원 말 듣기"
                onClick={() => speakKorean(npcLine, 1)}
                className="grid h-[58px] w-[58px] shrink-0 place-items-center rounded-full border-2 border-sky-200 bg-white/95 text-[13.5px] font-black text-sky-700 shadow-[0_10px_22px_-12px_rgba(15,23,42,0.7)] active:scale-95"
              >
                듣기
              </button>
            </div>
            <div className="mt-1.5 flex justify-end pr-0.5">{collapseBtn}</div>
          </>
        )}
      </div>

      {/* 🔍 v1.3.2 접기 = 자유 탐험 — 그림 위 반짝이는 물건·시설 핫스팟을 톡 눌러 가격·문장을 배운다 */}
      {collapsed && Array.isArray(building.hotspots) && building.hotspots.length ? (
        <TownExploreOverlay
          building={building}
          spots={building.hotspots}
          charSprite={charSprite}
          doneKeys={doneKeys}
          onReward={onExploreReward}
          hint={building.exploreHint || "반짝이는 곳을 톡 눌러 보세요!"}
        />
      ) : null}

      {/* ── 하단 바닥 영역 ── */}
      {!collapsed ? (
        <>
          {/* 미세 하단 스크림 — 결과가 뜨면 더 얇게(캐릭터·배경을 가리지 않는다) */}
          <div
            aria-hidden="true"
            className={
              "pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-slate-900/30 via-slate-900/5 to-transparent " +
              (result ? "h-[32%]" : "h-[50%]")
            }
          />
          <div
            className="kcf-rp-bottom pointer-events-auto absolute inset-x-0 bottom-0 z-20 max-h-[72dvh] overflow-y-auto overscroll-contain px-3 pb-1.5"
            style={{ paddingBottom: "max(6px, env(safe-area-inset-bottom, 0px))" }}
          >
            {result ? (
              /* ── v1.2.0 결과 상태: 슬림한 1층 결과 카드만 ──
                 1·2·3단계 칩과 "이렇게 말해요" 예문 카드는 자동으로 숨겨 화면 상단~중앙 65%+ 가 캐릭터·배경으로 보인다 */
              <div
                data-testid="town-result"
                data-ok={result.ok ? "1" : "0"}
                data-amount={result.amount}
                data-reason={resultReason}
                data-score={result.score ?? 0}
                data-confidence-pct={result.confidencePct === undefined ? "" : result.confidencePct}
                aria-live="polite"
                className={
                  "kcf-rp-result rounded-[20px] border-2 px-3 py-2.5 shadow-[0_12px_28px_-14px_rgba(15,23,42,0.6)] backdrop-blur-md " +
                  (result.ok
                    ? "border-emerald-300 bg-emerald-50/95"
                    : resultUnclear
                      ? "border-amber-300 bg-amber-50/95"
                      : "border-rose-200 bg-rose-50/95")
                }
              >
                <div className="flex items-center gap-2.5">
                  <p
                    className={
                      "shrink-0 text-[30px] font-black leading-none tabular-nums " +
                      (result.ok ? "text-emerald-600" : resultUnclear ? "text-amber-600" : "text-rose-500")
                    }
                  >
                    {result.ok ? `+${result.amount}🍚` : result.amount === 0 ? "0🍚" : `-${result.amount}🍚`}
                  </p>
                  <div className="min-w-0 flex-1">
                    <p className="break-keep text-[13px] font-black leading-tight text-slate-800">
                      {result.ok
                        ? "정확해요! 아주 좋아요 🎉"
                        : resultUnclear
                          ? "아직 잘 안 들렸어요! 차감 없이 다시 말해 봐요 💪"
                          : result.amount === 0
                            ? "아쉬워요! 쌀알이 없어서 차감은 없었어요 💪"
                            : "아쉬워요! 괜찮아요, 다시 해 봐요 💪"}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        data-testid="town-score-badge"
                        className={
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-black leading-none " +
                          (result.ok
                            ? "border-emerald-300 bg-emerald-100 text-emerald-800"
                            : resultUnclear
                              ? "border-amber-300 bg-amber-100 text-amber-800"
                              : "border-rose-300 bg-rose-100 text-rose-700")
                        }
                      >
                        {scoreBadge}
                      </span>
                      {resultUnclear && result.confidencePct !== undefined ? (
                        <span className="text-[10.5px] font-black leading-none text-amber-700/80">
                          인식 신뢰도 {result.confidencePct}% · 기준 {Math.round(TOWN_MIN_CONFIDENCE * 100)}%
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 line-clamp-2 break-keep text-[11.5px] font-bold leading-snug text-slate-500">내가 말한 것: “{result.said}”</p>
                    <p className="mt-0.5 text-[11.5px] font-black text-slate-500">🍚 지금 {result.rice}쌀알</p>
                  </div>
                </div>
                {result.ok ? (
                  <div className="mt-2 flex gap-1.5">
                    <button
                      type="button"
                      data-testid="town-next-btn"
                      onClick={() => pickScenario((idx + 1) % scenarios.length)}
                      className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 px-2 text-[14px] font-black text-white active:scale-95"
                    >
                      ➡️ 다음 상황
                    </button>
                    <button
                      type="button"
                      data-testid="town-retry-btn"
                      onClick={retry}
                      className="min-h-[44px] flex-1 rounded-xl border-2 border-slate-200 bg-white px-2 text-[14px] font-black text-slate-700 active:scale-95"
                    >
                      🔁 다시 연습
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="mt-2 flex gap-1.5">
                      <button
                        type="button"
                        data-testid="town-slow-hint-btn"
                        onClick={() => speakKorean(sc.model, 0.7)}
                        className="min-h-[44px] flex-1 rounded-xl border-2 border-emerald-200 bg-white px-1 text-[13px] font-black text-emerald-800 active:scale-95"
                      >
                        🐢 0.7배속으로 듣기
                      </button>
                      <button
                        type="button"
                        data-testid="town-retry-btn"
                        onClick={retry}
                        className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-1 text-[14px] font-black text-amber-950 active:scale-95"
                      >
                        🎤 다시 말하기
                      </button>
                    </div>
                    <p className="mt-1 break-keep text-[11px] font-bold text-slate-500">
                      힌트: “{sc.model}” 처럼 말해 보세요
                    </p>
                  </>
                )}
              </div>
            ) : (
              <>
                {/* 상황 선택 칩 — v1.3.2 한 줄 좌우 가로 스크롤(스와이프 · snap · 좌우 화살표/페이드 힌트) */}
                <div className="relative">
                  <div
                    ref={chipsRef}
                    data-testid="town-scenario-scroll"
                    onScroll={syncChipNav}
                    className="kcf-rp-chips kcf-rp-chips-scroll flex snap-x snap-mandatory gap-1.5 overflow-x-auto overscroll-x-contain scroll-smooth px-1 pb-1"
                    style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}
                  >
                    {scenarios.map((s, i) => (
                      <button
                        key={s.id}
                        type="button"
                        data-testid={`town-scenario-${i}`}
                        aria-pressed={i === idx}
                        onClick={() => pickScenario(i)}
                        className={
                          "min-h-[40px] w-[108px] shrink-0 snap-start rounded-[16px] border-2 px-1.5 py-0.5 text-[12px] font-black leading-tight shadow-[0_6px_14px_-10px_rgba(15,23,42,0.6)] backdrop-blur active:scale-95 " +
                          (i === idx
                            ? "border-amber-300 bg-amber-100/95 text-amber-950"
                            : "border-white/80 bg-white/80 text-slate-600")
                        }
                      >
                        {i + 1}. {s.title}
                      </button>
                    ))}
                  </div>
                  {/* 더 고를 것이 있다는 힌트 — 오른쪽 끝 페이드 + 화살표(누르면 한 칸 넘김) */}
                  {chipNav.left ? (
                    <button
                      type="button"
                      data-testid="town-scenario-prev"
                      aria-label="이전 질문 보기"
                      onClick={() => nudgeChips(-1)}
                      className="absolute left-0 top-0 grid h-[40px] w-[18px] place-items-center rounded-l-[16px] bg-gradient-to-r from-slate-900/30 to-transparent text-[13px] font-black text-white/95 active:scale-95"
                    >
                      ‹
                    </button>
                  ) : null}
                  {chipNav.right ? (
                    <button
                      type="button"
                      data-testid="town-scenario-next"
                      aria-label="다음 질문 보기"
                      onClick={() => nudgeChips(1)}
                      className="absolute right-0 top-0 grid h-[40px] w-[18px] place-items-center rounded-r-[16px] bg-gradient-to-l from-slate-900/30 to-transparent text-[13px] font-black text-white/95 active:scale-95"
                    >
                      ›
                    </button>
                  ) : null}
                </div>

                {/* 이렇게 말해요 + 듣기(1x) / 0.7배속 느리게 */}
                <div className="kcf-rp-model mt-2 rounded-[20px] border-2 border-white/90 bg-white/85 px-3.5 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.6)] backdrop-blur-md">
                  <p className="text-[11.5px] font-black leading-none text-amber-700">
                    이렇게 말해요 <span className="font-bold text-amber-700/70">· {sc.hint}</span>
                  </p>
                  <p data-testid="town-model" className="mt-1.5 break-keep text-[17px] font-black leading-snug text-slate-900">
                    “{sc.model}”
                  </p>
                  <div className="kcf-rp-model-btns mt-2 flex gap-2">
                    <button
                      type="button"
                      data-testid="town-listen-btn"
                      onClick={() => speakKorean(sc.model, 1)}
                      className="min-h-[44px] flex-1 rounded-[14px] border-2 border-sky-200 bg-sky-50 px-2 text-[13.5px] font-black text-sky-700 active:scale-95"
                    >
                      듣기
                    </button>
                    <button
                      type="button"
                      data-testid="town-slow-btn"
                      onClick={() => speakKorean(sc.model, 0.7)}
                      className="min-h-[44px] flex-1 rounded-[14px] border-2 border-emerald-200 bg-emerald-50 px-2 text-[13.5px] font-black text-emerald-700 active:scale-95"
                    >
                      0.7배속 느리게
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="town-mic-btn"
                  aria-pressed={listening}
                  onClick={startMic}
                  className={
                    "kcf-rp-mic mt-2 flex min-h-[62px] w-full items-center justify-center gap-2 rounded-[20px] px-3 text-[19px] font-black shadow-[0_14px_28px_-14px_rgba(245,158,11,0.95)] ring-2 active:scale-[0.98] " +
                    (listening
                      ? "animate-pulse bg-gradient-to-r from-rose-500 to-red-500 text-white ring-rose-200"
                      : "bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-amber-950 ring-amber-200")
                  }
                >
                  {listening ? "🔴 듣고 있어요… (다시 누르면 그만)" : `🎤 말해 보기 (+${TOWN_REWARD_RICE} 쌀알)`}
                </button>

                <p
                  data-testid="town-rule-line"
                  className="kcf-rp-rule mt-1 break-keep text-center text-[10px] font-black text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.8)]"
                >
                  일치율 {TOWN_PASS_SCORE}% 이상 +{TOWN_REWARD_RICE}🍚 · 미만 -{TOWN_PENALTY_RICE}🍚 (쌀알은 0 아래로 내려가지 않아요)
                </p>

                {/* 마이크가 안 되면 직접 쓰기·보기 — 평소엔 접혀 있고, 필요할 때 펼친다 */}
                <div className="mt-1 flex justify-center">
                  <button
                    type="button"
                    data-testid="town-fallback-toggle"
                    aria-expanded={fallbackOpen}
                    onClick={() => setShowFallback((v) => !v)}
                    className="inline-flex min-h-[30px] items-center rounded-full bg-white/80 px-3 text-[11px] font-black text-slate-600 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.6)] backdrop-blur active:scale-95"
                  >
                    ⌨️ 직접 쓰기·보기 {fallbackOpen ? "접기" : "열기"}
                  </button>
                </div>

                {fallbackOpen ? (
                  <div className="mt-1.5 rounded-[18px] border-2 border-white/90 bg-white/90 px-3 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.6)] backdrop-blur-md">
                    {note ? (
                      <p
                        data-testid="town-roleplay-note"
                        className="mb-1.5 break-keep rounded-xl bg-rose-50 px-3 py-1.5 text-center text-[12px] font-black text-rose-700"
                      >
                        {note}
                      </p>
                    ) : null}
                    <p className="break-keep text-center text-[11px] font-bold text-slate-500">
                      {supported ? "마이크가 안 되면 아래에 직접 써도 돼요!" : "이 기기에서는 마이크를 쓸 수 없어요. 아래에 직접 쓰거나 보기를 눌러요!"}
                    </p>
                    <div className="mt-1.5 flex gap-1.5">
                      <input
                        data-testid="town-text-input"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") submit(text);
                        }}
                        placeholder="여기에 한국어로 써 보세요"
                        maxLength={60}
                        className="min-h-[44px] min-w-0 flex-1 rounded-xl border-2 border-slate-200 bg-white px-3 text-[14px] font-bold text-slate-800 outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        data-testid="town-text-submit"
                        onClick={() => submit(text)}
                        className="min-h-[44px] shrink-0 rounded-xl bg-slate-800 px-4 text-[14px] font-black text-white active:scale-95"
                      >
                        제출
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] font-black leading-none text-slate-500">👇 보기를 눌러도 돼요</p>
                    <div className="mt-1 grid gap-1.5">
                      {sc.choices.map((c, i) => (
                        <button
                          key={`${sc.id}-choice-${i}`}
                          type="button"
                          data-testid={`town-choice-${i}`}
                          onClick={() => submit(c.text)}
                          className="min-h-[44px] rounded-xl border-2 border-slate-200 bg-white px-3 py-1 text-left text-[13.5px] font-black leading-snug text-slate-800 active:scale-[0.98]"
                        >
                          {c.text}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
