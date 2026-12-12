import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Quote, Star, ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
// 메인·게임 후기·전체 후기에서 공통 사용하는 실제 설문 후기 데이터.
import { PUBLIC_SURVEY_REVIEWS, getReviewDisplayText } from "@/data/publicSurveyReviews";

// 후기 메타데이터(국가·연령대·수준)는 원본 값을 유지하고, 화면 표시 시에만
// 언어별 label로 변환한다. 수준은 공식 키(p2.game.lv*)를 재사용한다.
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

// 후기 카드: 별점 + 후기 + 국가/연령대/수준만 표시(개인정보 없음, 데이터 로직 변경 없음).
function ReviewCard({ review }) {
  const { t, lang } = useI18n();
  return (
    <div className="flex h-full flex-col rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
      <Quote className="h-6 w-6 text-blue-200" />
      <p className="mt-3 flex-1 break-keep text-base font-medium leading-relaxed text-slate-700">
        {getReviewDisplayText(review, lang)}
      </p>
      <div className="mt-4 flex items-center gap-1">
        {[...Array(5)].map((_, i) => (
          <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" />
        ))}
      </div>
      {/* 이름·개인식별정보 없이 국가 · 연령대 · 한국어 수준만 표시 */}
      <p className="mt-3 break-keep text-xs font-bold text-slate-500">
        {review.flag} {t(`homeLanding.${COUNTRY_KEYS[review.country]}`)} · {t(`homeLanding.${AGE_KEYS[review.age]}`)} · {t(LEVEL_KEYS[review.level])}
      </p>
    </div>
  );
}

const NavArrow = ({ dir, onClick }) => {
  const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
  return (
    <button
      onClick={onClick}
      className={`absolute top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-md transition hover:bg-slate-50 ${
        dir === "prev" ? "-left-2 md:-left-4" : "-right-2 md:-right-4"
      }`}
      aria-label={dir === "prev" ? "Previous" : "Next"}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
};

export default function LandingReviews() {
  const { t, lang } = useI18n();
  const list = PUBLIC_SURVEY_REVIEWS;
  // 페이지를 열 때마다 시작 리뷰가 랜덤하게 선택되도록 초기 인덱스를 난수로 지정한다.
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * list.length));

  useEffect(() => {
    const timer = setInterval(() => setIdx((p) => (p + 1) % list.length), 5000);
    return () => clearInterval(timer);
  }, [list.length]);

  const prev = () => setIdx((p) => (p - 1 + list.length) % list.length);
  const next = () => setIdx((p) => (p + 1) % list.length);
  const review = list[idx];
  // PC: 시작 리뷰부터 3개를 동시에 표시 (모바일은 기존 carousel 유지).
  const desktopReviews = [0, 1, 2].map((o) => list[(idx + o) % list.length]);

  return (
    <section className="bg-gradient-to-b from-slate-50 to-white py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="text-center">
          <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
            {t("homeLanding.reviewsTitle")}
          </h2>
        </div>

        <div className="relative mt-8">
          {/* PC: 3개 후기 카드 동시 표시 */}
          <div className="hidden md:block">
            <div className="grid gap-4 md:grid-cols-3">
              {desktopReviews.map((r, i) => (
                <ReviewCard key={`${idx}-${i}`} review={r} />
              ))}
            </div>
            <NavArrow dir="prev" onClick={prev} />
            <NavArrow dir="next" onClick={next} />
          </div>

          {/* 모바일: 기존 carousel 유지 */}
          <div className="relative md:hidden">
            <div className="overflow-hidden rounded-3xl border border-slate-100 bg-white p-8 shadow-sm">
              <Quote className="h-8 w-8 text-blue-200" />
              <p className="mt-4 break-keep text-lg font-medium leading-relaxed text-slate-700">
                {getReviewDisplayText(review, lang)}
              </p>
              <div className="mt-5 flex items-center gap-1">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" />
                ))}
              </div>
              <p className="mt-4 break-keep text-sm font-bold text-slate-500">
                {review.flag} {t(`homeLanding.${COUNTRY_KEYS[review.country]}`)} · {t(`homeLanding.${AGE_KEYS[review.age]}`)} · {t(LEVEL_KEYS[review.level])}
              </p>
            </div>
            <NavArrow dir="prev" onClick={prev} />
            <NavArrow dir="next" onClick={next} />
          </div>

          {/* 도트 */}
          <div className="mt-5 flex justify-center gap-2">
            {list.map((_, i) => (
              <button
                key={i}
                onClick={() => setIdx(i)}
                className={`h-2 rounded-full transition-all ${
                  i === idx ? "w-6 bg-blue-500" : "w-2 bg-slate-300"
                }`}
                aria-label={`Review ${i + 1}`}
              />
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
      </div>
    </section>
  );
}