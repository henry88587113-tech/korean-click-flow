import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, Eye, Headphones, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import TextbookFormDialog from "@/components/admin/textbooks/TextbookFormDialog";
import TextbookListenManageDialog from "@/components/admin/textbooks/TextbookListenManageDialog";
import TextbookLearningHistoryTab from "@/components/admin/textbooks/TextbookLearningHistoryTab";
import {
  fetchAdminTextbooks,
  adminSetTextbookPublished,
  adminDeleteTextbook,
  adminRefreshTextbookCover,
} from "@/services/textbookService";

const SUBJECT_LABELS = {
  korean: "한국어",
  english: "영어",
  myanmar_korean: "미얀마 한국어",
  other: "기타",
};
const LEVEL_LABELS = {
  intro: "입문",
  beginner: "초보",
  elementary: "초급",
  intermediate: "중급",
  advanced: "고급",
};
const BOOK_TYPE_LABELS = {
  main: "본교재",
  appendix: "부록",
  gamebook: "게임북",
  speaking: "말하기 훈련",
  topik: "TOPIK",
};
const ACCESS_LABELS = {
  public: "공개",
  member: "회원 전용",
  premium: "Premium 전용",
};
const ACCESS_BADGE_CLASSES = {
  public: "bg-emerald-50 text-emerald-700",
  member: "bg-blue-50 text-blue-700",
  premium: "bg-amber-50 text-amber-700",
};
export default function TextbookManagementSection() {
  const [items, setItems] = useState([]);
  const [uniqueMemberViewers, setUniqueMemberViewers] = useState({});
  const [listenByTextbook, setListenByTextbook] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [listenDialogItem, setListenDialogItem] = useState(null);
  const [busyId, setBusyId] = useState("");
  const [coverMsg, setCoverMsg] = useState("");
  // 교재 관리 내부 탭: 교재 목록 / 학생 학습 이력(별도 AdminSidebar 메뉴 없음).
  const [tab, setTab] = useState("list");

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const resp = await fetchAdminTextbooks();
      if (resp && resp.ok) {
        setItems(resp.items || []);
        setUniqueMemberViewers(resp.unique_member_viewers || {});
        setListenByTextbook(resp.listen_by_textbook || {});
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (item) => {
    setEditing(item);
    setFormOpen(true);
  };

  const togglePublished = async (item) => {
    setBusyId(item.id);
    try {
      await adminSetTextbookPublished(item.id, !item.is_published);
      await load();
    } finally {
      setBusyId("");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await adminDeleteTextbook(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } finally {
      setBusyId("");
    }
  };

  const refreshCover = async (item) => {
    setBusyId(item.id);
    setCoverMsg("");
    try {
      const resp = await adminRefreshTextbookCover(item.id);
      if (resp && resp.ok) {
        setCoverMsg(`"${item.title}" 표지를 다시 가져왔습니다.`);
        await load();
      } else {
        setCoverMsg(
          resp?.error === "no_heyzine_url"
            ? `"${item.title}" 교재에 Heyzine URL이 없어 표지를 자동으로 가져올 수 없습니다.`
            : `"${item.title}" 표지를 가져오지 못했습니다. Heyzine URL을 확인하거나 표지 URL을 직접 입력하세요.`
        );
      }
    } finally {
      setBusyId("");
    }
  };

  // 🎧 교재별 듣기 설정/관리 버튼(미연결: 듣기 설정 / 연결: 듣기 관리).
  const renderListenButton = (item, full = false) => {
    const connected = listenByTextbook[item.id] || [];
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => setListenDialogItem(item)}
        className={
          connected.length
            ? "rounded-lg border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
            : "rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50"
        }
      >
        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
        {connected.length ? "듣기 관리" : "듣기 설정"}
        {full && <span className="sr-only">({item.title})</span>}
      </Button>
    );
  };

  const totalCount = items.length;
  const publishedCount = items.filter((i) => i.is_published).length;
  const totalViews = items.reduce((sum, i) => sum + Number(i.view_count || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="tablist" aria-label="교재 관리 탭">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "list"}
          onClick={() => setTab("list")}
          className={
            "flex min-h-[40px] items-center rounded-full px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
            (tab === "list"
              ? "bg-blue-600 text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600")
          }
        >
          교재 목록
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "history"}
          onClick={() => setTab("history")}
          className={
            "flex min-h-[40px] items-center rounded-full px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
            (tab === "history"
              ? "bg-blue-600 text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600")
          }
        >
          학생 학습 이력
        </button>
      </div>
      {tab === "list" && (
      <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Heyzine 등 외부 뷰어 URL을 등록하고 교재를 공개/비공개 관리합니다. 사용자에게는 Reader 화면만 제공됩니다.
        </p>
        <Button onClick={openCreate} className="rounded-xl bg-blue-600 hover:bg-blue-700">
          <BookOpen className="h-4 w-4" /> 신규 교재 등록
        </Button>
      </div>

      {coverMsg && (
        <p className="rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-700">{coverMsg}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">총 교재 수</p>
          <p className="mt-1 text-2xl font-bold text-slate-800">{totalCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">공개 교재</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{publishedCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">총 열람 수</p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-slate-800">
            <Eye className="h-5 w-5 text-slate-400" /> {totalViews}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          불러오는 중…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm text-slate-500">교재 목록을 불러오지 못했습니다.</p>
          <Button variant="outline" onClick={load} className="mt-3 rounded-xl">
            다시 시도
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
          <p className="text-sm text-slate-500">등록된 교재가 없습니다.</p>
          <p className="mt-1 text-xs text-slate-400">신규 교재 등록 버튼으로 첫 교재를 추가하세요.</p>
        </div>
      ) : (
        <>
          {/* 데스크톱 테이블 */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">표지</TableHead>
                  <TableHead>제목</TableHead>
                  <TableHead>언어</TableHead>
                  <TableHead>레벨</TableHead>
                  <TableHead>유형</TableHead>
                  <TableHead>접근권한</TableHead>
                  <TableHead>공개상태</TableHead>
                  <TableHead>조회수</TableHead>
                  <TableHead className="text-right">관리</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      {item.cover_image_url ? (
                        <img src={item.cover_image_url} alt="" className="h-14 w-10 rounded bg-slate-50 object-contain" />
                      ) : (
                        <span className="flex h-14 w-10 items-center justify-center rounded bg-slate-100">
                          <BookOpen className="h-4 w-4 text-slate-400" />
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="font-semibold text-slate-800">{item.title}</p>
                      <p className="text-xs text-slate-400">/{item.slug}</p>
                      {(listenByTextbook[item.id] || []).length > 0 && (
                        <p className="mt-0.5 text-xs font-semibold text-indigo-600">
                          🎧 듣기 연결됨 ·{" "}
                          {(listenByTextbook[item.id] || []).reduce((s, b) => s + Number(b.page_count || 0), 0)}{" "}
                          PAGE ·{" "}
                          {(listenByTextbook[item.id] || []).reduce((s, b) => s + Number(b.sentence_count || 0), 0)}
                          문장
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">{SUBJECT_LABELS[item.subject] || item.subject}</TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {LEVEL_LABELS[item.level] || item.level}
                      {item.level_label ? ` · ${item.level_label}` : ""}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">{BOOK_TYPE_LABELS[item.book_type] || item.book_type}</TableCell>
                    <TableCell>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ACCESS_BADGE_CLASSES[item.access_type] || ""}`}>
                        {ACCESS_LABELS[item.access_type] || item.access_type}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.is_published ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {item.is_published ? "공개" : "비공개"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <p className="flex items-center gap-1 text-sm text-slate-600">
                        <Eye className="h-3.5 w-3.5 text-slate-400" /> {Number(item.view_count || 0)}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-slate-400">
                        <Users className="h-3 w-3" /> 회원 {Number(uniqueMemberViewers[item.id] || 0)}
                      </p>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end gap-1.5">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => togglePublished(item)}
                          className="rounded-lg"
                        >
                          {item.is_published ? "비공개" : "공개"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => refreshCover(item)}
                          className="rounded-lg"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> 표지 다시 가져오기
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openEdit(item)} className="rounded-lg">
                          수정
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg border-red-200 text-red-600 hover:bg-red-50"
                        >
                          삭제
                        </Button>
                      </div>
                      <div>{renderListenButton(item)}</div>
                    </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* 모바일 카드 */}
          <div className="grid gap-3 lg:hidden">
            {items.map((item) => (
              <div key={item.id} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                {item.cover_image_url ? (
                  <img src={item.cover_image_url} alt="" className="h-20 w-14 rounded bg-slate-50 object-contain" />
                ) : (
                  <span className="flex h-20 w-14 items-center justify-center rounded bg-slate-100">
                    <BookOpen className="h-4 w-4 text-slate-400" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-800">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {SUBJECT_LABELS[item.subject] || item.subject} · {LEVEL_LABELS[item.level] || item.level}
                    {item.level_label ? ` · ${item.level_label}` : ""} · {BOOK_TYPE_LABELS[item.book_type] || item.book_type}
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${ACCESS_BADGE_CLASSES[item.access_type] || ""}`}>
                      {ACCESS_LABELS[item.access_type] || item.access_type}
                    </span>
                    <span>{item.is_published ? "공개" : "비공개"}</span>
                    <span className="flex items-center gap-0.5">
                      <Eye className="h-3 w-3" /> {Number(item.view_count || 0)} · 회원 {Number(uniqueMemberViewers[item.id] || 0)}
                    </span>
                  </p>
                  {(listenByTextbook[item.id] || []).length > 0 && (
                    <p className="mt-1 text-xs font-semibold text-indigo-600">
                      🎧 듣기 연결됨 ·{" "}
                      {(listenByTextbook[item.id] || []).reduce((s, b) => s + Number(b.page_count || 0), 0)}{" "}
                      PAGE ·{" "}
                      {(listenByTextbook[item.id] || []).reduce((s, b) => s + Number(b.sentence_count || 0), 0)}
                      문장
                    </p>
                  )}
                  <div className="mt-2 flex gap-1.5">
                    <Button variant="outline" size="sm" disabled={busyId === item.id} onClick={() => togglePublished(item)} className="rounded-lg">
                      {item.is_published ? "비공개" : "공개"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === item.id}
                      onClick={() => refreshCover(item)}
                      className="rounded-lg"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> 표지 다시 가져오기
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openEdit(item)} className="rounded-lg">
                      수정
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === item.id}
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg border-red-200 text-red-600 hover:bg-red-50"
                    >
                      삭제
                    </Button>
                  </div>
                  <div className="mt-1.5">{renderListenButton(item, true)}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <TextbookFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        onSaved={load}
      />

      <TextbookListenManageDialog
        open={!!listenDialogItem}
        onOpenChange={(o) => !o && setListenDialogItem(null)}
        textbook={listenDialogItem}
        connectedBooks={listenDialogItem ? listenByTextbook[listenDialogItem.id] || [] : []}
        onChanged={load}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>교재를 삭제하시겠습니까?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleteTarget?.title}" 교재와 관련 열람 기록이 함께 삭제되며 되돌릴 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction
              disabled={busyId === deleteTarget?.id}
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              className="bg-red-600 hover:bg-red-700"
            >
              삭제
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </>
      )}
      {tab === "history" && <TextbookLearningHistoryTab />}
    </div>
  );
}