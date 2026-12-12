import React, { useState } from "react";
import { BookOpen, Headphones } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 일반교재 Reader 2단 레이아웃.
// PC(lg+): 왼쪽 웹진 교재 / 오른쪽 듣고 따라 말하기 동시 표시.
// 모바일: '교재 보기 / 듣고 따라 말하기' 탭 전환.
// 페이지 자동 동기화는 없으며 학생이 직접 듣기 PAGE를 선택한다.
export default function ReaderListenTabs({ webzine, listen }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("textbook");
  const hasListen = Boolean(listen);

  const tabClass = (active) =>
    "flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors " +
    (active ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-700");

  return (
    <div className="mt-4">
      {hasListen && (
        <div
          className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1 lg:hidden"
          role="tablist"
          aria-label={t("p2.textbooks.listenSectionTitle")}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "textbook"}
            onClick={() => setTab("textbook")}
            className={tabClass(tab === "textbook")}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            {t("p2.textbooks.tabTextbook")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "listen"}
            onClick={() => setTab("listen")}
            className={tabClass(tab === "listen")}
          >
            <Headphones className="h-4 w-4" aria-hidden="true" />
            {t("p2.textbooks.listenSectionTitle")}
          </button>
        </div>
      )}
      <div className={"grid gap-4 " + (hasListen ? "lg:grid-cols-2 lg:items-start" : "")}>
        <div className={tab === "textbook" ? "block" : "hidden lg:block"}>{webzine}</div>
        {hasListen && <div className={tab === "listen" ? "block" : "hidden lg:block"}>{listen}</div>}
      </div>
    </div>
  );
}