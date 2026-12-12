import React from "react";
import CountrySearchSelect from "@/components/survey/CountrySearchSelect";
import { countryLabelByCode, fieldOtherKey } from "@/lib/surveyConfig";

/**
 * 설문 단일 필드 렌더러. type별로 single/multi/scale/text/bool/country 렌더.
 * props: field(def), value, onChange(key, value)
 */
export default function SurveyField({ field, values, onChange }) {
  const v = values[field.key];
  const otherKey = fieldOtherKey(field.key);
  const otherVal = values[otherKey];

  if (field.type === "country") {
    return (
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-700">{field.label}</p>
        <CountrySearchSelect
          value={v}
          onChange={(code, label) => {
            onChange(field.key, code);
            onChange("__country_label", label);
          }}
        />
      </div>
    );
  }

  if (field.type === "single") {
    return (
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-700">{field.label}</p>
        {field.note && <p className="mb-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">{field.note}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {field.options.map((opt) => {
            const sel = v === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onChange(field.key, opt)}
                className={`flex items-center justify-between rounded-xl border-2 px-4 py-3 text-left text-sm transition ${
                  sel ? "border-blue-500 bg-blue-50 font-semibold text-blue-700" : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                }`}
              >
                <span>{opt}</span>
                {sel && <span className="h-4 w-4 rounded-full bg-blue-600" />}
              </button>
            );
          })}
        </div>
        {field.other && v === "기타" && (
          <input
            type="text"
            value={otherVal || ""}
            onChange={(e) => onChange(otherKey, e.target.value)}
            placeholder="기타 내용을 입력해주세요"
            className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
          />
        )}
      </div>
    );
  }

  if (field.type === "multi") {
    const arr = Array.isArray(v) ? v : [];
    const toggle = (opt) => {
      if (arr.includes(opt)) onChange(field.key, arr.filter((x) => x !== opt));
      else onChange(field.key, [...arr, opt]);
    };
    return (
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-700">{field.label}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {field.options.map((opt) => {
            const sel = arr.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                onClick={() => toggle(opt)}
                className={`flex items-center justify-between rounded-xl border-2 px-4 py-3 text-left text-sm transition ${
                  sel ? "border-blue-500 bg-blue-50 font-semibold text-blue-700" : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                }`}
              >
                <span>{opt}</span>
                <span className={`flex h-5 w-5 items-center justify-center rounded-md border ${sel ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300"}`}>
                  {sel && <span className="text-xs">✓</span>}
                </span>
              </button>
            );
          })}
        </div>
        {field.other && arr.includes("기타") && (
          <input
            type="text"
            value={otherVal || ""}
            onChange={(e) => onChange(otherKey, e.target.value)}
            placeholder="기타 내용을 입력해주세요"
            className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500"
          />
        )}
      </div>
    );
  }

  if (field.type === "scale") {
    const { min, max } = field.scale;
    const nums = [];
    for (let i = min; i <= max; i++) nums.push(i);
    return (
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-700">{field.label}</p>
        {field.note && <p className="mb-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">{field.note}</p>}
        <div className="flex flex-wrap gap-2">
          {nums.map((n) => {
            const sel = Number(v) === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => onChange(field.key, n)}
                className={`h-12 w-12 rounded-xl border-2 text-base font-bold transition ${
                  sel ? "border-blue-500 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
        {field.labels && (
          <div className="mt-1.5 flex justify-between text-xs text-slate-400">
            <span>{field.labels.min}</span>
            <span>{field.labels.max}</span>
          </div>
        )}
      </div>
    );
  }

  if (field.type === "text") {
    return (
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-700">{field.label}</p>
        <textarea
          value={v || ""}
          onChange={(e) => onChange(field.key, e.target.value)}
          placeholder={field.placeholder || ""}
          rows={5}
          className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
        />
      </div>
    );
  }

  if (field.type === "bool") {
    const sel = v === true;
    return (
      <div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-300">
          <button
            type="button"
            onClick={() => onChange(field.key, !sel)}
            className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-md border-2 transition ${
              sel ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white"
            }`}
            aria-pressed={sel}
          >
            {sel && <span className="text-sm font-bold">✓</span>}
          </button>
          <span className="text-sm text-slate-700">{field.label}</span>
        </label>
      </div>
    );
  }

  return null;
}

/** 한 필드의 필수 입력 충족 여부 — 타입별 판정.
 *  백엔드(base44/shared/surveyValidation.ts isAnswerFilled)와 규칙이 일치해야 한다.
 *  - bool: false도 정상 답변 (promo_consent=false는 누락이 아님)
 *  - scale: 유한 숫자면 충족 (nps_score 0점도 정상 답변)
 *  - multi/array: 1개 이상 선택
 *  - single/country/text(필수): 공백 제거 후 1자 이상
 */
export function isFieldFilled(field, values) {
  if (!field.required) return true;
  const v = values[field.key];
  if (field.type === "bool") return typeof v === "boolean";
  if (field.type === "scale") return Number.isFinite(Number(v));
  if (field.type === "multi" || Array.isArray(v)) return Array.isArray(v) && v.length > 0;
  if (v === undefined || v === null) return false;
  return String(v).trim().length > 0;
}

export { countryLabelByCode };