import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { judgeReply, speakKorean, TOWN_PASS_SCORE } from "@/lib/town";
import { EXPLORE_REWARD_RICE } from "@/lib/miniroom";
import { coverBox, spotScenario } from "@/lib/townExplore";

// 🔍 v1.3.2 자유 탐험(물건·시설 터치 학습) — "버튼 접기"를 누르면 방 그림 위 반짝이는 핫스팟을 톡톡 눌러 배운다
//   · 7곳(편의점·서울 카페·쌀알 은행·병원·학교·강아지샵·소품가게) 공통 컴포넌트 · 데이터는 townData.js 의 building.hotspots
//   · 핫스팟을 누르면 → (1) 작은 아바타(현재 의상 스프라이트)가 그쪽으로 살짝 걸어가 손가락으로 가리키고,
//                       (2) 하단에 슬림 1층 학습 카드(이름 · 가격/역할 · 물어보기/대답 문장 · 듣기 · 0.7배속 · 마이크 따라 말하기)
//   · 🔍 따라 말하기 성공 = 🍚 +5 (물건마다 하루 1번 · 연습·듣기는 무제한) — localStorage(kcf_miniroom_v1) 미니 서울 재화로만 적립
//   · 그림 위 좌표는 9:16 원본(720×1280) 기준 % — 화면 비율이 달라도 background:cover 와 같은 상자(cover box)를 계산해 정확히 얹는다
//   · 무료 Web Speech API + 브라우저 내장 음성만 사용(₩0) · 서버·유료 API 0 · 75% 일치율 채점은 기존 judgeReply 그대로

const EXPLORE_CSS = `
@keyframes kcfSpotPulse { 0%,100% { transform: translate(-50%,-50%) scale(1); opacity: 0.92; } 50% { transform: translate(-50%,-50%) scale(1.14); opacity: 1; } }
@keyframes kcfSpotHalo { 0% { transform: translate(-50%,-50%) scale(0.6); opacity: 0.55; } 70% { opacity: 0.12; } 100% { transform: translate(-50%,-50%) scale(1.9); opacity: 0; } }
@keyframes kcfSpotTwinkle { 0%,100% { opacity: 0.25; transform: scale(0.7); } 50% { opacity: 1; transform: scale(1); } }
@keyframes kcfExploreHop { 0%,100% { transform: translateY(0); } 45% { transform: translateY(-14%); } }
.kcf-spot { position: absolute; transform: translate(-50%,-50%); }
.kcf-spot-core { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 9999px;
  border: 2px solid rgba(255,255,255,0.95); background: radial-gradient(circle at 35% 30%, #fffbe8 0%, #fde68a 62%, #fbbf24 100%);
  box-shadow: 0 6px 16px -6px rgba(120,53,15,0.85), 0 0 0 3px rgba(253,230,138,0.45); font-size: 19px; line-height: 1;
  animation: kcfSpotPulse 2.1s ease-in-out infinite; }
.kcf-spot-halo { position: absolute; left: 50%; top: 50%; width: 40px; height: 40px; border-radius: 9999px;
  background: radial-gradient(circle, rgba(253,230,138,0.95) 0%, rgba(251,191,36,0.35) 55%, rgba(251,191,36,0) 72%);
  animation: kcfSpotHalo 2.1s ease-out infinite; pointer-events: none; }
.kcf-spot-twinkle { position: absolute; font-size: 11px; pointer-events: none; animation: kcfSpotTwinkle 1.6s ease-in-out infinite; }
.kcf-spot[data-active="1"] .kcf-spot-core { background: radial-gradient(circle at 35% 30%, #ffffff 0%, #a7f3d0 60%, #34d399 100%);
  box-shadow: 0 8px 18px -6px rgba(6,95,70,0.9), 0 0 0 4px rgba(167,243,208,0.55); }
.kcf-explore-avatar { position: absolute; transform: translate(-50%,-100%); transition: left 420ms ease-out, top 420ms ease-out; pointer-events: none; }
.kcf-explore-avatar[data-hop="1"] .kcf-explore-avatar-body { animation: kcfExploreHop 0.5s ease-out 1; }
@media (prefers-reduced-motion: reduce) {
  .kcf-spot-core, .kcf-spot-halo, .kcf-spot-twinkle, .kcf-explore-avatar-body { animation: none !important; }
  .kcf-explore-avatar { transition: none !important; }
}
@media (max-height: 720px) {
  .kcf-spot-core { width: 34px; height: 34px; font-size: 16px; }
  .kcf-spot-halo { width: 34px; height: 34px; }
}
`;

export default function TownExploreOverlay({
  building,
  spots,
  charSprite = "sprite-hanbok.png",
  doneKeys = [],
  onReward,
  hint = "반짝이는 곳을 톡 눌러 보세요!",
}) {
  const stageRef = useRef(null);
  const [box, setBox] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [note, setNote] = useState("");
  const [listening, setListening] = useState(false);
  const [result, setResult] = useState(null); // { ok, score, amount, said, done }
  const recRef = useRef(null);
  const timerRef = useRef(null);
  const activeRef = useRef(null);
  activeRef.current = activeId;

  const list = useMemo(() => (Array.isArray(spots) ? spots.filter((s) => s && s.id) : []), [spots]);
  const active = useMemo(() => list.find((s) => s.id === activeId) || null, [list, activeId]);
  const doneSet = useMemo(() => new Set(Array.isArray(doneKeys) ? doneKeys : []), [doneKeys]);
  const spotKey = (spot) => `${building && building.id ? building.id : ""}:${spot.id}`;

  // 그림이 실제로 그려지는 상자를 잰다 (화면 회전·짧은 폰·웹뷰 대응)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setBox(coverBox(r.width, r.height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clearMic = useCallback(() => {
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
  }, []);

  useEffect(() => () => clearMic(), [clearMic]);

  const submit = useCallback(
    (raw, confidence) => {
      const spot = activeRef.current ? list.find((s) => s.id === activeRef.current) : null;
      if (!spot) return;
      const value = String(raw ?? "").trim();
      const j = judgeReply(spotScenario(spot), value, confidence === undefined || confidence === null ? undefined : { confidence });
      if (j.reason === "empty") {
        setNote("한 글자라도 말해 보세요!");
        return;
      }
      setNote("");
      const key = `${building && building.id ? building.id : ""}:${spot.id}`;
      if (!j.ok) {
        setResult({
          ok: false,
          score: j.score ?? 0,
          said: value.slice(0, 80),
          amount: 0,
          done: doneSet.has(key),
          unclear: j.reason === "unclear",
        });
        return;
      }
      // 성공 — 오늘 처음이면 +5🍚, 이미 받았으면 연습만(중복 적립 0)
      const r = onReward ? onReward(spot) : null;
      const already = doneSet.has(key) || (r && r.ok === false);
      setResult({
        ok: true,
        score: j.score ?? 0,
        said: value.slice(0, 80),
        amount: r && r.ok ? r.amount : 0,
        done: Boolean(already),
        rice: r && typeof r.rice === "number" ? r.rice : undefined,
      });
    },
    [building, doneSet, list, onReward],
  );
  const submitRef = useRef(submit);
  submitRef.current = submit;

  const startMic = () => {
    if (listening) {
      clearMic();
      return;
    }
    setNote("");
    const Ctor = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
    if (!Ctor) {
      setNote("이 기기에서는 마이크를 쓸 수 없어요. 듣기로 여러 번 들어 보세요 👇");
      return;
    }
    let rec = null;
    try {
      rec = new Ctor();
    } catch {
      setNote("이 기기에서는 마이크를 쓸 수 없어요. 듣기로 여러 번 들어 보세요 👇");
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
      const conf = alt && typeof alt.confidence === "number" && Number.isFinite(alt.confidence) && alt.confidence > 0 ? alt.confidence : undefined;
      finish();
      submitRef.current?.(said, conf);
    };
    rec.onerror = (ev) => {
      const code = (ev && ev.error) || "unknown";
      finish();
      setNote(
        code === "not-allowed" || code === "service-not-allowed"
          ? "마이크 권한이 꺼져 있어요. 듣기로 연습해도 좋아요 👇"
          : code === "no-speech"
            ? "잘 안 들렸어요. 한 번 더 말해 봐요 👇"
            : "마이크를 쓰기 어려워요. 듣기로 연습해도 좋아요 👇",
      );
    };
    rec.onend = () => {
      if (done) return;
      finish();
      setNote((prev) => prev || "잘 안 들렸어요. 한 번 더 말해 봐요 👇");
    };
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      finish();
      setNote("마이크를 시작하지 못했어요. 듣기로 연습해도 좋아요 👇");
      return;
    }
    timerRef.current = setTimeout(() => {
      if (done) return;
      finish();
      setNote((prev) => prev || "잘 안 들렸어요. 한 번 더 말해 봐요 👇");
    }, 9000);
  };

  const pickSpot = (spot) => {
    clearMic();
    setNote("");
    setResult(null);
    setActiveId((prev) => (prev === spot.id ? prev : spot.id));
  };
  const closeCard = () => {
    clearMic();
    setNote("");
    setResult(null);
    setActiveId(null);
  };

  const avatarPos = active ? { x: active.x, y: Math.min(96, active.y + 9) } : { x: 50, y: 74 };
  const activeDone = active ? doneSet.has(spotKey(active)) : false;

  return (
    <div data-testid="town-explore" data-building={building ? building.id : ""} className="pointer-events-none absolute inset-0 z-10">
      <style>{EXPLORE_CSS}</style>

      {/* ── 그림과 똑같은 좌표계(cover box) 위에 반짝이는 핫스팟을 얹는다 ── */}
      <div ref={stageRef} className="absolute inset-0 overflow-hidden">
        {box ? (
          <div
            data-testid="town-explore-stage"
            data-cover-left={Math.round(box.left)}
            data-cover-top={Math.round(box.top)}
            data-cover-width={Math.round(box.width)}
            data-cover-height={Math.round(box.height)}
            className="absolute"
            style={{ left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` }}
          >
            {/* 작은 아바타 — 핫스팟을 누를 때마다 그쪽으로 살짝 걸어가 가리킨다 (현재 입은 옷 스프라이트) */}
            <div
              data-testid="town-explore-avatar"
              data-avatar-x={avatarPos.x}
              data-avatar-y={avatarPos.y}
              className="kcf-explore-avatar"
              style={{ left: `${avatarPos.x}%`, top: `${avatarPos.y}%`, width: "9.5%" }}
            >
              <span
                aria-hidden="true"
                className="kcf-explore-avatar-body block w-full"
                style={{
                  aspectRatio: "32 / 46",
                  backgroundImage: `url(./miniroom/${charSprite})`,
                  backgroundSize: "500% 400%",
                  backgroundPosition: "0% 0%",
                  backgroundRepeat: "no-repeat",
                  imageRendering: "pixelated",
                  filter: "drop-shadow(0 4px 5px rgba(15,23,42,0.35))",
                }}
              />
            </div>

            {list.map((spot) => {
              const isActive = spot.id === activeId;
              return (
                <button
                  key={spot.id}
                  type="button"
                  data-testid={`town-hotspot-${spot.id}`}
                  data-active={isActive ? "1" : "0"}
                  data-x={spot.x}
                  data-y={spot.y}
                  aria-label={`${spot.name} · ${spot.label} 배우기`}
                  onClick={() => pickSpot(spot)}
                  className="kcf-spot pointer-events-auto"
                  style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                >
                  <span className="kcf-spot-halo" aria-hidden="true" />
                  <span className="kcf-spot-core" aria-hidden="true">{spot.emoji}</span>
                  <span className="kcf-spot-twinkle" style={{ left: "-9px", top: "-7px" }} aria-hidden="true">✨</span>
                  <span className="kcf-spot-twinkle" style={{ right: "-8px", bottom: "-6px", animationDelay: "0.6s" }} aria-hidden="true">✨</span>
                  <span
                    className="absolute top-full mt-0.5 whitespace-nowrap rounded-full bg-white/92 px-1.5 py-[1px] text-[9.5px] font-black leading-tight text-slate-700 shadow-[0_2px_6px_-2px_rgba(15,23,42,0.55)]"
                    style={
                      spot.x < 20
                        ? { left: 0 }
                        : spot.x > 80
                          ? { right: 0 }
                          : { left: "50%", transform: "translateX(-50%)" }
                    }
                  >
                    {spot.name}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* ── 아무것도 안 골랐을 때: 한 줄 안내 ── */}
      {!active ? (
        <p
          data-testid="town-explore-hint"
          className="pointer-events-none absolute left-3 top-1.5 z-20 max-w-[62%] rounded-full bg-white/88 px-3 py-1 text-[11px] font-black leading-tight text-slate-600 shadow-[0_8px_18px_-10px_rgba(15,23,42,0.6)] backdrop-blur"
        >
          🔍 {hint}
        </p>
      ) : null}

      {/* ── 슬림 1층 학습 카드 — 물건 이름 · 가격/역할 · 물어보기/대답 · 듣기 · 0.7배속 · 🎤 따라 말하기 ── */}
      {active ? (
        <div
          data-testid="town-explore-card"
          data-spot={active.id}
          className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 px-3 pb-1.5"
          style={{ paddingBottom: "max(6px, env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="rounded-[20px] border-2 border-white/90 bg-white/92 px-3 py-2.5 shadow-[0_12px_28px_-14px_rgba(15,23,42,0.6)] backdrop-blur-md">
            <div className="flex items-start gap-2">
              <span aria-hidden="true" className="text-[24px] leading-none">{active.emoji}</span>
              <div className="min-w-0 flex-1">
                <p data-testid="town-explore-name" className="break-keep text-[15px] font-black leading-tight text-slate-900">
                  {active.name}
                  <span data-testid="town-explore-label" className="ml-1.5 text-[13px] font-black text-amber-700">{active.label}</span>
                </p>
                <p className="mt-0.5 break-keep text-[11px] font-bold leading-snug text-slate-500">
                  🫵 {active.ask}
                </p>
              </div>
              <button
                type="button"
                data-testid="town-explore-close"
                onClick={closeCard}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-black text-slate-500 active:scale-95"
              >
                닫기
              </button>
            </div>

            <p data-testid="town-explore-line" className="mt-1.5 break-keep text-[17px] font-black leading-snug text-slate-900">
              “{active.line}”
            </p>

            <div className="mt-1.5 flex gap-1.5">
              <button
                type="button"
                data-testid="town-explore-listen"
                onClick={() => speakKorean(active.line, 1)}
                className="min-h-[40px] flex-1 rounded-[14px] border-2 border-sky-200 bg-sky-50 px-2 text-[13px] font-black text-sky-700 active:scale-95"
              >
                듣기
              </button>
              <button
                type="button"
                data-testid="town-explore-slow"
                onClick={() => speakKorean(active.line, 0.7)}
                className="min-h-[40px] flex-1 rounded-[14px] border-2 border-emerald-200 bg-emerald-50 px-2 text-[13px] font-black text-emerald-700 active:scale-95"
              >
                0.7배속 느리게
              </button>
            </div>

            <button
              type="button"
              data-testid="town-explore-mic"
              aria-pressed={listening}
              onClick={startMic}
              className={
                "mt-1.5 flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-[16px] px-3 text-[15px] font-black shadow-[0_10px_22px_-14px_rgba(245,158,11,0.95)] ring-2 active:scale-[0.98] " +
                (listening
                  ? "animate-pulse bg-gradient-to-r from-rose-500 to-red-500 text-white ring-rose-200"
                  : activeDone
                    ? "bg-gradient-to-r from-slate-200 to-slate-100 text-slate-600 ring-slate-200"
                    : "bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-amber-950 ring-amber-200")
              }
            >
              {listening ? "🔴 듣고 있어요… (다시 누르면 그만)" : activeDone ? "🎤 연습 또 하기 (오늘 보상 완료)" : `🎤 따라 말하기 (+${EXPLORE_REWARD_RICE}🍚)`}
            </button>

            {result ? (
              <div
                data-testid="town-explore-result"
                data-ok={result.ok ? "1" : "0"}
                data-amount={result.amount}
                aria-live="polite"
                className={
                  "mt-1.5 rounded-[14px] border-2 px-2.5 py-1.5 " +
                  (result.ok ? "border-emerald-300 bg-emerald-50" : "border-rose-200 bg-rose-50")
                }
              >
                <p className="break-keep text-[12.5px] font-black leading-tight text-slate-800">
                  {result.ok
                    ? result.amount > 0
                      ? `정확해요! +${result.amount}🍚 · 일치율 ${result.score}%`
                      : `정확해요! 일치율 ${result.score}% · 오늘 보상은 이미 받았어요(연습 무제한)`
                    : result.unclear
                      ? "조금 더 또박또박 말해 봐요! (차감 없음)"
                      : `아쉬워요! 일치율 ${result.score}% · 기준 ${TOWN_PASS_SCORE}%`}
                </p>
                {result.said ? <p className="mt-0.5 line-clamp-1 break-keep text-[11px] font-bold text-slate-500">내가 말한 것: “{result.said}”</p> : null}
              </div>
            ) : null}

            {note ? (
              <p data-testid="town-explore-note" className="mt-1.5 break-keep rounded-xl bg-rose-50 px-2.5 py-1 text-center text-[11.5px] font-black text-rose-700">
                {note}
              </p>
            ) : null}

            <p className="mt-1 break-keep text-center text-[10px] font-black leading-none text-slate-500">
              {active.tip} · 같은 물건은 하루 1번 +{EXPLORE_REWARD_RICE}🍚 (연습은 무제한)
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
