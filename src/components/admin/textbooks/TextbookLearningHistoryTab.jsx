import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchAdminTextbookLearningStats } from "@/services/textbookLearningService";
import { formatStudySeconds, formatStudyDate } from "@/lib/textbookStudyFormat";

/**
 * 관리자 — 교재 학생 학습 이력 탭.
 * - 학생 목록 summary(페이지네이션) + 학생별 상세(교재별 이력).
 * - 완료율 = 완료 교재 수 / 시작 교재 수 * 100. 시작 교재 0이면 "-"로 안전 처리.
 * - 페이지 진도는 공식 page event 기반 기록이 있는 경우만 표시하고,
 *   없으면 "페이지 진도 미지원"으로 표시한다(가짜 진행률 금지).
 * - 개인정보는 닉네임/이름 수준만 표시한다.
 */
export default function TextbookLearningHistoryTab() {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [detail, setDetail] = useState(null); // {student, items, summary}
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async (targetPage) => {
    setLoading(true);
    setError(false);
    try {
      const resp = await fetchAdminTextbookLearningStats({ page: targetPage, pageSize: 20 });
      if (resp && resp.ok) {
        setRows(resp.rows || []);
        setTotal(Number(resp.total || 0));
        setPageSize(Number(resp.page_size || 20));
        setPage(Number(resp.page || targetPage));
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
    load(1);
  }, [load, nonce]);

  const openDetail = async (row) => {
    setDetail({ open: true, loading: true, data: null });
    try {
      const resp = await fetchAdminTextbookLearningStats({ studentId: row.owner_user_id });
      setDetail({ open: true, loading: false, data: resp && resp.ok ? resp : null, name: row.display_name });
    } catch {
      setDetail({ open: true, loading: false, data: null, name: row.display_name });
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        학생별 교재 학습 현황(학습 교재 수, 완료율, 열람 횟수, 누적 활성 학습시간, 최근 학습일)을 확인합니다.
      </p>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          불러오는 중…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm text-slate-500">학습 이력을 불러오지 못했습니다.</p>
          <Button variant="outline" onClick={() => setNonce((n) => n + 1)} className="mt-3 rounded-xl">
            <RefreshCw className="h-4 w-4" /> 다시 시도
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
          <p className="text-sm text-slate-500">아직 교재 학습 이력이 없습니다.</p>
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>학생</TableHead>
                  <TableHead>학습한 교재</TableHead>
                  <TableHead>완료 교재</TableHead>
                  <TableHead>완료율</TableHead>
                  <TableHead>총 열람</TableHead>
                  <TableHead>누적 학습시간</TableHead>
                  <TableHead>읽은 페이지</TableHead>
                  <TableHead>최근 학습일</TableHead>
                  <TableHead className="text-right">상세</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.owner_user_id}>
                    <TableCell className="font-semibold text-slate-800">{row.display_name}</TableCell>
                    <TableCell className="tabular-nums">{row.started_count}권</TableCell>
                    <TableCell className="tabular-nums">{row.completed_count}권</TableCell>
                    <TableCell className="tabular-nums">
                      {row.completion_rate === null ? "-" : `${row.completion_rate}%`}
                    </TableCell>
                    <TableCell className="tabular-nums">{row.total_open_count}회</TableCell>
                    <TableCell className="tabular-nums">
                      {formatStudySeconds(row.total_active_seconds)}
                    </TableCell>
                    <TableCell className="tabular-nums">{Number(row.total_pages_read || 0)}쪽</TableCell>
                    <TableCell>{formatStudyDate(row.last_study_at) || "-"}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => openDetail(row)} className="rounded-lg">
                        상세보기
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {total}명 중 {page}/{totalPages} 페이지
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => load(page - 1)}
                  className="rounded-lg"
                >
                  이전
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => load(page + 1)}
                  className="rounded-lg"
                >
                  다음
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog open={!!detail?.open} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail?.name || detail?.data?.student?.display_name} — 교재별 학습 이력</DialogTitle>
            <DialogDescription>
              {detail?.data?.summary
                ? `학습 ${detail.data.summary.started_count}권 · 완료 ${detail.data.summary.completed_count}권 · 완료율 ${
                    detail.data.summary.completion_rate === null ? "-" : `${detail.data.summary.completion_rate}%`
                  }`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {detail?.loading ? (
            <div className="py-10 text-center text-sm text-slate-500">불러오는 중…</div>
          ) : !detail?.data ? (
            <div className="py-10 text-center text-sm text-slate-500">학습 이력을 불러오지 못했습니다.</div>
          ) : detail.data.items.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">학습 이력이 없습니다.</div>
          ) : (
            <div className="space-y-3">
              {detail.data.items.map((item) => (
                <div key={item.textbook.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-keep font-semibold text-slate-800">{item.textbook.title}</p>
                    <span
                      className={
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold " +
                        (item.progress?.status === "completed"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-blue-50 text-blue-700")
                      }
                    >
                      {item.progress?.status === "completed" ? "완료" : "학습 중"}
                    </span>
                  </div>
                  <div className="mt-2 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
                    <p>첫 학습: {formatStudyDate(item.progress?.first_opened_at) || "-"}</p>
                    <p>최근 학습: {formatStudyDate(item.progress?.last_opened_at) || "-"}</p>
                    <p>열람: {Number(item.progress?.open_count || 0)}회</p>
                    <p>누적 활성시간: {formatStudySeconds(item.progress?.total_active_seconds || 0)}</p>
                    <p>완료일: {formatStudyDate(item.progress?.completed_at) || "-"}</p>
                    <p>
                      페이지 진행률:{" "}
                      {item.progress?.last_page !== null &&
                      item.progress?.last_page !== undefined &&
                      item.progress?.page_count
                        ? `${item.progress.last_page}/${item.progress.page_count} · ${Math.round(
                            Number(item.progress.progress_percent)
                          )}%`
                        : "페이지 진도 미지원"}
                    </p>
                  </div>

                  {/* 🎧 듣기 학습 — 교재 보기(📖)와 별도 표시 */}
                  {item.listen && (
                    <div className="mt-3 rounded-xl bg-indigo-50 p-3">
                      <p className="text-xs font-semibold text-indigo-700">🎧 듣기 학습</p>
                      <div className="mt-1 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
                        <p>학습시간: {formatStudySeconds(item.listen.listened_seconds || 0)}</p>
                        <p>총 재생: {Number(item.listen.sentence_play_count || 0)}회</p>
                        <p>
                          고유 문장: {Number(item.listen.studied_unique_sentence_count || 0)}개
                        </p>
                        <p>
                          PAGE 진도: {Number(item.listen.completed_page_count || 0)}/
                          {Number(item.listen.page_count || 0)}
                        </p>
                        {Number(item.listen.total_sentence_count || 0) > 0 && (
                          <p>
                            문장 진도: {Number(item.listen.studied_unique_sentence_count || 0)}/
                            {Number(item.listen.total_sentence_count || 0)}
                          </p>
                        )}
                        <p>최근 학습: {formatStudyDate(item.listen.last_studied_at) || "-"}</p>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}