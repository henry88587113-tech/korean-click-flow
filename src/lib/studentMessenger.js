/**
 * 📨 말문클릭 학생 전달함 — 선생님 ↔ 학생 양방향 자동 번역 메신저의 순수 로직(₩0).
 *
 *   · 자연어 지시 파싱(대상·모드·기한·고정·본문) — "초급반한테 내일까지 숙제 내라고 전해줘"
 *   · 학생 명부(roster) 만들기 — 2027 모집 신청서 · user_profiles · classroom_progress 병합
 *   · 학생별 학습 리포트(실제 DB 기록만 — 없는 항목은 지어내지 않는다)
 *   · 무료 번역 — younggo-voice-api /api/tutor (tier:'free', outputMode:'raw') + 템플릿 오프라인 폴백
 *   · [카톡·왓츠앱 복사] 문구 만들기
 *
 * 이 파일은 Firebase 를 import 하지 않는다(단위 테스트용 순수 모듈).
 * Firestore 읽기/쓰기는 studentMessengerService.js 가 맡는다.
 */
import { GAME_CATALOG } from '@/lib/gameCatalog';
import { computeKoenTrend } from '@/lib/koenSpeak';
import { TEMPLATE_TRANSLATIONS } from '@/lib/messengerTemplateTranslations';

/* ───────────────────────────── 언어 ───────────────────────────── */

/** 학생 메시지 번역 대상 언어(앱 공용 10개 언어 + 중국어 간체). */
export const MESSENGER_LANGUAGES = [
  { code: 'ko', label: '한국어', englishName: 'Korean', locale: 'ko-KR' },
  { code: 'en', label: 'English', englishName: 'English', locale: 'en-US' },
  { code: 'vi', label: 'Tiếng Việt', englishName: 'Vietnamese', locale: 'vi-VN' },
  { code: 'id', label: 'Bahasa Indonesia', englishName: 'Indonesian', locale: 'id-ID' },
  { code: 'hi', label: 'हिन्दी', englishName: 'Hindi', locale: 'hi-IN' },
  { code: 'my', label: 'မြန်မာ', englishName: 'Burmese', locale: 'my-MM' },
  { code: 'ja', label: '日本語', englishName: 'Japanese', locale: 'ja-JP' },
  { code: 'zh', label: '中文(简体)', englishName: 'Chinese (Simplified)', locale: 'zh-CN' },
  { code: 'es', label: 'Español', englishName: 'Spanish', locale: 'es-ES' },
  { code: 'th', label: 'ไทย', englishName: 'Thai', locale: 'th-TH' },
  { code: 'ar', label: 'العربية', englishName: 'Arabic', locale: 'ar-SA' },
];

export const PROMPT_LANG_NAMES = {
  ko: 'Korean',
  en: 'English',
  vi: 'Vietnamese',
  id: 'Indonesian',
  hi: 'Hindi',
  my: 'Burmese',
  ja: 'Japanese',
  zh: 'Simplified Chinese',
  es: 'Spanish',
  th: 'Thai',
  ar: 'Arabic',
};

const LANG_ALIASES = {
  ko: 'ko', kr: 'ko', 'ko-kr': 'ko', korean: 'ko', 한국어: 'ko',
  en: 'en', 'en-us': 'en', 'en-gb': 'en', english: 'en', 영어: 'en',
  vi: 'vi', 'vi-vn': 'vi', vietnamese: 'vi', 'tiếng việt': 'vi',
  id: 'id', 'id-id': 'id', indonesian: 'id', 'bahasa indonesia': 'id', indonesia: 'id',
  hi: 'hi', 'hi-in': 'hi', hindi: 'hi', हिन्दी: 'hi',
  my: 'my', 'my-mm': 'my', burmese: 'my', myanmar: 'my', မြန်မာ: 'my',
  ja: 'ja', 'ja-jp': 'ja', japanese: 'ja', 日本語: 'ja',
  zh: 'zh', 'zh-cn': 'zh', 'zh-hans': 'zh', 'zh-tw': 'zh', chinese: 'zh', '중국어': 'zh',
  es: 'es', 'es-es': 'es', spanish: 'es', español: 'es',
  th: 'th', 'th-th': 'th', thai: 'th', ไทย: 'th',
  ar: 'ar', 'ar-sa': 'ar', arabic: 'ar', العربية: 'ar',
};

/** 'en-US' · 'English' · '' 등 어떤 표기도 메신저 언어 코드로 정규화(모르면 ''). */
export function normalizeLangCode(code) {
  const key = String(code || '').trim().toLowerCase();
  if (!key) return '';
  if (LANG_ALIASES[key]) return LANG_ALIASES[key];
  const head = key.split(/[-_]/)[0];
  return LANG_ALIASES[head] || '';
}

const COUNTRY_LANG = {
  NG: 'en', GH: 'en', UG: 'en', KE: 'en', ZA: 'en', US: 'en', GB: 'en', AU: 'en', CA: 'en', PH: 'en',
  IN: 'hi', ID: 'id', MM: 'my', VN: 'vi', TH: 'th', JP: 'ja', CN: 'zh', TW: 'zh',
  ES: 'es', MX: 'es', CO: 'es', AR: 'es', PE: 'es', CL: 'es',
  SA: 'ar', AE: 'ar', EG: 'ar', MA: 'ar', JO: 'ar', KR: 'ko',
};

const COUNTRY_NAME_LANG = {
  나이지리아: 'en', nigeria: 'en', 가나: 'en', ghana: 'en', 우간다: 'en', uganda: 'en', 케냐: 'en', kenya: 'en',
  인도: 'hi', india: 'hi', 인도네시아: 'id', indonesia: 'id', 미얀마: 'my', myanmar: 'my',
  베트남: 'vi', vietnam: 'vi', 태국: 'th', thailand: 'th', 일본: 'ja', japan: 'ja', 중국: 'zh', china: 'zh',
  스페인: 'es', spain: 'es', 사우디아라비아: 'ar', saudi: 'ar',
};

/**
 * 학생의 번역 언어 결정 — ① 모집 신청서에 고른 언어 ② 프로필 native_language ③ 국적(국가 코드/이름)
 * ④ ui_language ⑤ 기본 English. (한국어ui_language 는 앱 화면 언어일 뿐이라 마지막에 본다)
 */
export function resolveStudentLang({ language, native_language, country_code, country, ui_language } = {}) {
  const fromApp = normalizeLangCode(language);
  if (fromApp) return fromApp;
  const native = normalizeLangCode(native_language);
  if (native) return native;
  const cc = String(country_code || '').trim().toUpperCase();
  if (cc && COUNTRY_LANG[cc]) return COUNTRY_LANG[cc];
  const cname = String(country || '').trim().toLowerCase();
  if (cname && COUNTRY_NAME_LANG[cname]) return COUNTRY_NAME_LANG[cname];
  const ui = normalizeLangCode(ui_language);
  if (ui && ui !== 'ko') return ui;
  return 'en';
}

export function langLabel(code) {
  const hit = MESSENGER_LANGUAGES.find((l) => l.code === normalizeLangCode(code));
  return hit ? `${hit.label} (${hit.englishName})` : 'English';
}

export function speechLocaleForLang(code) {
  const hit = MESSENGER_LANGUAGES.find((l) => l.code === normalizeLangCode(code));
  return hit ? hit.locale : 'en-US';
}

/* ───────────────────────────── 반(교실) ───────────────────────────── */

export const CLASS_KO = {
  beginner: '초급반',
  intermediate: '중급반',
  advanced: '고급반',
};

export const CLASS_ORDER = ['beginner', 'intermediate', 'advanced'];

export function classLabel(classId) {
  return CLASS_KO[classId] || '미배정';
}

/** 모집 신청서의 희망 수준(korean_level) → 반(반 배정이 없을 때만 참고). */
export function koreanLevelToClass(level) {
  const v = String(level || '').trim().toLowerCase();
  if (!v) return '';
  if (['first', 'greeting', 'sentences', 'beginner', 'basic'].includes(v)) return 'beginner';
  if (['intermediate', 'conversation', 'middle'].includes(v)) return 'intermediate';
  if (['advanced', 'high'].includes(v)) return 'advanced';
  return '';
}

/* ───────────────────────────── 날짜(KST) ───────────────────────────── */

function kstDateParts(ms) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay() };
}

export function todayKst(now = Date.now()) {
  const { y, m, d } = kstDateParts(now);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDaysYmd(ymd, delta) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  const t = Date.UTC(y, (m || 1) - 1, (d || 1) + delta, 12);
  const dt = new Date(t);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function weekdayOfYmd(ymd) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12)).getUTCDay();
}

/** ISO·ms·문자열 → KST 'YYYY-MM-DD' (실패 시 ''). */
export function toKstYmd(value) {
  if (value == null || value === '') return '';
  let ms = NaN;
  if (typeof value === 'number') ms = value;
  else if (typeof value === 'string' && /^\d+$/.test(value)) ms = Number(value);
  else ms = Date.parse(String(value));
  if (!Number.isFinite(ms) || ms <= 0) return '';
  return todayKst(ms);
}

export function formatKstDateTime(value) {
  let ms = typeof value === 'number' ? value : Date.parse(String(value || ''));
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const p = kstDateParts(ms);
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' → '12/28 (월)' 표시용 */
export function formatDueLabel(dateYmd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateYmd || ''))) return '';
  const [y, m, d] = dateYmd.split('-').map(Number);
  const wd = ['일', '월', '화', '수', '목', '금', '토'][weekdayOfYmd(dateYmd)];
  return `${m}/${d} (${wd})`;
}

/* ───────────────────────────── 기한 · 고정 감지 ───────────────────────────── */

const WEEKDAY_IDX = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };

/** 자연어에서 마감/기한을 찾아 { date:'YYYY-MM-DD', label:'내일까지' } 로 돌려준다. */
export function detectDue(text, today = todayKst()) {
  const s = String(text || '');
  const none = { date: '', label: '' };
  if (!s.trim()) return none;
  let m;
  if ((m = /(\d{4})-(\d{2})-(\d{2})/.exec(s))) {
    const d = `${m[1]}-${m[2]}-${m[3]}`;
    return { date: d, label: `${Number(m[2])}월 ${Number(m[3])}일까지` };
  }
  if ((m = /(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(까지)?/.exec(s))) {
    const [y] = today.split('-').map(Number);
    let d = `${y}-${String(Number(m[1])).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
    if (d < today) d = `${y + 1}-${String(Number(m[1])).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
    return { date: d, label: `${Number(m[1])}월 ${Number(m[2])}일까지` };
  }
  if ((m = /모레\s*(까지)?/.exec(s))) return { date: addDaysYmd(today, 2), label: m[1] ? '모레까지' : '모레' };
  if ((m = /내일\s*(까지)?/.exec(s))) return { date: addDaysYmd(today, 1), label: m[1] ? '내일까지' : '내일' };
  if ((m = /오늘\s*까지/.exec(s))) return { date: today, label: '오늘까지' };
  if ((m = /이번\s*주\s*말\s*(까지)?/.exec(s)) || (m = /주말\s*(까지)?/.exec(s))) {
    const wd = weekdayOfYmd(today);
    const diff = (7 - wd) % 7 || 7;
    return { date: addDaysYmd(today, diff), label: m[1] ? '이번 주말까지' : '이번 주말' };
  }
  if ((m = /([월화수목금토일])요일\s*(까지)?/.exec(s))) {
    const target = WEEKDAY_IDX[m[1]];
    const wd = weekdayOfYmd(today);
    const diff = (target - wd + 7) % 7;
    return { date: addDaysYmd(today, diff), label: m[2] ? `${m[1]}요일까지` : `${m[1]}요일` };
  }
  if ((m = /(\d{1,2})\s*일\s*까지/.exec(s))) {
    const day = Number(m[1]);
    if (day >= 1 && day <= 31) {
      const [y, mo] = today.split('-').map(Number);
      let d = `${y}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (d < today) {
        const ny = mo === 12 ? y + 1 : y;
        const nm = mo === 12 ? 1 : mo + 1;
        d = `${ny}-${String(nm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
      return { date: d, label: `${day}일까지` };
    }
  }
  return none;
}

/* ───────────────────────────── 템플릿 7종 ───────────────────────────── */

export const DEFAULT_REPORT_COMMENT = TEMPLATE_TRANSLATIONS.reportComment.ko;

export const TEMPLATES = [
  { id: 'homework', emoji: '📝', label: '숙제 알림', kind: 'text', pinned: false, dueDays: 1, body: TEMPLATE_TRANSLATIONS.homework.ko },
  { id: 'timeChange', emoji: '⏰', label: '수업 시간 변경', kind: 'text', pinned: true, dueDays: 0, body: TEMPLATE_TRANSLATIONS.timeChange.ko },
  { id: 'attendance', emoji: '🙋', label: '출석 체크', kind: 'text', pinned: false, dueDays: 0, body: TEMPLATE_TRANSLATIONS.attendance.ko },
  { id: 'praise', emoji: '👏', label: '칭찬·격려', kind: 'text', pinned: false, dueDays: 0, body: TEMPLATE_TRANSLATIONS.praise.ko },
  { id: 'certificate', emoji: '🎓', label: '수료증·2027 안내', kind: 'text', pinned: true, dueDays: 0, body: TEMPLATE_TRANSLATIONS.certificate.ko },
  { id: 'speaking', emoji: '🎙️', label: '입트임 연습 독려', kind: 'text', pinned: false, dueDays: 0, body: TEMPLATE_TRANSLATIONS.speaking.ko },
  { id: 'report', emoji: '📊', label: '학습이력 보내기', kind: 'report', pinned: false, dueDays: 0, body: DEFAULT_REPORT_COMMENT },
];

/** 템플릿 본문과 똑같은 한국어 문장이면 미리 만들어 둔 오프라인 번역을 돌려준다(없으면 ''). */
export function lookupTemplateTranslation(textKo, langs) {
  const text = String(textKo || '').trim();
  if (!text) return '';
  for (const id of Object.keys(TEMPLATE_TRANSLATIONS)) {
    if (TEMPLATE_TRANSLATIONS[id].ko === text) {
      for (const code of Array.isArray(langs) ? langs : [langs]) {
        const c = normalizeLangCode(code);
        if (c && TEMPLATE_TRANSLATIONS[id][c]) return TEMPLATE_TRANSLATIONS[id][c];
      }
      return '';
    }
  }
  return '';
}

/* ───────────────────────────── 학생 명부(roster) ───────────────────────────── */

function str(v) {
  return typeof v === 'string' ? v.trim() : (v == null ? '' : String(v));
}

function tsOf(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Date.parse(String(v));
  return Number.isFinite(n) ? n : 0;
}

/** "Joseph Favour Edidiong(에디)" → ['Joseph Favour Edidiong', '에디', 'Joseph', 'Favour', 'Edidiong'] */
export function studentAliases(name) {
  const full = str(name);
  if (!full) return [];
  const out = new Set();
  const add = (s) => {
    const t = str(s);
    if (!t) return;
    const ascii = /^[A-Za-z0-9 ._'-]+$/.test(t);
    if (ascii ? t.length >= 3 : t.length >= 2) out.add(t);
  };
  add(full);
  const paren = full.match(/\(([^)]+)\)/g) || [];
  paren.forEach((p) => add(p.replace(/[()]/g, '')));
  const noParen = full.replace(/\([^)]*\)/g, ' ').trim();
  add(noParen);
  noParen.split(/[\s_]+/).forEach((part) => {
    if (/^[가-힣]{2,}$/.test(part)) add(part);
    else if (/^[A-Za-z][A-Za-z'-]{2,}$/.test(part)) add(part);
  });
  full.split(/[\s_]+/).forEach((part) => {
    if (/^[가-힣]{2,}$/.test(part)) add(part);
  });
  return [...out];
}

/**
 * 모집 신청서(recruit_applications_2027) · user_profiles · classroom_progress 병합 → 학생 명부.
 * uid(Firebase Auth uid) 기준 한 명당 1개. 관리자 uid 는 제외.
 */
export function buildRoster({
  applications = [],
  profiles = [],
  classroom = [],
  learningSessions = [],
  adminUids = [],
  activeUids = [],
} = {}) {
  const adminSet = new Set((adminUids || []).map((u) => str(u)).filter(Boolean));
  const activeSet = new Set((activeUids || []).map((u) => str(u)).filter(Boolean));
  const map = new Map();
  const get = (uid) => {
    if (!uid || adminSet.has(uid)) return null;
    if (!map.has(uid)) map.set(uid, { uid, sources: [] });
    return map.get(uid);
  };

  // ① 2027 모집 신청서 — 같은 uid 에 여러 건이면 '받음' 우선 · 최신 우선
  const bestApp = new Map();
  for (const raw of Array.isArray(applications) ? applications : []) {
    const a = raw || {};
    const uid = str(a.owner_user_id || a.user_id);
    if (!uid || adminSet.has(uid)) continue;
    const status = str(a.status || 'received') || 'received';
    const stamp = tsOf(a.updated_at || a.created_date);
    const rejected = status === 'rejected';
    const prev = bestApp.get(uid);
    if (!prev) { bestApp.set(uid, { a, rejected, stamp }); continue; }
    if (prev.rejected && !rejected) { bestApp.set(uid, { a, rejected, stamp }); continue; }
    if (prev.rejected === rejected && stamp >= prev.stamp) bestApp.set(uid, { a, rejected, stamp });
  }
  for (const [uid, { a, rejected }] of bestApp.entries()) {
    const s = get(uid);
    if (!s) continue;
    s.app = a;
    s.sources.push('2027');
    s.appCode = str(a.app_code);
    s.name = str(a.name);
    s.email = str(a.email || a.owner_email || a.contact);
    s.country = str(a.country);
    s.appLanguage = str(a.language);
    s.koreanLevel = str(a.korean_level);
    s.appClass = CLASS_KO[str(a.class_id)] ? str(a.class_id) : koreanLevelToClass(a.korean_level);
    s.levelTestScore = typeof a.level_test_score === 'number' ? a.level_test_score : null;
    s.appStatus = rejected ? 'rejected' : 'received';
    s.appliedAt = str(a.created_date || a.updated_at);
  }

  // ② user_profiles — 닉네임·모국어·국가
  for (const raw of Array.isArray(profiles) ? profiles : []) {
    const p = raw || {};
    const uid = str(p.user_id || p.owner_user_id || p._id);
    if (!uid || adminSet.has(uid)) continue;
    const hasInfo = str(p.nickname) || str(p.country_code) || str(p.native_language);
    if (!hasInfo && !map.has(uid)) continue;
    const s = get(uid);
    if (!s) continue;
    s.profileName = str(p.nickname);
    s.nativeLanguage = str(p.native_language);
    s.countryCode = str(p.country_code).toUpperCase();
    s.uiLanguage = str(p.ui_language);
    s.profileUpdatedAt = str(p.updated_date);
    s.sources.push('profile');
  }

  // ③ classroom_progress — 반 배정 · 최근 활동
  for (const raw of Array.isArray(classroom) ? classroom : []) {
    const c = raw || {};
    const uid = str(c.owner_user_id);
    if (!uid || adminSet.has(uid)) continue;
    const s = get(uid);
    if (!s) continue;
    const cid = str(c.class_id);
    if (CLASS_KO[cid]) s.classId = cid;
    s.lastActiveAt = str(c.last_active_at || c.updated_at);
    s.sources.push('classroom');
  }

  const sessionUids = new Set((Array.isArray(learningSessions) ? learningSessions : []).map((x) => str(x && x.owner_user_id)).filter(Boolean));

  const out = [];
  for (const s of map.values()) {
    if (s.sources.length === 0 && !sessionUids.has(s.uid)) continue;
    const name = s.name || s.profileName || (s.email ? s.email.split('@')[0] : '') || `학생 ${s.uid.slice(0, 4)}`;
    const classId = s.classId || s.appClass || '';
    const lang = resolveStudentLang({
      language: s.appLanguage,
      native_language: s.nativeLanguage,
      country_code: s.countryCode,
      country: s.country,
      ui_language: s.uiLanguage,
    });
    out.push({
      uid: s.uid,
      name,
      email: s.email || '',
      appCode: s.appCode || '',
      country: s.country || s.countryCode || '',
      classId,
      classLabel: classLabel(classId),
      language: lang,
      appLanguage: s.appLanguage || '',
      koreanLevel: s.koreanLevel || '',
      levelTestScore: s.levelTestScore ?? null,
      appStatus: s.appStatus || (activeSet.has(s.uid) ? 'received' : ''),
      active: s.appStatus !== 'rejected',
      appliedAt: s.appliedAt || '',
      lastActiveAt: s.lastActiveAt || '',
      sources: s.sources,
      hasSessions: sessionUids.has(s.uid),
    });
  }
  out.sort((a, b) => {
    const ai = CLASS_ORDER.indexOf(a.classId);
    const bi = CLASS_ORDER.indexOf(b.classId);
    const av = ai < 0 ? 99 : ai;
    const bv = bi < 0 ? 99 : bi;
    if (av !== bv) return av - bv;
    return String(a.name).localeCompare(String(b.name), 'ko');
  });
  return out;
}

/* ───────────────────────────── 자연어 지시 파싱 ───────────────────────────── */

const REPORT_RE = /(학습\s*이력|학습\s*기록|공부\s*기록|학습\s*리포트|학습\s*현황|공부\s*현황|진도|리포트|report|learning\s*history|progress)/i;
const REPORT_WORD_RE = /(학습\s*이력|학습\s*기록|공부\s*기록|학습\s*리포트|학습\s*현황|공부\s*현황|진도|리포트|report|learning\s*history|progress)/gi;
const PIN_RE = /(긴급|중요|필독|꼭\s*확인|공지|고정|상단|pin|important|urgent)/i;

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const LEAD_TARGET_RE = /^(?:(?:전체|모두|모든|전원|다들|안\s*읽은|미확인|아직\s*안\s*본|(?:초급|중급|고급)\s*반?|beginner(?:\s*class)?|intermediate(?:\s*class)?|advanced(?:\s*class)?|all|everyone|everybody|unread)(?:\s*학생들?|\s*students?)?|학생들?\s*(?:전체|모두))\s*(?:들)?\s*(?:한테|에게|께|한테는|에게는|로|에|는|은|도)?\s*[,:]?\s*/i;

const TRAIL_CMD_RE = /\s*(?:전해\s*(?:줘|주세요|줘요|드려|드려요)|보내\s*(?:줘|주세요|줘요|드려|드려요)|알려\s*(?:줘|주세요|줘요|드려|드려요)|공지해\s*(?:줘|주세요|줘요)?|해\s*(?:줘|주세요|줘요)|부탁해\s*(?:요)?|tell\s+(?:them|him|her|everyone|all)|send\s+(?:it|them|a\s+message)?(?:\s+to\s+[A-Za-z0-9 ]+)?|remind\s+(?:them|everyone|all))\s*[.!~。！]*$/i;

function hasBatchim(ch) {
  const c = String(ch || '').charCodeAt(0);
  if (c < 0xac00 || c > 0xd7a3) return false;
  return (c - 0xac00) % 28 !== 0;
}

/**
 * 전달체 문장을 학생에게 보낼 공손한 문장으로 다듬는다.
 *   "숙제 내라고" → "숙제 내세요" · "10분 늦게 시작한다고" → "10분 늦게 시작합니다" · "오늘 잘했다고" → "오늘 잘했습니다"
 */
export function normalizeMessageBody(text) {
  const s = String(text || '').trim();
  if (!s) return s;
  if (/(?:으)?라고(?:요)?$/.test(s)) {
    const m = /^(.*?)(으)?라고(?:요)?$/.exec(s);
    const stem = m[1];
    if (!stem) return s;
    const last = stem.slice(-1);
    if (last === '하') return `${stem}세요`;
    if (m[2]) return `${stem}으세요`;
    if (/[가-힣]/.test(last)) {
      const code = last.charCodeAt(0) - 0xac00;
      if (code % 28 === 0) return `${stem}세요`;
      if (code % 28 === 8) return `${stem.slice(0, -1)}세요`;
      return `${stem}으세요`;
    }
    return s;
  }
  if (/한다고$/.test(s)) return s.replace(/한다고$/, '합니다');
  if (/있다고$/.test(s)) return s.replace(/있다고$/, '있습니다');
  if (/없다고$/.test(s)) return s.replace(/없다고$/, '없습니다');
  if (/는다고$/.test(s)) return s.replace(/는다고$/, '습니다');
  if (/했다고$/.test(s)) return s.replace(/했다고$/, '했습니다');
  if (/았다고$/.test(s)) return s.replace(/았다고$/, '았습니다');
  if (/었다고$/.test(s)) return s.replace(/었다고$/, '었습니다');
  if (/(?:이다고|이라고)$/.test(s)) return s.replace(/(?:이다고|이라고)$/, '이에요');
  return s;
}

function matchStudentsInText(text, roster) {
  const hay = String(text || '').toLowerCase();
  const candidates = [];
  for (const st of roster || []) {
    for (const alias of studentAliases(st.name)) {
      const al = alias.toLowerCase();
      if (al.length < 2) continue;
      const ascii = /^[a-z0-9 ._'-]+$/.test(al);
      let idx = hay.indexOf(al);
      while (idx >= 0) {
        if (ascii) {
          const before = idx === 0 ? '' : hay[idx - 1];
          const after = idx + al.length >= hay.length ? '' : hay[idx + al.length];
          if (/[a-z0-9]/.test(before) || /[a-z0-9]/.test(after)) {
            idx = hay.indexOf(al, idx + 1);
            continue;
          }
        }
        candidates.push({ uid: st.uid, alias, idx, len: al.length });
        break;
      }
    }
    const email = str(st.email).toLowerCase();
    if (email && email.length >= 5 && hay.includes(email)) {
      candidates.push({ uid: st.uid, alias: email, idx: hay.indexOf(email), len: email.length });
    }
  }
  // 긴 별칭(=더 구체적) 우선, 겹치는 위치는 한 번만
  candidates.sort((a, b) => b.len - a.len);
  const usedRanges = [];
  const uids = [];
  for (const c of candidates) {
    const s = c.idx;
    const e = c.idx + c.len;
    if (usedRanges.some(([us, ue]) => s < ue && e > us)) continue;
    usedRanges.push([s, e]);
    if (!uids.includes(c.uid)) uids.push(c.uid);
  }
  // 화면 순서(명부 순)로
  return (roster || []).filter((st) => uids.includes(st.uid));
}

function cleanBody(text, roster, mode) {
  let body = String(text || '').trim();
  // 꼬리 명령어 제거("전해줘", "보내줘" …)
  for (let i = 0; i < 3; i += 1) {
    const next = body.replace(TRAIL_CMD_RE, '').trim();
    if (next === body) break;
    body = next;
  }
  // 앞머리 대상 표현 제거
  for (let i = 0; i < 3; i += 1) {
    const next = body.replace(LEAD_TARGET_RE, '').trim();
    if (next === body) break;
    body = next;
  }
  // 앞머리 학생 이름( + 한테/에게 …) 제거
  const aliases = [];
  for (const st of roster || []) for (const a of studentAliases(st.name)) aliases.push(a);
  aliases.sort((a, b) => b.length - a.length);
  for (let i = 0; i < 2; i += 1) {
    let stripped = false;
    const lower = body.toLowerCase();
    for (const a of aliases) {
      const al = a.toLowerCase();
      if (!lower.startsWith(al)) continue;
      const rest = body.slice(a.length);
      const m = /^\s*(?:들)?\s*(?:한테|에게|께|한테는|에게는|로|에|는|은|도)?\s*[,:]?\s*/.exec(rest);
      if (!m || m[0].length === 0) continue;
      body = rest.slice(m[0].length).trim();
      stripped = true;
      break;
    }
    if (!stripped) break;
  }
  body = body.replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, '').trim();
  if (mode === 'report') {
    const withoutKeyword = body.replace(REPORT_WORD_RE, '').replace(/^[\s,.:~-]+|[\s,.:~-]+$/g, '').trim();
    if (!withoutKeyword || /^(보내|전해|줘|주세요|좀|다|다시|한번|한\s*번|요|please|send|again)+$/i.test(withoutKeyword)) {
      return DEFAULT_REPORT_COMMENT;
    }
    return body;
  }
  return normalizeMessageBody(body);
}

/**
 * 선생님 한 줄 지시 파싱.
 * @returns {{
 *   ok:boolean, mode:'text'|'report', targetType:'all'|'class'|'students'|'unread'|'none',
 *   classId:string, studentUids:string[], matchedStudents:object[],
 *   message:string, dueDate:string, dueLabel:string, pinned:boolean, raw:string
 * }}
 */
export function parseTeacherInstruction(rawText, roster = [], opts = {}) {
  const raw = String(rawText || '').trim();
  const today = opts.today || todayKst();
  if (!raw) {
    return { ok: false, mode: 'text', targetType: 'none', classId: '', studentUids: [], matchedStudents: [], message: '', dueDate: '', dueLabel: '', pinned: false, raw: '' };
  }
  const mode = REPORT_RE.test(raw) ? 'report' : 'text';

  let targetType = 'none';
  let classId = '';
  let matchedStudents = [];
  let studentUids = [];

  if (/(안\s*읽은|미확인|아직\s*안\s*(?:본|읽)|unread)/i.test(raw)) {
    targetType = 'unread';
  } else if (/(전체|모두|모든\s*학생|전원|다들|all\s*students|everyone|everybody|\ball\b)/i.test(raw)) {
    targetType = 'all';
  } else {
    const cm = /(초급|중급|고급)\s*반?/.exec(raw) || /\b(beginner|intermediate|advanced)\b/i.exec(raw);
    if (cm) {
      const token = cm[1].toLowerCase();
      classId = { 초급: 'beginner', 중급: 'intermediate', 고급: 'advanced', beginner: 'beginner', intermediate: 'intermediate', advanced: 'advanced' }[token] || '';
      if (classId) targetType = 'class';
    }
  }
  if (targetType === 'none') {
    matchedStudents = matchStudentsInText(raw, roster);
    if (matchedStudents.length) {
      targetType = 'students';
      studentUids = matchedStudents.map((s) => s.uid);
    }
  }

  const due = detectDue(raw, today);
  const pinned = PIN_RE.test(raw);
  const message = cleanBody(raw, roster, mode);

  return {
    ok: Boolean(message),
    mode,
    targetType,
    classId,
    studentUids,
    matchedStudents,
    message,
    dueDate: due.date,
    dueLabel: due.label,
    pinned,
    raw,
  };
}

/* ───────────────────────────── 학습 리포트 ───────────────────────────── */

const GAME_NAME_KO = (() => {
  const m = {};
  for (const g of GAME_CATALOG || []) if (g && g.code) m[g.code] = g.name || g.code;
  return m;
})();

export function gameNameKo(code) {
  const c = String(code || '');
  return GAME_NAME_KO[c] || c || '';
}

/** 리포트 수치 행 순서 — 화면 라벨은 i18n `p21.msg.m.<key>` */
export const REPORT_METRIC_KEYS = [
  'sessions', 'questions', 'accuracy', 'recent7', 'studyDays', 'streak',
  'stamps', 'speaking', 'speakingTrend', 'listenRepeat', 'topGame', 'lastActive',
];

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * 학생 1명의 실제 학습 기록만 집계한다(없는 항목은 null — 지어내지 않음).
 * sources 의 배열들은 이미 bounded 로 읽어 온 Firestore 문서 배열.
 */
export function buildLearningReport(uid, sources = {}, opts = {}) {
  const id = str(uid);
  const now = opts.now || Date.now();
  const today = todayKst(now);
  const recentStart = addDaysYmd(today, -6);
  const prevStart = addDaysYmd(today, -13);
  const prevEnd = addDaysYmd(today, -7);

  const rawSessions = (sources.learningSessions || []).filter((s) => s && str(s.owner_user_id) === id
    && (!s.completion_status || s.completion_status === 'completed'));
  const seen = new Set();
  const sessions = [];
  for (const s of rawSessions) {
    const key = str(s.session_id || s._id || s.client_learning_session_id);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    sessions.push(s);
  }

  const dayOf = (s) => toKstYmd(s.ended_at || s.played_at || s.started_at || s.created_date);

  // 단어 매칭(word_match)처럼 answered_count/correct_count 가 total_questions 보다 큰 게임이 있다
  // (1세션에서 50쌍을 맞혀도 total_questions=10) → 문항 수는 셋 중 최댓값으로 잡아 정답률이 100% 를 넘지 않게 한다.
  const qOf = (s) => Math.max(num(s.total_questions), num(s.answered_count), num(s.correct_count));
  const questions = sessions.reduce((a, s) => a + qOf(s), 0);
  const correct = sessions.reduce((a, s) => a + Math.min(num(s.correct_count), qOf(s)), 0);
  const accuracy = questions > 0 ? Math.round((correct / questions) * 100) : null;

  const days = new Set();
  let recent7 = 0;
  let rQ = 0, rC = 0, pQ = 0, pC = 0;
  for (const s of sessions) {
    const d = dayOf(s);
    if (!d) continue;
    days.add(d);
    if (d >= recentStart) {
      recent7 += 1;
      rQ += qOf(s);
      rC += Math.min(num(s.correct_count), qOf(s));
    } else if (d >= prevStart && d <= prevEnd) {
      pQ += qOf(s);
      pC += Math.min(num(s.correct_count), qOf(s));
    }
  }
  const recentAccuracy = rQ > 0 ? Math.round((rC / rQ) * 100) : null;
  const prev7Accuracy = pQ > 0 ? Math.round((pC / pQ) * 100) : null;
  const accuracyDelta = (recentAccuracy != null && prev7Accuracy != null) ? recentAccuracy - prev7Accuracy : null;

  // 연속 학습일 — 오늘 또는 어제까지 이어진 날 수
  let streak = 0;
  {
    let cursor = days.has(today) ? today : (days.has(addDaysYmd(today, -1)) ? addDaysYmd(today, -1) : '');
    while (cursor && days.has(cursor)) {
      streak += 1;
      cursor = addDaysYmd(cursor, -1);
    }
  }

  // 말문 월드 스탬프
  const stamps = (sources.studyStamps || []).filter((s) => s && str(s.owner_user_id) === id);
  const stampAccList = stamps.map((s) => (num(s.total) > 0 ? Math.round((num(s.correct) / num(s.total)) * 100) : (s.accuracy != null ? num(s.accuracy) : null))).filter((v) => v != null);
  const stampAccuracy = stampAccList.length ? Math.round(stampAccList.reduce((a, b) => a + b, 0) / stampAccList.length) : null;

  // 한영 입트임 (ko_en_speak_logs)
  const koen = (sources.koenLogs || []).filter((l) => l && str(l.owner_user_id) === id);
  const koenTrend = koen.length ? computeKoenTrend(koen) : null;

  // 듣고 따라 말하기 — 완료한 스텝이 있는 세션만
  const listenSessions = (sources.listenSessions || []).filter((s) => s && str(s.owner_user_id) === id && num(s.completed_steps) > 0);

  // TOPIK 모의고사? (topik_mock_results 없음 — 있는 것만)

  // 가장 많이 한 게임
  const gameCount = new Map();
  for (const s of sessions) {
    const gt = str(s.game_type) || (Array.isArray(s.game_types) && s.game_types.length === 1 ? str(s.game_types[0]) : '');
    if (!gt) continue;
    gameCount.set(gt, (gameCount.get(gt) || 0) + 1);
  }
  let topGame = '';
  let topGameCount = 0;
  for (const [k, v] of gameCount.entries()) {
    if (v > topGameCount) { topGame = k; topGameCount = v; }
  }

  // 마지막 학습/활동
  let lastTs = 0;
  const bump = (v) => {
    const t = typeof v === 'number' ? v : tsOf(v);
    if (t > lastTs) lastTs = t;
  };
  for (const s of sessions) bump(s.ended_at || s.played_at || s.started_at || s.created_date);
  for (const s of stamps) bump(s.completed_at || s.created_date);
  for (const l of koen) bump(l.ts);
  for (const c of (sources.classroom || [])) if (c && str(c.owner_user_id) === id) bump(c.last_active_at || c.updated_at);
  for (const lg of (sources.learningLogs || [])) {
    if (lg && (str(lg.owner_user_id) === id || str(lg._id) === id)) bump(lg.updated_at);
  }
  const lastActive = lastTs ? todayKst(lastTs) : '';

  const logEntries = ((sources.learningLogs || []).find((l) => l && (str(l.owner_user_id) === id || str(l._id) === id))?.entries) || [];

  const report = {
    v: 1,
    generated_at: new Date(now).toISOString(),
    sessions: sessions.length,
    questions,
    correct,
    accuracy,
    recent7,
    recentAccuracy,
    prev7Accuracy,
    accuracyDelta,
    studyDays: days.size,
    streak,
    stamps: stamps.length,
    stampAccuracy,
    speaking: koen.length,
    speakingTrend: koenTrend ? {
      total: koenTrend.total,
      rate: koenTrend.rate,
      dir: koenTrend.dir,
      label: koenTrend.label,
      detail: koenTrend.detail,
      delta: koenTrend.delta,
      prevRate: koenTrend.prevRate,
      recentRate: koenTrend.recentRate,
    } : null,
    listenRepeat: listenSessions.length,
    topGame,
    topGameCount,
    lastActive,
    logEntries: logEntries.length,
  };
  report.hasAny = report.sessions > 0 || report.stamps > 0 || report.speaking > 0 || report.listenRepeat > 0 || report.logEntries > 0;
  return report;
}

/** 향상 배지 — 최근 7일 정확도 변화(있으면) → 없으면 한영 입트임 오답률 변화(내려가면 향상). */
export function reportImprovement(report) {
  const r = report || {};
  if (r.accuracyDelta != null && r.accuracyDelta >= 5) {
    return { dir: 'up', delta: r.accuracyDelta, kind: 'accuracy' };
  }
  if (r.accuracyDelta != null && r.accuracyDelta <= -5) {
    return { dir: 'down', delta: r.accuracyDelta, kind: 'accuracy' };
  }
  if (r.speakingTrend && r.speakingTrend.dir === 'better') return { dir: 'up', delta: r.speakingTrend.delta, kind: 'speaking' };
  if (r.speakingTrend && r.speakingTrend.dir === 'worse') return { dir: 'down', delta: r.speakingTrend.delta, kind: 'speaking' };
  if (r.accuracyDelta != null) return { dir: 'same', delta: r.accuracyDelta, kind: 'accuracy' };
  return { dir: 'none', delta: null, kind: '' };
}

/**
 * 학생 카드에 표로 보여 줄 행 목록. 값이 없는 항목은 아예 넣지 않는다(지어내기 금지).
 * @returns {Array<{key:string, value:string, sub?:string}>}
 */
export function getReportMetrics(report) {
  const r = report || {};
  const rows = [];
  if (num(r.sessions) > 0) {
    rows.push({ key: 'sessions', value: String(num(r.sessions)), sub: r.recent7 > 0 ? `+${r.recent7}` : '' });
    if (num(r.questions) > 0) rows.push({ key: 'questions', value: String(num(r.questions)) });
    if (r.accuracy != null) rows.push({ key: 'accuracy', value: `${r.accuracy}%` });
    if (r.recent7 > 0) rows.push({ key: 'recent7', value: String(r.recent7) });
    if (num(r.studyDays) > 0) rows.push({ key: 'studyDays', value: String(num(r.studyDays)) });
    if (num(r.streak) > 1) rows.push({ key: 'streak', value: String(num(r.streak)) });
    if (r.topGame) rows.push({ key: 'topGame', value: gameNameKo(r.topGame), code: r.topGame });
  }
  if (num(r.stamps) > 0) rows.push({ key: 'stamps', value: r.stampAccuracy != null ? `${r.stamps} · ${r.stampAccuracy}%` : String(num(r.stamps)) });
  if (num(r.speaking) > 0) rows.push({ key: 'speaking', value: String(num(r.speaking)) });
  if (r.speakingTrend && r.speakingTrend.prevRate != null && r.speakingTrend.recentRate != null) {
    rows.push({ key: 'speakingTrend', value: `${r.speakingTrend.prevRate}% → ${r.speakingTrend.recentRate}%`, sub: r.speakingTrend.dir });
  }
  if (num(r.listenRepeat) > 0) rows.push({ key: 'listenRepeat', value: String(num(r.listenRepeat)) });
  if (r.lastActive) rows.push({ key: 'lastActive', value: r.lastActive });
  return rows;
}

/** 한국어 요약 문장(선생님 화면·복사용). 실제 값만 들어간다. */
export function reportSummaryKo(report) {
  const r = report || {};
  const parts = [];
  if (num(r.sessions) > 0) parts.push(`학습 세션 ${r.sessions}회`);
  if (num(r.questions) > 0) parts.push(`푼 문제 ${r.questions}개`);
  if (r.accuracy != null) parts.push(`정답률 ${r.accuracy}%`);
  if (num(r.recent7) > 0) parts.push(`최근 7일 ${r.recent7}회`);
  if (num(r.streak) > 1) parts.push(`연속 ${r.streak}일`);
  if (num(r.stamps) > 0) parts.push(`말문 월드 스탬프 ${r.stamps}개`);
  if (num(r.speaking) > 0) parts.push(`한영 입트임 ${r.speaking}회`);
  if (r.speakingTrend && r.speakingTrend.detail) parts.push(`입트임 오답률 ${r.speakingTrend.detail}`);
  if (num(r.listenRepeat) > 0) parts.push(`듣고 따라 말하기 ${r.listenRepeat}회`);
  if (r.lastActive) parts.push(`마지막 학습 ${r.lastActive}`);
  return parts.length ? parts.join(' · ') : '기록 없음';
}

/* ───────────────────────────── 무료 번역(/api/tutor · tier:free) ───────────────────────────── */

export const TUTOR_API_URL = 'https://younggo-voice-api.vercel.app/api/tutor';

const translateCache = new Map();

function cleanTranslation(raw) {
  let s = String(raw || '').trim();
  s = s.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/i, '').trim();
  s = s.replace(/^["“”'']+|["“”'']+$/g, '').trim();
  // 모델이 "Translation: ..." 처럼 머리말을 붙인 경우 제거
  s = s.replace(/^(?:translation|번역)\s*[:：]\s*/i, '').trim();
  return s.slice(0, 1200);
}

/**
 * 무료 번역 — ① 템플릿이면 미리 만들어 둔 정적 번역 ② /api/tutor tier:'free' (Groq 무료 → Gemini 무료)
 * ③ 실패하면 원문 그대로(ok:false) — 지어내지 않는다.
 * @returns {Promise<{ok:boolean, text:string, provider:string, fallback?:boolean}>}
 */
export async function translateFreeText(text, targetLang, opts = {}) {
  const src = String(text || '').trim();
  const code = normalizeLangCode(targetLang);
  if (!src) return { ok: false, text: '', provider: 'empty' };
  if (!code || code === 'ko') return { ok: true, text: src, provider: 'identity' };

  const preset = lookupTemplateTranslation(src, code);
  if (preset) return { ok: true, text: preset, provider: 'preset' };

  const cacheKey = `${code}::${src}`;
  if (!opts.noCache && translateCache.has(cacheKey)) return translateCache.get(cacheKey);

  const fetchImpl = opts.fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchImpl) return { ok: false, text: src, provider: 'offline', fallback: true };

  const langName = PROMPT_LANG_NAMES[code] || 'English';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs || 9000) : 0;
  try {
    const res = await fetchImpl(TUTOR_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        site: 'malmun',
        tier: 'free',
        lang: 'ko',
        outputMode: 'raw',
        maxTokens: 400,
        temperature: 0.2,
        systemPrompt: `You are a professional translator for a Korean language school (KoreanClick). Translate the teacher's Korean message into ${langName}. Write it as a natural, polite message a teacher sends to a student. Keep emojis. Output ONLY the translated text, no quotes, no explanations.`,
        messages: [{ role: 'user', content: src }],
      }),
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return { ok: false, text: src, provider: `http_${res.status}`, fallback: true };
    const body = await res.json().catch(() => null);
    if (!body || body.ok === false) return { ok: false, text: src, provider: 'provider_failed', fallback: true };
    const out = cleanTranslation(body.reply || body.data?.translation || body.data?.text || '');
    if (!out) return { ok: false, text: src, provider: 'unparsed', fallback: true };
    const result = { ok: true, text: out, provider: body.provider || body.model || 'free' };
    translateCache.set(cacheKey, result);
    return result;
  } catch (e) {
    if (timer) clearTimeout(timer);
    return { ok: false, text: src, provider: e?.name === 'AbortError' ? 'timeout' : 'network', fallback: true };
  }
}

/** 학생이 자기 언어로 쓴 답장 → 한국어로 번역(선생님 화면은 바로 한국어로 본다). */
export async function translateToKorean(text, sourceLang, opts = {}) {
  const src = String(text || '').trim();
  if (!src) return { ok: false, text: '', provider: 'empty' };
  const code = normalizeLangCode(sourceLang);
  if (code === 'ko') return { ok: true, text: src, provider: 'identity' };
  const fetchImpl = opts.fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchImpl) return { ok: false, text: src, provider: 'offline', fallback: true };
  const srcName = PROMPT_LANG_NAMES[code] || 'English';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs || 9000) : 0;
  try {
    const res = await fetchImpl(TUTOR_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        site: 'malmun',
        tier: 'free',
        lang: 'ko',
        outputMode: 'raw',
        maxTokens: 400,
        temperature: 0.2,
        systemPrompt: `You are a professional translator helping a Korean language teacher read a student's reply. Translate the student's message from ${srcName} into natural, polite Korean (해요체). Output ONLY the Korean translation, no quotes, no explanations.`,
        messages: [{ role: 'user', content: src }],
      }),
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return { ok: false, text: src, provider: `http_${res.status}`, fallback: true };
    const body = await res.json().catch(() => null);
    if (!body || body.ok === false) return { ok: false, text: src, provider: 'provider_failed', fallback: true };
    const out = cleanTranslation(body.reply || body.data?.translation || body.data?.text || '');
    if (!out) return { ok: false, text: src, provider: 'unparsed', fallback: true };
    return { ok: true, text: out, provider: body.provider || body.model || 'free' };
  } catch (e) {
    if (timer) clearTimeout(timer);
    return { ok: false, text: src, provider: e?.name === 'AbortError' ? 'timeout' : 'network', fallback: true };
  }
}

/* ───────────────────────────── 복사 문구(카톡·왓츠앱) ───────────────────────────── */

/** 학생 1명에게 붙여넣을 문구 — [한국어 원문 + 학생 언어 번역 + (학습 리포트면 수치)]. */
export function buildPersonalCopyText({ textKo, translated, lang, dueLabel, report, commentKo, commentTranslated, studentName }) {
  const code = normalizeLangCode(lang) || 'en';
  const label = (MESSENGER_LANGUAGES.find((l) => l.code === code) || {}).englishName || 'English';
  const lines = [];
  lines.push(`📨 말문클릭${studentName ? ` · ${studentName}` : ''}`);
  if (dueLabel) lines.push(`⏳ ${dueLabel}`);
  lines.push('');
  lines.push('🇰🇷 한국어 원문');
  lines.push(textKo || '');
  lines.push('');
  lines.push(`🌍 ${label}`);
  lines.push(translated || textKo || '');
  if (report) {
    lines.push('');
    lines.push('📊 학습 리포트(한국어)');
    lines.push(reportSummaryKo(report));
    if (commentKo && commentKo !== textKo) lines.push(`💬 ${commentKo}`);
    if (commentTranslated) lines.push(`💬 ${commentTranslated}`);
  }
  return lines.join('\n').trim();
}

/** 보낸 메시지 1건(여러 학생)을 한 번에 복사 — 한국어 원문 + 언어별 번역 묶음. */
export function buildBatchCopyText(group) {
  const list = (group && group.messages) || [];
  if (!list.length) return '';
  const first = list[0];
  const lines = [];
  const classes = [...new Set(list.map((m) => m.student_class).filter(Boolean))];
  lines.push(`📢 말문클릭${classes.length === 1 ? ` · ${classes[0]}` : ''}`);
  if (first.due_label) lines.push(`⏳ 마감: ${first.due_label}`);
  if (first.pinned) lines.push('📌 공지');
  lines.push('');
  lines.push('🇰🇷 한국어');
  lines.push(first.kind === 'report' ? (first.comment_ko || first.text_ko || '') : (first.text_ko || ''));
  const byLang = new Map();
  for (const m of list) {
    const lang = normalizeLangCode(m.student_lang) || 'en';
    const trText = pickTranslation(m, 'translated');
    const text = m.kind === 'report' ? (pickTranslation(m, 'comment_translated') || trText) : trText;
    if (!text) continue;
    if (!byLang.has(lang)) byLang.set(lang, { text, names: [] });
    byLang.get(lang).names.push(m.student_name);
  }
  for (const [lang, { text, names }] of byLang.entries()) {
    const label = (MESSENGER_LANGUAGES.find((l) => l.code === lang) || {}).englishName || lang.toUpperCase();
    lines.push('');
    lines.push(`🌍 ${label} (${names.length}명)`);
    lines.push(text);
  }
  return lines.join('\n').trim();
}

/** Firestore 문서의 번역문 꺼내기(문자열·객체 모두 지원). */
export function pickTranslation(doc, field = 'translated') {
  const lang = normalizeLangCode(doc?.student_lang) || 'en';
  const tr = doc?.[field];
  if (!tr) return '';
  if (typeof tr === 'string') return tr;
  if (typeof tr === 'object') return tr[lang] || tr.en || tr.text || '';
  return '';
}
