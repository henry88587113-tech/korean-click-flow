// 2027-01-02 🏙️ 미니 서울 (Mini Seoul) v1.3.0 회귀 테스트 — 단독 앱 설치 + 따라다니는 강아지 + 강아지샵 + 소품가게
//   node qa-gate/mini-seoul-tests.mjs
//
//  ① 단독 앱 설치 — /mini-seoul/ manifest·아이콘·정적 엔트리·빌드 엔트리 생성기·[앱 설치] 버튼·홈 간판 버튼 (루트 manifest 무손상)
//  ② 이름표 통일 — 코리언클릭 타운 → 미니 서울 (Mini Seoul) (town·miniroom 헤더·안내·문 전환·공유·manifest)
//  ③ 따라다니는 강아지 — 말티즈·치와와 스프라이트 시트(5열×4행 · 발끝 지면 고정 · 걷기 프레임) · 0.35초 지연 발자국 보간 · #/town·#/miniroom 배선 · 탭 「멍! 💛」 + 무료 효과음
//  ④ 저장 하위 호환 — kcf_miniroom_v1 에 pets·activePet·petSnackCount·inventory·ownedProps 추가 (옛 세이브·깨진 값 크래시 0)
//  ⑤ 강아지샵(petshop)·소품가게(propstore) — 포털 2곳 추가(8곳) · 미니 건물 PNG · 9:16 풀블리드 JPEG 2장 · 한국어 미션 3종씩(v1.2.1 75% 채점 통과) · 입양·간식·동행·사고팔기 로직
//  ⑥ 배선 — TownPage 가게 탭(말하기 미션 | 가게)·TownShopPanel·상점 핸들러·비용 ₩0·안전 원칙
//  ⑦ SW v1.3.0 — 캐시 버전·mini-seoul 에셋 CORE·내비게이션 캐시 폴백

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import {
  TOWN_PORTALS,
  TOWN_PORTAL_MAP,
  TOWN_BUILDINGS,
  TOWN_SHOPS,
  TOWN_MAP,
} from "../src/data/townData.js";
import {
  MINIROOM_PETS,
  MINIROOM_PET_MAP,
  MINIROOM_PET_SNACK_PRICE,
  PROPSTORE_ITEMS,
  PROPSTORE_ITEM_MAP,
  propstoreSellPrice,
  MINIROOM_PET_FOLLOW_DELAY_MS,
} from "../src/data/miniroomData.js";
import * as T from "../src/lib/town.js";
import * as MR from "../src/lib/miniroom.js";
import * as P from "../src/lib/pet.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

function decodePng(file) {
  const buf = fs.readFileSync(file);
  if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  let off = 8;
  let width = 0;
  let height = 0;
  let color = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      color = data[9];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const ch = color === 6 ? 4 : color === 2 ? 3 : 1;
  const stride = width * ch;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[pos];
    pos += 1;
    const line = raw.subarray(pos, pos + stride);
    pos += stride;
    const cur = Buffer.alloc(stride);
    for (let i = 0; i < stride; i += 1) {
      const a = i >= ch ? cur[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      cur[i] = v;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  return { w: width, h: height, ch, alpha: (x, y) => (ch === 4 ? out[(y * width + x) * 4 + 3] : 255), px: (x, y, k) => out[(y * width + x) * ch + k] };
}

const jpgSize = (file) => {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 0xff) break;
    const m = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), bytes: b.length };
    i += 2 + len;
  }
  return null;
};

/* ① 단독 앱 설치 — /mini-seoul/ */
{
  const dir = "public/mini-seoul";
  ok("① public/mini-seoul/manifest.json 존재", exists(`${dir}/manifest.json`));
  let mf = null;
  try {
    mf = JSON.parse(read(`${dir}/manifest.json`));
  } catch {
    mf = null;
  }
  ok("① manifest JSON 파싱", Boolean(mf));
  ok("① manifest name = 「미니 서울 (Mini Seoul)」 · short_name = 「미니 서울」", mf && mf.name === "미니 서울 (Mini Seoul)" && mf.short_name === "미니 서울");
  ok("① manifest start_url·scope = /mini-seoul/ · display standalone", mf && mf.start_url === "/mini-seoul/" && mf.scope === "/mini-seoul/" && mf.display === "standalone");
  ok("① manifest 파스텔 크림/민트 theme_color·background_color", mf && /^#[0-9A-Fa-f]{6}$/.test(mf.theme_color) && /^#[0-9A-Fa-f]{6}$/.test(mf.background_color) && mf.theme_color.toUpperCase() === "#BFE8D4" && mf.background_color.toUpperCase() === "#FDF6E3");
  ok("① manifest icons — icon-192.png(192) · icon-512.png(512) · maskable", mf && Array.isArray(mf.icons) && mf.icons.some((i) => i.src.endsWith("icon-192.png") && i.sizes === "192x192") && mf.icons.some((i) => i.src.endsWith("icon-512.png") && i.sizes === "512x512") && mf.icons.some((i) => i.purpose === "maskable"));
  for (const [f, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["icon-maskable-512.png", 512]]) {
    const im = exists(`${dir}/${f}`) ? decodePng(path.join(ROOT, dir, f)) : null;
    ok(`① ${f} PNG ${size}×${size}`, Boolean(im) && im.w === size && im.h === size, im ? `${im.w}×${im.h}` : "없음");
  }
  ok("① manifest 아이콘 파일 모두 존재", mf.icons.every((i) => exists(path.join(dir, i.src.replace(/^\.\//, "")))));
  ok("① public/mini-seoul/index.html 정적 엔트리 — manifest 링크 + ../#/town 리다이렉트", exists(`${dir}/index.html`) && read(`${dir}/index.html`).includes('href="./manifest.json"') && read(`${dir}/index.html`).includes("../#/town"));
  ok("① 루트 public/manifest.json 무손상 — 말문클릭 그대로 · mini-seoul 언급 0", (() => {
    const root = JSON.parse(read("public/manifest.json"));
    return root.name === "말문클릭 — 한국어 회화 학습" && root.start_url === "./index.html" && root.scope === "./" && !read("public/manifest.json").includes("mini-seoul");
  })());
  ok("① 루트 index.html 의 manifest 링크 그대로(./manifest.json)", read("index.html").includes('<link rel="manifest" href="./manifest.json" />'));

  // 빌드 엔트리 생성기 — 임시 dist 로 실제 동작 확인
  ok("① scripts/gen-mini-seoul-entry.mjs 존재", exists("scripts/gen-mini-seoul-entry.mjs"));
  const genSrc = read("scripts/gen-mini-seoul-entry.mjs");
  ok("① 생성기 — <base href=../> · 자산 ./assets/ 유지 · __KCF_SW_URL__=./sw.js · #/town · 제목 미니 서울", genSrc.includes('<base href="../" />') && genSrc.includes('html.replace(/(href|src)="\\.\\/assets\\//g') && genSrc.includes("__KCF_SW_URL__") && genSrc.includes("#/town") && genSrc.includes("미니 서울 (Mini Seoul)"));
  ok("① build-esbuild.mjs 가 빌드 끝에 미니 서울 엔트리를 생성", read("scripts/build-esbuild.mjs").includes("generateMiniSeoulEntry(dist)") && read("package.json").includes("scripts/gen-mini-seoul-entry.mjs"));
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ms-entry-"));
    fs.mkdirSync(path.join(tmp, "mini-seoul"), { recursive: true });
    for (const f of ["manifest.json", "icon-192.png", "icon-512.png"]) fs.writeFileSync(path.join(tmp, "mini-seoul", f), "x");
    fs.writeFileSync(path.join(tmp, "index.html"), '<html><head><title>말문클릭</title><link rel="manifest" href="./manifest.json" /><link rel="apple-touch-icon" href="./icons/icon-192.png" /><link rel="stylesheet" href="./assets/index.css" /><meta name="theme-color" content="#2563eb" /></head><body><script src="./installux.js" defer></script><script type="module" src="./assets/main-abc.js"></script><script>\n(function () {\n try {\n   var path = location.pathname;\n   location.replace("/" + location.search + "#/x");\n } catch (e) {}\n})();\n</script></body></html>');
    let out = "";
    try {
      const mod = await import("../scripts/gen-mini-seoul-entry.mjs");
      out = fs.readFileSync(mod.generateMiniSeoulEntry(tmp), "utf8");
    } catch (e) {
      out = "";
    }
    ok("① 생성기 실행 — dist/mini-seoul/index.html 생성 · base ../ · manifest ./mini-seoul/manifest.json · __KCF_SW_URL__ · #/town", out.includes('<base href="../" />') && out.includes('./assets/main-abc.js') && out.includes('./assets/index.css') && out.includes('href="./mini-seoul/manifest.json"') && out.includes('window.__KCF_SW_URL__="./sw.js"') && out.includes("#/town") && out.includes("<title>미니 서울 (Mini Seoul)</title>"));
    ok("① 생성기 — 루트 전용 구경로 리다이렉트 스크립트 제거 · installux.js · 미니 서울 아이콘 보정", !out.includes("var path = location.pathname;") && out.includes('src="./installux.js"') && out.includes('href="./mini-seoul/icon-192.png"'));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  ok("① main.jsx — __KCF_SW_URL__ 있으면 루트 서비스워커(scope '/') 등록", src("main.jsx").includes("window.__KCF_SW_URL__") && src("main.jsx").includes("scope: '/'"));
  const BTN = src("components/pwa/MiniSeoulInstallButton.jsx");
  ok("① [앱 설치] 버튼 — beforeinstallprompt · appinstalled · standalone 판정 · iOS 안내", BTN.includes('addEventListener("beforeinstallprompt"') && BTN.includes('addEventListener("appinstalled"') && BTN.includes('display-mode: standalone') && BTN.includes("iPad|iPhone|iPod") && BTN.includes("홈 화면에 추가"));
  ok("① [앱 설치] 버튼 — Android 네이티브 prompt · iOS 3단계 안내 모달 · 닫기/Escape", BTN.includes("dp.prompt()") && BTN.includes("Safari 아래쪽 공유 버튼") && BTN.includes('data-testid="mini-seoul-install-modal"') && BTN.includes("mini-seoul-install-close") && BTN.includes('e.key === "Escape"'));
  ok("① [앱 설치] 버튼 — /mini-seoul/ 단독 설치 주소 함께 안내", BTN.includes("mini-seoul/") && BTN.includes("miniSeoulAppUrl"));
  const TOWN = src("pages/TownPage.jsx");
  const PAGE = src("pages/MiniRoomPage.jsx");
  ok("① town·miniroom 상단에 [📲 앱 설치] 버튼 배치", TOWN.includes("<MiniSeoulInstallButton />") && PAGE.includes("<MiniSeoulInstallButton />") && TOWN.includes("components/pwa/MiniSeoulInstallButton") && PAGE.includes("components/pwa/MiniSeoulInstallButton"));
  const HERO = src("components/home/VisitorCatchHero.jsx");
  ok("① 말문클릭 홈(#/) 상단에 「🏙️ 미니 서울 (Mini Seoul)」 간판 진입 버튼", HERO.includes('data-testid="catch-mini-seoul-btn"') && HERO.includes('to="/town"') && HERO.includes('t("p30.catch.miniSeoulBtn")') && HERO.indexOf("catch-mini-seoul-btn") < HERO.indexOf("home-more-panel"));
  {
    const i18n = await import("../src/i18n/p30-visitor-catch-translations.js");
    ok("① 홈 간판 문구 p30 10개 언어 채움 (미니 서울 · 빈 값 0)", i18n.P30_LANG_ORDER.every((l) => String(i18n.P30_TRANSLATIONS[l]?.catch?.miniSeoulBtn || "").trim() && String(i18n.P30_TRANSLATIONS[l]?.catch?.miniSeoulSub || "").trim()));
  }
  ok("① 홈 첫 화면(히어로) 초심플 유지 — 미니룸 카드는 여전히 접힘 패널 안", !HERO.slice(HERO.indexOf("visitor-catch-hero"), HERO.indexOf("home-more")).includes("catch-miniroom-card"));
  ok("① 홈 간판은 간판 하나 추가뿐 — 기존 주 버튼·로그인 링크 그대로", HERO.includes('data-testid="catch-play-btn"') && HERO.includes('data-testid="catch-login-link"'));
}

/* ② 이름표 통일 — 코리언클릭 타운 → 미니 서울 (Mini Seoul) */
{
  const TOWN = src("pages/TownPage.jsx");
  const PAGE = src("pages/MiniRoomPage.jsx");
  ok("② TownPage — 헤더 「🏙️ 미니 서울」 · 옛 이름 0", TOWN.includes("🏙️ 미니 서울") && !TOWN.includes("코리언클릭 타운"));
  ok("② TownPage — 문 전환 라벨 「미니 서울 (Mini Seoul)」 · 지도 alt 「미니 서울 마을 지도」", TOWN.includes('label: "미니 서울 (Mini Seoul)"') && TOWN.includes('alt="미니 서울 마을 지도"'));
  ok("② MiniRoomPage — 문 전환 라벨·안내·바로가기 모두 미니 서울 · 옛 이름 0", PAGE.includes('label: "미니 서울 (Mini Seoul)"') && PAGE.includes("미니 서울 (Mini Seoul)이에요!") && PAGE.includes("🏙️ 미니 서울 (Mini Seoul) 바로 가기") && !PAGE.includes("코리언클릭 타운"));
  ok("② 도토리/🌰/acorn 잔존 0 (새 파일 포함)", ["pages/TownPage.jsx", "pages/MiniRoomPage.jsx", "components/town/TownShopPanel.jsx", "components/pwa/MiniSeoulInstallButton.jsx", "lib/pet.js", "data/miniroomData.js"].every((f) => !/도토리|🌰|acorn/i.test(src(f))));
  ok("② manifest·홈 간판·앱 이름 모두 미니 서울 (Mini Seoul)", read("public/mini-seoul/manifest.json").includes("미니 서울 (Mini Seoul)") && src("components/home/VisitorCatchHero.jsx").includes("p30.catch.miniSeoulBtn"));
}

/* ③ 따라다니는 강아지 — 스프라이트 시트 · 0.35초 지연 보간 · 배선 · 탭 「멍! 💛」 */
{
  ok("③ 강아지 2종 — 말티즈(maltese) · 치와와(chihuahua)", MINIROOM_PETS.length === 2 && MINIROOM_PET_MAP.maltese && MINIROOM_PET_MAP.chihuahua);
  ok("③ 말티즈 — 하얀 복슬 · 분홍 리본 · 빨간 볼 설명 · 치와와 — 갈색·크림 큰 귀", /하얀|복슬/.test(MINIROOM_PET_MAP.maltese.desc) && /리본/.test(MINIROOM_PET_MAP.maltese.desc) && /볼/.test(MINIROOM_PET_MAP.maltese.desc) && /큰 귀/.test(MINIROOM_PET_MAP.chihuahua.desc) && /똘망/.test(MINIROOM_PET_MAP.chihuahua.desc));
  ok("③ 강아지 가격은 🍚 쌀알(30·40) · 간식 5🍚 · 현금 0", MINIROOM_PET_MAP.maltese.price === 30 && MINIROOM_PET_MAP.chihuahua.price === 40 && MINIROOM_PET_SNACK_PRICE === 5);
  ok("③ 따라오기 지연 350ms 상수 공유", MINIROOM_PET_FOLLOW_DELAY_MS === 350 && P.PET_FOLLOW_DELAY_MS === 350);
  ok("③ 스프라이트 생성 스크립트 보관(₩0 · 코드 드로잉 재현 가능)", exists("scripts/gen_pet_sprites.py") && read("scripts/gen_pet_sprites.py").includes("sprite-pet-maltese.png") && read("scripts/gen_pet_sprites.py").includes("sprite-pet-chihuahua.png") && read("scripts/gen_pet_sprites.py").includes("GROUND = H - 1"));
  for (const pet of MINIROOM_PETS) {
    const file = path.join(ROOT, "public/miniroom", pet.sprite);
    const im = exists(`public/miniroom/${pet.sprite}`) ? decodePng(file) : null;
    ok(`③ ${pet.id} 스프라이트 시트 PNG 640×736 (5열×4행 · 128×184 프레임)`, Boolean(im) && im.w === 640 && im.h === 736, im ? `${im.w}×${im.h}` : "없음");
    if (!im) continue;
    const A = (row, col, lx, ly) => im.alpha(col * 128 + lx * 4 + 1, row * 184 + ly * 4 + 1) > 40;
    let feetOk = true;
    let nonEmpty = true;
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        let low = -1;
        let count = 0;
        for (let ly = 0; ly < 46; ly += 1) for (let lx = 0; lx < 32; lx += 1) if (A(row, col, lx, ly)) { low = Math.max(low, ly); count += 1; }
        if (low !== 45) feetOk = false;
        if (count < 120) nonEmpty = false;
      }
    }
    ok(`③ ${pet.id} 모든 20프레임 — 발끝(최하단 불투명 줄)이 지면선 y=45 에 고정`, feetOk);
    ok(`③ ${pet.id} 모든 20프레임 — 비어 있지 않은 도트 그림`, nonEmpty);
    const sig = (row, col) => {
      let h = 0;
      for (let ly = 22; ly < 46; ly += 1) for (let lx = 0; lx < 32; lx += 1) if (A(row, col, lx, ly)) h = (h * 31 + lx * 47 + ly * 13 + im.px(col * 128 + lx * 4, row * 184 + ly * 4, 0)) % 1000003;
      return h;
    };
    const walks = [1, 2, 3, 4].map((c) => sig(0, c));
    ok(`③ ${pet.id} 앞모습 걷기 4프레임 — idle 과 다르고 4프레임이 모두 다르다(다리 교대)`, new Set(walks).size === 4 && walks.every((v) => v !== sig(0, 0)));
    const back = [1, 2, 3, 4].map((c) => sig(1, c));
    ok(`③ ${pet.id} 뒷모습도 걷기 4프레임이 서로 다르다`, new Set(back).size === 4);
    const leftSide = [0, 1, 2, 3, 4].map((c) => sig(2, c));
    const rightSide = [0, 1, 2, 3, 4].map((c) => sig(3, c));
    ok(`③ ${pet.id} 옆모습 — 왼쪽 행과 오른쪽 행이 서로 다르다(오른쪽은 좌우 반전)`, leftSide.every((v, i) => v !== rightSide[i]));
    // 걷기 프레임에서 발이 실제로 들린다 (row 0: 한쪽 발이 지면에서 떨어짐)
    const liftedInWalk = [1, 2, 3, 4].some((c) => {
      let lowL = -1;
      let lowR = -1;
      for (let ly = 38; ly <= 45; ly += 1) {
        for (let lx = 6; lx <= 15; lx += 1) if (A(0, c, lx, ly)) lowL = Math.max(lowL, ly);
        for (let lx = 16; lx <= 25; lx += 1) if (A(0, c, lx, ly)) lowR = Math.max(lowR, ly);
      }
      return lowL !== lowR;
    });
    ok(`③ ${pet.id} 걷기 프레임에서 두 앞발이 서로 다른 높이(한 발 들림)`, liftedInWalk);
  }

  // 순수 로직 — 발자국 보간·지연
  let trail = P.seedTrail(10, 10, "down", 0);
  for (let i = 1; i <= 20; i += 1) trail = P.pushTrail(trail, 10 + i * 0.5, 10, "right", i * 50);
  const s850 = P.sampleTrail(trail, 850);
  ok("③ sampleTrail — 0.35초 전 시점을 선형 보간 (t=850 → 주인 t=500 자리 x=15)", s850 && Math.abs(s850.x - 15) < 0.01 && s850.moving === true, JSON.stringify(s850));
  const s1350 = P.sampleTrail(trail, 1350);
  ok("③ sampleTrail — 지연이 끝나면 주인 옆(오른쪽을 보면 x-5.5)에 앉아 멈춘다 (x=14.5 · moving false)", s1350 && Math.abs(s1350.x - 14.5) < 0.01 && Math.abs(s1350.y - 11.1) < 0.01 && s1350.moving === false, JSON.stringify(s1350));
  ok("③ sampleTrail — 멈출 때 주인과 겹치지 않게 옆 5.5% 오프셋(방향별)", P.PET_SETTLE_OFFSET === 5.5 && P.sampleTrail([{ x: 50, y: 50, dir: "down", t: 0 }], 1000).x === 44.5 && P.sampleTrail([{ x: 50, y: 50, dir: "down", t: 0 }], 1000).y === 51.1 && P.sampleTrail([{ x: 50, y: 50, dir: "up", t: 0 }], 1000).x === 55.5 && P.sampleTrail([{ x: 50, y: 50, dir: "left", t: 0 }], 1000).x === 55.5 && P.sampleTrail([{ x: 50, y: 50, dir: "right", t: 0 }], 1000).x === 44.5);
  ok("③ sampleTrail — 빈 트레일은 null · 첫 점 전은 첫 점 옆(오프셋 적용)", P.sampleTrail([], 1000) === null && P.sampleTrail(trail, 100).x === 4.5 && Math.abs(P.sampleTrail(trail, 100).y - 11.1) < 0.01);
  const sameTrail = P.pushTrail(trail, 20, 10, "right", 1050);
  ok("③ pushTrail — 거의 같은 자리(0.04% 미만)는 새 점을 찍지 않는다", sameTrail.length === trail.length);
  const jumped = P.pushTrail(trail, 80, 90, "down", 2000);
  ok("③ pushTrail — 문 밖 스폰처럼 멀리 건너뛰면 순간이동으로 보고 발자국 새로 시작", jumped.length === 1 && jumped[0].x === 80 && jumped[0].y === 90);
  ok("③ pushTrail — 오래된 발자국 정리(최대 160개 · 2초 이전 제거)", (() => {
    let t = P.seedTrail(0, 0, "down", 0);
    for (let i = 1; i < 400; i += 1) t = P.pushTrail(t, i * 0.5, 0, "right", i * 10);
    return t.length <= P.PET_TRAIL_MAX && t[t.length - 1].t - t[1].t <= P.PET_TRAIL_KEEP_MS;
  })());
  ok("③ petWidthPct — 주인 프레임 너비의 0.86배(원근 비례)", P.petWidthPct(5) === 4.3 && P.petWidthPct(15) === 12.9 && P.petWidthPct(0) === 0);
  ok("③ petWidthPct — 잘못된 값은 0 (NaN 방어)", P.petWidthPct("abc") === 0 && P.petWidthPct(null) === 0);

  // 배선 — town
  const TOWN = src("pages/TownPage.jsx");
  ok("③ TownPage — 주인 발자국 기록(paintChar → pushTrail) · 강아지 rAF(sampleTrail 0.35초)", TOWN.includes("pushTrail(petTrailRef.current, x, y, dirRef.current, t)") && TOWN.includes("sampleTrail(petTrailRef.current, now, PET_FOLLOW_DELAY_MS)"));
  ok("③ TownPage — 강아지 DOM(testid town-pet · town-pet-btn · town-pet-sprite · town-pet-shadow · town-pet-pop) + 스프라이트 적용", ["town-pet", "town-pet-btn", "town-pet-sprite", "town-pet-shadow", "town-pet-pop"].every((id) => TOWN.includes(`data-testid="${id}"`)) && TOWN.includes("applySpriteFrame(petSpriteRef.current, s.dir, col)") && TOWN.includes("applyShadowScale(petShadowRef.current, col)"));
  ok("③ TownPage — 강아지도 y 깊이 정렬(townZFor) · 원근 크기(townCharWidthPct→petWidthPct) · 타원 접지 그림자", TOWN.includes("el.style.zIndex = String(townZFor(s.y) + 1)") && TOWN.includes("petWidthPct(townCharWidthPct(s.y))") && TOWN.includes("town-pet-shadow"));
  ok("③ TownPage — 강아지 탭 「멍! 💛」 + 무료 효과음 bark · 음소거 존중(playSfx)", TOWN.includes("멍! 💛") && TOWN.includes('sfx("bark")') && TOWN.includes("onPetTap"));
  ok("③ TownPage — 문 밖으로 나오면 발자국 새로 시작(seedTrail)", TOWN.includes("petTrailRef.current = seedTrail(ex.x, ex.y") && TOWN.includes("petTrailRef.current = seedTrail(posRef.current.x, posRef.current.y, dirRef.current, t)"));
  // 배선 — miniroom
  const STAGE = src("components/miniroom/MiniRoomStage.jsx");
  const PAGE = src("pages/MiniRoomPage.jsx");
  ok("③ MiniRoomStage — pet prop · 발자국 기록 · 강아지 rAF · 원근 스케일 · 깊이 정렬", STAGE.includes("pet = null") && STAGE.includes("pushTrail(petTrailRef.current, x, y, dirRef.current, t)") && STAGE.includes("sampleTrail(petTrailRef.current, now, PET_FOLLOW_DELAY_MS)") && STAGE.includes("miniroomPerspectiveScale(s.y)") && STAGE.includes("miniroomZFor(s.y)"));
  ok("③ MiniRoomStage — 강아지 DOM(testid miniroom-pet · miniroom-pet-btn · miniroom-pet-sprite · miniroom-pet-shadow · miniroom-pet-pop)", ["miniroom-pet", "miniroom-pet-btn", "miniroom-pet-sprite", "miniroom-pet-shadow", "miniroom-pet-pop"].every((id) => STAGE.includes(`data-testid="${id}"`)));
  ok("③ MiniRoomStage — 강아지 탭 「멍! 💛」 + 무료 효과음 bark", STAGE.includes("멍! 💛") && STAGE.includes('playSfx("bark")') && STAGE.includes("handlePetTap"));
  ok("③ 짧은 폰(높이 720px 이하) — 가게 탭 아래로 말풍선을 내려 결과 카드·탭·말풍선이 겹치지 않는다", TOWN.includes('.kcf-rp-top[data-top-offset="104"] { top: calc(100px + env(safe-area-inset-top, 0px)) !important; }') && src("components/town/TownRoleplay.jsx").includes("data-top-offset={topOffset}"));
  ok("③ MiniRoomPage — 동행 강아지(activePetDef)를 무대에 전달", PAGE.includes("const activePetDef = isOwn && state.activePet") && PAGE.includes("pet={activePetDef}"));
  ok("③ miniroomSfx — Web Audio 합성 「멍!」 bark 효과음 추가(외부 음원 0)", src("lib/miniroomSfx.js").includes('case "bark":') && src("lib/miniroomSfx.js").includes("tone(c, { freq: 520, freqEnd: 280"));
}

/* ④ 저장 하위 호환 — kcf_miniroom_v1 확장 필드 */
{
  const s0 = MR.defaultState();
  ok("④ defaultState — pets [] · activePet null · petSnackCount 0 · inventory {} · ownedProps [] 추가", Array.isArray(s0.pets) && s0.pets.length === 0 && s0.activePet === null && s0.petSnackCount === 0 && s0.inventory && Object.keys(s0.inventory).length === 0 && Array.isArray(s0.ownedProps) && s0.ownedProps.length === 0);
  ok("④ 기존 필드(쌀알 30 · 웰컴 소품 3 · 레벨) 그대로", s0.rice === 30 && s0.owned.length === 3 && s0.placed.length === 3 && s0.char === "char-hanbok");
  const oldSave = { v: 1, rice: 55, lifetime: 120, owned: ["plant", "cushion", "ramen"], placed: [{ id: "plant", x: 20, y: 64 }], message: "안녕", char: "char-hoodie", townLog: [] };
  const mig = MR.normalizeState(oldSave);
  ok("④ 옛 세이브(새 필드 없음) → 크래시 0 · 새 필드는 안전한 기본값으로 채움", mig.rice === 55 && mig.lifetime === 120 && mig.char === "char-hoodie" && Array.isArray(mig.pets) && mig.pets.length === 0 && mig.activePet === null && mig.petSnackCount === 0 && mig.ownedProps.length === 0);
  const broken = MR.normalizeState({
    rice: 10,
    lifetime: 10,
    pets: ["maltese", "dragon", "maltese"],
    activePet: "dragon",
    petSnackCount: -9,
    inventory: { mug: 2, keyring: "x", bogus: 5, sticker: -1 },
    ownedProps: ["mug", "bogus", 42],
  });
  ok("④ normalizeState — 깨진 pets·activePet 정리(없는 강아지·중복 제거 · 입양 안 한 동행 해제)", broken.pets.join(",") === "maltese" && broken.activePet === null);
  ok("④ normalizeState — petSnackCount 음수 0 · inventory 유효 소품만 · ownedProps 동기화", broken.petSnackCount === 0 && broken.inventory.mug === 2 && broken.inventory.keyring === undefined && broken.inventory.bogus === undefined && broken.inventory.sticker === undefined && broken.ownedProps.join(",") === "mug");
  ok("④ normalizeState(null) 안전 · save/load 라운드트립에 새 필드 포함", MR.normalizeState(null).pets.length === 0 && (() => {
    const mem = new Map();
    const st = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
    const adopted = MR.adoptPet({ ...s0, rice: 100 }, "chihuahua").state;
    MR.saveMiniroomState(adopted, st);
    const back = MR.loadMiniroomState(st);
    return back.pets.join(",") === "chihuahua" && back.activePet === "chihuahua" && back.rice === 60;
  })());
}

/* ⑤ 강아지샵 · 소품가게 — 포털·건물·에셋·미션·로직 */
{
  ok("⑤ 포털 8곳 — petshop · propstore 추가", TOWN_PORTALS.length === 8 && TOWN_PORTAL_MAP.petshop && TOWN_PORTAL_MAP.propstore);
  ok("⑤ 강아지샵 포털 — 🐶 강아지샵 · 소품가게 포털 — 🛍️ 소품가게", TOWN_PORTAL_MAP.petshop.emoji === "🐶" && TOWN_PORTAL_MAP.petshop.name === "강아지샵" && TOWN_PORTAL_MAP.propstore.emoji === "🛍️" && TOWN_PORTAL_MAP.propstore.name === "소품가게");
  ok("⑤ 새 포털 좌표·배지·문·출구 — 지도 0~100% 안 · 걷기 범위 안", [TOWN_PORTAL_MAP.petshop, TOWN_PORTAL_MAP.propstore].every((p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100 && p.badge && p.door && p.exit && p.r > 0 && p.exit.x >= 5 && p.exit.x <= 95 && p.exit.y >= 6 && p.exit.y <= 96));
  ok("⑤ 기존 건물 6곳과 겹치지 않게 빈 터에 배치 — 새 포털 트리거가 다른 건물 블록 안이 아니다", [TOWN_PORTAL_MAP.petshop, TOWN_PORTAL_MAP.propstore].every((p) => !T.pointBlocked(p.x, p.y)) && T.TOWN_BLOCKS.some((b) => b.id === "petshop") && T.TOWN_BLOCKS.some((b) => b.id === "propstore"));
  ok("⑤ 미니 건물 PNG 2장(town-shop-petshop.png · town-shop-propstore.png) 존재 · 지도 안 좌표", TOWN_SHOPS.length === 2 && TOWN_SHOPS.every((s) => exists(`public/miniroom/${s.img}`) && s.box.left >= 0 && s.box.top >= 0 && s.box.left + s.box.w <= 100 && s.box.top + s.box.h <= 100 && s.baseY > 0));
  for (const s of TOWN_SHOPS) {
    const buf = exists(`public/miniroom/${s.img}`) ? fs.readFileSync(path.join(ROOT, "public/miniroom", s.img)) : null;
    const isPng = Boolean(buf) && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e;
    const w = isPng ? buf.readUInt32BE(16) : 0;
    const h = isPng ? buf.readUInt32BE(20) : 0;
    ok(`⑤ ${s.img} PNG 투명 배경(팔레트+tRNS) · 가로 300px 이상`, isPng && w >= 300 && h >= 300 && buf.includes(Buffer.from("tRNS")), isPng ? `${w}×${h}` : "없음");
  }
  // 미니 건물이 기존 건물 그림과 크게 겹치지 않는다 (기존 블록 rect 와 겹침 면적 0)
  ok("⑤ 미니 건물 상자(box)가 기존 건물 6곳 블록과 겹치지 않는다", (() => {
    const rects = T.TOWN_BLOCKS.filter((b) => b.kind === "rect" && ["school", "conv", "hospital", "cafe", "bank", "home"].includes(b.id));
    for (const sh of TOWN_SHOPS) {
      const x1 = sh.box.left, x2 = sh.box.left + sh.box.w, y1 = sh.box.top, y2 = sh.box.top + sh.box.h;
      for (const r of rects) {
        const ox = Math.min(x2, r.x2) - Math.max(x1, r.x1);
        const oy = Math.min(y2, r.y2) - Math.max(y1, r.y1);
        if (ox > 0 && oy > 0) return false;
      }
    }
    return true;
  })());
  // 풀블리드 실내 2장
  for (const id of ["petshop", "propstore"]) {
    const f = `full-${id}.jpg`;
    const sz = exists(`public/miniroom/${f}`) ? jpgSize(path.join(ROOT, "public/miniroom", f)) : null;
    ok(`⑤ ${f} 9:16(720×1280) JPEG · 150~350KB`, Boolean(sz) && sz.w === 720 && sz.h === 1280 && sz.bytes >= 150 * 1024 && sz.bytes <= 350 * 1024, sz ? `${sz.w}×${sz.h} ${Math.round(sz.bytes / 1024)}KB` : "없음");
    ok(`⑤ TOWN_BUILDINGS.${id}.full = ${f} · shop = ${id}`, TOWN_BUILDINGS[id] && TOWN_BUILDINGS[id].full === f && TOWN_BUILDINGS[id].shop === id);
    const b = TOWN_BUILDINGS[id];
    ok(`⑤ ${id} — NPC 이름·첫 인사·한국어 미션 3종`, Boolean(b.npcName && b.greet && Array.isArray(b.scenarios) && b.scenarios.length === 3));
    ok(`⑤ ${id} — 상황 id 중복 0 · 제목·힌트·NPC 대사·모델·응답 있음`, new Set(b.scenarios.map((s) => s.id)).size === 3 && b.scenarios.every((s) => s.title && s.hint && s.npc && s.model && s.reply));
    for (const sc of b.scenarios) {
      ok(`⑤ ${id}/${sc.id} — 보기 3개 · 정답 보기 정확히 1개`, Array.isArray(sc.choices) && sc.choices.length === 3 && sc.choices.filter((c) => c.ok).length === 1);
      ok(`⑤ ${id}/${sc.id} — 모범 문장은 v1.2.1 채점 통과 (일치율 75%+ · 신뢰도 0.55+)`, T.judgeReply(sc, sc.model).ok === true && T.judgeReply(sc, sc.model, { confidence: 0.8 }).ok === true, sc.model);
      ok(`⑤ ${id}/${sc.id} — 보기 판정 일치 · 정답 보기는 신뢰도 낮아도 unclear만(오답 아님)`, sc.choices.every((c) => T.judgeReply(sc, c.text).ok === Boolean(c.ok)) && (() => {
        const good = sc.choices.find((c) => c.ok);
        const j = T.judgeReply(sc, good.text, { confidence: 0.2 });
        return j.reason === "unclear" && j.ok === false;
      })());
    }
  }
  ok("⑤ 강아지샵 미션 — 「귀여워요!」·「간식 하나 주세요.」·「산책 가자!」", TOWN_BUILDINGS.petshop.scenarios[0].model === "귀여워요!" && TOWN_BUILDINGS.petshop.scenarios[1].model === "간식 하나 주세요." && TOWN_BUILDINGS.petshop.scenarios[2].model === "산책 가자!");
  ok("⑤ 소품가게 미션 — 「이거 얼마예요?」·「조금 깎아 주세요.」·「이거 팔고 싶어요.」", TOWN_BUILDINGS.propstore.scenarios[0].model === "이거 얼마예요?" && TOWN_BUILDINGS.propstore.scenarios[1].model === "조금 깎아 주세요." && TOWN_BUILDINGS.propstore.scenarios[2].model === "이거 팔고 싶어요.");
  ok("⑤ 강아지샵 — '귀엽네' 같은 비슷한 칭찬도 75% 규칙대로 · '오늘 날씨가 좋아요'는 오답", !T.judgeReply(TOWN_BUILDINGS.petshop.scenarios[0], "오늘 날씨가 좋아요.").ok && !T.judgeReply(TOWN_BUILDINGS.petshop.scenarios[1], "강아지가 많아요.").ok && !T.judgeReply(TOWN_BUILDINGS.propstore.scenarios[1], "간식 하나 주세요.").ok);

  // 입양 · 간식 · 동행 로직
  const s = MR.defaultState();
  const poor = MR.adoptPet(s, "chihuahua");
  ok("⑤ 입양 — 쌀알이 모자라면 불가(poor) · 상태 불변", poor.ok === false && poor.reason === "poor" && poor.state.rice === 30);
  const ad = MR.adoptPet({ ...s, rice: 70 }, "maltese");
  ok("⑤ 입양 — 30🍚 차감 · pets 에 추가 · 처음 입양한 강아지가 바로 동행(activePet)", ad.ok === true && ad.state.rice === 40 && ad.state.pets.join(",") === "maltese" && ad.state.activePet === "maltese" && ad.state.lifetime === s.lifetime);
  const ad2 = MR.adoptPet(ad.state, "maltese");
  ok("⑤ 이미 입양한 강아지는 다시 입양 불가(owned)", ad2.ok === false && ad2.reason === "owned");
  const ad3 = MR.adoptPet({ ...ad.state, rice: 60 }, "chihuahua");
  ok("⑤ 두 번째 입양 — 40🍚 차감 · 동행은 기존 말티즈 유지", ad3.ok === true && ad3.state.rice === 20 && ad3.state.pets.join(",") === "maltese,chihuahua" && ad3.state.activePet === "maltese");
  const sw = MR.setActivePet(ad3.state, "chihuahua");
  ok("⑤ 동행 선택 — 입양한 강아지로 변경 · 해제(null) 가능 · 입양 안 한 강아지는 불가", sw.ok && sw.state.activePet === "chihuahua" && MR.setActivePet(ad3.state, null).state.activePet === null && MR.setActivePet(ad3.state, "maltese").state.activePet === "maltese" && MR.setActivePet(ad3.state, "dragon").ok === false);
  const sn = MR.buyPetSnack({ ...ad.state, rice: 12 }, 1);
  ok("⑤ 간식 구매 — 5🍚 차감 · petSnackCount +1 · 쌀알 부족 방어", sn.ok && sn.state.rice === 7 && sn.state.petSnackCount === 1 && MR.buyPetSnack({ ...ad.state, rice: 4 }).ok === false);
  const fed = MR.feedPetSnack(sn.state);
  ok("⑤ 간식 주기 — 간식 1개 소모 · 없으면 불가(empty)", fed.ok && fed.state.petSnackCount === 0 && MR.feedPetSnack(fed.state).ok === false && MR.feedPetSnack(fed.state).reason === "empty");

  // 소품가게 사고팔기
  ok("⑤ 소품가게 진열대 7종 — 서울 머그컵·키링·스티커·엽서·강아지 목도리·강아지 모자·남산 스노우볼", PROPSTORE_ITEMS.length === 7 && PROPSTORE_ITEMS.every((it) => it.id && it.name && it.price > 0 && it.emoji) && PROPSTORE_ITEM_MAP.doghat && PROPSTORE_ITEM_MAP.mug && PROPSTORE_ITEM_MAP.snowglobe);
  ok("⑤ 되팔기 회수 = 산 가격의 60% (버림 · 최소 1🍚) — 사고팔기 반복 이득 0(사행성 0)", PROPSTORE_ITEMS.every((it) => propstoreSellPrice(it) === Math.max(1, Math.floor(it.price * 0.6)) && propstoreSellPrice(it) < it.price) && propstoreSellPrice(PROPSTORE_ITEM_MAP.mug) === 9 && propstoreSellPrice(PROPSTORE_ITEM_MAP.snowglobe) === 21);
  const buy = MR.buyPropstoreItem({ ...s, rice: 50, lifetime: 50 }, "mug");
  ok("⑤ 소품 사기 — 15🍚 차감(누적 지식 점수 그대로) · inventory{mug:1} · ownedProps [mug]", buy.ok && buy.state.rice === 35 && buy.state.lifetime === 50 && buy.state.inventory.mug === 1 && buy.state.ownedProps.join(",") === "mug" && MR.inventoryCount(buy.state, "mug") === 1);
  const buy2 = MR.buyPropstoreItem(buy.state, "mug");
  ok("⑤ 같은 소품 두 번째 구매 — inventory{mug:2} · ownedProps 중복 없음", buy2.ok && buy2.state.inventory.mug === 2 && buy2.state.ownedProps.join(",") === "mug" && buy2.state.rice === 20);
  const buyPoor = MR.buyPropstoreItem({ ...s, rice: 5 }, "mug");
  ok("⑤ 쌀알이 모자라면 사기 불가(poor) · 상태 불변", buyPoor.ok === false && buyPoor.reason === "poor" && buyPoor.state.rice === 5);
  const sell = MR.sellPropstoreItem(buy2.state, "mug");
  ok("⑤ 되팔기 — 쌀알 +9 회수 · inventory{mug:1} · ownedProps 유지 · 누적 지식 점수 불변", sell.ok && sell.amount === 9 && sell.state.rice === 29 && sell.state.inventory.mug === 1 && sell.state.ownedProps.join(",") === "mug" && sell.state.lifetime === 50);
  const sell2 = MR.sellPropstoreItem(sell.state, "mug");
  ok("⑤ 마지막 하나까지 되팔면 inventory·ownedProps 에서 제거 · 없는 소품은 불가(empty)", sell2.ok && sell2.state.inventory.mug === undefined && sell2.state.ownedProps.length === 0 && MR.sellPropstoreItem(sell2.state, "mug").reason === "empty" && sell2.state.rice === 38);
  ok("⑤ 유저 간 거래 없음 — 송금·선물·거래 기능 없음(로직)", !/transfer|gift|trade|sendRice|송금|선물하기|거래하기/i.test(src("lib/miniroom.js") + src("components/town/TownShopPanel.jsx")));
}

/* ⑥ 배선 — 가게 탭 · TownShopPanel · 핸들러 · 안전 원칙 */
{
  const TOWN = src("pages/TownPage.jsx");
  const SHOP = src("components/town/TownShopPanel.jsx");
  ok("⑥ TownPage — 풀블리드 가게 건물이면 [🎤 말하기 미션 | 가게] 탭 오버레이", TOWN.includes('data-testid="town-shop-tabs"') && TOWN.includes('data-testid="town-shop-tab-mission"') && TOWN.includes('data-testid="town-shop-tab-store"') && TOWN.includes("🎤 말하기 미션") && TOWN.includes('fullInside.shop === "petshop" ? "🐶 입양·간식" : "🛍️ 사고팔기"'));
  ok("⑥ TownPage — 미션 탭은 TownRoleplay(topOffset 104 · v1.2.0/v1.2.1 그대로) · 가게 탭은 TownShopPanel", TOWN.includes("topOffset={104}") && TOWN.includes("<TownShopPanel") && TOWN.includes("<TownRoleplay") && TOWN.includes("shopTab === \"mission\""));
  ok("⑥ TownPage — 상점 핸들러 — 입양·동행·간식구매·간식주기·사기·되팔기 모두 stateRef 반영 + townLog 기록", ["adoptPet(", "setActivePet(", "buyPetSnack(", "feedPetSnack(", "buyPropstoreItem(", "sellPropstoreItem(", "addTownLog("].every((fn) => TOWN.includes(fn)) && TOWN.includes('sfx("bark")'));
  ok("⑥ TownPage — 지도에 미니 건물 2장(TOWN_SHOPS.map → town-shop-petshop/propstore) · y 깊이 정렬", TOWN.includes("TOWN_SHOPS.map") && TOWN.includes("data-testid={`town-shop-${s.id}`}") && TOWN.includes("zIndex: townZFor(s.baseY)"));
  ok("⑥ TownPage — 조이스틱은 오른쪽 아래(왼쪽 아래 강아지샵 건물·간판을 가리지 않는다)", TOWN.includes('<WalkJoystick onChange={onJoystick} className="absolute bottom-2 right-2 z-[6000]" />') && !TOWN.includes("bottom-2 left-2"));
  ok("⑥ TownPage — 가게 포털 입장 시 기본 탭은 말하기 미션 · 나오면 초기화", TOWN.includes('setShopTab("mission")') && TOWN.includes("setShopNote(\"\")"));
  ok("⑥ TownShopPanel — 강아지샵 UI (petshop-ui · petshop-pet- · petshop-adopt- · petshop-walk- · petshop-active- · petshop-walk-off · petshop-buy-snack · petshop-feed-snack · petshop-snack-count)", ["petshop-ui", "petshop-pets", "petshop-snack", "petshop-snack-count", "petshop-buy-snack", "petshop-feed-snack", "petshop-walk-off"].every((id) => SHOP.includes(`data-testid="${id}"`)) && SHOP.includes("data-testid={`petshop-pet-${pet.id}`}") && SHOP.includes("data-testid={`petshop-adopt-${pet.id}`}") && SHOP.includes("data-testid={`petshop-walk-${pet.id}`}") && SHOP.includes("data-testid={`petshop-active-${pet.id}`}"));
  ok("⑥ TownShopPanel — 소품가게 UI (propstore-ui · propstore-items · propstore-item- · prop-buy- · prop-sell- · propstore-owned-total)", ["propstore-ui", "propstore-items", "propstore-owned-total"].every((id) => SHOP.includes(`data-testid="${id}"`)) && SHOP.includes("data-testid={`propstore-item-${it.id}`}") && SHOP.includes("data-testid={`prop-buy-${it.id}`}") && SHOP.includes("data-testid={`prop-sell-${it.id}`}") && SHOP.includes("propstoreSellPrice(it)"));
  ok("⑥ TownShopPanel — 점주 말풍선 + 듣기(speakKorean · ₩0) + 버튼 접기/펼치기 · 안내 한 줄(town-shop-note)", SHOP.includes('data-testid="town-shop-greet"') && SHOP.includes('data-testid="town-shop-listen"') && SHOP.includes("speakKorean(building.greet, 1)") && SHOP.includes('data-testid="town-shop-note"') && SHOP.includes("TOWN_SAFETY_LINE"));
  ok("⑥ TownShopPanel — 입양/간식/사기/되팔기 쌀알 부족이면 버튼 비활성(가짜 구매 0)", SHOP.includes("disabled={poor}") && SHOP.includes("disabled={rice < MINIROOM_PET_SNACK_PRICE}") && SHOP.includes("disabled={have <= 0}") && SHOP.includes("disabled={snacks <= 0 || !activePet}"));
  const files = {
    "pages/TownPage.jsx": TOWN,
    "components/town/TownShopPanel.jsx": SHOP,
    "components/pwa/MiniSeoulInstallButton.jsx": src("components/pwa/MiniSeoulInstallButton.jsx"),
    "lib/pet.js": src("lib/pet.js"),
    "lib/miniroom.js": src("lib/miniroom.js"),
    "data/miniroomData.js": src("data/miniroomData.js"),
    "data/townData.js": src("data/townData.js"),
  };
  const joined = Object.values(files).join("\n");
  ok("⑥ 서버 호출·유료 API 0 (firebase·fetch·gemini 등 없음)", !/firebase|firestore|setDoc\(|addDoc\(|getDocs\(|collection\(|generativelanguage|openai|gemini|fetch\(/i.test(joined));
  ok("⑥ 현금 결제·구독·환전·현금가격 UI 0", !/stripe|checkout|결제하기|구독하기|충전하기|환전하기|priceKRW/i.test(joined));
  ok("⑥ 이메일·전화번호 하드코딩 0", !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(joined) && !/010-\d{4}-\d{4}/.test(joined));
  ok("⑥ 금지어 0 (e스포츠·국가공인·취업 보장·누구나 무료·과금 0원)", !/e스포츠|국가공인|취업\s*보장|누구나\s*무료|과금\s*0원/.test(joined));
  ok("⑥ 비현금 안내 — 쌀알은 무료 포인트 · 사고팔기는 NPC 가게와만", SHOP.includes("NPC 가게와만 사고팔아요") && src("data/townData.js").includes("현금·상품권으로 전환되지 않아요"));
  ok("⑥ public/miniroom PNG 총 용량 3MB 미만 유지(정적 에셋 · 추가 비용 ₩0)", (() => {
    const dir = path.join(ROOT, "public/miniroom");
    const total = fs.readdirSync(dir).filter((f) => f.endsWith(".png")).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
    return total < 3 * 1024 * 1024;
  })());
}

/* ⑦ SW v1.3.0 */
{
  const SW = read("public/sw.js");
  ok("⑦ SW 캐시 malmunclick-v1.3.0", SW.includes("const CACHE = 'malmunclick-v1.3.0';"));
  ok("⑦ SW CORE — mini-seoul/ · mini-seoul/manifest.json · 아이콘 포함", SW.includes("'./mini-seoul/'") && SW.includes("'./mini-seoul/manifest.json'") && SW.includes("'./mini-seoul/icon-192.png'") && SW.includes("'./mini-seoul/icon-512.png'"));
  ok("⑦ SW — 화면 이동은 캐시에 있는 같은 주소(./mini-seoul/)를 먼저, 없으면 index.html 폴백", SW.includes("caches.match(req).then((hit) => hit || caches.match('./index.html'))"));
  ok("⑦ SW v1.3.0 변경 주석 — 단독 앱 설치·강아지·강아지샵·소품가게·malmunclick-v1.3.0", SW.includes("(v1.3.0)") && SW.includes("미니 서울 (Mini Seoul)") && SW.includes("강아지샵") && SW.includes("소품가게") && SW.includes("0.35초") && SW.includes("malmunclick-v1.3.0"));
  ok("⑦ SW — 이전 버전(v1.2.1) 주석 보존", SW.includes("(v1.2.1)") && SW.includes("깐깐"));
  ok("⑦ SW — 강아지·가게 정적 파일은 기존 네트워크 우선 캐시 경로(같은 출처 GET)로 자동 캐시", SW.includes("그 밖의 같은 출처 GET") && SW.includes("cachePut(req, res.clone())"));
}

if (fails.length) {
  console.log(`\n🏙️ 미니 서울 v1.3.0 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🏙️ 미니 서울 v1.3.0 회귀 테스트: ${pass}/${pass} PASS`);
