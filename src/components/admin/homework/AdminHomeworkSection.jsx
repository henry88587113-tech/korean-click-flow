import React, { useEffect, useMemo, useState } from "react";
import { ClipboardList, RefreshCw, Plus, Send } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import HomeworkAssignmentList from "./HomeworkAssignmentList";
import HomeworkIncompletePanel from "./HomeworkIncompletePanel";
import HomeworkFormDialog from "./HomeworkFormDialog";
import { HOMEWORK_KIND_LABELS } from "@/lib/homework";

/**
 * 관리자 — 📝 숙제 분석 · 미완료 학생 관리.
 * - 숙제(게임·방탈출·교재)를 만들고, 실제 학습 기록으로 완료/미완료를 자동 계산한다.
 * - 미완료 학생에게 앱 알림(독촉)을 보낼 수 있다.
 * - 완료 판정은 '숙제를 낸 시각 이후의 기록'만 인정한다(가짜 완료 금지).
 */
export default function AdminHomeworkSection() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [tab, setTab] = useState("board");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [textbooks, setTextbooks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  const load = useMemo(
    () => async () => {
      setLoading(true);
      setError(false);
      try {
        const res = await base44.functions.invoke("getAdminHomeworkDashboard", {});
        if (res.data?.ok) setData(res.data);
        else setError(true);
      } catch (e) {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    load();
  }, [load, nonce]);

  useEffect(() => {
    (async () => {
      try {
        const list = await base44.entities.Textbook.list("-created_date", 100);
        setTextbooks(Array.isArray(list) ? list.filter((b) => b.status === "published" || b.is_published || !b.status) : []);
      } catch (e) {
        setTextbooks([]);
      }
    })();
  }, []);

  const saveHomework = async (draft) => {
    setBusy(true);
    try {
      const res = await base44.functions.invoke("manageHomework", {
        action: editing ? "update" : "create",
        id: editing?.id || "",
        assignment: draft,
      });
      if (res.data?.ok) {
        setFormOpen(false);
        setEditing(null);
        setNonce((n) => n + 1);
        setToast(editing ? "숙제를 수정했습니다." : "숙제를 만들었습니다. 학생 알림 벨에 미완료 숙제로 표시됩니다.");
        return { ok: true };
      }
      return { ok: false, errors: res.data?.errors || {} };
    } catch (e) {
      return { ok: false, errors: { _global: "저장에 실패했습니다." } };
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (assignment, action) => {
    try {
      await base44.functions.invoke("manageHomework", { action, id: assignment.id });
      setNonce((n) => n + 1);
    } catch (e) {
      setToast("상태 변경에 실패했습니다.");
    }
  };

  const removeHomework = async (assignment) => {
    if (!window.confirm(`'${assignment.title}' 숙제를 삭제할까요?\n학생 학습 기록은 지워지지 않습니다.`)) return;
    try {
      await base44.functions.invoke("manageHomework", { action: "delete", id: assignment.id });
      setNonce((n) => n + 1);
      setToast("숙제를 삭제했습니다.");
    } catch (e) {
      setToast("삭제에 실패했습니다.");
    }
  };

  const sendReminder = async ({ userIds, assignmentIds, message }) => {
    if (!userIds?.length) return { ok: false, error: "학생을 선택해 주세요." };
    try {
      const res = await base44.functions.invoke("sendHomeworkReminder", {
        user_ids: userIds,
        assignment_ids: assignmentIds || [],
        message: message || "",
      });
      if (res.data?.ok) {
        setToast(`${res.data.sent_count}명에게 독촉 알림을 보냈습니다.`);
        return { ok: true, sent: res.data.sent_count };
      }
      return { ok: false, error: res.data?.error || "발송에 실패했습니다." };
    } catch (e) {
      return { ok: false, error: "발송에 실패했습니다." };
    }
  };

  const students = data?.students || [];
  const summaries = data?.summaries || [];

  const kpis = useMemo(() => {
    const active = summaries.filter((s) => s.assignment.status !== "closed");
    const incompleteStudents = (data?.incompleteRows || []).length;
    const targeted = active.reduce((sum, s) => sum + s.targeted, 0);
    const completed = active.reduce((sum, s) => sum + s.completed, 0);
    return {
      activeCount: active.length,
      incompleteStudents,
      rate: targeted ? Math.round((completed / targeted) * 100) : null,
      overdue: (data?.incompleteRows || []).reduce((n, r) => n + r.overdue, 0),
    };
  }, [summaries, data]);

  const tabBtn = (key, label) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={
        "rounded-full px-4 py-2 text-sm font-bold transition " +
        (tab === key ? "bg-blue-600 text-white shadow" : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300")
      }
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold text-blue-800">
          <ClipboardList className="h-4 w-4" />
          숙제를 내면 학생 알림 벨에 미완료 숙제가 뜨고, 여기서 완료·미완료를 자동으로 확인합니다
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-blue-700">
          완료 판정은 <b>숙제를 낸 시각 이후</b>의 실제 게임·방탈출·교재 학습 기록으로만 계산합니다.
          게임 숙제는 최소 점수를 정할 수 있고, 교재 숙제는 완료 기준 페이지(%)를 정할 수 있습니다.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "진행 중 숙제", value: `${kpis.activeCount}개` },
          { label: "미완료 학생", value: `${kpis.incompleteStudents}명` },
          { label: "기한 지난 숙제", value: `${kpis.overdue}건` },
          { label: "전체 완료율", value: kpis.rate === null ? "-" : `${kpis.rate}%` },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">{c.label}</p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-800">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabBtn("board", "숙제별 현황")}
        {tabBtn("incomplete", "숙제 미완료 학생 현황")}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => setNonce((n) => n + 1)} className="rounded-xl" disabled={loading}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> 새로고침
          </Button>
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="rounded-xl bg-blue-600 hover:bg-blue-700"
          >
            <Plus className="mr-1.5 h-4 w-4" /> 숙제 만들기
          </Button>
        </div>
      </div>

      {toast && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700">{toast}</p>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">불러오는 중…</div>
      ) : error ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm text-slate-500">숙제 현황을 불러오지 못했습니다.</p>
          <Button variant="outline" onClick={() => setNonce((n) => n + 1)} className="mt-3 rounded-xl">
            <RefreshCw className="mr-1.5 h-4 w-4" /> 다시 시도
          </Button>
        </div>
      ) : tab === "incomplete" ? (
        <HomeworkIncompletePanel data={data} onSendReminder={sendReminder} />
      ) : summaries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
          <p className="text-sm text-slate-500">아직 숙제가 없습니다. 오른쪽 위 '숙제 만들기'로 첫 숙제를 내 보세요.</p>
        </div>
      ) : (
        <HomeworkAssignmentList
          summaries={summaries}
          onEdit={(a) => {
            setEditing(a);
            setFormOpen(true);
          }}
          onChangeStatus={changeStatus}
          onDelete={removeHomework}
          onSendReminder={sendReminder}
        />
      )}

      <HomeworkFormDialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
        editing={editing}
        students={students}
        textbooks={textbooks}
        busy={busy}
        onSave={saveHomework}
      />

      <p className="flex items-center gap-1.5 text-xs text-slate-400">
        <Send className="h-3.5 w-3.5" /> 독촉 알림은 앱 안 알림으로만 발송되며, 문자·이메일은 보내지 않습니다.
      </p>
    </div>
  );
}
