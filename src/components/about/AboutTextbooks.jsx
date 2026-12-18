import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { fetchTextbookCatalog } from "@/services/textbookService";
import { getLevelLabel } from "@/lib/levelLabels";
import { textbookSubtitleForLang } from "@/lib/textbookSubtitleKo";
import { Image } from "@/components/ui/image";

// About 전용 실제 교재 preview.
// READ ONLY: 기존 getTextbookCatalog 1회 호출(조회수 증가/Reader gate 호출 없음).
// external_embed_url은 catalog DTO에 포함되지 않으며 화면에 노출하지 않는다.
const MAX_ABOUT_TEXTBOOKS = 6;

export default function AboutTextbooks() {
  const { t, lang } = useI18n();
  const [state, setState] = useState({ status: "loading", items: [] });

  useEffect(() => {
    let alive = true;
    fetchTextbookCatalog({ sort: "latest" })
      .then((resp) => {
        if (!alive) return;
        const items =
          resp && resp.ok && Array.isArray(resp.items)
            ? resp.items.slice(0, MAX_ABOUT_TEXTBOOKS)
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
    <section className="bg-slate-50 py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="text-center">
          <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
            {t("p5.about.textbooksTitle")}
          </h2>
          <p className="mx-auto mt-3 max-w-2xl break-keep text-sm leading-relaxed text-slate-600 md:text-base">
            {t("p5.about.textbooksDesc")}
          </p>
        </div>

        {state.status === "loading" && (
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6" aria-busy="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="aspect-[4/5] animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        )}

        {state.status !== "loading" && state.items.length === 0 && (
          <div className="mt-10 flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-500">{t("p5.about.textbooksError")}</p>
            <Link
              to="/textbooks"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-blue-200 px-5 py-2.5 text-sm font-bold text-blue-700 transition hover:bg-blue-50"
            >
              {t("p5.about.textbooksCta")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {state.items.length > 0 && (
          <>
            <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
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
                {t("p5.about.textbooksCta")}
                <ArrowRight className="h-5 w-5" />
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}