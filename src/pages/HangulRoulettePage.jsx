import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { useAuth } from "@/lib/AuthContext";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { recordUnifiedSession, autoConnectEmail, getKeyInfo } from "@/lib/unifiedHistory";
import {
  readLocalStamps,
  writeLocalStamps,
  mergeStamps,
  loadCloudStamps,
  saveCloudStamps,
  stampCount,
} from "@/lib/hangulStamps";

/**
 * 🎡 한글 소리 룰렛 (가나다 휠) — 말문클릭 정식판 (#/games/hangul-roulette)
 *
 * 2026-12-28 정식 탑재 (성헌님 승인 [#77029] · 따라하기 + 140칸 도장 + 통합 이력):
 *  · public/games/hangul-roulette.html (같은 출처 iframe · 140개 원어민 Edge-TTS MP3 base64 내장 · ₩0)
 *  · 3가지 모드 — 🔊 자유 돌리기(모음 10 × 자음 14 = 140음절) · 🎯 소리 퀴즈(10문제) · 🎤 따라하기(무료 브라우저 SpeechRecognition ko-KR)
 *      마이크 미지원(아이폰·카톡 인앱 등)은 친절 안내 + "✅ 따라 말했어요(직접 체크)" 대체 버튼 — 크래시 0
 *  · ⭐ 140칸 마스터 도장 — localStorage(hangul_roulette_stamps_v1) + Firestore student_history/{key}.hangul_stamps 동기화
 *      (malmoonclick.com 커스텀 도메인은 kc2027-writer.html 위임 · github.io 는 직접 commit)
 *  · Web Audio 자체 합성 BGM(₩0 · 3배 볼륨 0.36 · MP3 재생 덕킹 0.06 · 🎤 마이크 0 · 🎵 토글) — 이 화면에서는 전역 BGM 양보(bgmRoute)
 *  · 퀴즈 10문제 완주 / 따라하기 세션 완료 → postMessage ─▶
 *      · 🏆 학습 보상 자동 적립(recordGameComplete: useGameResultSave 안에서 적립)
 *      · 📊 통합 학습 이력(student_history · site:'malmun' · game:'hangul_roulette') · 2027 자동 학습 기록(learning_logs) 합산
 *      · 비로그인도 100% 무료 플레이(기기 rewards 적립 · 통합 이력은 키 연결 시 대기열에서 합산)
 */
const CSS = `
.hr-root{position:fixed; inset:0; z-index:70; display:flex; flex-direction:column; background:#e0edff; overflow:hidden;
  font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif}
.hr-topbar{display:flex; align-items:center; gap:6px; padding:5px 8px; min-height:46px; flex:none;
  background:linear-gradient(180deg,#2563eb,#1d4ed8); color:#fff; box-shadow:0 2px 8px rgba(29,78,216,.35)}
.hr-btn{width:38px; height:36px; border-radius:12px; background:rgba(255,255,255,.16); border:1.5px solid rgba(255,255,255,.38); color:#fff;
  font-size:18px; font-weight:800; display:flex; align-items:center; justify-content:center; text-decoration:none; cursor:pointer; padding:0; flex:none}
.hr-btn:active{transform:translateY(1px)}
.hr-title{flex:1; min-width:0; font-weight:900; font-size:15px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; padding:0 4px}
.hr-title small{font-weight:700; font-size:11px; color:#cfe0ff; margin-left:4px}
@media (max-width:420px){ .hr-title small{display:none} }
.hr-stamp{flex:none; font-size:11.5px; font-weight:900; color:#5b3d00; background:linear-gradient(180deg,#ffe07a,#ffb703);
  border-radius:999px; padding:4px 9px; white-space:nowrap; text-decoration:none; box-shadow:0 2px 0 #c98a00}
.hr-reward{flex:none; font-size:11.5px; font-weight:900; color:#053b1e; background:linear-gradient(180deg,#86efac,#22c55e);
  border-radius:999px; padding:4px 9px; white-space:nowrap; animation:hrPop .35s ease}
@keyframes hrPop{from{transform:scale(.7); opacity:0} to{transform:scale(1); opacity:1}}
.hr-frame{flex:1; width:100%; border:0; display:block; background:#e0edff; min-height:0}
.hr-toast{position:fixed; left:50%; bottom:16px; transform:translateX(-50%); z-index:75; background:rgba(6,78,59,.95); color:#ecfdf5;
  border:1.5px solid rgba(110,231,183,.7); border-radius:999px; padding:8px 16px; font-size:13px; font-weight:800; white-space:nowrap;
  box-shadow:0 8px 22px rgba(0,0,0,.35); pointer-events:none}
`;

function buildGameData(payload) {
  const mode = payload && payload.mode === "repeat" ? "repeat" : "quiz";
  const total = Math.max(1, Number(payload && payload.total) || 10);
  const correct = Math.max(0, Math.min(total, Number(payload && payload.correct) || 0));
  const wrong = Math.max(0, total - correct);
  const accuracy = Number.isFinite(Number(payload && payload.accuracy))
    ? Math.max(0, Math.min(100, Math.round(Number(payload.accuracy))))
    : Math.round((correct / total) * 100);
  const durationSec = Math.max(1, Math.round(Number(payload && payload.durationSec) || 60));
  const endedAt = new Date().toISOString();
  const startedAt = new Date(Date.now() - durationSec * 1000).toISOString();
  const wrongItems = Array.isArray(payload && payload.wrongItems) ? payload.wrongItems.slice(0, 20) : [];
  const perSec = Math.max(1, Math.round(durationSec / total));

  // answerRecords: 틀린 음절(오답노트) → 맞힌 음절 수만큼 채워 10문제 전부 기록
  const answerRecords = [];
  let idx = 0;
  for (const w of wrongItems) {
    idx += 1;
    answerRecords.push({
      questionIndex: idx,
      questionType: mode === "repeat" ? "hangul_say" : "hangul_listen",
      prompt: String((w && w.item) || ""),
      correctAnswer: String((w && w.answer) || ""),
      userAnswer: String((w && w.given) || ""),
      isCorrect: false,
      timeSpentSeconds: perSec,
      answeredAt: endedAt,
    });
  }
  const correctLeft = Math.max(0, total - answerRecords.length - wrong);
  for (let i = 0; i < correctLeft + Math.max(0, wrong - wrongItems.length); i += 1) {
    idx += 1;
    answerRecords.push({
      questionIndex: idx,
      questionType: mode === "repeat" ? "hangul_say" : "hangul_listen",
      prompt: mode === "repeat" ? "따라하기" : "소리 퀴즈",
      correctAnswer: "정답",
      userAnswer: "정답",
      isCorrect: true,
      timeSpentSeconds: perSec,
      answeredAt: endedAt,
    });
  }
  if (!answerRecords.length) {
    answerRecords.push({
      questionIndex: 1,
      questionType: "hangul_listen",
      prompt: "hangul_roulette",
      correctAnswer: "정답",
      userAnswer: "정답",
      isCorrect: correct > 0,
      timeSpentSeconds: durationSec,
      answeredAt: endedAt,
    });
  }

  return {
    gameType: "hangul_roulette",
    difficulty: mode,
    totalQuestions: total,
    score: Number.isFinite(Number(payload && payload.score)) ? Number(payload.score) : correct * 10,
    correctCount: correct,
    wrongCount: wrong,
    accuracy,
    durationSec,
    startedAt,
    endedAt,
    clientSessionId: `hangul-roulette-${mode}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    clientLearningSessionId: `hangul-roulette-learning-${Date.now()}`,
    answerRecords,
  };
}

export default function HangulRoulettePage() {
  const { t, lang } = useI18n();
  const { user, isAuthenticated } = useAuth();
  const iframeRef = useRef(null);
  const { saveResult } = useGameResultSave();
  const [reward, setReward] = useState(null);
  const [stampN, setStampN] = useState(0);
  const rewardTimer = useRef(0);
  const saveTimer = useRef(0);
  const cloudStampsRef = useRef(null);

  const src = useMemo(() => {
    let base = "games/hangul-roulette.html";
    try {
      base = new URL("games/hangul-roulette.html", document.baseURI).href;
    } catch (e) { /* 무시 */ }
    const l = String(lang || "ko").toLowerCase() === "ko" ? "ko" : "en";
    return `${base}?lang=${l}&embed=1`;
  }, [lang]);

  const studentKey = useCallback(() => {
    try {
      const info = getKeyInfo();
      if (info && info.key) return info.key;
      if (user && user.email) {
        const c = autoConnectEmail(user.email);
        return (c && c.key) || "";
      }
    } catch (e) { /* 무시 */ }
    return "";
  }, [user]);

  const localStampsNow = useCallback(() => {
    try {
      return readLocalStamps();
    } catch (e) {
      return {};
    }
  }, []);

  const pushStampsToFrame = useCallback((stamps) => {
    try {
      const frame = iframeRef.current;
      if (!frame || !frame.contentWindow || !stamps) return;
      frame.contentWindow.postMessage({ type: "HANGUL_ROULETTE_STAMPS", stamps }, "*");
    } catch (e) { /* 무시 */ }
  }, []);

  // ① 진입: 기기 도장 + 클라우드 도장 합치기 → iframe 에 전달
  useEffect(() => {
    const local = localStampsNow();
    setStampN(stampCount(local));
    let alive = true;
    const key = studentKey();
    if (!key) return () => { alive = false; };
    loadCloudStamps(key)
      .then((cloud) => {
        if (!alive) return;
        const merged = mergeStamps(local, cloud);
        cloudStampsRef.current = merged;
        writeLocalStamps(merged);
        setStampN(stampCount(merged));
        pushStampsToFrame(merged);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [localStampsNow, pushStampsToFrame, studentKey]);

  // ② 도장 변경 → 클라우드 저장(1.2초 묶어서)
  const scheduleCloudSave = useCallback(() => {
    const key = studentKey();
    if (!key) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = 0;
      const local = localStampsNow();
      if (!Object.keys(local).length) return;
      saveCloudStamps(key, local).catch(() => {});
    }, 1200);
  }, [localStampsNow, studentKey]);

  // ③ 게임 완료(퀴즈 10문제 / 따라하기 세션) → 학습 보상 · 통합 이력 · 2027 자동 학습 기록
  const onComplete = useCallback((payload) => {
    try {
      const gd = buildGameData(payload);
      // 🏆 학습 보상 + 오답노트 + 📊 통합 학습 이력 + 2027 자동 학습 기록 — 회원·비회원 모두 doSave 안에서 처리
      saveResult(gd);
      if (!isAuthenticated) {
        try {
          recordUnifiedSession({
            site: "malmun",
            game: "hangul_roulette",
            minutes: Math.max(1, Math.round(gd.durationSec / 60)),
            score: gd.score,
            total: gd.totalQuestions,
            accuracy: gd.accuracy,
            wrongItems: gd.answerRecords
              .filter((r) => r && !r.isCorrect)
              .map((r) => ({ item: r.prompt, answer: r.correctAnswer, given: r.userAnswer })),
            email: "",
          }).catch(() => {});
        } catch (e) { /* 무시 */ }
      }
      setReward({ accuracy: gd.accuracy, score: gd.score, correct: gd.correctCount, total: gd.totalQuestions });
      if (rewardTimer.current) clearTimeout(rewardTimer.current);
      rewardTimer.current = window.setTimeout(() => setReward(null), 3600);
    } catch (e) {
      /* 보상·저장 실패는 게임 흐름을 막지 않는다 */
    }
  }, [isAuthenticated, saveResult]);

  // ④ iframe → 부모 메시지
  useEffect(() => {
    const onMsg = (e) => {
      const frame = iframeRef.current;
      if (!frame || e.source !== frame.contentWindow) return;
      const d = e.data;
      if (!d || typeof d !== "object") return;
      if (d.type === "HANGUL_ROULETTE_READY") {
        const s = cloudStampsRef.current || localStampsNow();
        if (s) pushStampsToFrame(s);
        return;
      }
      if (d.type === "HANGUL_ROULETTE_STAMPS" && d.stamps) {
        const merged = mergeStamps(localStampsNow(), d.stamps);
        writeLocalStamps(merged);
        setStampN(stampCount(merged));
        return;
      }
      if (d.type === "HANGUL_ROULETTE_STAMP") {
        if (typeof d.count === "number") setStampN(d.count);
        else setStampN(stampCount(localStampsNow()));
        scheduleCloudSave();
        return;
      }
      if (d.type === "HANGUL_ROULETTE_COMPLETE") {
        onComplete(d);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [localStampsNow, onComplete, pushStampsToFrame, scheduleCloudSave]);

  useEffect(() => () => {
    if (rewardTimer.current) clearTimeout(rewardTimer.current);
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  return (
    <div className="hr-root" data-testid="hr-root" lang={lang} dir="ltr">
      <style>{CSS}</style>
      <header className="hr-topbar">
        <Link to="/games" className="hr-btn" aria-label={t("p27.roulette.homeAria")} data-testid="hr-home-link">🏠</Link>
        <div className="hr-title">
          🎡 {t("p27.roulette.title")} <small>{t("p27.roulette.sub")}</small>
        </div>
        {reward && (
          <span className="hr-reward" data-testid="hr-reward">
            🏆 {reward.accuracy}%
          </span>
        )}
        {!reward && (
          <span className="hr-stamp" data-testid="hr-stamp-chip">
            {t("p27.roulette.stampChip", { n: stampN })}
          </span>
        )}
        <Link to="/rewards" className="hr-btn" aria-label={t("p27.roulette.rewardsAria")} title={t("p27.roulette.rewardsAria")} data-testid="hr-rewards-link">🏆</Link>
      </header>
      <iframe
        ref={iframeRef}
        className="hr-frame"
        src={src}
        title={t("p27.roulette.title")}
        data-testid="hr-frame"
        allow="autoplay; microphone; fullscreen"
      />
      {reward && (
        <div className="hr-toast" data-testid="hr-reward-toast">
          🏆 {t("p27.roulette.rewardToast", { n: reward.accuracy })}
        </div>
      )}
    </div>
  );
}
