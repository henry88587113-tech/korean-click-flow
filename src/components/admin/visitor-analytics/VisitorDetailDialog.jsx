import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "lucide-react";
import { fetchUserDetail } from "@/hooks/useAdminVisitorAnalytics";
import { effectiveOwnerId } from "@/lib/ownerId";
import { getPageName, getCountryName, formatDuration, maskEmail } from "@/lib/visitorAnalyticsStats";

export default function VisitorDetailDialog({ visitor, open, onOpenChange, sessions, learningSessions, onSelectMember }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && visitor?.user_id) {
      setLoading(true);
      fetchUserDetail(visitor.user_id).then((u) => { setUser(u); setLoading(false); });
    } else {
      setUser(null);
    }
  }, [open, visitor?.user_id]);

  if (!visitor) return null;
  const visitorKey = visitor.visitor_key;
  const todaySession = sessions.find((s) => s.visitor_key === visitorKey && s.status === "active");
  const pageViews = todaySession?.page_view_count || 1;
  const startedAt = todaySession?.started_at || visitor.last_seen_at;
  const elapsed = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
  const todayLearning = visitor.user_id
    ? learningSessions.filter((s) => effectiveOwnerId(s) === visitor.user_id)
    : [];
  const completedToday = todayLearning.filter((s) => s.completion_status === "completed").length;
  const recentLearningDate = todayLearning.length > 0
    ? new Date(Math.max(...todayLearning.map((s) => new Date(s.started_at).getTime()))).toLocaleDateString("ko-KR")
    : "—";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>방문자 상세</DialogTitle>
          <DialogDescription className="sr-only">방문자 상세 정보</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <Row label="닉네임" value={visitor.is_authenticated ? (user?.full_name || "사용자") : "게스트"} />
          <Row label="이메일" value={loading ? "..." : visitor.is_authenticated ? maskEmail(user?.email || "") : "—"} />
          <Row label="로그인" value={visitor.is_authenticated ? "예" : "아니오"} />
          <Row label="역할" value={visitor.user_role || "게스트"} />
          <Row label="현재 경로" value={getPageName(visitor.current_path)} />
          <Row label="오늘 페이지뷰" value={pageViews} />
          <Row label="세션 시작" value={new Date(startedAt).toLocaleTimeString("ko-KR")} />
          <Row label="현재 체류시간" value={formatDuration(elapsed)} />
          <Row label="기기" value={visitor.device_type} />
          <Row label="브라우저" value={visitor.browser_name || "—"} />
          <Row label="운영체제" value={visitor.operating_system || "—"} />
          <Row label="국가" value={getCountryName(visitor.country_code)} />
          <Row label="최근 학습일" value={recentLearningDate} />
          <Row label="오늘 완료 학습" value={completedToday} />
        </div>
        {visitor.is_authenticated && visitor.user_id && (
          <Button variant="outline" className="h-11 min-h-[44px] w-full" onClick={() => onSelectMember(visitor.user_id)}>
            <ExternalLink className="mr-1 h-4 w-4" /> 회원 상세 보기
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between border-b pb-1.5">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}