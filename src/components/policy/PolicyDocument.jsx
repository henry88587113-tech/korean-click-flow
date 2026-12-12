import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

// 약관·개인정보처리방침 공통 문서 레이아웃.
// /terms, /privacy 정적 문서 전용이며 어떤 DB/API 호출도 하지 않는다.
// 목차(anchor) 클릭 → 해당 조항으로 스크롤. PC·태블릿·모바일 반응형.

function Block({ b }) {
  if (b.t === "p") {
    return (
      <p className="mt-3 text-sm leading-7 text-slate-600 sm:text-[15px] sm:leading-8 break-words">
        {b.text}
      </p>
    );
  }
  if (b.t === "list") {
    return (
      <ul className="mt-3 space-y-1.5 pl-1">
        {b.items.map((item) => (
          <li key={item} className="flex gap-2 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
            <span className="mt-2 h-1 w-1 flex-shrink-0 rounded-full bg-slate-300" />
            <span className="min-w-0 break-words">{item}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (b.t === "link") {
    return (
      <p className="mt-3 text-sm sm:text-[15px]">
        <Link
          to={b.to}
          className="font-semibold text-blue-600 hover:text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        >
          {b.text}
        </Link>
      </p>
    );
  }
  if (b.t === "note") {
    return (
      <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 break-words">
        ⚠ 운영자 확인 필요: {b.text}
      </p>
    );
  }
  return null;
}

export default function PolicyDocument({
  title,
  description,
  metaLine,
  draftNotice,
  sections,
  footerInfo,
}) {
  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        {/* 뒤로가기 */}
        <Link
          to="/"
          className="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        >
          <ArrowLeft className="h-4 w-4" />
          홈으로
        </Link>

        {/* 헤더 */}
        <header className="mb-8 border-b border-slate-100 pb-8">
          <h1 className="text-2xl font-bold text-slate-800 sm:text-3xl">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-500 sm:text-base break-words">
            {description}
          </p>
          {metaLine && (
            <p className="mt-2 text-xs font-medium text-slate-400 break-words">{metaLine}</p>
          )}
        </header>

        {/* 초안 안내 */}
        {draftNotice && (
          <p className="mb-10 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-800 break-words">
            {draftNotice}
          </p>
        )}

        {/* 목차 */}
        <nav className="mb-10 rounded-xl bg-slate-50 p-5 sm:p-6" aria-label="문서 목차">
          <h2 className="text-sm font-bold text-slate-700">목차</h2>
          <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="flex gap-1.5 rounded text-sm text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                >
                  <span className="font-semibold text-slate-400">{i + 1}.</span>
                  <span className="min-w-0 break-words">{s.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {/* 본문 */}
        <article className="space-y-10">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-6">
              <h2 className="mb-1 text-base font-bold text-slate-800 sm:text-lg break-words">
                {s.title}
              </h2>
              {s.blocks.map((b, j) => (
                <Block key={j} b={b} />
              ))}
            </section>
          ))}
        </article>

        {/* 하단 사업자/문의 정보 */}
        {footerInfo && (
          <section className="mt-12 rounded-xl bg-slate-50 p-5 sm:p-6">
            <h2 className="mb-4 text-sm font-bold text-slate-700">{footerInfo.title}</h2>
            <dl className="grid gap-2 sm:grid-cols-2">
              {footerInfo.rows.map((row) => (
                <div
                  key={row.label}
                  className={`flex flex-col gap-0.5 ${row.full ? "sm:col-span-2" : ""}`}
                >
                  <dt className="text-xs font-semibold text-slate-400">{row.label}</dt>
                  <dd className="text-sm leading-relaxed text-slate-600 break-words">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            {footerInfo.note && (
              <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 break-words">
                ⚠ 운영자 확인 필요: {footerInfo.note}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}