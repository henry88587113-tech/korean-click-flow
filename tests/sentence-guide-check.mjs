/**
 * 🧩 문장 연결 웹진 — 순수 로직(받침·조사·문장 조합·시제) + i18n 10개 언어 검사
 *   node tests/sentence-guide-check.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  GUIDE_LANGS,
  MALMUN_WORLD_VERBS_URL,
  MIDDLES,
  OBJECT_WORDS,
  PERSON_WORDS,
  PLACE_WORDS,
  PREDICATE_GLOSS,
  SENTENCE_GUIDE_VIDEO_URL,
  SUBJECTS,
  TENSE_CARDS,
  VERBS,
  buildSentence,
  glossFor,
  hasBatchim,
  verbsForMiddle,
  withObjectParticle,
  withPersonParticle,
  withPlaceParticle,
} from "../src/lib/sentenceGuide.js";
import { P14_TRANSLATIONS } from "../src/i18n/p14-sentence-guide-translations.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0;
let fail = 0;
function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`PASS  ${name}`);
  } catch (e) {
    fail += 1;
    console.log(`FAIL  ${name} — ${e.message}`);
  }
}

/* ───────────── 받침 자동 판정 ───────────── */

check("hasBatchim: 받침 있음/없음 자동 판정", () => {
  assert.equal(hasBatchim("사과"), false); // 과 — 받침 없음
  assert.equal(hasBatchim("밥"), true); // 밥 — 받침 ㅂ
  assert.equal(hasBatchim("우유"), false);
  assert.equal(hasBatchim("빵"), true);
  assert.equal(hasBatchim("책"), true);
  assert.equal(hasBatchim("물"), true);
  assert.equal(hasBatchim(""), false);
  assert.equal(hasBatchim("abc"), false);
});

check("withObjectParticle: 사과를 vs 밥을 (을/를 자동)", () => {
  assert.equal(withObjectParticle("사과"), "사과를");
  assert.equal(withObjectParticle("밥"), "밥을");
  assert.equal(withObjectParticle("우유"), "우유를");
  assert.equal(withObjectParticle("빵"), "빵을");
  assert.equal(withObjectParticle("책"), "책을");
  assert.equal(withObjectParticle("물"), "물을");
  // 칩 목록 전부 자동 판정과 일치
  for (const w of OBJECT_WORDS) {
    assert.equal(withObjectParticle(w.word), `${w.word}${hasBatchim(w.word) ? "을" : "를"}`);
  }
  // 사과(를) 와 밥(을) 둘 다 존재 → 받침 유무 자동 표시 확인
  assert.ok(OBJECT_WORDS.some((w) => !hasBatchim(w.word)));
  assert.ok(OBJECT_WORDS.some((w) => hasBatchim(w.word)));
});

check("withPlaceParticle: 장소는 에 (학교에·집에)", () => {
  assert.equal(withPlaceParticle("학교"), "학교에");
  assert.equal(withPlaceParticle("집"), "집에");
  assert.equal(withPlaceParticle("카페"), "카페에");
  assert.equal(withPlaceParticle("병원"), "병원에");
});

check("withPersonParticle: 사람은 에게/한테 (친구에게·친구한테)", () => {
  assert.equal(withPersonParticle("친구"), "친구에게");
  assert.equal(withPersonParticle("친구", true), "친구한테");
  assert.equal(withPersonParticle("선생님"), "선생님에게");
  assert.equal(withPersonParticle("선생님", true), "선생님한테");
  for (const w of PERSON_WORDS) assert.ok(withPersonParticle(w.word).endsWith("에게"));
});

check("MIDDLES 조사 규칙: object=을/를 · place=에 · person=에게", () => {
  const kinds = new Set(MIDDLES.map((m) => m.particle));
  assert.deepEqual([...kinds].sort(), ["object", "person", "place"]);
  for (const m of MIDDLES) {
    if (m.particle === "object") assert.equal(m.ko, withObjectParticle(m.stem), m.id);
    if (m.particle === "place") assert.equal(m.ko, withPlaceParticle(m.stem), m.id);
    if (m.particle === "person") assert.equal(m.ko, withPersonParticle(m.stem), m.id);
    assert.ok(Array.isArray(m.verbs) && m.verbs.length >= 1, m.id);
    for (const v of m.verbs) assert.ok(VERBS[v], `${m.id} → ${v}`);
  }
});

/* ───────────── 탭해서 조합 — 완성 문장 ───────────── */

check("buildSentence: 친구가 + 사과를 + 먹어요 → 완성 문장·로마자·뜻", () => {
  const s = buildSentence({ subjectId: "friend", middleId: "apple", verbId: "eat", lang: "ko" });
  assert.equal(s.ko, "친구가 사과를 먹어요");
  assert.equal(s.roman, "chin-gu-ga sa-gwa-reul meog-eo-yo");
  assert.equal(s.meaning, "친구가 사과를 먹어요");
  const en = buildSentence({ subjectId: "friend", middleId: "apple", verbId: "eat", lang: "en" });
  assert.equal(en.meaning, "A friend eats an apple");
  const ja = buildSentence({ subjectId: "friend", middleId: "apple", verbId: "eat", lang: "ja" });
  assert.equal(ja.meaning, "友だちが りんごを食べます");
});

check("모든 조합(3명 × 10짝) — 문장 3부분·로마자·10개국어 뜻이 빈칸 없이 나온다", () => {
  let combos = 0;
  for (const sub of SUBJECTS) {
    for (const mid of MIDDLES) {
      for (const verbId of mid.verbs) {
        combos += 1;
        const s = buildSentence({ subjectId: sub.id, middleId: mid.id, verbId, lang: "en" });
        assert.equal(s.ko, `${sub.ko} ${mid.ko} ${VERBS[verbId].ko}`);
        for (const part of s.ko.split(" ")) assert.ok(part.length > 0);
        assert.ok(s.roman.includes(sub.roman) && s.roman.includes(mid.roman) && s.roman.includes(VERBS[verbId].roman));
        for (const code of GUIDE_LANGS) {
          const m = s.meaningByLang[code];
          assert.ok(m && m.trim().length > 0, `${sub.id}/${mid.id}/${verbId} ${code}`);
          if (code !== "ko") assert.ok(!/[가-힣]/.test(m), `${code} 한글 누출: ${m}`);
        }
      }
    }
  }
  assert.equal(combos, 33);
});

check("verbsForMiddle: 중간 칸에 맞는 동사만 나오고, 잘못된 동사는 첫 동사로 대체", () => {
  assert.deepEqual(verbsForMiddle("apple"), ["eat", "buy"]);
  assert.deepEqual(verbsForMiddle("school"), ["go"]);
  assert.deepEqual(verbsForMiddle("friend"), ["greet", "ask"]);
  const s = buildSentence({ subjectId: "friend", middleId: "school", verbId: "eat" });
  assert.equal(s.verbKey, "go");
  assert.equal(s.ko, "친구가 학교에 가요");
});

check("PREDICATE_GLOSS: (중간+동사) 짝마다 10개국어 · 비한국어 한글 0", () => {
  for (const mid of MIDDLES) {
    for (const v of mid.verbs) {
      const key = `${mid.id}|${v}`;
      const g = PREDICATE_GLOSS[key];
      assert.ok(g, `missing ${key}`);
      for (const code of GUIDE_LANGS) {
        assert.ok(g[code] && g[code].trim().length > 0, `${key}.${code}`);
        if (code !== "ko") assert.ok(!/[가-힣]/.test(g[code]), `${key}.${code}: ${g[code]}`);
      }
    }
  }
  for (const sub of SUBJECTS) {
    for (const code of GUIDE_LANGS) {
      assert.ok(sub.gloss[code] && sub.gloss[code].trim().length > 0, `${sub.id}.${code}`);
      if (code !== "ko") assert.ok(!/[가-힣]/.test(sub.gloss[code]), `${sub.id}.${code}: ${sub.gloss[code]}`);
    }
  }
});

/* ───────────── 시제 카드 ───────────── */

check("TENSE_CARDS: 어제(먹었어요) · 지금(먹어요) · 내일(먹을 거예요) 3시제", () => {
  assert.deepEqual(TENSE_CARDS.map((c) => c.id), ["past", "present", "future"]);
  assert.ok(TENSE_CARDS[0].sentence.endsWith("먹었어요"));
  assert.ok(TENSE_CARDS[1].sentence.endsWith("먹어요"));
  assert.ok(TENSE_CARDS[2].sentence.endsWith("먹을 거예요"));
  for (const c of TENSE_CARDS) {
    assert.ok(c.roman.length > 0);
    for (const code of GUIDE_LANGS) {
      assert.ok(c.gloss[code] && c.gloss[code].trim().length > 0, `${c.id}.${code}`);
      if (code !== "ko") assert.ok(!/[가-힣]/.test(c.gloss[code]), `${c.id}.${code}: ${c.gloss[code]}`);
    }
    assert.equal(glossFor(c.gloss, "en"), c.gloss.en);
  }
});

/* ───────────── 실전 연결 링크 ───────────── */

check("말문 월드 #/verbs 실전 연결 URL", () => {
  assert.equal(MALMUN_WORLD_VERBS_URL, "https://henry88587113-tech.github.io/malmun-3d-town/#/verbs");
});

check("▶ 사용방법 보기 — YouTube Shorts 영상 URL · 히어로 버튼 연결", () => {
  assert.equal(SENTENCE_GUIDE_VIDEO_URL, "https://www.youtube.com/shorts/-ahWKwdwrzk");
  const page = fs.readFileSync(path.join(root, "src/pages/SentenceGuidePage.jsx"), "utf8");
  assert.ok(page.includes("SENTENCE_GUIDE_VIDEO_URL"));
  assert.ok(page.includes('data-testid="sentence-guide-video-cta"'));
  assert.ok(page.includes('p14.sentenceGuide.guideVideoCta'));
  assert.ok(page.includes('p14.sentenceGuide.guideVideoAria'));
  const btn = page.slice(page.indexOf('data-testid="sentence-guide-video-cta"'));
  assert.ok(btn.includes('target="_blank"'));
  assert.ok(btn.includes('rel="noopener noreferrer"'));
});

/* ───────────── i18n: 10개 언어 ───────────── */

const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
const koKeys = Object.keys(P14_TRANSLATIONS.ko.sentenceGuide).sort();

check("i18n: 10개 언어 모두 같은 키 목록", () => {
  assert.deepEqual(Object.keys(P14_TRANSLATIONS).sort(), [...LANGS].sort());
  for (const code of LANGS) {
    assert.ok(P14_TRANSLATIONS[code] && P14_TRANSLATIONS[code].sentenceGuide, code);
    assert.deepEqual(Object.keys(P14_TRANSLATIONS[code].sentenceGuide).sort(), koKeys, code);
  }
});

check("i18n: 빈 값 없음 · 키 그대로 노출 없음", () => {
  for (const code of LANGS) {
    for (const [k, v] of Object.entries(P14_TRANSLATIONS[code].sentenceGuide)) {
      assert.equal(typeof v, "string", `${code}.${k}`);
      assert.ok(v.trim().length > 0, `${code}.${k}`);
      assert.notEqual(v, k, `${code}.${k}`);
      assert.notEqual(v, `p14.sentenceGuide.${k}`, `${code}.${k}`);
    }
  }
});

check("i18n: 한국어가 아닌 9개 언어에 한글(가-힣) 0 — EN 누출 0", () => {
  for (const code of LANGS) {
    if (code === "ko") continue;
    for (const [k, v] of Object.entries(P14_TRANSLATIONS[code].sentenceGuide)) {
      assert.ok(!/[가-힣]/.test(v), `${code}.${k}: ${v}`);
    }
  }
});

check("i18n: 치환 자리표시자 ko 와 동일", () => {
  const varsOf = (s) => (String(s).match(/\{(\w+)\}/g) || []).sort().join(",");
  for (const code of LANGS) {
    for (const k of koKeys) {
      assert.equal(varsOf(P14_TRANSLATIONS[code].sentenceGuide[k]), varsOf(P14_TRANSLATIONS.ko.sentenceGuide[k]), `${code}.${k}`);
    }
  }
});

check("i18n: locales/index.js 가 P14_TRANSLATIONS 를 병합한다", () => {
  const src = fs.readFileSync(path.join(root, "src/i18n/locales/index.js"), "utf8");
  assert.ok(src.includes('import { P14_TRANSLATIONS } from "../p14-sentence-guide-translations";'));
  assert.ok(src.includes("P14_TRANSLATIONS[lang]"));
  assert.ok(src.includes("p14)"));
  for (const code of LANGS) {
    const jsonPath = path.join(root, `src/i18n/locales/${code}.json`);
    if (fs.existsSync(jsonPath)) {
      const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
      assert.equal(data.p14, undefined, `${code}.json 에 p14 이 이미 있음`);
    }
  }
});

console.log(`\n===== SENTENCE GUIDE PURE CHECK ${pass}/${pass + fail} PASS =====`);
if (fail) process.exit(1);
