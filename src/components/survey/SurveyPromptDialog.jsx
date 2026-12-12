import React from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardList, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";

// 필수 설문 팝업 문구 — ko/en. 다른 언어는 en으로 fallback(기존 i18n 정책 준수).
const M = {
  ko: {
    title: "잠깐! 설문 참여가 필요해요",
    body: "말문클릭 서비스 개선을 위해 필수 설문이 준비되어 있어요.",
    body2: "설문 참여 완료 후 게임을 이용하실 수 있습니다.",
    cta: "설문 참여하기",
  },
  en: {
    title: "One quick survey before you play",
    body: "We have a short survey to improve MalmoonClick.",
    body2: "Please complete the survey to continue playing.",
    cta: "Take the survey",
  },
};

/**
 * 게임 시작 전 필수 설문 팝업(모달).
 * 미참여 필수 설문이 있을 때 GameStartPage가 렌더.
 * 필수 설문이므로 외부 클릭/닫기로 닫히지 않으며 설문 참여만 유도.
 */
export default function SurveyPromptDialog({ survey }) {
  const navigate = useNavigate();
  const { lang } = useI18n();
  const t = lang === "ko" ? M.ko : M.en;
  if (!survey) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-100">
          <ClipboardList className="h-7 w-7 text-blue-600" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-800">{t.title}</h2>
        <p className="mt-2 break-keep text-sm text-slate-500">
          {t.body}
          <br />{t.body2}
        </p>
        <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
          <p className="text-sm font-semibold text-slate-700">{survey.title}</p>
        </div>
        <Button
          onClick={() => navigate(`/survey/${survey.link_slug}`)}
          className="mt-4 w-full rounded-xl bg-blue-600 py-3 text-base font-bold hover:bg-blue-700"
        >
          {t.cta} <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}