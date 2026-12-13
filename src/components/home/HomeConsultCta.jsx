import React from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, GraduationCap, MessageCircle, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * 메인 화면 하단 CTA — 개인·기관 한국어 수업 상담 신청(#/apply)으로 보낸다.
 * 사원코드(?ref=)가 붙어 들어온 방문자는 /apply 에서 그대로 이어진다.
 */
export default function HomeConsultCta() {
  return (
    <section className="bg-white py-10 md:py-14">
      <div className="mx-auto max-w-5xl px-4">
        <div className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-blue-50 p-6 shadow-sm md:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11.5px] font-bold text-emerald-700">
                <MessageCircle className="h-3.5 w-3.5" /> 수업 상담 신청
              </span>
              <h2 className="mt-3 text-2xl font-black tracking-tight text-slate-900 md:text-3xl">
                한국어 수업, 지금 바로 상담받으세요
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">
                개인 학습자도, 학원·회사·단체도 환영합니다. 이름과 연락처, 통화 가능한 시간만 남기면
                담당 선생님이 맞춰 연락드립니다. 무료 체험과 레벨 테스트로 시작점을 잡아 드려요.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto">
              <Button asChild className="bg-emerald-500 font-bold text-white hover:bg-emerald-400">
                <Link to="/apply">
                  <CalendarCheck className="mr-1.5 h-4 w-4" /> 개인 수업 상담 신청
                </Link>
              </Button>
              <Button asChild variant="outline" className="border-emerald-300 font-bold text-emerald-700 hover:bg-emerald-50">
                <Link to="/apply">
                  <GraduationCap className="mr-1.5 h-4 w-4" /> 기관 · 단체 상담 신청
                </Link>
              </Button>
              <span className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-400">
                <Users className="h-3.5 w-3.5" /> 통화 가능한 시간에 맞춰 연락드립니다
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
