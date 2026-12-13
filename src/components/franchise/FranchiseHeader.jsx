import React from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';

/**
 * FranchiseHeader — 본사·가맹점 화면 공통 상단 띠
 * (사이트 헤더와 별개로, 업무 화면임을 바로 알 수 있게 짙은 남색을 쓴다)
 */
export default function FranchiseHeader({ badge = '가맹점 센터', right }) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-gradient-to-b from-[#0e2a5c] to-[#0a1733] shadow-lg shadow-black/10">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2.5 px-4">
        <Link to="/" className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500 text-white">
            <MessageCircle className="h-4 w-4" />
          </span>
          <span className="text-[15px] font-bold tracking-tight text-white">
            말문<span className="text-blue-400">클릭</span>
          </span>
        </Link>
        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-blue-100">
          {badge}
        </span>
        <div className="ml-auto flex items-center gap-1.5">{right}</div>
      </div>
    </header>
  );
}
