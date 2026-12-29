import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { useAuth } from "@/lib/AuthContext";
import { recordUnifiedSession } from "@/lib/unifiedHistory";
import { recordGameComplete } from "@/lib/rewards";
import { BgmToggle } from "@/components/common/BackgroundMusic";
import { mountSpellingBee } from "@/lib/spellingBeeEngine";

/**
 * 🐝 한·영 스펠링 비 (BattleLingo Spelling Bee) — 말문클릭 정식판 (#/games/spelling-bee)
 *
 * 2026-12-29 정식 탑재 — 배틀링고·영고·말문클릭 공용 엔진(spellingBeeEngine.js) + 120단어(spellingBeeData.js)
 *  · 한국어 60단어(easy/medium/hard 각 20 · 자모 31타일 조합) + English 60단어(easy/medium/hard 각 20) — 말문클릭은 한국어 기본
 *  · 채점 = 100% 타일 탭 · 실제 키보드 (두벌식/알파벳) — 음성 인식은 정답 뒤 "🎤 한 번 따라 말해 보세요!" 선택 보너스만(하트·점수 차감 0)
 *  · 3하트 · 콤보 · 20초 타이머(끄기 가능) · 첫 화면 3단계 안내 카드(초1·70대 3초 이해)
 *  · 다시 듣기 · 🐢 천천히(0.7×) · 💡 뜻 · 📖 예문(빈칸) · 오답 자모 빨강/초록 diff · 다시 볼 단어
 *  · 정적 MP3 240개(public/spelling-bee-audio · 24kHz·32kbps 모노 · 무음 제거 · ₩0)
 *  · BGM 은 전역 bgmEngine 그대로 · 단어 MP3·효과음 재생 중 자동 덕킹 · 따라 말하기 중 마이크 음소거
 *  · 한 판 완료 → 🏆 학습 보상(recordGameComplete) + 📊 통합 학습 이력(student_history · site malmun · game spelling-bee)
 *    → 마이페이지·관리자 「전체 학생 통합 이력 (5대 앱 합산)」에 바로 반영
 */

const CSS = `
.sbp-root{max-width:560px;margin:0 auto;padding:0 0 16px;min-height:100vh;background:linear-gradient(180deg,#F7FAFF 0%,#EAF1FF 100%)}
.sbp-top{display:flex;align-items:center;gap:8px;padding:6px 10px;height:50px;background:linear-gradient(180deg,#2563eb,#1d4ed8);color:#fff}
.sbp-btn{width:40px;height:38px;border-radius:12px;background:rgba(255,255,255,.16);border:1.5px solid rgba(255,255,255,.38);color:#fff;
  font-size:18px;font-weight:800;display:flex;align-items:center;justify-content:center;text-decoration:none;cursor:pointer;padding:0;flex:none}
.sbp-btn:active{transform:translateY(1px)}
.sbp-ttl{flex:1;min-width:0;font-weight:900;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 4px}
.sbp-ttl small{font-weight:700;font-size:11px;color:#cfe0ff;margin-left:4px}
@media (max-width:420px){ .sbp-ttl small{display:none} }
.sbp-bgm{flex:none;display:inline-flex;align-items:center}.sbp-bgm .bgm-toggle{color:#fff;background:rgba(255,255,255,.16);border:1.5px solid rgba(255,255,255,.38)}
.sbp-reward{flex:none;font-size:11.5px;font-weight:900;color:#053b1e;background:linear-gradient(180deg,#86efac,#22c55e);border-radius:999px;padding:4px 9px;white-space:nowrap}
`;

export default function SpellingBeePage() {
  const { lang } = useI18n();
  const { user, isAuthenticated } = useAuth();
  const hostRef = useRef(null);
  const userRef = useRef(null);
  userRef.current = user || null;
  const authRef = useRef(false);
  authRef.current = !!isAuthenticated;
  const [reward, setReward] = useState(null);
  const rewardTimer = useRef(0);
  const uiLang = String(lang || "ko").toLowerCase().startsWith("ko") ? "ko" : "en";

  const onComplete = useCallback((p) => {
    try {
      const durationSec = Math.max(0, Number(p.durationSec) || 0);
      const accuracy = Math.max(0, Math.min(100, Number(p.accuracy) || 0));
      const minutes = Math.max(1, Math.round(durationSec / 60));
      const wrongItems = Array.isArray(p.wrongItems) ? p.wrongItems : [];
      // 🏆 학습 보상 — 게임을 끝까지 마치면 불꽃·별·XP 적립(이 기기 · 회원·비회원 모두 · 실패해도 게임 흐름 무관)
      try {
        recordGameComplete({ gameType: "spelling-bee", accuracy });
      } catch (e) { /* 무시 */ }
      // 📊 통합 학습 이력(student_history · site malmun) — 회원은 로그인 이메일 키, 비회원은 연결 키/대기열
      try {
        recordUnifiedSession({
          site: "malmun",
          game: "spelling-bee",
          minutes,
          score: Number(p.score) || 0,
          total: Number(p.answered) || 0,
          accuracy,
          wrongItems,
          email: authRef.current && userRef.current && userRef.current.email ? userRef.current.email : "",
        }).catch(() => {});
      } catch (e) { /* 무시 */ }
      setReward({ accuracy, score: Number(p.score) || 0 });
      if (rewardTimer.current) clearTimeout(rewardTimer.current);
      rewardTimer.current = window.setTimeout(() => setReward(null), 3600);
    } catch (e) {
      /* 보상·저장 실패는 게임 흐름을 막지 않는다 */
    }
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const base = (import.meta.env && import.meta.env.BASE_URL) || "./";
    const inst = mountSpellingBee(el, {
      audioBase: `${base}spelling-bee-audio/`,
      lang: uiLang,
      defaultMode: "ko", // 말문클릭 = 한국어 스펠링 비 기본 (첫 화면에서 English 로 바로 전환 가능)
      defaultLevel: "easy",
      onComplete,
    });
    return () => inst.destroy();
  }, [uiLang, onComplete]);

  useEffect(() => () => { if (rewardTimer.current) clearTimeout(rewardTimer.current); }, []);

  return (
    <div className="sbp-root" data-testid="spelling-bee-page" lang={uiLang} dir="ltr">
      <style>{CSS}</style>
      <header className="sbp-top">
        <Link to="/games" className="sbp-btn" aria-label={uiLang === "ko" ? "게임 목록" : "Game list"} data-testid="sbp-home-link">🏠</Link>
        <div className="sbp-ttl">🐝 {uiLang === "ko" ? "한·영 스펠링 비" : "Korean · English Spelling Bee"}<small>Spelling Bee</small></div>
        {/* 🎵 / 🔇 무료 BGM 토글 — 전역 bgmEngine 그대로 (단어 MP3·효과음 재생 중 자동 덕킹 · 마이크 중 음소거) */}
        <span className="sbp-bgm"><BgmToggle /></span>
        {reward && (
          <span className="sbp-reward" data-testid="sbp-reward">🏆 {reward.accuracy}%</span>
        )}
        <Link to="/rewards" className="sbp-btn" aria-label={uiLang === "ko" ? "학습 보상" : "Rewards"} title={uiLang === "ko" ? "학습 보상" : "Rewards"} data-testid="sbp-rewards-link">🏆</Link>
      </header>
      <div ref={hostRef} data-testid="spelling-bee-host" />
    </div>
  );
}
