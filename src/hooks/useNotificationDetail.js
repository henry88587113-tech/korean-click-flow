import { useState, useCallback } from "react";

/**
 * 알림 상세 모달 공통 상태 훅(드롭다운과 /notifications 페이지 공용).
 * - open(n): 상세 즉시 오픈 + 미읽음이면 읽음 처리 요청.
 * - 읽음 처리 실패해도 상세는 유지(markReadError=true, 재시도 가능).
 * - close(): 모달 닫기(selected는 닫힘 애니메이션을 위해 보존).
 *
 * @param {(id: string) => Promise<boolean>} markRead 읽음 처리 함수(성공 true/실패 false)
 */
export function useNotificationDetail({ markRead }) {
  const [selected, setSelected] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isMarkingRead, setIsMarkingRead] = useState(false);
  const [markReadError, setMarkReadError] = useState(false);

  const runMarkRead = useCallback(
    async (id) => {
      setIsMarkingRead(true);
      setMarkReadError(false);
      try {
        const ok = await markRead(id);
        if (ok === false) setMarkReadError(true);
      } catch {
        setMarkReadError(true);
      } finally {
        setIsMarkingRead(false);
      }
    },
    [markRead]
  );

  const open = useCallback(
    (n) => {
      if (!n) return;
      setSelected(n);
      setIsOpen(true);
      setMarkReadError(false);
      if (!n.isRead) runMarkRead(n.id);
    },
    [runMarkRead]
  );

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const retry = useCallback(() => {
    if (!selected) return;
    runMarkRead(selected.id);
  }, [runMarkRead, selected]);

  return { selected, isOpen, isMarkingRead, markReadError, open, close, retry };
}