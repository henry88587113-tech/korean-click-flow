import React, { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  IdCard,
  Loader2,
  AlertCircle,
  Inbox,
  CheckCircle2,
  XCircle,
  Award,
  Download,
  FileText,
  Printer,
  Eye,
  Ban,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { maskEmail } from "@/lib/adminOverviewUtils";
import { formatDateTime } from "@/lib/memberUtils";
import SampleStudentCardGenerator from "@/components/admin/SampleStudentCardGenerator";
import { resolveFlagUrl } from "@/lib/countryFlags";
import { parsePhotoTransform, parseTemplateLayout } from "@/lib/photoTransform";
import StudentCardRenderer from "@/components/student-card/StudentCardRenderer";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const STATUS_LABELS = {
  submitted: "접수",
  under_review: "심사중",
  approved: "승인",
  rejected: "거절",
  issued: "발급완료",
  withdrawn: "회수",
};

const STATUS_STYLES = {
  submitted: "bg-amber-50 text-amber-600 border-amber-200",
  under_review: "bg-amber-50 text-amber-600 border-amber-200",
  approved: "bg-blue-50 text-blue-600 border-blue-200",
  rejected: "bg-red-50 text-red-600 border-red-200",
  issued: "bg-emerald-50 text-emerald-600 border-emerald-200",
  withdrawn: "bg-slate-100 text-slate-500 border-slate-200",
};

const CARD_STATUS_LABELS = { active: "유효", expired: "만료", revoked: "취소" };

export default function StudentCardManagementSection() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [apps, setApps] = useState([]);
  const [cards, setCards] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [members, setMembers] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [viewFilter, setViewFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [sampleOpen, setSampleOpen] = useState(false);
  const [detailApp, setDetailApp] = useState(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [applications, accountStatuses, users, profiles, cardList] = await Promise.all([
        base44.entities.StudentCardApplication.list("-created_date", 500),
        base44.entities.UserAccountStatus.list("-created_date", 500),
        base44.entities.User.list("-created_date", 500),
        base44.entities.UserProfile.list("-created_date", 500),
        base44.entities.StudentCard.list("-created_date", 500),
      ]);
      setApps(Array.isArray(applications) ? applications : []);
      setCards(Array.isArray(cardList) ? cardList : []);
      setStatuses(Array.isArray(accountStatuses) ? accountStatuses : []);
      const userArr = Array.isArray(users) ? users : [];
      const profileArr = Array.isArray(profiles) ? profiles : [];
      const profileByUser = new Map();
      for (const p of profileArr) if (p.created_by_id) profileByUser.set(p.created_by_id, p);
      const memberMap = new Map();
      for (const u of userArr) memberMap.set(u.id, { user: u, profile: profileByUser.get(u.id) || null });
      setMembers(memberMap);
    } catch (e) {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const statusByUser = new Map();
  for (const s of statuses) if (s.owner_user_id) statusByUser.set(s.owner_user_id, s);

  const cardByApp = new Map();
  const cardByOwner = new Map();
  for (const c of cards) {
    if (c.application_id) cardByApp.set(c.application_id, c);
    if (c.owner_user_id) cardByOwner.set(c.owner_user_id, c);
  }

  const issuedCount = apps.filter((a) => a.status === "issued").length;
  const pendingReviewCount = apps.filter((a) => ["submitted", "under_review"].includes(a.status)).length;
  const approvedQueueCount = apps.filter((a) => a.status === "approved").length;

  const matchesView = (a, card) => {
    switch (viewFilter) {
      case "review": return ["submitted", "under_review"].includes(a.status);
      case "issue_queue": return a.status === "approved";
      case "issued": return a.status === "issued";
      case "expired": return card?.status === "expired";
      case "revoked": return card?.status === "revoked" || a.status === "withdrawn";
      default: return true;
    }
  };

  const filtered = apps.filter((a) => {
    const card = cardByApp.get(a.id) || cardByOwner.get(a.owner_user_id) || null;
    if (!matchesView(a, card)) return false;
    if (countryFilter !== "all" && (card?.nationality_code || "") !== countryFilter) return false;
    if (levelFilter !== "all" && (card?.level_code || "") !== levelFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const m = members.get(a.owner_user_id);
      const name = card?.holder_name || m?.profile?.english_name || m?.profile?.nickname || m?.user?.full_name || "";
      const email = m?.user?.email || "";
      const serial = card?.card_serial || "";
      const hay = `${name} ${email} ${serial}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const act = async (applicationId, action, extra) => {
    setBusyId(applicationId);
    try {
      if (action === "issue") {
        const res = await base44.functions.invoke("issueStudentCard", { application_id: applicationId });
        if (res?.data?.error) throw new Error(res.data.error);
        toast({ title: "학생증이 발급되었습니다." });
      } else {
        const res = await base44.functions.invoke("reviewStudentCardApplication", {
          application_id: applicationId,
          action,
          ...(extra || {}),
        });
        if (res?.data?.error) throw new Error(res.data.error);
        toast({
          title:
            action === "approve" ? "신청이 승인되었습니다."
              : action === "reject" ? "신청이 거절되었습니다."
              : "심사 중 상태로 변경되었습니다.",
        });
      }
      await fetchAll();
    } catch (e) {
      toast({ title: e?.message || "처리하지 못했습니다.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-slate-800">
          <span className="flex items-center gap-2">
            <IdCard className="h-5 w-5 text-blue-600" />
            학생증 신청 관리
          </span>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setSampleOpen(true)}>
              <IdCard className="mr-1 h-4 w-4" />
              샘플 학생증 만들기
            </Button>
            <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200">심사 대기 {pendingReviewCount}건</Badge>
            <Badge variant="outline" className="bg-blue-50 text-blue-600 border-blue-200">발급 대기 {approvedQueueCount}건</Badge>
            <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200">발급 완료 {issuedCount}건</Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <FilterSelect label="보기" value={viewFilter} onChange={setViewFilter} options={[
            { value: "all", label: "전체" },
            { value: "review", label: "심사 대기" },
            { value: "issue_queue", label: "발급 대기" },
            { value: "issued", label: "발급 완료" },
            { value: "expired", label: "만료" },
            { value: "revoked", label: "취소" },
          ]} />
          <FilterSelect label="국가" value={countryFilter} onChange={setCountryFilter} options={[
            { value: "all", label: "전체" },
            ...Array.from(new Set(cards.map((c) => c.nationality_code).filter(Boolean))).map((c) => ({ value: c, label: c })),
          ]} />
          <FilterSelect label="레벨" value={levelFilter} onChange={setLevelFilter} options={[
            { value: "all", label: "전체" },
            ...Array.from(new Set(cards.map((c) => c.level_code).filter(Boolean))).map((c) => ({ value: c, label: c })),
          ]} />
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
            학생 검색
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="이름/이메일/증번" className="h-10" />
          </label>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="mt-3 text-sm font-medium text-red-600">데이터를 불러오지 못했습니다.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Inbox className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-400">신청 내역이 없습니다.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="whitespace-nowrap py-2 pr-4">학생증 번호</th>
                  <th className="whitespace-nowrap py-2 pr-4">이름</th>
                  <th className="whitespace-nowrap py-2 pr-4">국가</th>
                  <th className="whitespace-nowrap py-2 pr-4">레벨</th>
                  <th className="whitespace-nowrap py-2 pr-4">상태</th>
                  <th className="whitespace-nowrap py-2 pr-4">신청일</th>
                  <th className="whitespace-nowrap py-2 pr-4">발급일</th>
                  <th className="whitespace-nowrap py-2 pr-4">만료일</th>
                  <th className="whitespace-nowrap py-2 pr-4">다운로드</th>
                  <th className="whitespace-nowrap py-2 pr-4">처리</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const card = cardByApp.get(a.id) || cardByOwner.get(a.owner_user_id) || null;
                  const m = members.get(a.owner_user_id);
                  const displayName = card?.holder_name || m?.profile?.english_name || m?.profile?.nickname || m?.user?.full_name || maskEmail(m?.user?.email);
                  return (
                    <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">{card?.card_serial || "—"}</td>
                      <td className="py-3 pr-4 font-medium text-slate-700">{displayName}</td>
                      <td className="py-3 pr-4 text-slate-600">{card?.nationality_label || "—"}</td>
                      <td className="py-3 pr-4 text-slate-600">{card?.level_label || "—"}</td>
                      <td className="py-3 pr-4">
                        <Badge variant="outline" className={STATUS_STYLES[a.status]}>
                          {STATUS_LABELS[a.status] || a.status}
                          {card && card.status !== "active" && a.status === "issued" ? `·${CARD_STATUS_LABELS[card.status] || card.status}` : ""}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-slate-500">{formatDateTime(a.submitted_at)}</td>
                      <td className="py-3 pr-4 text-slate-500">{formatDateTime(card?.issued_at)}</td>
                      <td className="py-3 pr-4 text-slate-500">{formatDateTime(card?.expires_at)}</td>
                      <td className="py-3 pr-4 text-slate-500">{card?.download_count || 0}회</td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {busyId === a.id ? (
                            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                          ) : (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => setDetailApp({ app: a, card, member: m })}>
                                <Eye className="mr-1 h-4 w-4" /> 상세
                              </Button>
                              {a.status === "submitted" && (
                                <Button size="sm" variant="outline" onClick={() => act(a.id, "under_review")}>심사</Button>
                              )}
                              {(a.status === "submitted" || a.status === "under_review") && (
                                <>
                                  <Button size="sm" onClick={() => act(a.id, "approve")} className="bg-emerald-600 hover:bg-emerald-700">
                                    <CheckCircle2 className="mr-1 h-4 w-4" />승인
                                  </Button>
                                  <Button size="sm" variant="outline" onClick={() => act(a.id, "reject")} className="text-red-600 hover:bg-red-50">
                                    <XCircle className="mr-1 h-4 w-4" />거절
                                  </Button>
                                </>
                              )}
                              {a.status === "approved" && (
                                <Button size="sm" onClick={() => act(a.id, "issue")}>
                                  <Award className="mr-1 h-4 w-4" />발급
                                </Button>
                              )}
                              {(a.status === "issued" || a.status === "rejected" || a.status === "withdrawn") && !card && (
                                <span className="text-xs text-slate-400">처리 완료</span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Dialog open={sampleOpen} onOpenChange={setSampleOpen}>
        <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-800">
              <IdCard className="h-5 w-5 text-blue-600" /> 샘플 학생증 만들기
            </DialogTitle>
          </DialogHeader>
          <SampleStudentCardGenerator />
        </DialogContent>
      </Dialog>

      {detailApp && (
        <CardDetailDialog
          detail={detailApp}
          onClose={() => setDetailApp(null)}
          adminId={user?.id}
          onChanged={fetchAll}
        />
      )}
    </Card>
  );
}

function CardDetailDialog({ detail, onClose, adminId, onChanged }) {
  const { toast } = useToast();
  const rendererRef = useRef(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revoking, setRevoking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [template, setTemplate] = useState(null);
  const { app, card, member } = detail;

  useEffect(() => {
    base44.entities.StudentCardTemplate.filter({ isDefault: true })
      .then((list) => setTemplate(Array.isArray(list) ? list[0] || null : null))
      .catch(() => setTemplate(null));
  }, []);
  const snapshot = (() => {
    try { return app.eligibility_snapshot_json ? JSON.parse(app.eligibility_snapshot_json) : null; } catch { return null; }
  })();

  const recordDownload = async (format) => {
    if (!card?.id) return;
    try { await base44.functions.invoke("recordStudentCardDownload", { card_id: card.id, format }); } catch {}
  };

  const handlePng = async () => {
    if (!rendererRef.current) return;
    setDownloading(true);
    try {
      await rendererRef.current.exportPng(`malmoonclick_student_id_${card?.card_serial || "card"}.png`);
      await recordDownload("png");
      onChanged();
    } finally { setDownloading(false); }
  };
  const handlePdf = async () => {
    if (!rendererRef.current) return;
    setDownloading(true);
    try {
      await rendererRef.current.exportPdf(`malmoonclick_student_id_${card?.card_serial || "card"}.pdf`);
      await recordDownload("pdf");
      onChanged();
    } finally { setDownloading(false); }
  };
  const handlePrint = async () => { if (rendererRef.current) await rendererRef.current.print(); };

  const handleRevoke = async () => {
    if (!card?.id) return;
    setRevoking(true);
    try {
      const now = new Date().toISOString();
      await base44.entities.StudentCard.update(card.id, {
        status: "revoked",
        revoked_at: now,
        revoked_by: adminId,
        revocation_reason: revokeReason.slice(0, 500),
      });
      toast({ title: "학생증이 취소되었습니다." });
      onChanged();
      onClose();
    } catch (e) {
      toast({ title: "취소에 실패했습니다.", variant: "destructive" });
    } finally {
      setRevoking(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-800">
            <IdCard className="h-5 w-5 text-blue-600" />
            학생증 상세 {card?.card_serial ? `· ${card.card_serial}` : ""}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {card?.photo_url && (
            <div className="flex gap-4">
              <img src={card.photo_url} alt="photo" className="h-32 w-28 rounded-lg border border-slate-200 object-cover" />
              <div className="space-y-1 text-xs text-slate-500">
                <div>이름: <span className="font-semibold text-slate-700">{card.holder_name || "—"}</span></div>
                <div>국가: <span className="font-semibold text-slate-700">{card.nationality_label || "—"}</span></div>
                <div>레벨: <span className="font-semibold text-slate-700">{card.level_label || "—"}</span></div>
                <div>발급일: <span className="font-semibold text-slate-700">{formatDateTime(card.issued_at)}</span></div>
                <div>만료일: <span className="font-semibold text-slate-700">{formatDateTime(card.expires_at)}</span></div>
                <div>발급 관리자: <span className="font-mono text-slate-600">{card.issued_by || "—"}</span></div>
                <div>다운로드: <span className="font-semibold text-slate-700">{card.download_count || 0}회</span></div>
              </div>
            </div>
          )}

          {card ? (
            <>
              <div className="rounded-xl border border-slate-200 p-3">
                <StudentCardRenderer ref={rendererRef} card={card} assets={{ background: template?.background_url || null, logo: template?.logo_url || null, flag: template?.default_flag_url || null }} flagUrl={card?.flag_url || resolveFlagUrl(card?.nationality_code || card?.nationality_label, template?.default_flag_url || null)} photoTransform={parsePhotoTransform(card?.photo_transform_json)} layout={parseTemplateLayout(template?.layout_json)} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={handlePng} disabled={downloading} size="sm">
                  <Download className="mr-1 h-4 w-4" /> PNG
                </Button>
                <Button onClick={handlePdf} disabled={downloading} size="sm" variant="outline">
                  <FileText className="mr-1 h-4 w-4" /> PDF
                </Button>
                <Button onClick={handlePrint} disabled={downloading} size="sm" variant="outline">
                  <Printer className="mr-1 h-4 w-4" /> 인쇄
                </Button>
              </div>
              {card.status === "active" && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                  <p className="mb-2 text-xs font-semibold text-red-600">학생증 취소(회수)</p>
                  <Input value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} placeholder="취소 사유" className="mb-2" />
                  <Button size="sm" variant="destructive" onClick={handleRevoke} disabled={revoking}>
                    <Ban className="mr-1 h-4 w-4" /> {revoking ? "처리 중..." : "발급 취소"}
                  </Button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">아직 발급되지 않은 신청입니다. 승인 후 발급할 수 있습니다.</p>
          )}

          {snapshot && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="mb-1 text-xs font-semibold text-slate-600">발급 당시 자격 snapshot</p>
              <pre className="max-h-48 overflow-auto text-[11px] leading-snug text-slate-500">
                {JSON.stringify({ status: snapshot.status, eligibilityVersion: snapshot.eligibilityVersion, gatePassed: snapshot.gatePassed, allRequirementsMet: snapshot.allRequirementsMet }, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}