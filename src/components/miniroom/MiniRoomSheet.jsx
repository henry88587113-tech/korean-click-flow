import React, { useEffect } from "react";

// 공통 바텀시트 — 모바일에서는 아래에서 올라오고, 넓은 화면에서는 가운데 카드.
// 초1·70대도 바로 닫을 수 있게 오른쪽 위에 큼직한 [✕ 닫기] 버튼을 둔다.
export default function MiniRoomSheet({ open, title, onClose, testId, children, footer = null }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[2147483200] flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="break-keep text-[17px] font-black text-slate-900">{title}</h2>
          <button
            type="button"
            data-testid={`${testId}-close`}
            aria-label="닫기"
            onClick={onClose}
            className="grid h-10 min-w-[60px] shrink-0 place-items-center rounded-xl border-2 border-slate-200 bg-slate-50 px-2 text-[13px] font-black text-slate-600 transition hover:bg-slate-100 active:scale-95"
          >
            ✕ 닫기
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">{children}</div>
        {footer ? <div className="shrink-0 border-t border-slate-100 px-4 py-2.5">{footer}</div> : null}
      </div>
    </div>
  );
}
