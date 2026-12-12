import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Trophy,
  Gamepad2,
  Repeat,
  Languages,
  Globe,
  Crown,
  AlertCircle,
  RotateCcw,
  User,
  LogIn,
  MapPin,
  Settings,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { usePublicRanking } from "@/hooks/usePublicRanking";
import { Image } from "@/components/ui/image";
import { Button } from "@/components/ui/button";

// UI 문구는 공식 i18n(p2.ranking.*)로 표시하며, 랭킹 데이터·계산 로직은 전혀 건드리지 않는다.
const TABS = [
  { key: "overall", labelKey: "p2.ranking.tabOverall", icon: Trophy },
  { key: "single", labelKey: "p2.ranking.tabSingle", icon: Gamepad2 },
  { key: "relay", labelKey: "p2.ranking.tabRelay", icon: Repeat },
  { key: "korean", labelKey: "p2.ranking.tabKorean", icon: Languages },
  { key: "country", labelKey: "p2.ranking.tabCountry", icon: Globe },
];

// 국가명은 DB 코드를 그대로 사용하고 표시 시점에만 UI 언어로 변환한다.
function countryName(code, lang) {
  if (!code) return "";
  try {
    const dn = new Intl.DisplayNames([lang], { type: "region" });
    const name = dn.of(code);
    return name || code;
  } catch {
    return code;
  }
}

function levelLabel(level, t) {
  if (!level) return "";
  return t(`game.${level}`);
}

function formatScore(n, t) {
  return Number(n || 0).toLocaleString() + t("p2.game.scoreUnit");
}

function formatDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

function Avatar({ url, nickname, size = "h-10 w-10" }) {
  const { t } = useI18n();
  if (url) {
    return (
      <Image
        src={url}
        alt={t("p2.ranking.profileImageAlt", { nickname })}
        fittingType="fill"
        className={`${size} rounded-full object-cover ring-1 ring-slate-200`}
      />
    );
  }
  return (
    <span
      className={`inline-flex ${size} items-center justify-center rounded-full bg-slate-100 text-slate-400 ring-1 ring-slate-200`}
      aria-hidden="true"
    >
      <User className="h-1/2 w-1/2" />
    </span>
  );
}

function medalStyle(rank) {
  if (rank === 1) return "bg-amber-100 text-amber-700 border-amber-300";
  if (rank === 2) return "bg-slate-100 text-slate-600 border-slate-300";
  if (rank === 3) return "bg-orange-100 text-orange-600 border-orange-300";
  return "bg-slate-50 text-slate-500 border-slate-200";
}

function podiumAccent(rank) {
  if (rank === 1) return "border-amber-300 bg-gradient-to-b from-amber-50 to-white shadow-amber-100";
  if (rank === 2) return "border-slate-300 bg-gradient-to-b from-slate-50 to-white";
  if (rank === 3) return "border-orange-200 bg-gradient-to-b from-orange-50 to-white";
  return "border-slate-200 bg-white";
}

export default function RankingsPage() {
  const { t, lang } = useI18n();
  const [activeTab, setActiveTab] = useState("overall");
  const [selectedCountry, setSelectedCountry] = useState("");
  const { isAuthenticated, authChecked } = useAuth();

  const { data, loading, error, refetch } = usePublicRanking({
    tab: activeTab,
    country: activeTab === "country" ? selectedCountry : "",
  });

  // 국가별 탭 진입 시 자동 선택 (데이터가 가장 많은 국가)
  useEffect(() => {
    if (activeTab === "country" && !selectedCountry && data?.countries?.length > 0) {
      setSelectedCountry(data.countries[0].code);
    }
  }, [activeTab, selectedCountry, data]);

  const handleTabChange = (key) => {
    setActiveTab(key);
    if (key !== "country") setSelectedCountry("");
  };

  const rankingList = data?.rankingList || [];
  const myRank = data?.myRank || null;
  const awaitingCountry = data?.awaitingCountry === true;
  const showEmpty =
    !loading && !error && !awaitingCountry && rankingList.length === 0;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />

      {/* 헤더 영역 — 다크 네이비로 상단바와 자연스럽게 연결 */}
      <section className="bg-gradient-to-b from-[#0e2a5c] to-[#0a1733] text-white">
        <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
          <div className="flex items-start gap-3">
            <span className="mt-1 flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500/90 shadow-[0_0_18px_rgba(59,130,246,0.45)]">
              <Trophy className="h-6 w-6 text-white" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{t("p2.ranking.title")}</h1>
              <p className="mt-2 max-w-xl break-keep text-sm text-slate-300 md:text-base">
                {t("p2.ranking.titleDesc")}
              </p>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto -mt-6 max-w-6xl px-4 pb-16">
        {/* 탭 */}
        <div
          role="tablist"
          aria-label={t("p2.ranking.tabsAria")}
          className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => handleTabChange(tab.key)}
                className={
                  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                  (active
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t(tab.labelKey)}
              </button>
            );
          })}
        </div>

        {activeTab === "country" && (
          <CountrySelector
            countries={data?.countries || []}
            selected={selectedCountry}
            onSelect={setSelectedCountry}
            disabled={loading}
          />
        )}

        {activeTab === "korean" && (
          <p className="mt-3 break-keep rounded-xl border border-blue-100 bg-blue-50 px-4 py-2 text-xs text-blue-700">
            {t("p2.ranking.koreanTabNotice")}
          </p>
        )}

        {authChecked && isAuthenticated && data?.myVisibility !== "public" && (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
            <p className="break-keep text-sm font-medium text-amber-800">
              {t("p2.ranking.privateRankingNotice")}
            </p>
            <Link
              to="/my-learning"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              {t("p2.ranking.changeVisibility")}
            </Link>
          </div>
        )}

        <div aria-live="polite" className="mt-5">
          {error ? (
            <ErrorState onRetry={refetch} />
          ) : loading ? (
            <LoadingSkeleton />
          ) : awaitingCountry ? (
            <CountryPrompt hasCountries={(data?.countries || []).length > 0} />
          ) : showEmpty ? (
            <EmptyState emptyReason={data?.emptyReason} />
          ) : (
            <>
              {/* 상위 3명 강조 */}
              {rankingList.length > 0 && (
                <Podium entries={rankingList.slice(0, 3)} />
              )}

              {/* 내 순위 */}
              <MyRankArea
                isAuthenticated={isAuthenticated}
                authChecked={authChecked}
                myRank={myRank}
                activeTab={activeTab}
              />

              {/* 전체 순위 표 */}
              <RankingList entries={rankingList} />
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function CountrySelector({ countries, selected, onSelect, disabled }) {
  const { t, lang } = useI18n();
  return (
    <div className="mt-3 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <MapPin className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
      <label htmlFor="country-select" className="shrink-0 text-sm font-medium text-slate-600">
        {t("profile.country")}
      </label>
      <select
        id="country-select"
        value={selected}
        disabled={disabled || countries.length === 0}
        onChange={(e) => onSelect(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:bg-slate-50"
      >
        <option value="">{t("p2.ranking.selectCountryPlaceholder")}</option>
        {countries.map((c) => (
          <option key={c.code} value={c.code}>
            {countryName(c.code, lang)} ({t("p2.ranking.playerCount", { count: c.count })})
          </option>
        ))}
      </select>
    </div>
  );
}

function CountryPrompt({ hasCountries }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
      <Globe className="h-10 w-10 text-slate-300" aria-hidden="true" />
      <p className="mt-3 break-keep text-sm font-medium text-slate-600">
        {hasCountries ? t("p2.ranking.countryPromptWith") : t("p2.ranking.countryPromptNone")}
      </p>
    </div>
  );
}

function Podium({ entries }) {
  const { t, lang } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {entries.map((e) => (
        <div
          key={`podium_${e.rank}_${e.nickname}`}
          className={`rounded-2xl border p-4 text-center ${podiumAccent(e.rank)}`}
        >
          <div className="flex items-center justify-center gap-2">
            <span
              className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-xs font-bold ${medalStyle(e.rank)}`}
            >
              {e.rank === 1 && <Crown className="h-3.5 w-3.5" aria-hidden="true" />}
              {t("p2.ranking.rankUnit", { rank: e.rank })}
            </span>
          </div>
          <div className="mt-3 flex justify-center">
            <Avatar url={e.profileImageUrl} nickname={e.nickname} size="h-14 w-14" />
          </div>
          <p className="mt-2 truncate text-sm font-bold text-slate-800">{e.nickname}</p>
          <div className="mt-1 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            {e.countryCode && (
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {countryName(e.countryCode, lang)}
              </span>
            )}
            {e.level && <span>· {levelLabel(e.level, t)}</span>}
          </div>
          <p className="mt-2 text-lg font-bold text-blue-700">{formatScore(e.score, t)}</p>
        </div>
      ))}
    </div>
  );
}

function MyRankArea({ isAuthenticated, authChecked, myRank, activeTab }) {
  const { t } = useI18n();
  if (!authChecked) return null;

  if (!isAuthenticated) {
    return (
      <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <p className="break-keep text-sm text-slate-600">{t("p2.ranking.loginPrompt")}</p>
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          {t("p2.auth.loginHere")}
        </Link>
      </div>
    );
  }

  if (!myRank || myRank.rank === null) {
    return (
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
        <p className="break-keep text-sm font-medium text-slate-600">
          {t("p2.ranking.noRankRecord")}
        </p>
        <Link
          to="/games"
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <Gamepad2 className="h-4 w-4" aria-hidden="true" />
          {t("p2.ranking.startGameCta")}
        </Link>
      </div>
    );
  }

  const topText =
    myRank.topPercent !== null && myRank.totalPlayers > 0
      ? t("p2.ranking.topPercent", { percent: myRank.topPercent })
      : null;
  const diffText =
    myRank.nextScoreDiff !== null && myRank.nextScoreDiff > 0
      ? t("p2.ranking.nextScoreDiff", { score: myRank.nextScoreDiff.toLocaleString() })
      : null;

  return (
    <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-blue-600">
            {t("p2.ranking.myRankLabel")}
            {activeTab === "country" ? ` ${t("p2.ranking.myRankCountrySuffix")}` : ""}
          </p>
          <p className="mt-1 text-2xl font-bold text-blue-700">
            {t("p2.ranking.rankUnit", { rank: myRank.rank })}
            <span className="ms-2 text-sm font-medium text-blue-500">
              {t("p2.ranking.myRankOfPlayers", { count: myRank.totalPlayers })}
            </span>
          </p>
        </div>
        <div className="text-end">
          <p className="text-xs font-medium text-blue-600">{t("p2.ranking.myScore")}</p>
          <p className="mt-1 text-2xl font-bold text-blue-700">{formatScore(myRank.score, t)}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        {topText && (
          <span className="rounded-full bg-white px-2.5 py-1 font-medium text-blue-600">{topText}</span>
        )}
        {diffText && (
          <span className="rounded-full bg-white px-2.5 py-1 font-medium text-slate-500">{diffText}</span>
        )}
        <span className="rounded-full bg-white px-2.5 py-1 font-medium text-slate-500">
          {t("p2.ranking.playCountBadge", { count: myRank.playCount })}
        </span>
        <span className="rounded-full bg-white px-2.5 py-1 font-medium text-slate-500">
          {t("p2.ranking.updatedBadge", { date: formatDate(myRank.achievedAt) })}
        </span>
      </div>
    </div>
  );
}

function RankingList({ entries }) {
  const { t, lang } = useI18n();
  return (
    <>
      {/* PC 표 */}
      <div className="mt-4 hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
        <table className="w-full text-start text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">{t("p2.ranking.rankHeader")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("p2.ranking.learnerHeader")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("profile.country")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("p2.ranking.levelHeader")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("p2.ranking.playHeader")}</th>
              <th scope="col" className="px-4 py-3 font-medium text-end">{t("result.score")}</th>
              <th scope="col" className="px-4 py-3 font-medium text-end">{t("p2.ranking.updatedHeader")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.map((e, i) => (
              <tr
                key={`row_${i}_${e.rank}_${e.nickname}`}
                className={e.isCurrentUser ? "bg-blue-50" : "hover:bg-slate-50"}
              >
                <td className="px-4 py-3">
                  <span className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-2 text-xs font-bold ${medalStyle(e.rank)}`}>
                    {e.rank}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar url={e.profileImageUrl} nickname={e.nickname} size="h-8 w-8" />
                    <span className="font-medium text-slate-800">{e.nickname}</span>
                    {e.isCurrentUser && (
                      <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">{t("p2.ranking.me")}</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {e.countryCode ? countryName(e.countryCode, lang) : "-"}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {e.level ? levelLabel(e.level, t) : "-"}
                </td>
                <td className="px-4 py-3 text-slate-600">{t("p2.ranking.playCount", { count: e.playCount || 0 })}</td>
                <td className="px-4 py-3 text-end font-bold text-blue-700">{formatScore(e.score, t)}</td>
                <td className="px-4 py-3 text-end text-slate-400">{formatDate(e.achievedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 모바일 카드 목록 */}
      <div className="mt-4 space-y-2 md:hidden">
        {entries.map((e, i) => (
          <div
            key={`m_${i}_${e.rank}_${e.nickname}`}
            className={`flex items-center gap-3 rounded-2xl border p-3 ${
              e.isCurrentUser ? "border-blue-200 bg-blue-50" : "border-slate-200 bg-white"
            }`}
          >
            <span className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 text-xs font-bold ${medalStyle(e.rank)}`}>
              {e.rank}
            </span>
            <Avatar url={e.profileImageUrl} nickname={e.nickname} size="h-9 w-9" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium text-slate-800">{e.nickname}</span>
                {e.isCurrentUser && (
                  <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{t("p2.ranking.me")}</span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {e.countryCode ? countryName(e.countryCode, lang) : ""}
                {e.countryCode && e.level ? " · " : ""}
                {e.level ? levelLabel(e.level, t) : ""}
                {((e.countryCode || e.level) && e.playCount) ? " · " : ""}
                {e.playCount ? t("p2.ranking.playCount", { count: e.playCount }) : ""}
              </p>
            </div>
            <span className="shrink-0 text-sm font-bold text-blue-700">{formatScore(e.score, t)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function EmptyState({ emptyReason }) {
  const { t } = useI18n();
  const isNoPublic = emptyReason === "no_public";
  const title = isNoPublic
    ? t("p2.ranking.emptyNoPublicTitle")
    : t("p2.ranking.emptyNoRecordTitle");
  const subtitle = isNoPublic
    ? t("p2.ranking.emptyNoPublicSub")
    : t("p2.ranking.emptyNoRecordSub");
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
      <Trophy className="h-10 w-10 text-slate-300" aria-hidden="true" />
      <p className="mt-3 break-keep text-base font-bold text-slate-700">{title}</p>
      <p className="mt-1 break-keep text-sm text-slate-500">{subtitle}</p>
      {!isNoPublic && (
        <Link
          to="/games"
          className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <Gamepad2 className="h-4 w-4" aria-hidden="true" />
          {t("p2.ranking.startGameCta")}
        </Link>
      )}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
        ))}
      </div>
      <div className="h-16 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="h-12 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
      ))}
    </div>
  );
}

function ErrorState({ onRetry }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50 px-6 py-16 text-center">
      <AlertCircle className="h-10 w-10 text-red-400" aria-hidden="true" />
      <p className="mt-3 break-keep text-sm font-medium text-red-600">
        {t("p2.ranking.errorText")}
      </p>
      <Button onClick={onRetry} variant="outline" className="mt-4 h-11 rounded-xl px-5">
        <RotateCcw className="me-2 h-4 w-4" />
        {t("p2.ranking.reload")}
      </Button>
    </div>
  );
}