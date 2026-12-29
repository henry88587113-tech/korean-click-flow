#!/usr/bin/env node
/**
 * collect-career-jobs.mjs — 💼 말문클릭 취업센터 자동 공고 수집 골격 (₩0 · 외부 발송 0)
 *
 *   소스 : 경기도 잡아바 채용정보 (경기데이터드림 GGJOBABARECRUSTM)
 *   키   : 환경변수 GG_OPENAPI_KEY  (없으면 안전하게 종료 0 — 파일을 건드리지 않음)
 *   저장 : public/content/career-jobs/auto.json  ({ updatedAt, source, count, jobs })
 *
 * 원칙 (코드로 강제)
 *   · 요약 + 원문 링크만: 공고 본문을 복사하지 않고 필드 조합으로 ≤120자 요약을 만든다.
 *   · 개인 연락처(이메일·전화번호)는 저장 전 제거한다.
 *   · 비자·한국어는 원문에 근거가 있을 때만 태그. 표기 없으면 visa_tags: [] · korean_level: "unknown".
 *   · 원문 링크(source_url)가 없는 공고는 버린다.
 *   · 마감 지난 공고는 넣지 않고, 열린 공고는 최대 300건(마감 임박 → 최신 순).
 *   · scripts/career-jobs-blocklist.json 의 id·금지 키워드는 제외.
 *
 * ⚠️ 실제 필드명은 키(GG_OPENAPI_KEY) 발급 후 첫 응답을 보고 확정한다.
 *    → mapGgRow() 는 키 이름 패턴(후보 목록)으로 찾는 방식이라 필드명이 조금 달라도 동작한다.
 *    → `CAREER_JOBS_FIXTURE=/path/rows.json` 을 주면 네트워크 없이 그 rows 로 시험 실행한다.
 *
 *   node scripts/collect-career-jobs.mjs
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_FILE = path.join(ROOT, "public", "content", "career-jobs", "auto.json");
const BLOCKLIST_FILE = path.join(__dirname, "career-jobs-blocklist.json");

const API_URL = "https://openapi.gg.go.kr/GGJOBABARECRUSTM";
const SOURCE_KEY = "gg_jobaba";
const SOURCE_NAME = "경기도 잡아바";
const MAX_PAGES = 30; // pSize 100 × 30 = 최대 30회/일
const PAGE_SIZE = 100;
const MAX_OPEN = 300;
const MAX_AGE_DAYS = 60;

const KEY = String(process.env.GG_OPENAPI_KEY || "").trim();

/* ── 키워드 필터 ── */
const STRONG = [
  /외국인/, /유학생/, /비자/, /E-?7/, /E-?9/, /F-?[2456]/, /D-?10/, /D-?2/, /D-?4/, /H-?2/,
  /TOPIK/, /통역/, /번역/, /다문화/, /원어민/, /한국어\s*가능/, /외국어/, /글로벌\s*인재/,
  /영어\s*(가능|능통|회화|우대)/, /중국어/, /베트남어/, /태국어/, /일본어/, /러시아어/,
];
const NEGATIVE = [/내국인만/, /한국인만/, /외국인\s*지원\s*불가/, /외국인\s*채용\s*불가/];

/* ── 유틸 ── */
const kstNow = (nowMs = Date.now()) => new Date(Number(nowMs) + 9 * 3600 * 1000);
const kstToday = (nowMs = Date.now()) => kstNow(nowMs).toISOString().slice(0, 10);
const isoKst = (nowMs = Date.now()) => {
  const k = kstNow(nowMs);
  return `${k.toISOString().slice(0, 19)}+09:00`;
};

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?:\+?82[-\s.]?)?(?:0\d{1,2})[-\s.]?\d{3,4}[-\s.]?\d{4}/g;

/** 이메일·전화번호 제거 + 길이 제한 (개인 연락처 저장 금지) */
export function stripContactText(text, maxLen = 120) {
  const s = String(text == null ? "" : text)
    .replace(EMAIL_RE, " ")
    .replace(PHONE_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.slice(0, maxLen).trim();
}

/** 후보 키 목록에서 첫 번째로 값이 있는 필드를 찾는다 (대소문자 무시 · 부분 일치) */
function pick(row, cands) {
  if (!row || typeof row !== "object") return "";
  const keys = Object.keys(row);
  for (const cand of cands) {
    const k = keys.find((key) => key.toLowerCase().includes(cand.toLowerCase()));
    if (k && row[k] != null && String(row[k]).trim() !== "") return String(row[k]).trim();
  }
  return "";
}

function normalizeDate(s) {
  const m = String(s || "").match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if (!m) return "";
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

/** 접수기간 문자열에서 마감일(마지막 날짜) 추출 — 상시/미표기면 "" */
function parseDeadline(raw) {
  const s = String(raw || "");
  if (!s.trim()) return "";
  if (/상시|수시|채용\s*시/.test(s) && !/\d{4}/.test(s)) return "";
  const all = [...s.matchAll(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/g)]
    .map((m) => `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`);
  return all.length ? all[all.length - 1] : "";
}

/** 원문에 근거가 있을 때만 비자·한국어 태그 (추측 금지) */
export function classify(text) {
  const v = String(text || "");
  const visa = [];
  const add = (tag, re) => { if (re.test(v) && !visa.includes(tag)) visa.push(tag); };
  add("E-7", /E-?7/);
  add("E-9", /E-?9/);
  add("F-2", /F-?2\b/);
  add("F-4", /F-?4\b/);
  add("F-5", /F-?5\b/);
  add("F-6", /F-?6\b/);
  add("D-2", /D-?2\b/);
  add("D-4", /D-?4\b/);
  add("D-10", /D-?10\b/);
  add("H-2", /H-?2\b/);
  if (visa.length === 0 && /비자\s*무관|체류자격\s*무관|비자\s*제한\s*없/.test(v)) visa.push("무관");

  let korean = "unknown";
  if (/TOPIK\s*[3-6]|TOPIK\s*(3급|4급|5급|6급)\s*(이상|↑|\+)/.test(v)) korean = "topik3";
  else if (/한국어\s*중급|중급\s*한국어|한국어\s*고급|고급\s*한국어/.test(v)) korean = "intermediate";
  else if (/한국어\s*초급|초급\s*한국어|간단한\s*한국어/.test(v)) korean = "beginner";
  if (korean === "unknown" && /한국어\s*(무관|없어도|불필요|필수\s*아님)|한국어\s*못해도|한국어\s*능력\s*무관/.test(v)) korean = "any";
  return { visa, korean };
}

/** 기존 6종 분야(guide/online/office/teaching/service/other) 자동 매핑 */
export function categoryOf(text) {
  const v = String(text || "");
  if (/통역|번역|가이드|관광|투어/.test(v)) return "guide";
  if (/온라인|재택|원격|비대면/.test(v)) return "online";
  if (/교사|강사|교육|튜터|선생|학원/.test(v)) return "teaching";
  if (/사무|행정|경리|회계|총무|비서|인사/.test(v)) return "office";
  if (/서비스|매장|카페|음식|식당|주방|판매|생산|제조|포장|검사|조립|물류|창고|배달|청소|요양|간병/.test(v)) return "service";
  return "other";
}

/** 원문 주소 만들기 — 링크가 필드에 있으면 그대로, 없으면 이력서 번호로 잡아바 상세 URL 후보 생성 */
function originalUrlOf(row) {
  const raw = pick(row, ["link", "url", "상세", "공고링크", "홈페이지"]);
  if (/^https?:\/\//i.test(raw)) return raw;
  const id = pick(row, ["sn", "seq", "id", "공고번호", "일련번호"]);
  if (!id) return "";
  return `https://job.gg.go.kr/recruit/recruitView.do?sn=${encodeURIComponent(id)}`;
}

/** 한 줄 요약 (≤120자 · 필드 조합 · 본문 복사 금지 · 연락처 제거) */
function buildSummary({ title, company, region, salary, employType, career, education, visa, korean }) {
  const parts = [];
  if (company) parts.push(company);
  if (region) parts.push(region);
  if (salary) parts.push(salary);
  if (employType) parts.push(employType);
  if (career) parts.push(career);
  if (education) parts.push(education);
  if (visa.length) parts.push(`비자 ${visa.join("/")}`);
  if (korean === "any") parts.push("한국어 무관");
  const s = parts.join(" · ") || title;
  return stripContactText(s, 120);
}

function mapGgRow(row, ctx) {
  const titleRaw = pick(row, ["공고명", "채용제목", "공고제목", "제목", "title", "recrutTitle", "emplTitle", "jobTitle"]);
  const company = pick(row, ["기업명", "회사명", "사업장명", "company", "corpNm", "entrprsNm", "cmpnyNm"]);
  const regionRaw = pick(row, ["근무지역", "근무지", "지역", "소재지", "workRegion", "region", "area"]);
  const salary = pick(row, ["급여조건", "급여", "임금", "월급", "salary", "pay"]);
  const employType = pick(row, ["고용형태", "근무형태", "고용형", "employType"]);
  const career = pick(row, ["경력", "경력조건", "career"]);
  const education = pick(row, ["학력", "학력조건", "education"]);
  const fieldText = pick(row, ["모집분야", "직무", "직종", "직무내용", "담당업무", "jobField", "task"]);
  const period = pick(row, ["접수기간", "모집기간", "마감일", "채용기간", "period", "deadline"]);
  const postedRaw = pick(row, ["등록일", "게시일", "작성일", "공고일", "postedAt", "regDate"]);
  const idRaw = pick(row, ["공고번호", "일련번호", "seq", "sn", "id", "jobId"]);

  const title = stripContactText(titleRaw, 120);
  if (!title) return null;

  const region = stripContactText(regionRaw, 60).replace(/\s+/g, " ");
  const sourceUrl = originalUrlOf(row);
  if (!/^https?:\/\//i.test(sourceUrl)) return null; // 원문 링크 필수

  const blob = [title, fieldText, career, education, employType].join(" ");
  if (NEGATIVE.some((re) => re.test(blob))) return null;
  if (!STRONG.some((re) => re.test(blob))) return null;

  const { visa, korean } = classify(blob);
  const deadline = parseDeadline(period);
  if (deadline && deadline < ctx.today) return null; // 이미 마감

  const postedNorm = normalizeDate(postedRaw);
  const postedAt = postedNorm || ctx.today;
  const ageDays = Math.round((Date.parse(`${ctx.today}T00:00:00Z`) - Date.parse(`${postedAt}T00:00:00Z`)) / 86400000);
  if (Number.isFinite(ageDays) && ageDays > MAX_AGE_DAYS) return null;

  const dedupeKey = idRaw ? `gg|${idRaw}` : `gg|${crypto.createHash("sha1").update(`${company}|${title}|${region}|${deadline}`).digest("hex").slice(0, 10)}`;
  const shortHash = crypto.createHash("sha1").update(dedupeKey).digest("hex").slice(0, 10);

  return {
    id: `auto_gg_${shortHash}`,
    dedupe_key: dedupeKey,
    title,
    company: stripContactText(company, 80),
    region,
    country: "한국",
    category: categoryOf(blob),
    visa_tags: visa,
    korean_level: korean,
    salary_summary: stripContactText(salary, 60),
    description: buildSummary({
      title, company: stripContactText(company, 80), region, salary: stripContactText(salary, 60),
      employType: stripContactText(employType, 30), career: stripContactText(career, 30),
      education: stripContactText(education, 30), visa, korean,
    }),
    deadline,
    source_name: SOURCE_NAME,
    source: SOURCE_NAME,
    source_url: sourceUrl,
    apply_url: sourceUrl,
    source_job_id: String(idRaw || "").slice(0, 60),
    collected_at: ctx.nowIso,
    last_seen_at: ctx.nowIso,
    posted_at: postedAt,
    status: "open",
    active: true,
    manualClosed: false,
    auto: true,
  };
}

function extractRows(json) {
  const head = json && json.GGJOBABARECRUSTM;
  if (Array.isArray(head)) {
    const rowPart = head.find((part) => part && Array.isArray(part.row));
    return rowPart ? rowPart.row : [];
  }
  if (json && Array.isArray(json.row)) return json.row;
  if (json && Array.isArray(json.rows)) return json.rows;
  return [];
}

async function fetchGgRows() {
  const fixture = String(process.env.CAREER_JOBS_FIXTURE || "").trim();
  if (fixture) {
    const raw = JSON.parse(fs.readFileSync(fixture, "utf8"));
    return Array.isArray(raw) ? raw : extractRows(raw);
  }
  const out = [];
  for (let p = 1; p <= MAX_PAGES; p += 1) {
    const url = `${API_URL}?Type=json&pIndex=${p}&pSize=${PAGE_SIZE}&KEY=${encodeURIComponent(KEY)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (malmunclick career center bot; +https://malmoonclick.com/)" },
    });
    if (!res.ok) throw new Error(`GG API HTTP ${res.status} (page ${p})`);
    const json = await res.json();
    if (json && (json.RESULT || json.result)) {
      const code = json.RESULT?.CODE || json.result?.code || "";
      const msg = json.RESULT?.MESSAGE || json.result?.message || "";
      throw new Error(`GG API ERROR ${code} ${msg}`.trim());
    }
    const rows = extractRows(json);
    out.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return out;
}

function loadBlocklist() {
  try {
    const raw = JSON.parse(fs.readFileSync(BLOCKLIST_FILE, "utf8"));
    return {
      ids: new Set(Array.isArray(raw.ids) ? raw.ids.map(String) : []),
      keywords: (Array.isArray(raw.keywords) ? raw.keywords.map(String) : []).filter(Boolean),
    };
  } catch (e) {
    return { ids: new Set(), keywords: [] };
  }
}

async function main() {
  if (!KEY && !process.env.CAREER_JOBS_FIXTURE) {
    console.log("⏭️  GG_OPENAPI_KEY 없음 — 수집을 건너뜁니다 (auto.json 변경 없음 · 종료 0).");
    return;
  }
  const nowMs = Date.now();
  const ctx = { today: kstToday(nowMs), nowIso: isoKst(nowMs) };

  const rawRows = await fetchGgRows();
  const blocklist = loadBlocklist();
  const seenIds = new Set();
  const seenCross = new Set();
  const jobs = [];
  let dropped = 0;

  for (const row of rawRows) {
    let job = null;
    try {
      job = mapGgRow(row, ctx);
    } catch (e) {
      job = null;
    }
    if (!job) { dropped += 1; continue; }
    if (blocklist.ids.has(job.id) || blocklist.ids.has(job.source_job_id)) { dropped += 1; continue; }
    const blob = `${job.title} ${job.description}`;
    if (blocklist.keywords.some((kw) => blob.includes(kw))) { dropped += 1; continue; }
    const cross = `${job.company.replace(/\s+/g, "")}|${job.title.replace(/\s+/g, "")}`;
    if (seenIds.has(job.id) || (job.company && seenCross.has(cross))) { dropped += 1; continue; }
    seenIds.add(job.id);
    if (job.company) seenCross.add(cross);
    jobs.push(job);
  }

  // 마감 임박 → 최신 순으로 정렬 후 최대 300건
  jobs.sort((a, b) => {
    const da = a.deadline || "9999-12-31";
    const db = b.deadline || "9999-12-31";
    if (da !== db) return da.localeCompare(db);
    return String(b.posted_at || "").localeCompare(String(a.posted_at || ""));
  });
  const capped = jobs.slice(0, MAX_OPEN);

  const payload = {
    updatedAt: ctx.nowIso,
    source: SOURCE_KEY,
    count: capped.length,
    jobs: capped,
  };
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, `${JSON.stringify(payload, null, 1)}\n`, "utf8");
  console.log(`✅ 자동 채용공고 ${capped.length}건 저장 (조회 ${rawRows.length} · 제외 ${dropped}) → ${path.relative(ROOT, OUT_FILE)}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error("❌ 수집 실패:", err && err.message ? err.message : err);
    process.exit(1);
  });
}
