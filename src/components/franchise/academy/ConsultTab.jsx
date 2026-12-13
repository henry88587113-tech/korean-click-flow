import React, { useMemo, useState } from 'react';
import { Check, Clock, MessageSquare, Send, Trash2 } from 'lucide-react';
import { CopyButton, EmptyState, Pill, SectionCard, inputClass } from '@/components/franchise/ui';
import { LEVEL_TONE } from '@/lib/franchise/constants';
import { deleteRow, saveRow, uid } from '@/lib/franchise/store';
import { attendanceOf, attendanceRate, attendanceSummary, homeworkOf, studentSeries, studentsOf } from '@/lib/franchise/stats';
import { KAKAO_TEMPLATES, buildKakaoMessage, summarizeHomework } from '@/lib/franchise/kakaoTemplates';

/**
 * ConsultTab — 학부모·학생 카톡 상담 문구 복사 (원장 고충 5)
 * 학생의 실제 기록(출석·미완료 숙제·성장)을 넣어 문구를 만들고, 보낸 기록을 남긴다.
 */
export default function ConsultTab({ academy, data, reload }) {
  const students = studentsOf(data.students || [], academy.code);
  const [studentId, setStudentId] = useState(students[0]?.id || '');
  const [templateId, setTemplateId] = useState('attendance');
  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const student = students.find((s) => s.id === studentId) || students[0];

  const context = useMemo(() => {
    if (!student) return null;
    const attRows = attendanceOf(data.attendance || [], academy.code, [student.id]);
    const summary = attendanceSummary(attRows);
    const pending = homeworkOf(data.homework || [], academy.code)
      .filter((h) => !h.target_class || h.target_class === student.class_name)
      .filter((h) => !(data.homeworkResults || []).some((r) => r.homework_id === h.id && r.student_id === student.id && r.status === 'done'))
      .map(summarizeHomework);
    const series = studentSeries(data.learning || [], student.id);
    return {
      attendance: { rate: attendanceRate(attRows), ...summary },
      pending,
      growth: {
        weeks: series.length,
        first: series[0]?.score ?? null,
        last: series[series.length - 1]?.score ?? null,
        delta: series.length >= 2 ? series[series.length - 1].score - series[0].score : 0,
      },
    };
  }, [student, data.attendance, data.homework, data.homeworkResults, data.learning, academy.code]);

  const message = useMemo(
    () => (context && student ? buildKakaoMessage(templateId, { academy, student, ...context }) : null),
    [context, student, templateId, academy]
  );

  const logs = (data.consults || [])
    .filter((c) => c.academy_code === academy.code)
    .sort((a, b) => String(b.created_date || '').localeCompare(String(a.created_date || '')))
    .slice(0, 8);

  const saveLog = async () => {
    if (!student || !message) return;
    setBusy(true);
    try {
      await saveRow('consults', {
        id: uid('con'),
        academy_code: academy.code,
        student_id: student.id,
        student_name: student.name,
        template: templateId,
        message: message.ko,
        created_date: new Date().toISOString(),
      });
      setSavedMsg('상담 기록에 남겼습니다.');
      setTimeout(() => setSavedMsg(''), 2000);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  if (!students.length) {
    return (
      <SectionCard>
        <EmptyState icon={MessageSquare} title="학생을 먼저 등록해 주세요" desc="학생 탭에서 명단을 만들면 상담 문구에 실제 기록이 들어갑니다." />
      </SectionCard>
    );
  }

  return (
    <div className="grid gap-3 lg:grid-cols-5">
      <div className="space-y-3 lg:col-span-3">
        <SectionCard title="상담 문구 만들기" desc="학생을 고르고 종류를 누르면 바로 문구가 나옵니다.">
          <div className="flex flex-wrap items-center gap-2">
            <select className={`${inputClass} max-w-[220px]`} value={student?.id || ''} onChange={(e) => setStudentId(e.target.value)}>
              {students.map((s) => <option key={s.id} value={s.id}>{s.country_flag} {s.name} · {s.level}</option>)}
            </select>
            {student && <Pill tone={LEVEL_TONE[student.level]}>{student.class_name || '반 미지정'}</Pill>}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {KAKAO_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTemplateId(t.id)}
                className={`rounded-xl border px-2.5 py-2 text-left transition ${
                  templateId === t.id ? 'border-blue-600 bg-blue-50/60' : 'border-slate-200 bg-white hover:border-blue-300'
                }`}
              >
                <span className={`block text-[12.5px] font-bold ${templateId === t.id ? 'text-blue-700' : 'text-slate-700'}`}>{t.title}</span>
                <span className="mt-0.5 block text-[10.5px] leading-tight text-slate-400">{t.desc}</span>
              </button>
            ))}
          </div>

          {context && (
            <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-center text-[11.5px]">
              <div>
                <p className="text-slate-400">출석률</p>
                <p className="font-bold text-slate-800">{context.attendance.rate == null ? '-' : `${context.attendance.rate}%`}</p>
              </div>
              <div>
                <p className="text-slate-400">미완료 숙제</p>
                <p className="font-bold text-slate-800">{context.pending.length}개</p>
              </div>
              <div>
                <p className="text-slate-400">성장</p>
                <p className={`font-bold ${context.growth.delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {context.growth.delta > 0 ? '+' : ''}{context.growth.delta}점
                </p>
              </div>
            </div>
          )}
        </SectionCard>

        {message && (
          <SectionCard
            title={message.title}
            desc="복사해서 카톡에 붙여 넣으세요."
            right={
              <div className="flex gap-1.5">
                <CopyButton text={message.ko} label="한국어 복사" />
                <CopyButton text={message.en} label="English" />
              </div>
            }
          >
            <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 px-3 py-2.5 font-sans text-[12.5px] leading-relaxed text-slate-700">{message.ko}</pre>
            <details className="mt-2">
              <summary className="cursor-pointer text-[11.5px] font-semibold text-slate-400">English version</summary>
              <pre className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-50 px-3 py-2.5 font-sans text-[12px] leading-relaxed text-slate-600">{message.en}</pre>
            </details>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={saveLog}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-600 hover:border-blue-300 hover:text-blue-600"
              >
                {savedMsg ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Send className="h-3.5 w-3.5" />}
                {savedMsg || '상담 기록에 남기기'}
              </button>
              <span className="text-[11px] text-slate-400">문구를 보낸 뒤 기록해 두면 다음 상담 때 이어서 볼 수 있어요.</span>
            </div>
          </SectionCard>
        )}
      </div>

      <div className="lg:col-span-2">
        <SectionCard title="최근 상담 기록" desc={`${logs.length}건`}>
          {logs.length === 0 ? (
            <EmptyState icon={Clock} title="아직 기록이 없습니다" desc="문구를 보낸 뒤 ‘상담 기록에 남기기’를 눌러 주세요." />
          ) : (
            <ul className="space-y-2">
              {logs.map((log) => (
                <li key={log.id} className="rounded-xl border border-slate-200 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[12.5px] font-bold text-slate-700">
                      {log.student_name} · {KAKAO_TEMPLATES.find((t) => t.id === log.template)?.title || '상담'}
                    </p>
                    <button type="button" onClick={async () => { await deleteRow('consults', log.id); await reload(); }} className="text-slate-300 hover:text-rose-500" aria-label="삭제">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-[11.5px] text-slate-500">{log.message}</p>
                  <p className="mt-1 text-[10.5px] text-slate-400">{new Date(log.created_date).toLocaleString('ko-KR')}</p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard className="mt-3" title="문구 팁" desc="학부모가 바로 이해하는 말">
          <ul className="space-y-1.5 text-[11.5px] leading-relaxed text-slate-500">
            <li>· 숫자는 “출석률 92%”처럼 구체적으로 보여 주세요.</li>
            <li>· 칭찬 → 안내 → 요청 순서로 쓰면 거절감이 줄어듭니다.</li>
            <li>· 외국인 학부모에게는 English 문구를 함께 보내세요.</li>
            <li>· 숙제 링크는 학생이 바로 누를 수 있게 그대로 붙여 넣습니다.</li>
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
