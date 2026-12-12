import React, { forwardRef, useImperativeHandle, useRef } from "react";

// 실제 학생증 렌더러: 확정된 SVG 디자인(1020×642)을 snapshot 데이터로만 렌더링.
// SAMPLE 워터마크 없음 / 임의 입력 필드 없음 / 디자인 좌표 수정 UI 없음.
// 미리보기·PNG·PDF·인쇄 동일 렌더 트리. 좌표는 잠금(HIGH_RES_DEFAULT_LAYOUT 고정값).
const CARD_W = 1020;
const CARD_H = 642;

const LAYOUT = {
  logo: { x: 50, y: 45, w: 425, h: 90 },
  flag: { x: 790, y: 25, w: 130, h: 95 },
  title: { x: 65, y: 219, w: 600, fontSize: 52 },
  info: { x: 65, y: 285, w: 620, rowHeight: 47, labelW: 220, rowGap: 0 },
  photo: { x: 640, y: 200, w: 305, h: 360, radius: 18 },
};

// 템플릿 layout_json(JSON 파싱 결과)을 렌더 레이아웃에 병합한다.
// photo 프레임은 w/h(기존 구조)와 width/height(신규 저장값)를 모두 허용한다.
// 저장된 템플릿이 없거나 파싱 실패 시 기본 레이아웃을 그대로 사용한다.
function resolveTemplateLayout(saved) {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return LAYOUT;
  const merged = { ...LAYOUT };
  for (const key of ["logo", "flag", "title", "info", "photo"]) {
    if (saved[key] && typeof saved[key] === "object" && !Array.isArray(saved[key])) {
      merged[key] = { ...LAYOUT[key], ...saved[key] };
    }
  }
  const p = merged.photo;
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  p.w = num(p.w) ?? num(p.width) ?? LAYOUT.photo.w;
  p.h = num(p.h) ?? num(p.height) ?? LAYOUT.photo.h;
  return merged;
}

// 배경 이미지에 인쇄된 빨간 사진 테두리(외곽 x 632-943 / y 194-565, 두께 약 12px)와
// 코드 프레임(640,200,305,360)의 미세 어긋남으로 좌·상·하 붉은 잔여 띠가 노출되므로,
// 사진이 있을 때 프레임을 이만큼 확장해 잔여 테두리를 사진으로 덮는다(최종 출력에서 제거).
const PHOTO_COVER_MARGIN = 12;

const TITLE_TEXT = "STUDENT ID CARD";
const ROWS = [
  { key: "name", label: "NAME :" },
  { key: "studentId", label: "ID :" },
  { key: "issueDate", label: "ISSUE DATE :" },
  { key: "nationality", label: "NATL :" },
  { key: "level", label: "LEVEL :" },
  { key: "expDate", label: "EXP. DATE :" },
];

let _measureCtx = null;
function measureCtx() {
  if (!_measureCtx) _measureCtx = document.createElement("canvas").getContext("2d");
  return _measureCtx;
}

function fitFontSize(text, maxWidth, maxFont, minFont, weight) {
  const ctx = measureCtx();
  let size = maxFont;
  while (size > minFont) {
    ctx.font = `${weight} ${size}px Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return Math.max(size, minFont);
}

function dateOnly(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function buildValues(card) {
  return {
    name: card?.holder_name || "—",
    studentId: card?.card_serial || "—",
    issueDate: dateOnly(card?.issued_at),
    nationality: card?.nationality_label || "—",
    level: card?.level_label || "—",
    expDate: dateOnly(card?.expires_at),
  };
}

/**
 * props: { card, assets, photoTransform }
 *   card: StudentCard snapshot(holder_name, card_serial, issued_at, expires_at,
 *         nationality_label, level_label, photo_url)
 *   assets: { background, logo, flag } 선택 — 공식 디자인 자산 URL
 *   flagUrl: 카드별 확정 국기 URL(snapshot) — assets.flag(default 태극기)보다 우선
 *   photoTransform: { x, y, scale, rotate } 선택 — 사진 프레임 안 미세 조정(선택 입력, 기본 중앙 cover)
 *     x/y: 프레임 기준 픽셀 이동, scale: 배율(1 기준), rotate: 도 단위 회전.
 *     클립(프레임 밖 overflow hidden)과 cover 크롭은 항상 유지된다.
 * ref 메서드: exportPng(filename), exportPdf(filename), print()
 */
const StudentCardRenderer = forwardRef(function StudentCardRenderer({ card, assets, flagUrl, photoTransform, layout }, ref) {
  const svgRef = useRef(null);
  const L = resolveTemplateLayout(layout);
  const values = buildValues(card);
  const photoUrl = card?.photo_url || null;
  const valueX = L.info.x + L.info.labelW;
  const valueW = Math.max(10, L.info.w - L.info.labelW);
  const baselineOf = (top, size) => top + size * 0.8;

  // 사진 프레임 중심 기준 이동/회전/배율 변환(프레임 밖은 clipPath로 항상 잘림)
  const ptX = Number(photoTransform?.x) || 0;
  const ptY = Number(photoTransform?.y) || 0;
  const ptScale = Number(photoTransform?.scale) || 1;
  const ptRotate = Number(photoTransform?.rotate) || 0;
  const photoCenterX = L.photo.x + L.photo.w / 2;
  const photoCenterY = L.photo.y + L.photo.h / 2;
  const photoTransformStr =
    ptX || ptY || ptScale !== 1 || ptRotate
      ? `translate(${ptX} ${ptY}) translate(${photoCenterX} ${photoCenterY}) rotate(${ptRotate}) scale(${ptScale}) translate(${-photoCenterX} ${-photoCenterY})`
      : null;

  const rows = ROWS.map((r, i) => {
    const top = L.info.y + i * L.info.rowHeight;
    const value = values[r.key] || "—";
    return {
      ...r,
      baseline: baselineOf(top, 27),
      value,
      valueFontSize: fitFontSize(value, valueW, 27, 18, 700),
    };
  });

  const renderToCanvas = () =>
    new Promise((resolve, reject) => {
      const svgEl = svgRef.current;
      if (!svgEl) return reject(new Error("SVG 없음"));
      const xml = new XMLSerializer().serializeToString(svgEl);
      const svgUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = CARD_W;
        canvas.height = CARD_H;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, CARD_W, CARD_H);
        ctx.drawImage(img, 0, 0, CARD_W, CARD_H);
        resolve(canvas);
      };
      img.onerror = () => reject(new Error("SVG 렌더 실패"));
      img.src = svgUrl;
    });

  const waitForImages = async () => {
    try { await document.fonts.ready; } catch {}
    const wait = (src) =>
      src
        ? new Promise((res) => {
            const i = new Image();
            i.onload = () => res();
            i.onerror = () => res();
            i.src = src;
          })
        : Promise.resolve();
    await Promise.all([
      wait(assets?.background),
      wait(assets?.logo),
      wait(flagUrl || assets?.flag),
      wait(photoUrl),
    ]);
  };

  useImperativeHandle(ref, () => ({
    exportPng: async (filename) => {
      await waitForImages();
      const canvas = await renderToCanvas();
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = filename || `malmoonclick_student_id_${card?.card_serial || "card"}.png`;
      a.click();
    },
    exportPdf: async (filename) => {
      await waitForImages();
      const canvas = await renderToCanvas();
      const img = canvas.toDataURL("image/png");
      const { default: jsPDF } = await import("@/lib/lazyCdn").then((m) => m.loadJsPDF().then((f) => ({ default: f })));
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: [85.6, 53.98] });
      const imgW = 85.6;
      const imgH = (imgW * canvas.height) / canvas.width;
      const yOff = (53.98 - imgH) / 2;
      pdf.addImage(img, "PNG", 0, yOff, imgW, imgH);
      pdf.save(filename || `malmoonclick_student_id_${card?.card_serial || "card"}.pdf`);
    },
    print: async () => {
      await waitForImages();
      const canvas = await renderToCanvas();
      const img = canvas.toDataURL("image/png");
      const ratio = canvas.height / canvas.width;
      const w = window.open("", "_blank");
      if (!w) return;
      w.document.write(
        `<html><head><title>학생증 인쇄</title><style>@page{size:85.6mm 53.98mm;margin:0}body{margin:0;display:flex;align-items:center;justify-content:center}img{width:85.6mm;height:${(85.6 * ratio).toFixed(2)}mm}</style></head><body><img src="${img}" onload="window.print()"></body></html>`
      );
      w.document.close();
    },
  }));

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${CARD_W} ${CARD_H}`}
      width={CARD_W}
      height={CARD_H}
      style={{ display: "block", width: "100%", height: "auto", maxWidth: CARD_W }}
    >
      <defs>
        {/* 사진 존재 시 프레임을 12px 확장해 배경에 인쇄된 빨간 사진 테두리 잔여 노출을 덮는다. */}
        <clipPath id="realPhotoClip">
          <rect
            x={L.photo.x - PHOTO_COVER_MARGIN}
            y={L.photo.y - PHOTO_COVER_MARGIN}
            width={L.photo.w + PHOTO_COVER_MARGIN * 2}
            height={L.photo.h + PHOTO_COVER_MARGIN * 2}
            rx={L.photo.radius}
            ry={L.photo.radius}
          />
        </clipPath>
      </defs>

      {assets?.background ? (
        <image href={assets.background} x={0} y={0} width={CARD_W} height={CARD_H} preserveAspectRatio="xMidYMid slice" />
      ) : (
        <rect x={0} y={0} width={CARD_W} height={CARD_H} fill="#ffffff" />
      )}

      {assets?.logo && (
        <image href={assets.logo} x={L.logo.x} y={L.logo.y} width={L.logo.w} height={L.logo.h} preserveAspectRatio="xMinYMid meet" />
      )}

      {(flagUrl || assets?.flag) && (
        <image href={flagUrl || assets.flag} x={L.flag.x} y={L.flag.y} width={L.flag.w} height={L.flag.h} preserveAspectRatio="xMidYMid meet" />
      )}

      {/* 기관명 */}
      {/* 기관명: 흰색 계열(빨간 배경 대비). 로고 심볼 확대로 시작 x 135→150 */}
      <text x={150} y={92} fontFamily='Arial, "Noto Sans KR", sans-serif' fontWeight={800} fontSize={25} fill="#FFFFFF">
        코리언클릭 국제교육원
      </text>
      <text x={150} y={118} fontFamily="Arial, sans-serif" fontWeight={600} fontSize={13} fill="#F3F4F6">
        KOREAN CLICK INTERNATIONAL EDUCATION CENTER
      </text>

      {/* 제목 */}
      <text
        x={L.title.x}
        y={baselineOf(L.title.y, L.title.fontSize)}
        fontFamily='Georgia, "Times New Roman", serif'
        fontWeight={700}
        fontSize={L.title.fontSize}
        fill="#211c70"
      >
        {TITLE_TEXT}
      </text>

      {/* 학생정보 행 */}
      {rows.map((row) => (
        <g key={row.key}>
          <text x={L.info.x} y={row.baseline} fontFamily="Arial, sans-serif" fontWeight={800} fontSize={27} fill="#111111">
            {row.label}
          </text>
          <text x={valueX} y={row.baseline} fontFamily="Arial, sans-serif" fontWeight={700} fontSize={row.valueFontSize} fill="#111111">
            {row.value}
          </text>
        </g>
      ))}

      {/* 학생 사진: 프레임 안 cover 크롭 + 클립(프레임 밖 overflow hidden) + 선택적 미세 조정 */}
      {photoUrl ? (
        <image
          href={photoUrl}
          x={L.photo.x - PHOTO_COVER_MARGIN}
          y={L.photo.y - PHOTO_COVER_MARGIN}
          width={L.photo.w + PHOTO_COVER_MARGIN * 2}
          height={L.photo.h + PHOTO_COVER_MARGIN * 2}
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#realPhotoClip)"
          transform={photoTransformStr || undefined}
        />
      ) : (
        <rect
          x={L.photo.x}
          y={L.photo.y}
          width={L.photo.w}
          height={L.photo.h}
          rx={L.photo.radius}
          ry={L.photo.radius}
          fill="#e2e8f0"
          stroke="rgba(0,0,0,0.15)"
          strokeWidth={1}
        />
      )}
    </svg>
  );
});

export default StudentCardRenderer;