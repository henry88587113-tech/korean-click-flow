import React, { useEffect, useState } from "react";
import { Plus, Link as LinkIcon, Copy, BarChart3, Loader2, Trash2, AlertCircle, RotateCcw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import SurveyResultsView from "@/components/admin/survey/SurveyResultsView";
import { buildSurveyShareUrl } from "@/lib/siteConfig";

export default function AdminSurveySection() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [surveys, setSurveys] = useState([]);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedTitle, setSelectedTitle] = useState("");
  const [copied, setCopied] = useState(null);
  const { toast } = useToast();

  const fetchList = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await base44.functions.invoke("listSurveys", {});
      const data = res?.data ?? res;
      if (data?.ok) {
        setSurveys(data.surveys || []);
      } else {
        setLoadError(data?.error || "설문 목록을 불러오지 못했습니다.");
      }
    } catch (e) {
      setLoadError(e?.message || "설문 목록 요청이 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      await fetchList();
      if (!alive) return;
    })();
    return () => { alive = false; };
  }, []);

  if (selectedId) {
    return (
      <SurveyResultsView
        surveyId={selectedId}
        surveyTitle={selectedTitle}
        onBack={() => { setSelectedId(null); fetchList(); }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">설문을 생성하고 고유 참여 링크를 학생에게 전달하세요.</p>
        <Button onClick={() => setCreating(true)} className="rounded-xl">
          <Plus className="mr-1 h-4 w-4" /> 설문 생성
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : loadError ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 py-12 text-center">
          <AlertCircle className="h-7 w-7 text-red-400" />
          <p className="mt-2 text-sm font-semibold text-red-700">설문 목록을 불러오지 못했습니다.</p>
          <p className="mt-1 text-xs text-red-500">{loadError}</p>
          <Button onClick={fetchList} variant="outline" className="mt-3 h-9 rounded-xl px-4">
            <RotateCcw className="mr-1 h-4 w-4" /> 다시 시도
          </Button>
        </div>
      ) : surveys.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-400">
          등록된 데이터가 없습니다. ‘설문 생성’을 눌러 첫 설문을 만들어보세요.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left font-medium">제목</th>
                <th className="px-3 py-2 text-center font-medium">상태</th>
                <th className="px-3 py-2 text-center font-medium">필수</th>
                <th className="px-3 py-2 text-right font-medium">응답 수</th>
                <th className="px-3 py-2 text-left font-medium">생성일</th>
                <th className="px-3 py-2 text-center font-medium">참여 링크</th>
                <th className="px-3 py-2 text-center font-medium">결과</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {surveys.map((sv) => (
                <tr key={sv.id}>
                  <td className="px-3 py-2 font-medium text-slate-800">{sv.title}</td>
                  <td className="px-3 py-2 text-center">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      sv.status === "active" ? "bg-emerald-100 text-emerald-700" :
                      sv.status === "closed" ? "bg-slate-100 text-slate-500" : "bg-amber-100 text-amber-700"
                    }`}>
                      {sv.status === "active" ? "진행중" : sv.status === "closed" ? "종료" : "작성중"}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center text-xs text-slate-500">{sv.is_required ? "필수" : "선택"}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-700">{sv.response_count}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{(sv.created_at || "").slice(0, 10)}</td>
                  <td className="px-3 py-2 text-center">
                    <button
                      onClick={() => {
                        const url = buildSurveyShareUrl(sv.link_slug);
                        navigator.clipboard?.writeText(url);
                        setCopied(sv.id);
                        setTimeout(() => setCopied(null), 1500);
                        toast({
                          description: (
                            <div className="space-y-1">
                              <p>설문 링크가 복사되었습니다.</p>
                              <p className="text-xs text-slate-400">{url}</p>
                            </div>
                          ),
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-blue-600 hover:bg-blue-50"
                    >
                      <Copy className="h-3 w-3" /> {copied === sv.id ? "복사됨" : "링크 복사"}
                    </button>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      onClick={() => { setSelectedId(sv.id); setSelectedTitle(sv.title); }}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <BarChart3 className="h-3 w-3" /> 결과 보기
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreateSurveyDialog open={creating} onClose={() => setCreating(false)} onCreated={fetchList} />
    </div>
  );
}

function CreateSurveyDialog({ open, onClose, onCreated }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isRequired, setIsRequired] = useState(false);
  const [minGames, setMinGames] = useState(3);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState(null);

  const submit = async () => {
    if (!title.trim()) { setErr("title_required"); return; }
    setSubmitting(true);
    setErr(null);
    try {
      const res = await base44.functions.invoke("createSurvey", {
        title: title.trim(),
        description: description.trim(),
        is_required: isRequired,
        target_min_game_count: Number(minGames) || 3,
      });
      if (res.data?.ok) {
        setTitle(""); setDescription(""); setIsRequired(false); setMinGames(3);
        onClose(); onCreated();
      } else {
        setErr(res.data?.error || "create_failed");
      }
    } catch { setErr("create_failed"); }
    setSubmitting(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-slate-800">설문 생성</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-sm">설문 제목</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 말문클릭 서비스 만족도 설문" className="mt-1" />
          </div>
          <div>
            <Label className="text-sm">설문 설명(선택)</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="학생에게 보여줄 안내 문구" className="mt-1" />
          </div>
          <div className="flex items-center gap-2">
            <input
              id="req"
              type="checkbox"
              checked={isRequired}
              onChange={(e) => setIsRequired(e.target.checked)}
              className="h-4 w-4"
            />
            <Label htmlFor="req" className="text-sm">필수 설문(미참여 기존 학습자에게 게임 시작 전 팝업 노출)</Label>
          </div>
          <div>
            <Label className="text-sm">참여 자격 최소 게임 이용 횟수</Label>
            <Input type="number" min={1} value={minGames} onChange={(e) => setMinGames(e.target.value)} className="mt-1 w-28" />
            <p className="mt-1 text-xs text-slate-400">기본 3회. 신규가입자는 자동 제외됩니다.</p>
          </div>
          {err && <p className="text-xs text-red-500">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>취소</Button>
          <Button onClick={submit} disabled={submitting} className="bg-blue-600 hover:bg-blue-700">
            {submitting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
            생성하기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}