import { Link } from "react-router-dom";
import { ArrowRight, Quote, Star } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { PUBLIC_SURVEY_REVIEWS, getReviewDisplayText } from "@/data/publicSurveyReviews";

// 실제 학생 후기 — 기존 공개 설문 후기 데이터를 기존 privacy 정책 그대로 사용.
// 이름·사진 등 개인정보는 표시하지 않고 국가 · 연령대 · 수준만 표시한다.
// Review Entity/서비스/데이터는 수정하지 않는다.
const COUNTRY_KEYS = {
  "리비아": "countryLibya",
  "나이지리아": "countryNigeria",
  "가나": "countryGhana",
  "미얀마": "countryMyanmar",
  "페루": "countryPeru",
};
const AGE_KEYS = {
  "18~24세": "age1824",
  "25~34세": "age2534",
  "35~44세": "age3544",
};
const LEVEL_KEYS = {
  "초급": "p2.game.lvBeginner",
  "중급": "p2.game.lvIntermediate",
  "고급": "p2.game.lvAdvanced",
};

function ReviewCard({ review, compact }) {
  return (
    <div className="flex h-full flex-col rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
      <Quote className={compact ? "h-5 w-5 text-blue-200" : "h-6 w-6 text-blue-200"} />
      <p className="mt-3 flex-1 break-keep text-base font-medium leading-relaxed text-slate-700">
        {review.displayText}
      </p>
      <div className="mt-4 flex items-center gap-1">
        {[...Array(5)].map((_, i) => (
          <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" />
        ))}
      </div>
      <p className="mt-3 break-keep text-xs font-bold text-slate-500">
        {review.flag} {review.metaLine}
      </p>
    </div>
  );
}

export default function AboutReviews() {
  const { t, lang } = useI18n();
  const list = PUBLIC_SURVEY_REVIEWS;

  // 표시 시에만 언어별 label로 변환(기존 데이터 값은 유지).
  const reviews = list.map((r) => ({
    ...r,
    displayText: getReviewDisplayText(r, lang),
    metaLine: `${t(`homeLanding.${COUNTRY_KEYS[r.country]}`)} · ${t(`homeLanding.${AGE_KEYS[r.age]}`)} · ${t(LEVEL_KEYS[r.level])}`,
  }));

  return (
    <section className="bg-gradient-to-b from-slate-50 to-white py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="text-center">
          <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
            {t("p5.about.reviewsTitle")}
          </h2>
        </div>

        {/* PC: 3개 카드 동시 표시 */}
        <div className="mt-8 hidden gap-4 md:grid md:grid-cols-3">
          {reviews.slice(0, 3).map((r) => (
            <ReviewCard key={r.id} review={r} />
          ))}
        </div>

        {/* 모바일: 1열 carousel */}
        <div className="mt-8 -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:hidden">
          {reviews.map((r) => (
            <div key={r.id} className="w-[85%] shrink-0 snap-center">
              <ReviewCard review={r} compact />
            </div>
          ))}
        </div>

        <div className="mt-8 text-center">
          <Link
            to="/reviews"
            className="inline-flex items-center gap-2 rounded-xl border-2 border-blue-200 bg-white px-6 py-3 text-base font-bold text-blue-700 transition hover:bg-blue-50"
          >
            {t("p5.home.reviewsViewAll")}
            <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </section>
  );
}