import React, { useState } from "react";
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  Globe,
  Trophy,
  Star,
  Award,
  MessageSquare,
  Menu,
  Video,
  Youtube,
  Megaphone,
  Send,
  Activity,
  TrendingUp,
  IdCard,
  Crown,
  UserCheck,
  ClipboardList,
  Headphones,
  PhoneCall,
  Palette,
  DoorOpen,
  Briefcase,
  Mic,
  BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useQnaSidebarBadge } from "@/hooks/useQnaSidebarBadge";

const menu = [
  { key: "unified-history", label: "📊 전체 통합 이력 (5대 앱 합산)", icon: BarChart3 },
  { key: "recruit2027", label: "📋 2027 모집현황", icon: ClipboardList },
  { key: "overview", label: "전체 현황", icon: LayoutDashboard },
  { key: "classroom", label: "🎓 교실·불빛길 현황", icon: GraduationCap },
  { key: "study-progress", label: "🎓 주 3회 자동 학습 신호등", icon: GraduationCap },
  { key: "thu-escape", label: "🚪 목요일 방탈출 시작", icon: DoorOpen },
  { key: "student-ids", label: "🪪 2027 승인·학생증·수료증", icon: IdCard },
  { key: "career", label: "💼 말문클릭 취업센터", icon: Briefcase },
  { key: "ai-calls", label: "📞 AI 전화 배정·현황", icon: PhoneCall },
  { key: "messenger", label: "📨 학생 전달함", icon: Send },
  { key: "koen-speak", label: "🎙️ 한영 입트임 이력", icon: Mic },
  { key: "members", label: "회원 관리", icon: Users },
  { key: "analytics", label: "학습 분석", icon: GraduationCap },
  { key: "activity", label: "학습 활동 분석", icon: Activity },
  { key: "growth", label: "📈 학습 성장 분석", icon: TrendingUp },
  { key: "homework", label: "📝 숙제 분석·미완료", icon: ClipboardList },
  { key: "questions", label: "문제은행", icon: BookOpen },
  { key: "textbooks", label: "교재 관리", icon: BookOpen },
  { key: "exams", label: "시험 관리", icon: ClipboardList },
  { key: "exam-community", label: "시험 후기·공유", icon: MessageSquare },
  { key: "listen-repeat-books", label: "🎧 듣고 따라 말하기 교재", icon: Headphones },
  { key: "listen-repeat-analytics", label: "🎧 듣기 학습 분석", icon: Headphones },
  { key: "visitors", label: "방문자 분석", icon: Globe },
  { key: "ranking", label: "랭킹 관리", icon: Trophy },
  { key: "membership", label: "멤버십·가격", icon: Crown },
  { key: "partners", label: "Student Partner", icon: UserCheck },
  { key: "surveys", label: "설문조사 관리", icon: ClipboardList },
  { key: "reviews", label: "후기·별점", icon: Star },
  { key: "certificates", label: "학생증·시험·수료증", icon: Award },
  { key: "student-cards", label: "학생증 관리", icon: IdCard },
  { key: "qna", label: "Q&A·AI 챗봇", icon: MessageSquare },
  { key: "notifications", label: "알림 발송", icon: Send },
  { key: "promo-videos", label: "홍보영상 관리", icon: Video },
  { key: "videos", label: "말문클릭 TV", icon: Youtube },
  { key: "game-theme", label: "🎨 게임 UI 테마", icon: Palette },
  { key: "notices", label: "공지사항 관리", icon: Megaphone },
  { key: "cert-templates", label: "수료증 템플릿 관리", icon: Award },
];

export default function AdminSidebar({ active, onChange }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { count: qnaBadge } = useQnaSidebarBadge();

  const handleSelect = (key) => {
    onChange(key);
    setMobileOpen(false);
  };

  const renderItem = (item) => {
    const Icon = item.icon;
    const isActive = active === item.key;
    const badge = item.key === "qna" ? qnaBadge : 0;
    return (
      <button
        key={item.key}
        onClick={() => handleSelect(item.key)}
        className={`flex w-full shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
          isActive ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-blue-50 hover:text-blue-700"
        }`}
      >
        <Icon className="h-4 w-4" />
        <span className="whitespace-nowrap">{item.label}</span>
        {badge > 0 && (
          <span className={`ml-auto rounded-full px-1.5 py-0.5 text-xs font-bold ${isActive ? "bg-white/20 text-white" : "bg-red-100 text-red-600"}`}>
            {badge}
          </span>
        )}
      </button>
    );
  };

  const navContent = (
    <nav className="flex flex-col gap-1">
      {menu.map(renderItem)}
    </nav>
  );

  return (
    <>
      {/* 모바일: 햄버거 버튼 */}
      <Button variant="outline" onClick={() => setMobileOpen(true)} className="md:hidden rounded-xl border-slate-200">
        <Menu className="mr-2 h-4 w-4" />
        관리 메뉴
      </Button>

      {/* 모바일: Sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 overflow-y-auto p-4">
          <SheetHeader className="mb-4">
            <SheetTitle className="text-slate-800">관리 메뉴</SheetTitle>
          </SheetHeader>
          {navContent}
        </SheetContent>
      </Sheet>

      {/* 데스크톱: 사이드바 */}
      <div className="hidden md:flex md:w-64 md:flex-col md:gap-1 md:rounded-2xl md:border md:border-slate-200 md:bg-white md:p-2">
        {navContent}
      </div>
    </>
  );
}