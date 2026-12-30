#!/usr/bin/env node
/**
 * collect-career-jobs.mjs — 💼 말문클릭 취업센터 자동 수집기 (경기데이터드림 · ₩0 · 키 노출 0)
 *
 *   소스 : 경기데이터드림 openapi.gg.go.kr (경기도일자리재단 잡아바 · 공공데이터)
 *   키   : 환경변수 DATA_GG_GO_KR_API_KEY(금고) 또는 GG_OPENAPI_KEY(GitHub Actions 시크릿)
 *          — 키는 URL 조립에만 쓰고 코드·로그·JSON 어디에도 남기지 않는다.
 *          — 키가 없으면 안전하게 종료 0 (기존 JSON 그대로 둠).
 *
 *   산출 (public/content/career-jobs/)
 *     · auto.json     ← GGJOBABARECRUSTM  (PBANC_CONT=외국인 & pSize=500 전체 페이지 순회 → 중복 제거 → 마감 유효)
 *     · support.json  ← JobFndtnSportPolocy (외국인·비자 지원정책) + JobFndtnPublJob (한국어교육 강사·세종학당 교원 등)
 *     · centers.json  ← ForeignerResidentCenter(14) + MultipleCulturesFamilySupport(31)
 *                       ⚠️ 기관명·시군·주소·전화만 — 대표자/센터장 실명(REPRSNTV_NM·CENTRCHEF_NM) 필드는 읽지도, 저장하지도 않는다.
 *
 * 원칙 (코드로 강제)
 *   · User-Agent 필수 — 기본 UA(curl/undici)는 euc-kr HTML 차단 페이지를 준다.
 *   · pSize=500 (1000 이상은 타임아웃). PBANC_CONT=외국인 서버 필터 사용.
 *   · (기업명, 공고명, URL) 중복 제거 — 같은 공고가 마감일만 다르게 여러 번 들어오면 가장 늦은 마감일을 남긴다.
 *   · 마감일(오늘 KST) 지난 공고는 버린다. 마감일 없는 상시 공고는 유지.
 *   · 원문 링크(source_url)가 없는 공고는 버린다. 연락처(이메일·전화)는 저장 전 제거.
 *   · 비자·한국어는 원문에 근거가 있을 때만 태그. 표기 없으면 visa_tags: [] · korean_level: "unknown".
 *   · scripts/career-jobs-blocklist.json 의 id·금지 키워드는 제외.
 *
 *   node scripts/collect-career-jobs.mjs
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "content", "career-jobs");
const AUTO_FILE = path.join(OUT_DIR, "auto.json");
const SUPPORT_FILE = path.join(OUT_DIR, "support.json");
const CENTERS_FILE = path.join(OUT_DIR, "centers.json");
const BLOCKLIST_FILE = path.join(__dirname, "career-jobs-blocklist.json");

const API_BASE = "https://openapi.gg.go.kr/";
const UA = "Mozilla/5.0 (malmunclick career center bot; +https://malmoonclick.com/)";
const SOURCE_KEY = "gg_jobaba";
const SOURCE_NAME = "경기도 잡아바";
const PAGE_SIZE = 500; // pSize 1000 은 타임아웃 — 500 이 안정적
const MAX_PAGES = 40;
const MAX_JOBS = 300;

const KEY = String(process.env.DATA_GG_GO_KR_API_KEY || process.env.GG_OPENAPI_KEY || "").trim();

/* ── 키워드 필터 ── */
const NEGATIVE = [/내국인만/, /한국인만/, /외국인\s*지원\s*불가/, /외국인\s*채용\s*불가/];

// JobFndtnSportPolocy (경기도 내 일자리 관련 지원정책) — 외국인·비자 직접 관련만
const POLICY_RE = /외국인|외국인력|비자|E-?7|E-?9|F-?[2456]|D-?10|H-?2|다문화|통역|번역|유학생|귀화|난민/;
const POLICY_EXCLUDE = /이주비|결혼중개|긴급지원주택/;

// JobFndtnPublJob (경기도 내 공공일자리) — 한국어교육 강사 · 세종학당 교원 · 다문화/통번역/원어민 등
const PUBL_INCLUDE = [
  /한국어\s*(교육|강사|교원|교사|수업|놀이|학당)/,
  /세종학당/,
  /다문화/,
  /통번역/,
  /통역/,
  /원어민/,
  /유학생/,
  /외국인\s*(유학생|근로자|주민|아동|가정|지원)/,
];
const PUBL_EXCLUDE = [/한국어촌/, /한국외국어대학교부설/, /결혼중개/];

/* ── 유틸 ── */
const kstNow = (nowMs = Date.now()) => new Date(Number(nowMs) + 9 * 3600 * 1000);
const kstToday = (nowMs = Date.now()) => kstNow(nowMs).toISOString().slice(0, 10);
const isoKst = (nowMs = Date.now()) => `${kstNow(nowMs).toISOString().slice(0, 19)}+09:00`;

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

const str = (v, max = 200) => stripContactText(v, max);
const shortHash = (s) => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 10);

/** "20261231" / "2026-12-31" / "2026.12.31" → "2026-12-31" (없으면 "") */
export function normDate(s) {
  const v = String(s || "").trim();
  const m8 = v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m8) return `${m8[1]}-${m8[2]}-${m8[3]}`;
  const m = v.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if (!m) return "";
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

/** 원문에 근거가 있을 때만 비자·한국어 태그 (추측 금지) */
export function classify(text) {
  const v = String(text || "");
  const visa = [];
  const add = (tag, re) => { if (re.test(v) && !visa.includes(tag)) visa.push(tag); };
  add("E-7", /E-?7/);
  add("E-9", /E-?9/);
  add("F-2", /F-?2(?!\d)/);
  add("F-4", /F-?4(?!\d)/);
  add("F-5", /F-?5(?!\d)/);
  add("F-6", /F-?6(?!\d)/);
  add("D-2", /D-?2(?!\d)/);
  add("D-4", /D-?4(?!\d)/);
  add("D-10", /D-?10(?!\d)/);
  add("H-2", /H-?2(?!\d)/);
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
  if (/서비스|매장|카페|음식|식당|주방|판매|생산|제조|포장|검사|조립|물류|창고|배달|청소|요양|간병|용접|가공|조립|반도체|기계/.test(v)) return "service";
  return "other";
}

/** 경기도 시군명 → "경기 시군" (지역 알약 필터 regionGroupOf 가 '경기'로 묶도록) */
function withGyeonggiPrefix(regionRaw) {
  const s = str(regionRaw, 40);
  if (!s) return "";
  if (/^경기/.test(s)) return s;
  return `경기 ${s}`;
}

/** 한 줄 요약 (≤120자 · 필드 조합 · 본문 복사 금지 · 연락처 제거) */
function buildSummary({ company, region, salary, employType, career, education, field, headcount, visa, korean }) {
  const parts = [];
  if (company) parts.push(company);
  if (region) parts.push(region);
  if (field) parts.push(field);
  if (salary) parts.push(salary);
  if (employType) parts.push(employType);
  if (career) parts.push(career);
  if (education) parts.push(education);
  if (headcount) parts.push(`${headcount}명`);
  if (visa.length) parts.push(`비자 ${visa.join("/")}`);
  if (korean === "any") parts.push("한국어 무관");
  return stripContactText(parts.join(" · "), 120);
}

/* ── 경기데이터드림 호출 ── */
/**
 * 한 데이터셋의 모든 페이지를 순회한다.
 * ⚠️ 오류 메시지에 URL(키 포함)을 절대 넣지 않는다 — 엔드포인트명·상태코드만.
 */
async function fetchDataset(ep, { query = "", pageSize = PAGE_SIZE, maxPages = MAX_PAGES } = {}) {
  const rows = [];
  let total = null;
  for (let p = 1; p <= maxPages; p += 1) {
    const qs = [`Type=json`, `pIndex=${p}`, `pSize=${pageSize}`];
    if (query) qs.push(query);
    qs.push(`KEY=${encodeURIComponent(KEY)}`);
    const url = `${API_BASE}${ep}?${qs.join("&")}`;
    let res;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA } });
    } catch (e) {
      throw new Error(`${ep} 네트워크 오류 (page ${p})`);
    }
    if (!res.ok) throw new Error(`${ep} HTTP ${res.status} (page ${p})`);
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      throw new Error(`${ep} 응답이 JSON 이 아님 (page ${p}) — UA 차단 또는 일시 오류`);
    }
    const head = json && json[ep];
    if (!head) {
      // RESULT 만 있는 응답 (INFO-000 / INFO-200 = 데이터 없음, 그 외 = 오류)
      const code = String((json && json.RESULT && json.RESULT.CODE) || "");
      const msg = String((json && json.RESULT && json.RESULT.MESSAGE) || "").slice(0, 120);
      if (code === "INFO-200") break;
      throw new Error(`${ep} API 오류 ${code} ${msg}`.trim());
    }
    let pageRows = [];
    if (Array.isArray(head)) {
      const rowPart = head.find((x) => x && Array.isArray(x.row));
      pageRows = rowPart ? rowPart.row : [];
      const headPart = head.find((x) => x && Array.isArray(x.head));
      if (headPart) {
        const t = headPart.head.find((x) => x && x.list_total_count != null);
        if (t) total = Number(t.list_total_count);
      }
    }
    rows.push(...pageRows);
    if (pageRows.length < pageSize) break;
    if (total != null && rows.length >= total) break;
  }
  return { rows, total };
}

/* ── 1) 외국인 채용 공고 (GGJOBABARECRUSTM · PBANC_CONT=외국인) ── */
function mapJobRow(row, ctx) {
  const company = str(row.ENTRPRS_NM, 80);
  const title = str(row.PBANC_CONT, 120);
  if (!title) return null;

  const urlRaw = String(row.URL || "").trim();
  if (!/^https?:\/\//i.test(urlRaw)) return null; // 원문 링크 필수
  const sourceUrl = urlRaw;

  const region = withGyeonggiPrefix(row.WORK_REGION_CONT);
  const salary = str(row.SALARY_COND, 60);
  const employType = str(String(row.PBANC_FORM_DIV || "").split("/")[0], 30);
  const career = str(row.CAREER_DIV, 30);
  const education = str(row.ACDMCR_DIV, 30);
  const field = str(row.RECRUT_FIELD_NM, 40);
  const headcount = Number(row.EMPLMNT_PSNCNT) > 0 ? Number(row.EMPLMNT_PSNCNT) : 0;
  const deadline = normDate(row.RCPT_END_DE);
  const start = normDate(row.RCPT_BGNG_DE);

  const blob = [title, field, career, education, employType].join(" ");
  if (NEGATIVE.some((re) => re.test(blob))) return null;
  if (deadline && deadline < ctx.today) return null; // 이미 마감

  const { visa, korean } = classify(blob);
  const postedAt = start || ctx.today;

  return {
    company,
    title,
    region,
    category: categoryOf(blob),
    visa_tags: visa,
    korean_level: korean,
    salary_summary: salary,
    description: buildSummary({ company, region, salary, employType, career, education, field, headcount, visa, korean }),
    deadline,
    source_name: SOURCE_NAME,
    source: SOURCE_NAME,
    source_url: sourceUrl,
    apply_url: sourceUrl,
    source_job_id: (String(urlRaw.match(/[?&]seq=(\d+)/)?.[1] || "") || shortHash(`${company}|${title}|${sourceUrl}`)),
    posted_at: postedAt,
    status: "open",
    active: true,
    manualClosed: false,
    auto: true,
  };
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

async function collectJobs(ctx) {
  const { rows, total } = await fetchDataset("GGJOBABARECRUSTM", {
    query: `PBANC_CONT=${encodeURIComponent("외국인")}`,
  });
  const blocklist = loadBlocklist();

  // (기업명, 공고명, URL) 중복 제거 — 같은 공고의 마감일이 여러 개면 가장 늦은 마감일을 남긴다.
  const byKey = new Map();
  for (const row of rows) {
    let job = null;
    try { job = mapJobRow(row, ctx); } catch (e) { job = null; }
    if (!job) continue;
    const key = `${job.company.replace(/\s+/g, " ").trim()}|${job.title.replace(/\s+/g, " ").trim()}|${job.source_url}`;
    const prev = byKey.get(key);
    if (!prev) { byKey.set(key, job); continue; }
    const pdl = prev.deadline || "9999-12-31";
    const ndl = job.deadline || "9999-12-31";
    if (ndl > pdl) byKey.set(key, job);
  }

  const jobs = [];
  const seenIds = new Set();
  for (const [key, job] of byKey.entries()) {
    const id = `auto_gg_${shortHash(key)}`;
    const dedupeKey = `gg|${String(job.source_job_id || "")}|${shortHash(key)}`;
    if (blocklist.ids.has(id) || blocklist.ids.has(job.source_job_id)) continue;
    const descBlob = `${job.title} ${job.description}`;
    if (blocklist.keywords.some((kw) => descBlob.includes(kw))) continue;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    jobs.push({
      id,
      dedupe_key: dedupeKey,
      ...job,
      collected_at: ctx.nowIso,
      last_seen_at: ctx.nowIso,
    });
  }

  // 마감 임박 → 최신 순 (동점이면 회사·공고명 순으로 고정 — 매일 같은 결과로 순서 고정)
  jobs.sort((a, b) => {
    const da = a.deadline || "9999-12-31";
    const db = b.deadline || "9999-12-31";
    if (da !== db) return da.localeCompare(db);
    const posted = String(b.posted_at || "").localeCompare(String(a.posted_at || ""));
    if (posted) return posted;
    return `${a.company}|${a.title}|${a.source_url}`.localeCompare(`${b.company}|${b.title}|${b.source_url}`);
  });
  const capped = jobs.slice(0, MAX_JOBS);
  return { jobs: capped, fetched: rows.length, total, unique: byKey.size, dropped: rows.length - capped.length };
}

/* ── 2) 지원정책·비자·교원 (JobFndtnSportPolocy + JobFndtnPublJob) ── */
function regionFromTitle(title, regionNm) {
  const m = String(title || "").match(/^\s*\[([^\]\[]{1,12})\]/);
  if (m) return str(m[1], 20);
  const r = str(regionNm, 20);
  return r && r !== "그외 지역" ? r : "";
}

function mapSupportRow(row, kind, ctx) {
  const title = str(row.PBLANC_TITLE, 120);
  if (!title) return null;
  const urlRaw = String(row.DETAIL_PAGE_URL || "").trim();
  if (!/^https?:\/\//i.test(urlRaw)) return null;
  const deadline = normDate(row.RECRUT_END_DE);
  if (deadline && deadline < ctx.today) return null; // 마감 지난 공고 제외
  const start = normDate(row.RECRUT_BEGIN_DE);
  return {
    id: `sup_${shortHash(`${kind}|${title}|${urlRaw}`)}`,
    kind, // "policy" | "public"
    title,
    org: str(row.INST_NM, 60),
    region: regionFromTitle(title, row.REGION_NM),
    start,
    deadline,
    url: urlRaw,
  };
}

async function collectSupport(ctx) {
  const items = [];
  const seen = new Set();

  // (a) 지원정책·비자 — 전체 141건을 받아 클라이언트에서 거른다(서버 필터 미지원)
  const pol = await fetchDataset("JobFndtnSportPolocy");
  for (const row of pol.rows) {
    const title = String(row.PBLANC_TITLE || "");
    if (!POLICY_RE.test(title) || POLICY_EXCLUDE.test(title)) continue;
    const item = mapSupportRow(row, "policy", ctx);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }

  // (b) 교원·공공 — 전체 730건 스캔 후 관련 공고만
  const pub = await fetchDataset("JobFndtnPublJob");
  for (const row of pub.rows) {
    const title = String(row.PBLANC_TITLE || "");
    if (!PUBL_INCLUDE.some((re) => re.test(title)) || PUBL_EXCLUDE.some((re) => re.test(title))) continue;
    const item = mapSupportRow(row, "public", ctx);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }

  const order = { policy: 0, public: 1 };
  items.sort((a, b) => (order[a.kind] - order[b.kind])
    || (a.deadline || "9999-12-31").localeCompare(b.deadline || "9999-12-31")
    || a.title.localeCompare(b.title));
  return { items, scanned: { policy: pol.rows.length, public: pub.rows.length } };
}

/* ── 3) 외국인·다문화 센터 45곳 (대표자/센터장 실명 절대 미포함) ── */
async function collectCenters(ctx) {
  const centers = [];
  const seen = new Set();
  // ⚠️ 이름 필드를 읽어 검증에만 쓰고, 저장 객체에는 넣지 않는다.
  const personNames = [];

  // (a) 외국인 주민(복지)센터 14곳 — 기관명 필드가 없어 "시군 + 외국인주민센터"로 표기
  const frc = await fetchDataset("ForeignerResidentCenter");
  for (const row of frc.rows) {
    const sigungu = str(row.SIGUN_NM, 20);
    const name = str(`${sigungu} 외국인주민센터`, 60);
    const address = str(row.REFINE_ROADNM_ADDR || row.REFINE_LOTNO_ADDR, 120);
    // ⚠️ 센터 전화번호는 안내 목적의 공개 번호 — stripContactText(전화 제거)를 쓰지 않고 숫자·- 만 남겨 저장한다.
    const phone = String(row.CONTCT_NO || "").replace(/[^\d()+\-]/g, "").slice(0, 30);
    if (!name) continue;
    const id = `ctr_${shortHash(`foreigner|${name}|${address}|${phone}`)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    centers.push({
      id,
      kind: "foreigner",
      name,
      sigungu,
      address,
      phone,
      source: "경기데이터드림 · 외국인 주민(복지)센터 현황",
      collected_at: ctx.nowIso,
    });
  }

  // (b) 다문화가족지원센터(가족센터) 31곳 — 화이트리스트 필드만.
  //     REPRSNTV_NM(대표자) · CENTRCHEF_NM(센터장) 은 저장 객체에 절대 넣지 않는다.
  const mcf = await fetchDataset("MultipleCulturesFamilySupport");
  for (const row of mcf.rows) {
    if (row && row.REPRSNTV_NM) personNames.push(String(row.REPRSNTV_NM));
    if (row && row.CENTRCHEF_NM) personNames.push(String(row.CENTRCHEF_NM));
    const name = str(row.INST_GRP_NM, 60);
    if (!name) continue;
    const sigungu = str(row.SIGUN_NM, 20);
    const address = str(row.REFINE_ROADNM_ADDR || row.REFINE_LOTNO_ADDR, 120);
    const phone = String(row.CONTCT_NO || "").replace(/[^\d()+\-]/g, "").slice(0, 30);
    const id = `ctr_${shortHash(`family|${name}|${address}|${phone}`)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    // ⚠️ 화이트리스트(기관명·시군·주소·전화) 외 어떤 필드도 넣지 않는다.
    centers.push({
      id,
      kind: "family",
      name,
      sigungu,
      address,
      phone,
      source: "경기데이터드림 · 다문화 가족지원센터 현황",
      collected_at: ctx.nowIso,
    });
  }

  const kindOrder = { foreigner: 0, family: 1 };
  centers.sort((a, b) => (kindOrder[a.kind] - kindOrder[b.kind])
    || a.sigungu.localeCompare(b.sigungu, "ko")
    || a.name.localeCompare(b.name, "ko"));

  // 안전 검증용 — 저장 문자열에 실명이 섞였는지(이론상 0)
  const text = centers.map((c) => `${c.name} ${c.sigungu} ${c.address} ${c.phone}`).join("\n");
  const realNameHits = [...new Set(personNames.filter((n) => n && n.length >= 2 && text.includes(n)))].length;
  return { centers, realNameHits, fetched: { foreigner: frc.rows.length, family: mcf.rows.length } };
}

/** 키가 출력물 어디에도 없는지 (키 값을 출력하지 않고 bool 로만 확인) */
function assertNoKeyInText(text, label) {
  if (KEY && text.includes(KEY)) throw new Error(`보안 검사 실패: ${label} 에 인증키 값이 포함되었습니다`);
}

function writeJson(file, payload) {
  const text = `${JSON.stringify(payload, null, 1)}\n`;
  assertNoKeyInText(text, path.basename(file));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, "utf8");
}

async function main() {
  if (!KEY) {
    console.log("⏭️  DATA_GG_GO_KR_API_KEY / GG_OPENAPI_KEY 없음 — 수집을 건너뜁니다 (JSON 변경 없음 · 종료 0).");
    return;
  }
  const nowMs = Date.now();
  const ctx = { today: kstToday(nowMs), nowIso: isoKst(nowMs) };

  const jobsRes = await collectJobs(ctx);
  const supportRes = await collectSupport(ctx);
  const centersRes = await collectCenters(ctx);
  if (centersRes.realNameHits > 0) {
    throw new Error("센터 대표자/센터장 실명 노출 검사 실패 — JSON 저장을 중단합니다");
  }

  writeJson(AUTO_FILE, {
    updatedAt: ctx.nowIso,
    source: SOURCE_KEY,
    sourceName: SOURCE_NAME,
    count: jobsRes.jobs.length,
    jobs: jobsRes.jobs,
  });

  writeJson(SUPPORT_FILE, {
    updatedAt: ctx.nowIso,
    source: SOURCE_KEY,
    sourceName: SOURCE_NAME,
    count: supportRes.items.length,
    items: supportRes.items,
  });

  writeJson(CENTERS_FILE, {
    updatedAt: ctx.nowIso,
    source: "gg_data_dream",
    sourceName: "경기데이터드림",
    count: centersRes.centers.length,
    centers: centersRes.centers,
  });

  console.log(`✅ 외국인 채용 ${jobsRes.jobs.length}건 → ${path.relative(ROOT, AUTO_FILE)} (API ${jobsRes.fetched}행/${jobsRes.total ?? "?"} · 고유 ${jobsRes.unique})`);
  console.log(`✅ 지원정책·비자·교원 ${supportRes.items.length}건 → ${path.relative(ROOT, SUPPORT_FILE)} (정책 ${supportRes.scanned.policy}행 · 공공 ${supportRes.scanned.public}행 스캔)`);
  console.log(`✅ 외국인·다문화 센터 ${centersRes.centers.length}곳 → ${path.relative(ROOT, CENTERS_FILE)} (외국인 ${centersRes.fetched.foreigner} · 가족 ${centersRes.fetched.family} · 대표자/센터장 실명 노출 ${centersRes.realNameHits}건)`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error("❌ 수집 실패:", err && err.message ? err.message : err);
    process.exit(1);
  });
}
