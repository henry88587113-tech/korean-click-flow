import React from "react";
import { AlertCircle } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 설문 제출 실패 원인 분류 (서버 error 코드 + 예외 메시지 기반).
 * - auth: 로그인/인증 만료 (unauthenticated, 401 등)
 * - missing_field: 필수 문항 누락
 * - server: 네트워크/서버 오류 및 기타 실패
 */
export function classifySubmitError(errCode, errStr = "") {
  const s = `${errCode || ""} ${errStr || ""}`.toLowerCase();
  if (
    s.includes("unauthenticated") ||
    s.includes("unauthorized") ||
    s.includes("forbidden") ||
    s.includes("token") ||
    s.includes("auth") ||
    s.includes("401")
  ) {
    return "auth";
  }
  if (s.includes("missing_field")) return "missing_field";
  return "server";
}

const MESSAGES = {
  auth: {
    ko: {
      main: "로그인 상태가 만료되었습니다. 다시 로그인한 후 제출해주세요.",
      sub: "입력하신 답변은 그대로 유지됩니다.",
    },
    en: {
      main: "Your login session has expired. Please log in again and submit.",
      sub: "Your answers are still here.",
    },
  },
  missing_field: {
    ko: {
      main: "누락된 필수 문항이 있어요. 해당 문항으로 이동했으니 답변 후 다시 제출해주세요.",
      sub: "입력하신 답변은 그대로 유지됩니다.",
    },
    en: {
      main: "A required question is missing. Please answer it and submit again.",
      sub: "Your answers are still here.",
    },
  },
  server: {
    ko: {
      main: "설문 제출 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.",
      sub: "입력하신 답변은 그대로 유지되니 제출 버튼만 다시 눌러주세요.",
    },
    en: {
      main: "Survey submission failed. Your answers are still here. Please try again.",
      sub: "Something went wrong while submitting. Please try again in a moment.",
    },
  },
};

/**
 * 설문 제출 실패 배너 — 제출 실패를 반드시 화면에 표시한다.
 * 실패 유형(auth/missing_field/server)별 안내 문구를 현재 UI 언어(ko/en)로 제공한다.
 */
export default function SurveySubmitErrorBanner({ category = "server", fieldName }) {
  const { lang } = useI18n();
  const isKo = lang === "ko";
  const msg = MESSAGES[category] || MESSAGES.server;

  return (
    <div
      role="alert"
      className="mt-4 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4"
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
      <div>
        <p className="text-sm font-bold text-red-700">{isKo ? msg.ko.main : msg.en.main}</p>
        {fieldName && (
          <p className="mt-1 text-sm font-medium text-red-700">
            {isKo ? "누락된 문항" : "Missing question"}: {fieldName}
          </p>
        )}
        <p className="mt-1 text-xs text-red-600">{isKo ? msg.ko.sub : msg.en.sub}</p>
      </div>
    </div>
  );
}