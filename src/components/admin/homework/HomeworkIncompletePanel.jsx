import React, { useMemo, useState } from "react";
import { AlertTriangle, Send, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dueRemainingLabel, formatDueLabel, HOMEWORK_KIND_LABELS, HOMEWORK_STATUS_LABELS } from "@/lib/homework";

/**
 * 숙제 미완료 학생 현황 — 학생별로 미완료 숙제를 모아 보여 주고,
 * 선택한 학생에게 한 번에 독촉 알림을 보낼 수 있다.
 */
export default function HomeworkIncompletePanel({ data, onSendReminder }) {
  const rows = data?.incompleteRows || [];
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState("");

  const allSelected = rows.length > 0 && selected.length === rows.length;
  const toggle = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectedRows = useMemo(() => rows.filter((r) => selected.includes(r.student.id)), [rows, selected]);
  const assignmentIds = useMemo(() => {
    const set = new Set();
    selectedRows.forEach((r) => r.items.forEach((it) => set.add(it.assignment_id)));
    return [...set];
  }, [selectedRows]);

  const send = async () => {
    if (!selected.length || sending) return;
    setSending(true);
    setResult("");
    const resp = await onSendReminder({ userIds: selected, assignmentIds, message });
    setSending(false);
    if (resp?.ok) {
      setResult(`${resp.sent}명에게 독촉 알림을 보냈습니다.`);
      setSelected([]);
      setMessage("");
    } else {
      setResult(resp?.error || "발송에 실패했습니다.");
    }
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/50 p-10 text-center">
        <p className="text-sm font-semibold text-emerald-700">미완료 숙제가 있는 학생이 없습니다 🎉</p>
        <p className="mt-1 text-xs text-emerald-600">숙제를 내면 이곳에서 미완료 학생과 미완료 게임을 바로 확인할 수 있습니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => setSelected(allSelected ? [] : rows.map((r) => r.student.id))}
            className="h-4 w-4 rounded border-slate-300"
          />
          전체 선택
        </label>
        <span className="text-xs text-slate-400">
          {selected.length}명 선택 · 미완료 학생 {rows.length}명
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="독촉 메시지(비우면 자동 문구)"
            className="w-56 rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-blue-400"
          />
          <Button onClick={send} disabled={!selected.length || sending} className="rounded-xl bg-amber-500 text-white hover:bg-amber-600">
            <Send className="mr-1.5 h-4 w-4" /> {sending ? "발송 중…" : "선택 학생에게 독촉 알림"}
          </Button>
        </div>
      </div>
      {result && <p className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-700">{result}</p>}

      {rows.map((r) => (
        <div key={r.student.id} className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="checkbox"
              checked={selected.includes(r.student.id)}
              onChange={() => toggle(r.student.id)}
              className="h-4 w-4 rounded border-slate-300"
              aria-label={`${r.student.name} 선택`}
            />
            <p className="text-sm font-bold text-slate-800">{r.student.name}</p>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">미완료 {r.count}개</span>
            {r.overdue > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-600">
                <AlertTriangle className="h-3 w-3" /> 기한 지남 {r.overdue}개
              </span>
            )}
            <button
              type="button"
              onClick={() => onSendReminder({ userIds: [r.student.id], assignmentIds: r.items.map((i) => i.assignment_id) })}
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100"
            >
              <Send className="h-3.5 w-3.5" /> 이 학생에게 독촉
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {r.items.map((it) => (
              <span
                key={it.assignment_id}
                className={
                  "inline-flex flex-wrap items-center gap-1 rounded-lg border px-2 py-1 text-[11px] " +
                  (it.status === "overdue" ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 bg-slate-50 text-slate-600")
                }
                title={`${it.title} · ${formatDueLabel(it.due_at)}`}
              >
                <b className="font-bold">{HOMEWORK_KIND_LABELS[it.kind] || "숙제"}</b>
                <span>{it.game_name || it.title}</span>
                {it.difficulty && it.difficulty !== "any" && <span className="text-slate-400">· {it.difficulty}</span>}
                <span className="text-slate-400">· {HOMEWORK_STATUS_LABELS[it.status] || it.status}</span>
                {it.due_at && <span className="text-slate-400">· {dueRemainingLabel(it.due_at)}</span>}
              </span>
            ))}
          </div>
        </div>
      ))}

      <p className="flex items-center gap-1.5 text-xs text-slate-400">
        <UserX className="h-3.5 w-3.5" /> 미완료는 '숙제를 낸 뒤의 학습 기록' 기준입니다. 숙제 이전 플레이는 완료로 인정하지 않습니다.
      </p>
    </div>
  );
}
