import { Link } from "react-router-dom";

/**
 * 라우트 기반 관리자 페이지 공통 셸. 기존 관리자 헤더 스타일 유지.
 */
export default function AdminPageShell({ title, description = "", children, actions = null }) {
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" aria-label="말문클릭 홈으로">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-white text-sm font-bold">관</span>
            <span className="text-lg font-bold text-slate-800">말<span className="text-blue-600">클릭</span> 관리자</span>
          </Link>
          <Link to="/admin" className="rounded-lg text-sm font-semibold text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300">대시보드</Link>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-4 py-8 md:py-10">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">{title}</h1>
            {description && <p className="mt-2 text-sm text-slate-600">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}