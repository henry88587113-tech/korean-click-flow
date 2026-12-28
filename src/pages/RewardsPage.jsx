import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useI18n } from "@/i18n/I18nContext";
import { useAuth } from "@/lib/AuthContext";
import { loadMyLearningLog } from "@/lib/autoStudyService";
import { auth } from "@/lib/firebase";
import {
  readUnifiedRewards,
  syncSiteRewards,
  mergeUnifiedRewards,
  unifiedSiteLabel,
} from "@/lib/unifiedRewards";
import {
  REWARDS_RULES,
  MILESTONES,
  LEAGUE_TIERS,
  SHOP_SLOTS,
  loadRewards,
  subscribeRewards,
  recordAttendance,
  buyShopItem,
  equipShopItem,
  isRewardsTutorialDone,
  markRewardsTutorialDone,
  getWeeklyXp,
  getTierProgress,
  getWeeklyGoal,
  getChallengeProgress,
  getWeekStamps,
  isStampedToday,
  getMilestones,
  getShopView,
  getEquippedItem,
  weekDayKeys,
  kstDayKey,
} from "@/lib/rewards";

/**
 * 🏆 학습 보상 (#/rewards) — 2026-12-28 신규
 *
 *  ① 🔥 연속 출석 불꽃(스트릭) & 이번 주 달력 스탬프 + 3·7·14·30일 배지
 *  ② ⭐ 비환전 학습 별(★) & 꾸미기 상점(칭호·배지·테두리·테마) + 프로필 카드 미리보기
 *  ③ ⚡ 주간 학습 리그(브론즈~마스터 5티어 · 이번 주 XP · 개인 목표 게이지)
 *       · 비로그인: 이 기기 기록 기준 / 로그인: 서버 learning_logs 실제 기록과 합산(최댓값 — 중복 계산 없음)
 *       · 다른 사람 순위는 지어내지 않는다 — 내 기록 + 티어 기준선만 정직하게 표시
 *  ④ 🎓 30일 완주 목표 안내판 — 수료증·장학 심사 / 기부 캠페인은 "준비 중·예정" 안내만(현금·결제 없음)
 *
 *  모든 별·불꽃·XP 는 비환전·비양도·앱 꾸미기 전용(현금·기프티콘·상품권 교환·랜덤 뽑기 없음).
 *  저장: 이 브라우저 localStorage(`kcf.rewards.v1`) · 유료 API 0원.
 */

const WEEKDAY_KEYS = [
  "p22.rewards.weekdayMon",
  "p22.rewards.weekdayTue",
  "p22.rewards.weekdayWed",
  "p22.rewards.weekdayThu",
  "p22.rewards.weekdayFri",
  "p22.rewards.weekdaySat",
  "p22.rewards.weekdaySun",
];

const TAB_KEYS = {
  title: "p22.rewards.tabTitle",
  badge: "p22.rewards.tabBadge",
  frame: "p22.rewards.tabFrame",
  theme: "p22.rewards.tabTheme",
};

export default function RewardsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [rewards, setRewards] = useState(() => loadRewards());
  const [tab, setTab] = useState("title");
  const [showTutorial, setShowTutorial] = useState(() => !isRewardsTutorialDone());
  const [toast, setToast] = useState("");
  const [serverInfo, setServerInfo] = useState({ status: "guest", sessions: 0, xp: 0 });
  // 📊 통합 보상 합계 (말문클릭 · 영고 · 읽기클릭 …) — unified_rewards/{emailKey} (₩0 · 실패해도 기기 기록으로 동작)
  const [cloudRewards, setCloudRewards] = useState(null);

  // 다른 화면(게임 완료·복습)에서도 같은 저장소를 갱신 → 이벤트로 즉시 반영
  useEffect(() => subscribeRewards((next) => setRewards(next)), []);

  // 로그인 상태면 내 보상 칸을 올리고, 다른 앱이 모은 합계를 읽어 온다 (읽기클릭 이력이 합계에 포함됨)
  // · 내 칸은 korean-click-flow Firestore(unified_rewards/{emailKey}) 에 로그인 토큰으로 쓴다(규칙: owner_user_id 본인)
  useEffect(() => {
    let alive = true;
    const email = String(user?.email || "").trim().toLowerCase();
    if (!email) {
      setCloudRewards(null);
      return undefined;
    }
    (async () => {
      try {
        const cur = auth && auth.currentUser;
        let accessToken = "";
        if (cur && typeof cur.getIdToken === "function") {
          accessToken = await cur.getIdToken().catch(() => "");
        }
        await syncSiteRewards("malmun", email, rewards, { uid: (cur && cur.uid) || user?.id || "", accessToken });
      } catch (e) { /* 무시 */ }
      const res = await readUnifiedRewards(email);
      if (alive) setCloudRewards(res && res.ok ? res : null);
    })();
    return () => { alive = false; };
  }, [user?.email, user?.id, rewards]);

  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(""), 3600);
    return () => clearTimeout(id);
  }, [toast]);

  // ③ 로그인했다면 서버(learning_logs)의 이번 주 실제 기록도 확인한다 — 실패해도 이 기기 기록으로 동작
  useEffect(() => {
    let alive = true;
    if (!user?.id) {
      setServerInfo({ status: "guest", sessions: 0, xp: 0 });
      return undefined;
    }
    setServerInfo((prev) => ({ ...prev, status: "loading" }));
    loadMyLearningLog(user.id)
      .then((log) => {
        if (!alive) return;
        const entries = Array.isArray(log?.entries) ? log.entries : [];
        const thisWeek = new Set(weekDayKeys());
        const weekEntries = entries.filter((e) => {
          const key = String(e?.date || "") || kstDayKey(Date.parse(e?.at || "") || Date.now());
          return thisWeek.has(key);
        });
        setServerInfo({
          status: "ok",
          sessions: weekEntries.length,
          xp: weekEntries.length * REWARDS_RULES.gameXp,
        });
      })
      .catch(() => {
        if (alive) setServerInfo({ status: "fail", sessions: 0, xp: 0 });
      });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const stampedToday = useMemo(() => isStampedToday(rewards), [rewards]);
  const weekStamps = useMemo(() => getWeekStamps(rewards), [rewards]);
  const milestoneList = useMemo(() => getMilestones(rewards), [rewards]);
  const shopView = useMemo(() => getShopView(rewards), [rewards]);
  const equipped = useMemo(
    () => ({
      title: getEquippedItem(rewards, "title"),
      badge: getEquippedItem(rewards, "badge"),
      frame: getEquippedItem(rewards, "frame"),
      theme: getEquippedItem(rewards, "theme"),
    }),
    [rewards]
  );

  const localWeeklyXp = useMemo(() => getWeeklyXp(rewards), [rewards]);
  const serverXp = serverInfo.status === "ok" ? serverInfo.xp : 0;
  const serverMerged = serverXp > localWeeklyXp;
  // 📊 다른 앱(읽기클릭·영고 …)이 unified_rewards 에 쓴 기록을 합산 (없으면 이 기기 기록 그대로)
  const unified = useMemo(
    () => mergeUnifiedRewards("malmun", rewards, cloudRewards?.sites || {}),
    [rewards, cloudRewards]
  );
  const weeklyXp = Math.max(localWeeklyXp, serverXp) + (unified.hasOther ? unified.otherWeeklyXp : 0);
  const streakShown = unified.hasOther ? Math.max(rewards.streak, unified.streakAll) : rewards.streak;
  const starsShown = unified.hasOther ? unified.totalStars : rewards.stars;
  const tierProg = getTierProgress(weeklyXp);
  const weeklyGoal = getWeeklyGoal(weeklyXp);
  const challenge = getChallengeProgress(rewards);

  const theme = equipped.theme?.theme || { accent: "#2563eb", soft: "#dbeafe", card: "#eff6ff", ink: "#1e3a8a" };
  const frame = equipped.frame?.frame || { border: "2px solid #e2e8f0", glow: "none" };

  const onStamp = useCallback(() => {
    const res = recordAttendance();
    if (res.ok && res.event) {
      const ev = res.event;
      let msg = t("p22.rewards.toastStamp", { streak: ev.streak, xp: ev.xp, stars: ev.stars });
      if (ev.milestones && ev.milestones.length) {
        const m = MILESTONES.find((x) => x.id === ev.milestones[0]);
        if (m) msg += ` · ${t("p22.rewards.toastMilestone", { name: t(m.nameKey), stars: ev.bonusStars })}`;
      }
      setToast(msg);
    }
    if (res.state) setRewards(res.state);
  }, [t]);

  const onBuy = useCallback((id) => {
    const res = buyShopItem(id);
    if (res.state) setRewards(res.state);
    if (res.ok) setToast(t("p22.rewards.buyDone"));
    else if (res.reason === "stars") setToast(t("p22.rewards.notEnough", { n: res.need }));
  }, [t]);

  const onEquip = useCallback((id) => {
    const res = equipShopItem(id);
    if (res.state) setRewards(res.state);
    if (res.ok) setToast(t("p22.rewards.equipDone"));
  }, [t]);

  const closeTutorial = useCallback(() => {
    markRewardsTutorialDone();
    setShowTutorial(false);
  }, []);

  const previewTitle = equipped.title ? t(equipped.title.nameKey) : "";

  return (
    <div
      className="min-h-screen overflow-x-hidden bg-slate-50"
      data-testid="rewards-page"
      style={{ "--rw-accent": theme.accent, "--rw-soft": theme.soft }}
    >
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl px-4 py-6 md:py-10">
        {/* ── 머리말 ── */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-slate-900">
              <span aria-hidden="true">🏆</span>
              <span>{t("p22.rewards.title")}</span>
            </h1>
            <p className="mt-1 break-keep text-sm font-medium text-slate-600">{t("p22.rewards.subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowTutorial(true)}
            data-testid="rewards-tutorial-reopen"
            className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
          >
            ❓ {t("p22.rewards.tutorialReopen")}
          </button>
        </div>

        <div className="mt-2 inline-flex flex-wrap items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-700 ring-1 ring-emerald-200">
          <span aria-hidden="true">🔒</span>
          <span data-testid="rewards-legal-chip">{t("p22.rewards.legalChip")}</span>
        </div>

        {/* ── 3초 요약 (불꽃 · 별 · 이번 주 XP) — 로그인하면 다른 앱(읽기클릭·영고) 합계 포함 ── */}
        <div className="mt-4 grid grid-cols-3 gap-2" data-testid="rewards-stats">
          <div className="rounded-2xl border border-orange-200 bg-orange-50 px-2 py-3 text-center">
            <p className="text-[11px] font-bold text-orange-700">{t("p22.rewards.statStreak")}</p>
            <p data-testid="rewards-stat-streak" className="mt-0.5 text-base font-black text-orange-800 sm:text-lg">
              {t("p22.rewards.statStreakValue", { n: streakShown })}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-2 py-3 text-center">
            <p className="text-[11px] font-bold text-amber-700">{t("p22.rewards.statStars")}</p>
            <p data-testid="rewards-stat-stars" className="mt-0.5 text-base font-black text-amber-800 sm:text-lg">
              {t("p22.rewards.statStarsValue", { n: starsShown })}
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-2 py-3 text-center">
            <p className="text-[11px] font-bold text-indigo-700">{t("p22.rewards.statWeeklyXp")}</p>
            <p data-testid="rewards-stat-xp" className="mt-0.5 text-base font-black text-indigo-800 sm:text-lg">
              {t("p22.rewards.statXpValue", { n: weeklyXp })}
            </p>
          </div>
        </div>

        {/* ── 📊 통합 학습 합계 (읽기클릭 · 말문클릭 · 영고 … 한 아이디로 합산) ── */}
        <section
          data-testid="rewards-unified-card"
          className="mt-4 rounded-3xl border border-indigo-200 bg-indigo-50/60 p-5 shadow-sm"
        >
          <h2 className="text-base font-black text-indigo-900">{t("p22.rewards.unifiedTitle")}</h2>
          {unified.hasOther ? (
            <>
              <p data-testid="rewards-unified-total" className="mt-1 text-sm font-black text-indigo-800">
                {t("p22.rewards.unifiedLine", { streak: streakShown, stars: starsShown, xp: rewards.xp + unified.otherXp })}
              </p>
              <ul className="mt-2 space-y-1.5" data-testid="rewards-unified-rows">
                {unified.rows.map((r) => (
                  <li
                    key={r.site}
                    data-testid={`rewards-unified-row-${r.site}`}
                    className="flex flex-wrap items-center justify-between gap-1 rounded-xl bg-white/80 px-3 py-2 text-xs font-bold text-indigo-900 ring-1 ring-indigo-100"
                  >
                    <span className="font-black">{unifiedSiteLabel(r.site)}</span>
                    <span>{t("p22.rewards.unifiedRow", { stars: r.stars, xp: r.xp, streak: r.streak, week: r.weeklyXp })}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] font-semibold leading-relaxed text-indigo-700/80">{t("p22.rewards.unifiedNote")}</p>
            </>
          ) : (
            <p data-testid="rewards-unified-hint" className="mt-1 break-keep text-xs font-semibold leading-relaxed text-indigo-800">
              {t("p22.rewards.unifiedHint")}
            </p>
          )}
        </section>

        {/* ── 처음 진입 3단계 안내 ── */}
        {showTutorial ? (
          <section
            data-testid="rewards-tutorial"
            className="mt-4 rounded-3xl border-2 border-amber-300 bg-amber-50 p-5 shadow-sm"
          >
            <h2 className="text-lg font-black text-amber-900">{t("p22.rewards.tutorialTitle")}</h2>
            <ol className="mt-3 space-y-2.5">
              {[
                { n: 1, emoji: "🔥", key: "p22.rewards.tutorialStep1" },
                { n: 2, emoji: "★", key: "p22.rewards.tutorialStep2" },
                { n: 3, emoji: "⚡", key: "p22.rewards.tutorialStep3" },
              ].map((s) => (
                <li key={s.n} className="flex items-center gap-3 rounded-2xl bg-white/80 px-3 py-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 text-sm font-black text-amber-950">
                    {s.n}
                  </span>
                  <span className="text-xl" aria-hidden="true">{s.emoji}</span>
                  <span className="text-sm font-bold text-amber-950">{t(s.key)}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs font-semibold text-amber-800">🔒 {t("p22.rewards.tutorialNote")}</p>
            <button
              type="button"
              onClick={closeTutorial}
              data-testid="rewards-tutorial-confirm"
              className="mt-4 w-full rounded-2xl bg-amber-500 px-4 py-3.5 text-base font-black text-white shadow-md transition hover:bg-amber-600 active:scale-[0.99]"
            >
              {t("p22.rewards.tutorialConfirm")}
            </button>
          </section>
        ) : null}

        {/* ── ① 🔥 오늘의 불꽃 (연속 출석 · 달력 스탬프 · 배지) ── */}
        <section
          data-testid="rewards-streak-card"
          className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black text-slate-900">{t("p22.rewards.streakTitle")}</h2>
            <span
              data-testid="rewards-streak-count"
              className="rounded-full bg-orange-100 px-3 py-1 text-sm font-black text-orange-700"
            >
              {t("p22.rewards.statStreakValue", { n: rewards.streak })}
            </span>
          </div>
          <p className="mt-1 break-keep text-sm text-slate-600">{t("p22.rewards.streakDesc")}</p>

          <div className="mt-4">
            {stampedToday ? (
              <div
                data-testid="rewards-stamped"
                className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 text-center"
              >
                <p className="text-lg font-black text-emerald-700">{t("p22.rewards.stampDone")}</p>
                <p data-testid="rewards-stamp-hint" className="mt-1 text-sm font-bold text-emerald-700">
                  {t("p22.rewards.stampHint", { n: rewards.streak })}
                </p>
                <p className="mt-0.5 text-xs font-medium text-emerald-600">{t("p22.rewards.stampDoneSub")}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={onStamp}
                data-testid="rewards-stamp-btn"
                className="w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-4 text-white shadow-lg shadow-orange-200 transition hover:brightness-105 active:scale-[0.99]"
              >
                <span className="block text-lg font-black">🔥 {t("p22.rewards.stampBtn")}</span>
                <span className="mt-0.5 block text-sm font-bold text-amber-50">
                  {t("p22.rewards.stampBtnSub", { xp: REWARDS_RULES.attendanceXp, stars: REWARDS_RULES.attendanceStars })}
                </span>
              </button>
            )}
          </div>

          <p className="mt-4 text-xs font-bold text-slate-500">{t("p22.rewards.weekTitle")}</p>
          <ol className="mt-2 grid grid-cols-7 gap-1.5" data-testid="rewards-week-stamps">
            {weekStamps.map((d, i) => (
              <li key={d.key} className="flex flex-col items-center gap-1">
                <span className="text-[11px] font-bold text-slate-400">{t(WEEKDAY_KEYS[i])}</span>
                <span
                  data-testid={`rewards-day-${i}`}
                  data-stamped={d.stamped ? "1" : "0"}
                  data-today={d.isToday ? "1" : "0"}
                  className={
                    "flex h-10 w-full items-center justify-center rounded-xl border text-lg " +
                    (d.stamped
                      ? "border-orange-300 bg-orange-50"
                      : d.isToday
                        ? "border-dashed border-blue-400 bg-blue-50 text-blue-400"
                        : "border-slate-200 bg-slate-50 text-slate-300")
                  }
                >
                  {d.stamped ? "🔥" : d.isToday ? "⭐" : "·"}
                </span>
              </li>
            ))}
          </ol>

          <p className="mt-4 text-xs font-bold text-slate-500">{t("p22.rewards.milestoneTitle")}</p>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="rewards-milestones">
            {milestoneList.map((m) => (
              <li
                key={m.id}
                data-testid={`rewards-milestone-${m.id}`}
                data-earned={m.earned ? "1" : "0"}
                className={
                  "rounded-2xl border px-2 py-3 text-center " +
                  (m.earned
                    ? "border-amber-300 bg-amber-50"
                    : "border-slate-200 bg-slate-50 opacity-70")
                }
              >
                <div className="text-2xl" aria-hidden="true">{m.earned ? m.emoji : "🔒"}</div>
                <div className={"mt-1 text-xs font-extrabold " + (m.earned ? "text-amber-800" : "text-slate-500")}>
                  {t(m.nameKey)}
                </div>
                <div className={"mt-0.5 text-[11px] font-bold " + (m.earned ? "text-emerald-600" : "text-slate-400")}>
                  {m.earned ? t("p22.rewards.milestoneEarned") : t("p22.rewards.milestoneLocked")}
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ── ② ⭐ 학습 별 & 꾸미기 상점 ── */}
        <section
          data-testid="rewards-shop-card"
          className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black text-slate-900">{t("p22.rewards.shopTitle")}</h2>
            <span
              data-testid="rewards-stars-count"
              className="rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-800"
            >
              {t("p22.rewards.shopBalance")}: ★ {rewards.stars}
            </span>
          </div>
          <p className="mt-1 break-keep text-sm text-slate-600">{t("p22.rewards.shopDesc")}</p>

          {/* 프로필 카드 미리보기 — 적용한 테두리 · 배지 · 칭호 · 테마 색이 바로 보인다 */}
          <div className="mt-4">
            <p className="text-xs font-bold text-slate-500">{t("p22.rewards.previewTitle")}</p>
            <div
              className="mt-2 rounded-[22px] p-1"
              style={frame.gradient ? { background: frame.gradient } : undefined}
            >
              <div
                data-testid="rewards-preview"
                data-title={rewards.equipped.title}
                data-badge={rewards.equipped.badge}
                data-frame={rewards.equipped.frame}
                data-theme={rewards.equipped.theme}
                className="flex items-center gap-3 rounded-[18px] px-4 py-4"
                style={{
                  background: theme.card,
                  border: frame.gradient ? "none" : frame.border,
                  boxShadow: frame.glow && frame.glow !== "none" ? frame.glow : "none",
                }}
              >
                <span
                  className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl"
                  style={{ background: theme.soft, border: `2px solid ${theme.accent}` }}
                  aria-hidden="true"
                >
                  {equipped.badge ? equipped.badge.emoji : "🌱"}
                  <span
                    className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full text-xs text-white"
                    style={{ background: theme.accent }}
                  >
                    ★
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-800">
                    {t("p22.rewards.previewName")} · <span className="font-bold text-slate-500">{t("p22.rewards.previewLevel")}</span>
                  </p>
                  <p
                    data-testid="rewards-preview-title"
                    className="mt-1 inline-flex max-w-full items-center gap-1 truncate rounded-full px-2.5 py-1 text-xs font-black"
                    style={{ background: theme.soft, color: theme.ink }}
                  >
                    {equipped.title ? `${equipped.title.emoji} ${previewTitle}` : ""}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 슬롯 탭 */}
          <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label={t("p22.rewards.shopTitle")}>
            {SHOP_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                role="tab"
                aria-selected={tab === slot}
                data-testid={`rewards-tab-${slot}`}
                onClick={() => setTab(slot)}
                className={
                  "rounded-xl px-3 py-2 text-sm font-extrabold transition " +
                  (tab === slot
                    ? "text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50")
                }
                style={tab === slot ? { background: theme.accent } : undefined}
              >
                {t(TAB_KEYS[slot])}
              </button>
            ))}
          </div>

          <ul className="mt-3 grid gap-2 sm:grid-cols-2" data-testid="rewards-shop-items">
            {shopView.bySlot[tab].map((item) => (
              <li
                key={item.id}
                data-testid={`rewards-item-${item.id}`}
                data-owned={item.owned ? "1" : "0"}
                data-equipped={item.equipped ? "1" : "0"}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl ring-1 ring-slate-200" aria-hidden="true">
                    {item.emoji}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-slate-800">{t(item.nameKey)}</p>
                    <p className="text-xs font-bold text-amber-600">
                      {item.cost === 0 ? t("p22.rewards.freeLabel") : `★ ${item.cost}`}
                    </p>
                  </div>
                </div>
                {item.owned ? (
                  item.equipped ? (
                    <span
                      data-testid={`rewards-equipped-${item.id}`}
                      className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-2 text-[11px] font-black text-emerald-700 ring-1 ring-emerald-200"
                    >
                      {t("p22.rewards.ownedEquipped")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEquip(item.id)}
                      data-testid={`rewards-equip-${item.id}`}
                      className="shrink-0 rounded-xl bg-slate-800 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-slate-700"
                    >
                      {t("p22.rewards.applyBtn")}
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={!item.affordable}
                    onClick={() => onBuy(item.id)}
                    data-testid={`rewards-buy-${item.id}`}
                    className={
                      "shrink-0 rounded-xl px-3 py-2 text-xs font-extrabold transition " +
                      (item.affordable
                        ? "bg-amber-400 text-amber-950 hover:bg-amber-300"
                        : "cursor-not-allowed bg-slate-200 text-slate-500")
                    }
                  >
                    {item.affordable
                      ? `★ ${item.cost} · ${t("p22.rewards.buyBtn")}`
                      : t("p22.rewards.needMore", { n: item.need })}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* ── ③ ⚡ 주간 학습 리그 (브론즈~마스터 5티어) ── */}
        <section
          data-testid="rewards-league-card"
          className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-lg font-black text-slate-900">{t("p22.rewards.leagueTitle")}</h2>
          <p className="mt-1 break-keep text-sm text-slate-600">{t("p22.rewards.leagueDesc")}</p>

          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3"
            style={{ background: tierProg.tier.soft }}
          >
            <div className="flex items-center gap-2">
              <span className="text-3xl" aria-hidden="true">{tierProg.tier.emoji}</span>
              <div>
                <p className="text-[11px] font-bold text-slate-500">{t("p22.rewards.statWeeklyXp")}</p>
                <p data-testid="rewards-tier" className="text-xl font-black" style={{ color: tierProg.tier.color }}>
                  {t(tierProg.tier.nameKey)}
                </p>
              </div>
            </div>
            <p data-testid="rewards-weekly-xp" className="text-lg font-black text-slate-800">
              {t("p22.rewards.leagueThisWeek", { n: weeklyXp })}
            </p>
          </div>

          {/* 다음 티어까지 진행 막대 */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>
                {tierProg.next
                  ? t("p22.rewards.leagueNext", { name: t(tierProg.next.nameKey), n: tierProg.xpNeed })
                  : t("p22.rewards.leagueMax")}
              </span>
              <span>{tierProg.percent}%</span>
            </div>
            <div className="mt-1.5 h-3.5 w-full overflow-hidden rounded-full bg-slate-100" data-testid="rewards-tier-bar">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${tierProg.percent}%`, background: tierProg.tier.color }}
              />
            </div>
          </div>

          {/* 이번 주 개인 목표 게이지 */}
          <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-700">
              <span>{t("p22.rewards.leagueGoalLabel", { goal: weeklyGoal.goal })}</span>
              <span data-testid="rewards-goal-count">{weeklyGoal.xp} / {weeklyGoal.goal} XP</span>
            </div>
            <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-200" data-testid="rewards-goal-bar">
              <div
                className={"h-full rounded-full transition-all " + (weeklyGoal.done ? "bg-emerald-500" : "bg-indigo-500")}
                style={{ width: `${weeklyGoal.percent}%` }}
              />
            </div>
            {weeklyGoal.done ? (
              <p className="mt-1.5 text-xs font-black text-emerald-600">{t("p22.rewards.leagueGoalDone")}</p>
            ) : null}
          </div>

          {/* 티어 기준선 (다른 사람 순위를 지어내지 않는다) */}
          <p className="mt-4 text-xs font-bold text-slate-500">{t("p22.rewards.leagueLadderTitle")}</p>
          <ul className="mt-2 space-y-1.5" data-testid="rewards-tier-ladder">
            {LEAGUE_TIERS.map((tr) => {
              const isNow = tr.id === tierProg.tier.id;
              return (
                <li
                  key={tr.id}
                  data-testid={`rewards-tier-${tr.id}`}
                  data-current={isNow ? "1" : "0"}
                  className={
                    "flex items-center justify-between rounded-xl border px-3 py-2 text-sm " +
                    (isNow ? "border-slate-400 bg-white shadow-sm" : "border-slate-100 bg-slate-50/60")
                  }
                >
                  <span className="flex items-center gap-2 font-extrabold text-slate-800">
                    <span aria-hidden="true">{tr.emoji}</span>
                    <span>{t(tr.nameKey)}</span>
                    {isNow ? (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-black text-white"
                        style={{ background: tr.color }}
                      >
                        {t("p22.rewards.leagueNow")}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-xs font-bold text-slate-500">{t("p22.rewards.leagueFrom", { n: tr.minXp })}</span>
                </li>
              );
            })}
          </ul>

          <p
            data-testid="rewards-league-source"
            className="mt-3 break-keep rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600"
          >
            {serverInfo.status === "ok"
              ? serverMerged
                ? `🖥️ ${t("p22.rewards.leagueSourceMerged", { local: localWeeklyXp, total: weeklyXp })} · ${t("p22.rewards.leagueSourceServer", { n: serverInfo.sessions, xp: serverInfo.xp })}`
                : `🖥️ ${t("p22.rewards.leagueSourceLocal")} · ${t("p22.rewards.leagueSourceServer", { n: serverInfo.sessions, xp: serverInfo.xp })}`
              : serverInfo.status === "fail"
                ? `⚠️ ${t("p22.rewards.leagueSourceServerFail")}`
                : serverInfo.status === "loading"
                  ? `🖥️ ${t("p22.rewards.leagueSourceLocal")}`
                  : `📱 ${t("p22.rewards.leagueSourceLocal")} · ${t("p22.rewards.leagueSourceLoginHint")}`}
          </p>
        </section>

        {/* ── ④ 🎓 30일 완주 목표 안내판 (2단계 예정 — 정직 안내) ── */}
        <section
          data-testid="rewards-challenge-card"
          className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-lg font-black text-slate-900">{t("p22.rewards.challengeTitle")}</h2>
          <p className="mt-1 break-keep text-sm text-slate-600">
            {challenge.done
              ? t("p22.rewards.challengeDoneDesc")
              : t("p22.rewards.challengeDesc", { n: challenge.days, total: challenge.total })}
          </p>

          <div className="mt-3 flex items-center justify-between text-sm font-black text-slate-800">
            <span data-testid="rewards-challenge-count">{challenge.days} / {challenge.total}</span>
            <span>{challenge.percent}%</span>
          </div>
          <div className="mt-1.5 h-3.5 w-full overflow-hidden rounded-full bg-slate-100" data-testid="rewards-challenge-bar">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all"
              style={{ width: `${challenge.percent}%` }}
            />
          </div>
          <div className="mt-2 grid grid-cols-10 gap-1" aria-hidden="true">
            {Array.from({ length: challenge.total }, (_, i) => (
              <span
                key={i}
                className={
                  "h-2.5 rounded-full " + (i < challenge.days ? "bg-emerald-500" : "bg-slate-200")
                }
              />
            ))}
          </div>
          {challenge.done ? (
            <p className="mt-2 text-sm font-black text-emerald-600">{t("p22.rewards.challengeDoneTitle")}</p>
          ) : null}

          <p className="mt-4 text-xs font-bold text-slate-500">{t("p22.rewards.challengeWhatTitle")}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2" data-testid="rewards-challenge-plans">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800">
                  <span aria-hidden="true">🎓</span>
                  <span>{t("p22.rewards.planScholarshipTitle")}</span>
                </p>
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800">
                  {t("p22.rewards.badgeSoon")}
                </span>
              </div>
              <p className="mt-1 break-keep text-xs text-slate-600">{t("p22.rewards.planScholarshipDesc")}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800">
                  <span aria-hidden="true">💝</span>
                  <span>{t("p22.rewards.planDonationTitle")}</span>
                </p>
                <span className="shrink-0 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-black text-sky-800">
                  {t("p22.rewards.badgePlanned")}
                </span>
              </div>
              <p className="mt-1 break-keep text-xs text-slate-600">{t("p22.rewards.planDonationDesc")}</p>
            </div>
          </div>
          <p
            data-testid="rewards-challenge-honest"
            className="mt-3 break-keep rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200"
          >
            ℹ️ {t("p22.rewards.challengeHonest")}
          </p>
        </section>

        {/* ── 법적 안전 안내 (비환전 · 비양도) ── */}
        <p
          data-testid="rewards-legal-note"
          className="mt-4 break-keep rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[11px] font-semibold leading-relaxed text-slate-500"
        >
          🔒 {t("p22.rewards.legalNote")}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 pb-4 text-sm font-bold">
          <Link to="/games" className="rounded-xl bg-blue-600 px-4 py-2.5 text-white hover:bg-blue-500">
            🎮 {t("nav.games")}
          </Link>
          <Link to="/" className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-700 hover:bg-slate-50">
            ← {t("nav.home")}
          </Link>
        </div>
      </main>

      {toast ? (
        <div
          role="status"
          data-testid="rewards-toast"
          className="fixed inset-x-0 bottom-6 z-[70] mx-auto w-fit max-w-[92vw] rounded-2xl bg-slate-900/95 px-4 py-3 text-center text-sm font-extrabold text-white shadow-2xl"
        >
          {toast}
        </div>
      ) : null}

      <SiteFooter />
    </div>
  );
}
