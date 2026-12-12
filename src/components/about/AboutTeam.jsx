import { GraduationCap, BookOpen, Code2, HeartHandshake, Globe2 } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 운영팀 / 운영기관 — 실제 공개 가능한 팀 사진/이름은 없으므로 역할 중심으로만 설명.
// 아래 운영기관 정보는 SiteFooter에 이미 공개된 사업자 정보만 재사용한다(신규 정보 없음).
const ROLES = [
  { Icon: GraduationCap, key: "teamRole1" },
  { Icon: BookOpen, key: "teamRole2" },
  { Icon: Code2, key: "teamRole3" },
  { Icon: HeartHandshake, key: "teamRole4" },
  { Icon: Globe2, key: "teamRole5" },
];

export default function AboutTeam() {
  const { t } = useI18n();

  return (
    <section className="bg-slate-50 py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="text-center">
          <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
            {t("p5.about.teamTitle")}
          </h2>
          <p className="mx-auto mt-3 max-w-2xl break-keep text-sm leading-relaxed text-slate-600 md:text-base">
            {t("p5.about.teamLead")}
          </p>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {ROLES.map(({ Icon, key }) => (
            <div
              key={key}
              className="flex flex-col items-center gap-2.5 rounded-2xl border border-slate-100 bg-white p-5 text-center shadow-sm"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="break-keep text-sm font-bold text-slate-700">{t(`p5.about.${key}`)}</p>
            </div>
          ))}
        </div>

        {/* 운영기관 정보 — SiteFooter에 공개된 사업자 정보만 재사용 (한국어 법적 정보) */}
        <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <p className="text-sm font-bold text-slate-700">{t("p5.about.orgTitle")}</p>
          <div className="mt-3 space-y-1.5 text-[13px] font-medium leading-relaxed text-slate-500">
            <p>
              상호명 링고클릭
              <span className="mx-1.5 text-slate-300">|</span>
              대표자 강성헌
              <span className="mx-1.5 text-slate-300">|</span>
              사업자등록번호 537-19-02521
            </p>
            <p>
              주소 경기도 고양시 덕양구 지도로103번길 61, 201동 803호 (토당동, 능곡풍림아이원아파트)
              <span className="mx-1.5 text-slate-300">|</span>
              전화번호 010-3337-8858
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}