import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { MessageSquare, AlertTriangle, Bug, Inbox } from "lucide-react";
import { submitSupportInquiry, submitQuestionIssue } from "@/services/adminOperationsService";
import MyInquiries from "@/components/support/MyInquiries";
import MyBugReports from "@/components/student/MyBugReports";
import BugReportDialog from "@/components/student/BugReportDialog";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";

const TABS = ["inquiry", "issue", "bugs", "mine"];

export default function SupportCenterPage() {
  const { t } = useI18n();
  const loc = useLocation();
  const navigate = useNavigate();
  const initialTab = (() => {
    const q = new URLSearchParams(loc.search);
    if (q.get("inquiry")) return "mine";
    if (q.get("report")) return "bugs";
    const tab = q.get("tab");
    return TABS.includes(tab) ? tab : "inquiry";
  })();
  const [tab, setTab] = useState(initialTab);
  const [bugOpen, setBugOpen] = useState(false);
  const inquiryDeepLink = new URLSearchParams(loc.search).get("inquiry") || "";
  const reportDeepLink = new URLSearchParams(loc.search).get("report") || "";

  useEffect(() => {
    const q = new URLSearchParams(loc.search);
    if (q.get("inquiry")) {
      if (tab !== "mine") setTab("mine");
      return;
    }
    if (q.get("report")) {
      if (tab !== "bugs") setTab("bugs");
      return;
    }
    const tabParam = q.get("tab");
    if (TABS.includes(tabParam) && tabParam !== tab) setTab(tabParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.search]);

  const selectTab = (next) => {
    setTab(next);
    const params = new URLSearchParams(loc.search);
    params.delete("inquiry");
    params.delete("report");
    if (next === "inquiry") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    navigate({ pathname: loc.pathname, search: qs ? `?${qs}` : "" }, { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-bold text-slate-900">{t("nav.support")}</h1>
        <p className="mt-2 text-slate-600">{t("support.inquiry")}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant={tab === "inquiry" ? "default" : "outline"} onClick={() => selectTab("inquiry")}><MessageSquare className="me-2 h-4 w-4" />{t("support.inquiry")}</Button>
          <Button variant={tab === "issue" ? "default" : "outline"} onClick={() => selectTab("issue")}><AlertTriangle className="me-2 h-4 w-4" />{t("p2.support.bugReport")}</Button>
          <Button variant={tab === "bugs" ? "default" : "outline"} onClick={() => selectTab("bugs")}><Bug className="me-2 h-4 w-4" />{t("support.bugReport")}</Button>
          <Button variant={tab === "mine" ? "default" : "outline"} onClick={() => selectTab("mine")}><Inbox className="me-2 h-4 w-4" />{t("p2.support.received")}</Button>
        </div>
        <div className="mt-5">
          {tab === "inquiry" ? <InquiryForm /> :
            tab === "issue" ? <IssueForm /> :
            tab === "mine" ? <MyInquiries autoOpenInquiryId={inquiryDeepLink} /> :
            <MyBugReports autoOpenReportId={reportDeepLink} onOpenWrite={() => setBugOpen(true)} />}
        </div>
      </main>
      <BugReportDialog open={bugOpen} onOpenChange={setBugOpen} currentPath={loc.pathname} />
    </div>
  );
}

function InquiryForm() {
  const { t, lang } = useI18n();
  const loc = useLocation();
  const [f, setF] = useState({ category: "other", subject: "", message: "", contact_email: "" });
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await submitSupportInquiry({ ...f, source: "support_center", current_path: loc.pathname });
      if (!r?.ok) throw new Error(r?.error || "failed");
      toast.success(t("support.statusPending"));
      setF({ ...f, subject: "", message: "" });
    } catch { toast.error(t("common.error")); }
    finally { setSaving(false); }
  };
  return (
    <Card>
      <CardHeader><CardTitle>{t("support.inquiry")}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-medium">{t("p2.support.category")}
            <select className="mt-1 h-10 w-full rounded-md border px-3" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              <option value="account">{t("profile.title")}</option>
              <option value="payment">{t("payment.planTitle")}</option>
              <option value="game">{t("nav.games")}</option>
              <option value="learning">{t("mypage.myLearning")}</option>
              <option value="certificate">{t("studentCard.title")}{lang === "ko" ? "·" : " / "}{t("certificate.title")}</option>
              <option value="other">{t("p2.notice.catOther")}</option>
            </select>
          </label>
          <Input placeholder={t("p2.support.contactEmail")} value={f.contact_email} onChange={(e) => setF({ ...f, contact_email: e.target.value })} />
          <Input placeholder={t("p2.support.inquiryPlaceholder")} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
          <Textarea rows={7} placeholder={t("p2.support.contentPlaceholder")} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
          <Button disabled={saving} className="w-full h-11">{saving ? t("p2.common.saving") : t("p2.support.submitBtn")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function IssueForm() {
  const { t } = useI18n();
  const loc = useLocation();
  const [f, setF] = useState({ question_code: "", game_type: "", difficulty: "unknown", reason_type: "wrong_answer", description: "", page_path: loc.pathname });
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await submitQuestionIssue(f);
      if (!r?.ok) throw new Error(r?.error || "failed");
      toast.success(t("support.statusPending"));
      setF({ ...f, question_code: "", description: "" });
    } catch { toast.error(t("common.error")); }
    finally { setSaving(false); }
  };
  return (
    <Card>
      <CardHeader><CardTitle>{t("p2.support.bugReport")}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <Input placeholder={t("p2.support.bugScreen")} value={f.question_code} onChange={(e) => setF({ ...f, question_code: e.target.value })} />
          <Input placeholder={`${t("nav.games")} (typing)`} value={f.game_type} onChange={(e) => setF({ ...f, game_type: e.target.value })} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select className="h-10 rounded-md border px-3" value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })}>
              <option value="unknown">{t("game.difficulty")}</option>
              <option value="beginner">{t("game.beginner")}</option>
              <option value="intermediate">{t("game.intermediate")}</option>
              <option value="advanced">{t("game.advanced")}</option>
            </select>
            <select className="h-10 rounded-md border px-3" value={f.reason_type} onChange={(e) => setF({ ...f, reason_type: e.target.value })}>
              <option value="wrong_answer">{t("game.correct")} {t("common.error")}</option>
              <option value="translation">{t("p2.support.rTrans")}</option>
              <option value="audio">{t("p2.support.rAudio")}</option>
              <option value="typo">{t("p2.support.rTypo")}</option>
              <option value="duplicate">{t("p2.support.rDup")}</option>
              <option value="other">{t("p2.notice.catOther")}</option>
            </select>
          </div>
          <Textarea rows={7} placeholder={t("p2.support.descRequired")} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <Button disabled={saving} className="w-full h-11">{saving ? t("p2.common.saving") : t("p2.support.submitBtn")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}