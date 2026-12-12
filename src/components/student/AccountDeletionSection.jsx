import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, UserX, AlertTriangle } from "lucide-react";

// C-4 회원탈퇴 UI. 삭제 실행은 deleteMyAccount 백엔드 함수가 auth.me() 기준으로만 처리하며
// 클라이언트는 user id / email을 전달하지 않는다. 이중 확인(체크박스 + "회원탈퇴" 직접 입력).
export default function AccountDeletionSection() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const ready = confirmed && text === "회원탈퇴";

  const resetAndClose = () => {
    if (busy) return;
    setOpen(false);
    setConfirmed(false);
    setText("");
    setDone(false);
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      const res = await base44.functions.invoke("deleteMyAccount", {});
      const body = res?.data ?? res;
      if (body?.error === "account_not_deletable") {
        // 내부 이유는 노출하지 않는다.
        toast({
          title: "현재 이 계정은 자동 회원탈퇴를 처리할 수 없습니다.",
          description: "고객센터로 문의해주세요.",
          variant: "destructive",
        });
        setBusy(false);
        return;
      }
      if (!body?.ok) throw new Error("failed");
      setDone(true);
      toast({ title: "회원탈퇴가 완료되었습니다." });
      // 세션 종료 후 홈 이동(계정이 삭제되어 기존 토큰은 더 이상 유효하지 않다).
      setTimeout(() => {
        base44.auth.logout("/");
      }, 1200);
    } catch {
      toast({
        title: "회원탈퇴 처리 중 문제가 발생했습니다. 다시 시도해주세요.",
        variant: "destructive",
      });
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
            <UserX className="h-4 w-4 text-slate-400" /> 회원탈퇴
          </h2>
          <p className="mt-1 break-keep text-sm text-slate-500">
            탈퇴 시 계정과 개인 학습정보가 삭제되며 복구할 수 없습니다.
          </p>
        </div>
        <Button
          variant="outline"
          className="h-10 shrink-0 border-slate-300 text-slate-600 hover:bg-slate-50"
          onClick={() => setOpen(true)}
          disabled={busy}
        >
          회원탈퇴
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : resetAndClose())}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-500" /> 회원탈퇴 확인
            </DialogTitle>
          </DialogHeader>

          {done ? (
            <div className="py-4 text-center text-sm font-medium text-slate-700">
              회원탈퇴가 완료되었습니다.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-700">
                회원탈퇴 시 계정과 개인 학습정보가 삭제되며
                <br />
                복구할 수 없습니다.
              </div>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <Checkbox
                  checked={confirmed}
                  onCheckedChange={(v) => setConfirmed(v === true)}
                  className="mt-0.5"
                />
                <span className="text-sm leading-relaxed text-slate-600">
                  위 내용을 이해했으며, 탈퇴 후 복구할 수 없음에 동의합니다.
                </span>
              </label>
              <div>
                <label className="text-xs font-medium text-slate-500">
                  확인을 위해 &quot;회원탈퇴&quot;를 입력해주세요
                </label>
                <Input
                  className="mt-1.5"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="회원탈퇴"
                  disabled={busy}
                />
              </div>
              <Button
                className="h-11 w-full bg-red-600 text-white hover:bg-red-700"
                onClick={handleDelete}
                disabled={!ready || busy}
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    처리 중...
                  </>
                ) : (
                  "회원탈퇴"
                )}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}