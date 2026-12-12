import { IdCard } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 말문클릭 학생증 — 실제 학생증 sample/asset은 프로젝트에 공개되어 있지 않으므로
// lucide ID card icon + 설명 UI만 사용한다. 실제 학생 얼굴/이름/생년월일을
// 임의로 만들지 않으며, 학생증 발급 기능/Entity는 수정하지 않는다.
export default function AboutStudentCard() {
  const { t } = useI18n();

  return (
    <section className="bg-white py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mx-auto flex max-w-3xl flex-col items-center rounded-3xl border border-slate-100 bg-slate-50 p-8 text-center shadow-sm md:p-12">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
            <IdCard className="h-8 w-8" aria-hidden="true" />
          </span>
          <h2 className="mt-5 break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
            {t("p5.about.scTitle")}
          </h2>
          <p className="mt-4 max-w-xl break-keep text-sm leading-relaxed text-slate-600 md:text-base">
            {t("p5.about.scDesc")}
          </p>
        </div>
      </div>
    </section>
  );
}