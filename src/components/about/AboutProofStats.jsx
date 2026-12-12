import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import { fetchTextbookCatalog } from "@/services/textbookService";
import { AVAILABLE_GAMES } from "@/lib/gameCatalog";
import { SUPPORTED_LANGUAGES } from "@/i18n/languages";
import { useMergedPublicReviews } from "@/hooks/useMergedPublicReviews";
import Reveal from "@/components/home/Reveal";

// 숫자로 보는 말문클릭 — 실제 확인 가능한 값만 사용한다.
// - 교재 수: 기존 getTextbookCatalog(published만) 응답 total (READ ONLY 1회)
// - 게임 수: gameCatalog의 실제 이용 가능 게임 수
// - 후기 수: /reviews와 동일한 merged public reviews의 실제 total (READ ONLY)
// - 언어 수: i18n 지원 언어 수
// 확인 불가능한 값(BattleLingo 참가자 수 등)은 표시하지 않는다.
export default function AboutProofStats() {
  const { t } = useI18n();
  const [textbookCount, setTextbookCount] = useState(null);
  // READ ONLY 재사용: ReviewsPage와 같은 single source of truth(설문 + DB published, id dedupe).
  const { reviews: mergedReviews } = useMergedPublicReviews();
  // 로딩/조회 실패 시에는 과거 설문 후기 수(12)로 fallback하지 않고 "—"을 표시한다.
  const reviewCount = mergedReviews ? mergedReviews.length : "—";

  useEffect(() => {
    let alive = true;
    fetchTextbookCatalog({ sort: "latest" })
      .then((resp) => {
        if (!alive) return;
        if (resp && resp.ok && typeof resp.total === "number") {
          setTextbookCount(resp.total);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const stats = [
    textbookCount !== null && {
      value: textbookCount,
      labelKey: "statTextbooksLabel",
      accent: "bg-blue-50 text-blue-700",
    },
    { value: AVAILABLE_GAMES.length, labelKey: "statGamesLabel", accent: "bg-indigo-50 text-indigo-700" },
    { value: reviewCount, labelKey: "statReviewsLabel", accent: "bg-purple-50 text-purple-700" },
    { value: SUPPORTED_LANGUAGES.filter((l) => l.enabled).length, labelKey: "statLanguagesLabel", accent: "bg-cyan-50 text-cyan-700" },
  ].filter(Boolean);

  return (
    <section className="bg-white py-14 md:py-16">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
            {t("p5.about.statsTitle")}
          </h2>
        </Reveal>
        <div className="mx-auto mt-8 grid max-w-4xl grid-cols-2 gap-4 md:grid-cols-4">
          {stats.map((s) => (
            <div
              key={s.labelKey}
              className="rounded-3xl border border-slate-100 bg-white p-6 text-center shadow-sm"
            >
              <p className="text-4xl font-extrabold text-slate-900 md:text-5xl">{s.value}</p>
              <span
                className={`mt-3 inline-block break-keep rounded-full px-3 py-1 text-xs font-bold ${s.accent}`}
              >
                {t(`p5.about.${s.labelKey}`)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}