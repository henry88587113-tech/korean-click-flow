import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen } from "lucide-react";
import Reveal from "@/components/home/Reveal";
import { Image } from "@/components/ui/image";
import { fetchTextbookCatalog } from "@/services/textbookService";
import { getLevelLabel } from "@/lib/levelLabels";
import { useI18n } from "@/i18n/I18nContext";
import { textbookSubtitleForLang } from "@/lib/textbookSubtitleKo";

// 메인 디지털 교재 Preview.
// READ ONLY: 기존 getTextbookCatalog Backend 1회 호출만 사용(신규 Backend 없음).
// external_embed_url은 DTO에 포함되지 않으며, 열람은 기존 Reader gate를 그대로 거친다.
const MAX_MAIN_TEXTBOOKS = 5;

export default function HomeTextbookPreview() {
  const { t, lang } = useI18n();
  const [state, setState] = useState({ status: "loading", items: [] });

  useEffect(() => {
    let alive = true;
    fetchTextbookCatalog({ sort: "latest" })
      .then((resp) => {
        if (!alive) return;
        const items =
          resp && resp.ok && Array.isArray(resp.items)
            ? resp.items.slice(0, MAX_MAIN_TEXTBOOKS)
            : [];
        setState({ status: "success", items });
      })
      .catch(() => {
        if (alive) setState({ status: "error", items: [] });
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section id="textbooks" className="scroll-mt-20 bg-slate-50 py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">
            {t("p5.home.textbookTitle")}
          </h2>
          <p className="mt-4 break-keep text-base text-slate-600">
            {t("p5.home.textbookDesc")}
          </p>
        </Reveal>

        {state.status === "loading" && (
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        )}

        {state.status !== "loading" && state.items.length === 0 && (
          <div className="mt-10 flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-500">{t("p5.home.textbookError")}</p>
            <Link
              to="/textbooks"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-blue-200 px-5 py-2.5 text-sm font-bold text-blue-700 transition hover:bg-blue-50"
            >
              {t("p5.home.textbookViewAll")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {state.items.length > 0 && (
          <>
            <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {state.items.map((tb) => (
                <Link
                  key={tb.id}
                  to={`/textbooks/${tb.slug}/read`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition duration-200 hover:-translate-y-1.5 hover:shadow-md"
                >
                  {/* 표지 원본 비율(4:5) — 잘리지 않게 전체 표지를 보여 준다. */}
                  <div className="aspect-[4/5] overflow-hidden bg-slate-50">
                    {tb.cover_image_url ? (
                      <Image
                        src={tb.cover_image_url}
                        alt={tb.title}
                        fittingType="fit"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-blue-100 to-indigo-100">
                        <BookOpen className="h-8 w-8 text-blue-400" />
                        <span className="px-2 text-center text-[11px] font-bold text-blue-700">
                          {tb.title}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 p-3">
                    <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-800 group-hover:text-blue-700">
                      {tb.title}
                    </h3>
                    {textbookSubtitleForLang(tb, lang) && (
                      <p className="mt-1 line-clamp-1 break-keep text-xs text-slate-500">
                        {textbookSubtitleForLang(tb, lang)}
                      </p>
                    )}
                    <p className="mt-2 text-xs font-bold text-blue-600">
                      {tb.level_label || getLevelLabel(tb.level)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
            <div className="mt-8 text-center">
              <Link
                to="/textbooks"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-blue-200 bg-white px-6 py-3 text-base font-bold text-blue-700 transition hover:bg-blue-50"
              >
                {t("p5.home.textbookViewAll")}
                <ArrowRight className="h-5 w-5" />
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}