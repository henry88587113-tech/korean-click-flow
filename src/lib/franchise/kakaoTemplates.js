/**
 * kakaoTemplates.js — 학부모·학생에게 카톡으로 보낼 상담 문구 만들기
 *
 * 원장님이 매번 문장을 새로 쓰지 않도록, 학생의 실제 기록(출석률·미완료 숙제·성장폭)을
 * 넣어 한국어 문구를 만들고 영어 문구도 함께 제공한다. (외국인 학생·학부모용)
 */
import { homeworkLink } from '@/lib/homework';

const SITE = 'https://henry88587113-tech.github.io/korean-click-flow/';

function daysLeftLabel(due) {
  if (!due) return '';
  const d = new Date(`${due}T23:59:59`);
  if (Number.isNaN(d.getTime())) return '';
  const diff = d.getTime() - Date.now();
  if (diff < 0) return '기한 지남';
  const days = Math.ceil(diff / 86400000);
  return days <= 1 ? '오늘까지' : `${days}일 남음`;
}

export const KAKAO_TEMPLATES = [
  {
    id: 'attendance',
    title: '출석 독려',
    desc: '최근 출석률과 결석한 수업 보강 안내',
  },
  {
    id: 'homework',
    title: '숙제 미완료 안내',
    desc: '남은 숙제 목록과 다시 풀 링크',
  },
  {
    id: 'growth',
    title: '성장 칭찬',
    desc: '주차별 점수 상승을 칭찬하는 문구',
  },
  {
    id: 'consult',
    title: '상담 요청',
    desc: '학부모 상담 일정을 잡는 문구',
  },
];

/**
 * @param {string} id 템플릿 id
 * @param {object} ctx { academy, student, attendance, pending, growth }
 * @returns {{title: string, ko: string, en: string}}
 */
export function buildKakaoMessage(id, ctx) {
  const academyName = ctx?.academy?.name || '말문클릭 한국어학원';
  const director = ctx?.academy?.director_name || '원장';
  const student = ctx?.student || {};
  const name = student.name || '학생';
  const att = ctx?.attendance || {};
  const pending = ctx?.pending || [];
  const growth = ctx?.growth || {};

  if (id === 'attendance') {
    const rateText = att.rate == null ? '아직 기록이 없습니다' : `${att.rate}%`;
    const detail = att.total
      ? `(출석 ${att.present}회 · 지각 ${att.late}회 · 결석 ${att.absent}회)`
      : '';
    return {
      title: `${name} · 출석 안내`,
      ko: `안녕하세요, ${academyName} ${director}입니다 😊\n${name} 학생의 최근 출석률은 ${rateText}입니다. ${detail}\n결석한 수업은 보강으로 채워 드릴 수 있어요. 가능한 요일과 시간을 알려 주시면 바로 잡아 드리겠습니다.\n감사합니다.`,
      en: `Hello, this is ${academyName}.\n${name}'s recent attendance rate is ${att.rate == null ? 'not recorded yet' : `${att.rate}%`}. ${detail}\nIf a class was missed, we can arrange a make-up lesson — just let us know which day and time works.\nThank you.`,
    };
  }

  if (id === 'homework') {
    const list = pending.slice(0, 3);
    const lines = list.length
      ? list.map((h, i) => `${i + 1}. ${h.title}${h.due_date ? ` (${h.due_date} ${daysLeftLabel(h.due_date)})` : ''}`).join('\n')
      : '이번 숙제는 모두 완료했어요. 👏';
    const links = list
      .filter((h) => h.link)
      .map((h) => `${h.title}: ${SITE.replace(/\/$/, '')}${h.link.startsWith('#') ? h.link : `#${h.link}`}`)
      .join('\n');
    return {
      title: `${name} · 숙제 안내`,
      ko: `안녕하세요, ${academyName}입니다 😊\n${name} 학생이 아직 하지 않은 숙제가 ${pending.length}개 있어요.\n\n${lines}${links ? `\n\n▶ 다시 풀기\n${links}` : ''}\n\n짧게 5분이면 끝나요. 오늘 한 번만 풀어 볼 수 있게 도와주세요!`,
      en: `Hello, this is ${academyName}.\n${name} has ${pending.length} homework item(s) still to finish.\n\n${list.map((h, i) => `${i + 1}. ${h.title}${h.due_date ? ` (due ${h.due_date})` : ''}`).join('\n') || 'All homework is complete. 👏'}${links ? `\n\n▶ Play again\n${links}` : ''}\n\nIt only takes about 5 minutes. Thank you for your help!`,
    };
  }

  if (id === 'growth') {
    const deltaText = growth.delta > 0 ? `+${growth.delta}점` : `${growth.delta ?? 0}점`;
    return {
      title: `${name} · 학습 성장 안내`,
      ko: `안녕하세요, ${academyName}입니다 😊\n${name} 학생이 최근 ${growth.weeks || 8}주 동안 평균 점수가 ${deltaText} 올랐어요!\n(첫 주 ${growth.first ?? '-'}점 → 이번 주 ${growth.last ?? '-'}점)\n\n게임으로 단어·문장을 반복해서 익힌 덕분입니다. 집에서도 짧게 한 번씩만 풀어 볼 수 있게 해 주세요. 칭찬 많이 해 주세요! 👏`,
      en: `Hello, this is ${academyName}.\n${name} improved by ${deltaText} over the last ${growth.weeks || 8} weeks!\n(first week ${growth.first ?? '-'} → this week ${growth.last ?? '-'})\n\nPractising with the Korean games made the difference. A short practice at home would help a lot. Please give them a big compliment! 👏`,
    };
  }

  // consult
  return {
    title: `${name} · 상담 요청`,
    ko: `안녕하세요, ${academyName} ${director}입니다.\n${name} 학생의 학습 상황을 함께 이야기하고 싶어 연락드렸습니다.\n\n· 최근 출석률 ${att.rate == null ? '-' : `${att.rate}%`}\n· 남은 숙제 ${pending.length}개\n· 이번 주 평균 점수 ${growth.last ?? '-'}점\n\n이번 주 중 편하신 시간에 10분 정도 통화하거나 학원에서 뵐 수 있을까요? 가능한 시간을 알려 주시면 맞춰 가겠습니다.\n감사합니다.`,
    en: `Hello, this is ${director} from ${academyName}.\nI would like to talk with you about ${name}'s learning.\n\n· Attendance ${att.rate == null ? '-' : `${att.rate}%`}\n· Homework remaining: ${pending.length}\n· This week's average score: ${growth.last ?? '-'}\n\nCould we have a short 10-minute call or meeting this week? Please let me know what time works for you.\nThank you.`,
  };
}

/** 숙제 행을 문구용으로 요약(링크 포함) */
export function summarizeHomework(homework) {
  return {
    title: homework.title,
    due_date: homework.due_date,
    link: homeworkLink({ kind: 'game', game_code: homework.game_code, difficulty: homework.difficulty }),
  };
}

/** 클립보드 복사 — 실패하면 예전 방식(textarea)으로 시도 */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    /* 아래 fallback */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}
