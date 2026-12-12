import React, { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { StarRatingDisplay } from "@/components/review/StarRating";
import { useAdminReviews } from "@/hooks/useAdminReviews";
import { manageReview } from "@/services/reviewService";
import { manageReviewReport } from "@/services/reviewService";
import { GAME_TYPE_LABELS, formatDateTime } from "@/lib/learningStatsUtils";
import { Star, RefreshCw, Clock, Eye, EyeOff, CheckCircle, XCircle, AlertTriangle, ThumbsUp, Flag, Search } from "lucide-react";

const STATUS_FILTERS = [
  { value: "all", label: "전체" },
  { value: "pending", label: "검토 대기" },
  { value: "published", label: "공개" },
  { value: "hidden", label: "숨김" },
  { value: "rejected", label: "반려" },
];

const STATUS_BADGES = {
  pending: { label: "검토 대기", className: "text-amber-600 border-amber-200 bg-amber-50" },
  published: { label: "공개", className: "text-green-600 border-green-200 bg-green-50" },
  hidden: { label: "숨김", className: "text-slate-500 border-slate-200 bg-slate-50" },
  rejected: { label: "반려", className: "text-red-500 border-red-200 bg-red-50" },
};

export default function ReviewManagementSection({ onMemberClick }) {
  const { reviews, reports, summary, loading, error, lastUpdated, refetch } = useAdminReviews();
  const [tab, setTab] = useState("reviews");
  const [statusFilter, setStatusFilter] = useState("all");
  const [scopeFilter, setScopeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [detailReview, setDetailReview] = useState(null);
  const [modAction, setModAction] = useState(null);
  const [modNote, setModNote] = useState("");

  // 필터링
  const filteredReviews = useMemo(() => {
    let result = [...reviews];
    if (statusFilter !== "all") result = result.filter((r) => r.status === statusFilter);
    if (scopeFilter !== "all") result = result.filter((r) => r.review_scope === scopeFilter);
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((r) =>
        (r.title || "").toLowerCase().includes(q) || r.content?.toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => new Date(b.created_date).getTime() - new Date(a.created_date).getTime());
  }, [reviews, statusFilter, scopeFilter, search]);

  const pendingCount = reviews.filter((r) => r.status === "pending").length;
  const publishedCount = reviews.filter((r) => r.status === "published").length;
  const hiddenCount = reviews.filter((r) => r.status === "hidden").length;
  const pendingReports = reports.filter((r) => r.status === "pending");

  const handleManage = async (action, reviewId) => {
    try {
      await manageReview({ action, review_id: reviewId, moderation_note: modNote });
      setModAction(null);
      setModNote("");
      refetch();
    } catch (e) {
      // error handled silently
    }
  };

  const handleReportAction = async (action, reportId) => {
    try {
      await manageReviewReport({ report_id: reportId, action });
      refetch();
    } catch (e) {
      // error handled silently
    }
  };

  if (error) {
    return (
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Star className="h-5 w-5 text-blue-600" /> 후기·별점 관리
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center py-8 text-center">
            <AlertTriangle className="h-8 w-8 text-red-400" />
            <p className="mt-2 text-sm text-red-500">데이터를 불러오지 못했습니다.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={refetch}>
              <RefreshCw className="mr-2 h-4 w-4" /> 다시 시도
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Star className="h-5 w-5 text-blue-600" /> 후기·별점 관리
          </CardTitle>
          <div className="flex items-center gap-2">
            {lastUpdated && (
              <span className="text-xs text-slate-400">
                <Clock className="mr-1 inline h-3 w-3" />
                {formatDateTime(lastUpdated)}
              </span>
            )}
            <Button variant="outline" size="sm" onClick={refetch} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> 새로고침
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 요약 통계 */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatItem label="전체 후기" value={reviews.length} />
          <StatItem label="공개" value={publishedCount} icon={<Eye className="h-3 w-3 text-green-500" />} />
          <StatItem label="검토 대기" value={pendingCount} icon={<AlertTriangle className="h-3 w-3 text-amber-500" />} />
          <StatItem label="숨김" value={hiddenCount} icon={<EyeOff className="h-3 w-3 text-slate-400" />} />
          <StatItem label="평균 별점" value={summary?.avg_rating?.toFixed(1) || "-"} />
          <StatItem label="신고 대기" value={pendingReports.length} icon={<Flag className="h-3 w-3 text-red-500" />} />
        </div>

        {/* 별점 분포 */}
        {summary?.rating_distribution && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold text-slate-600">별점 분포</p>
            <div className="space-y-1">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.rating_distribution[star] || 0;
                const max = Math.max(...Object.values(summary.rating_distribution), 1);
                return (
                  <div key={star} className="flex items-center gap-2">
                    <span className="w-6 text-xs text-slate-400">{star}점</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full rounded-full bg-amber-400" style={{ width: `${(count / max) * 100}%` }} />
                    </div>
                    <span className="w-6 text-right text-xs text-slate-500">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 탭 */}
        <div className="flex gap-2 border-b border-slate-200">
          <TabButton active={tab === "reviews"} onClick={() => setTab("reviews")}>
            후기 목록 ({reviews.length})
          </TabButton>
          <TabButton active={tab === "reports"} onClick={() => setTab("reports")}>
            신고 ({pendingReports.length})
          </TabButton>
        </div>

        {/* 후기 목록 탭 */}
        {tab === "reviews" && (
          <>
            {/* 필터 */}
            <div className="flex flex-wrap items-center gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[120px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_FILTERS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={scopeFilter} onValueChange={setScopeFilter}>
                <SelectTrigger className="w-[120px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">전체 종류</SelectItem>
                  <SelectItem value="service">서비스</SelectItem>
                  <SelectItem value="game">게임</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative flex-1 min-w-[160px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="후기 검색" className="pl-9" />
              </div>
            </div>

            {/* 후기 목록 */}
            {loading && reviews.length === 0 ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-24 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : filteredReviews.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">후기가 없습니다.</p>
            ) : (
              <div className="space-y-2">
                {filteredReviews.map((review) => {
                  const st = STATUS_BADGES[review.status] || STATUS_BADGES.pending;
                  return (
                    <div key={review.id} className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className={st.className}>{st.label}</Badge>
                            <StarRatingDisplay rating={review.rating} />
                            {review.review_scope === "game" && review.game_type && (
                              <Badge variant="secondary" className="text-xs">
                                {GAME_TYPE_LABELS[review.game_type] || review.game_type}
                              </Badge>
                            )}
                            {review.is_featured && (
                              <Badge variant="outline" className="text-xs text-amber-600 border-amber-200">추천</Badge>
                            )}
                          </div>
                          {review.title && (
                            <p className="mt-1 text-sm font-semibold text-slate-700">{review.title}</p>
                          )}
                          <p className="mt-1 text-sm text-slate-600 line-clamp-2">{review.content}</p>
                          <div className="mt-1 flex items-center gap-3 text-xs text-slate-400">
                            <span>{formatDateTime(review.created_date)}</span>
                            {review.report_count > 0 && (
                              <span className="text-red-400">신고 {review.report_count}건</span>
                            )}
                            {review.helpful_count > 0 && (
                              <span>도움 {review.helpful_count}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setDetailReview(review)}>
                            상세
                          </Button>
                          {review.status === "pending" && (
                            <Button size="sm" variant="outline" className="text-green-600" onClick={() => { setModAction({ action: "publish", id: review.id }); setModNote(""); }}>
                              <CheckCircle className="h-3.5 w-3.5" /> 승인
                            </Button>
                          )}
                          {review.status === "published" && (
                            <Button size="sm" variant="outline" className="text-slate-500" onClick={() => { setModAction({ action: "hide", id: review.id }); setModNote(""); }}>
                              <EyeOff className="h-3.5 w-3.5" /> 숨김
                            </Button>
                          )}
                          {review.status === "hidden" && (
                            <Button size="sm" variant="outline" className="text-amber-600" onClick={() => { setModAction({ action: "restore", id: review.id }); setModNote(""); }}>
                              <RefreshCw className="h-3.5 w-3.5" /> 복원
                            </Button>
                          )}
                          {review.status === "pending" && (
                            <Button size="sm" variant="outline" className="text-red-500" onClick={() => { setModAction({ action: "reject", id: review.id }); setModNote(""); }}>
                              <XCircle className="h-3.5 w-3.5" /> 반려
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* 신고 탭 */}
        {tab === "reports" && (
          <div className="space-y-2">
            {pendingReports.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">대기 중인 신고가 없습니다.</p>
            ) : (
              pendingReports.map((report) => (
                <div key={report.id} className="rounded-lg border border-red-200 bg-red-50 p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Flag className="h-4 w-4 text-red-500" />
                      <Badge variant="outline" className="text-xs text-red-500 border-red-200">
                        {report.reason_type}
                      </Badge>
                      <span className="text-xs text-slate-400">{formatDateTime(report.created_date)}</span>
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => handleReportAction("dismissed", report.id)}>
                        기각
                      </Button>
                      <Button size="sm" variant="outline" className="text-red-500" onClick={() => handleReportAction("actioned", report.id)}>
                        숨김 조치
                      </Button>
                    </div>
                  </div>
                  {report.description && (
                    <p className="mt-2 text-sm text-slate-600">{report.description}</p>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </CardContent>

      {/* 상세 Dialog */}
      <Dialog open={!!detailReview} onOpenChange={setDetailReview}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>후기 상세</DialogTitle>
          </DialogHeader>
          {detailReview && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <StarRatingDisplay rating={detailReview.rating} />
                <Badge variant="outline" className={(STATUS_BADGES[detailReview.status] || {}).className}>
                  {(STATUS_BADGES[detailReview.status] || {}).label}
                </Badge>
              </div>
              {detailReview.title && <p className="font-semibold text-slate-800">{detailReview.title}</p>}
              <p className="whitespace-pre-wrap text-sm text-slate-600">{detailReview.content}</p>
              <div className="space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-400">
                <p>작성자 ID: {detailReview.owner_user_id}</p>
                <p>국가: {detailReview.country_code || "-"}</p>
                <p>레벨: {detailReview.level_code || "-"}</p>
                <p>작성일: {formatDateTime(detailReview.created_date)}</p>
                {detailReview.moderated_at && <p>처리일: {formatDateTime(detailReview.moderated_at)}</p>}
                {detailReview.moderation_note && <p>처리 사유: {detailReview.moderation_note}</p>}
              </div>
              {onMemberClick && (
                <Button variant="outline" size="sm" onClick={() => { onMemberClick(detailReview.owner_user_id); setDetailReview(null); }}>
                  회원 상세 보기
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 모더레이션 사유 입력 Dialog */}
      <Dialog open={!!modAction} onOpenChange={setModAction}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>처리 사유</DialogTitle>
          </DialogHeader>
          <Textarea
            value={modNote}
            onChange={(e) => setModNote(e.target.value.slice(0, 500))}
            placeholder="처리 사유를 입력하세요 (학습자에게 공개됨)"
            rows={3}
            maxLength={500}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setModAction(null)}>취소</Button>
            <Button onClick={() => handleManage(modAction.action, modAction.id)}>확인</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function StatItem({ label, value, icon }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="flex items-center gap-1 text-xs text-slate-500">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 text-lg font-bold text-slate-800">{value}</p>
    </div>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
        active ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"
      }`}
    >
      {children}
    </button>
  );
}