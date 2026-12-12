import React from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/**
 * 비회원이 릴레이 게임 카드를 눌렀을 때 표시되는 로그인 안내 모달.
 * 모달을 닫으면 진행 방식은 기존 단판 선택 상태를 유지 (호출측에서 mode 변경 없음).
 */
export default function RelayLoginRequiredDialog({ open, onClose }) {
  const navigate = useNavigate();

  const handleLogin = () => {
    onClose();
    navigate("/login");
  };

  const handleRegister = () => {
    onClose();
    navigate("/register");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>릴레이 게임은 회원 전용입니다</DialogTitle>
          <DialogDescription>
            로그인하면 여러 게임을 연속으로 진행하고
            게임별 기록, 종합 점수와 오답 풀이를 저장할 수 있습니다.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex flex-col gap-2 sm:flex-col">
          <Button onClick={handleLogin} className="w-full min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white">
            로그인
          </Button>
          <Button onClick={handleRegister} variant="outline" className="w-full min-h-[44px]">
            회원가입
          </Button>
          <Button onClick={onClose} variant="ghost" className="w-full min-h-[44px] text-slate-500">
            계속 둘러보기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}