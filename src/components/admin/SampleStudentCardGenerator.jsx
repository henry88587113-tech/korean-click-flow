import React, { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { base44 } from "@/api/base44Client";
import { resolveFlagUrl } from "@/lib/countryFlags";
import { FileText, Printer, Image as ImageIcon, IdCard, Save, RotateCcw, Loader2 } from "lucide-react";

// 학생증 샘플 생성기(관리자 전용) — SVG 단일 렌더 트리(기본 1020×642). 미리보기·PNG·PDF·인쇄 모두 동일 SVG 사용.
// 이 화면은 "기본 템플릿 관리" 전용이다. 배경·로고·태극기·좌표·글꼴·색상·카드크기·사진 프레임은
// DB StudentCardTemplate(isDefault)에 영구 저장되어 자동 로드되며, 학생 사진 업로드 필드는 없다.
// 학생 사진·이름 등 학생별 입력은 학생 발급 화면(StudentIdStatusSection)에서만 진행한다.
const DEFAULT_CARD_W = 1020;
const DEFAULT_CARD_H = 642;

const HIGH_RES_DEFAULT_LAYOUT = {
  logo:     { x: 50,  y: 45,  w: 425, h: 90 },
  flag:     { x: 790, y: 25,  w: 130, h: 95 },
  title:    { x: 65,  y: 219, w: 600, fontSize: 52 },
  info:     { x: 65,  y: 285, w: 620, rowHeight: 47, labelW: 220, rowGap: 0 },
  photo:    { x: 640, y: 200, w: 305, h: 360, radius: 18 },
  watermark:{ fontSize: 120, rotate: -28 },
};

const DEFAULT_TITLE_TEXT = "STUDENT ID CARD";
const DEFAULT_INFO_FONT_SIZE = 27;
const DEFAULT_TITLE_COLOR = "#211c70";
const DEFAULT_INFO_COLOR = "#111111";

const ROWS = [
  { key: "name",        label: "NAME :" },
  { key: "studentId",   label: "ID :" },
  { key: "issueDate",   label: "ISSUE DATE :" },
  { key: "nationality", label: "NATL :" },
  { key: "level",       label: "LEVEL :" },
  { key: "expDate",     label: "EXP. DATE :" },
];

const DEFAULTS = {
  name: "SUNG HUN KANG",
  studentId: "MC-2026-000001",
  nationality: "KOREA",
  level: "INTERMEDIATE",
  issueDate: "2026-08-03",
  expDate: "2027-08-02",
};

function mergeLayout(saved) {
  if (!saved || typeof saved !== "object") return HIGH_RES_DEFAULT_LAYOUT;
  return {
    logo:     { ...HIGH_RES_DEFAULT_LAYOUT.logo,     ...saved.logo },
    flag:     { ...HIGH_RES_DEFAULT_LAYOUT.flag,     ...saved.flag },
    title:    { ...HIGH_RES_DEFAULT_LAYOUT.title,    ...saved.title },
    info:     { ...HIGH_RES_DEFAULT_LAYOUT.info,     ...saved.info },
    photo:    { ...HIGH_RES_DEFAULT_LAYOUT.photo,    ...saved.photo },
    watermark:{ ...HIGH_RES_DEFAULT_LAYOUT.watermark,...saved.watermark },
  };
}

// 호스팅된 이미지 URL → data URL 변환(SVG 래스터화 시 canvas taint 방지, 다운로드 결과 보존).
async function urlToDataUrl(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: "cors" });
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  } catch {
    return url; // 변환 실패 시 원본 URL 사용(미리보기는 유지, 다운로드는 기존과 동일 조건)
  }
}

let _measureCtx = null;
function measureCtx() {
  if (!_measureCtx) _measureCtx = document.createElement("canvas").getContext("2d");
  return _measureCtx;
}

// 값이 영역 밖으로 넘치지 않도록 글자 크기 자동 축소. 한 줄 유지, 잘림/줄바꿈/말줄임 없음.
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

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const safeId = (id) =>
  String(id || "")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[\\/:*?"<>|]/g, "");


function unwrapFunctionResponse(response) {
  const body = response?.data ?? response;
  if (!body || body.ok === false) {
    throw new Error(body?.error || "학생증 템플릿 요청에 실패했습니다.");
  }
  return body;
}
function timestampSlug() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// 배경 이미지에 인쇄된 빨간 사진 테두리(외곽 x 632-943 / y 194-565, 두께 약 12px)와
// 코드 프레임(640,200,305,360)의 미세 어긋남으로 좌·상·하 붉은 잔여 띠가 노출되므로,
// 사진이 있을 때 프레임을 이만큼 확장해 잔여 테두리를 사진으로 덮는다(최종 출력에서 제거).
const PHOTO_COVER_MARGIN = 12;

/** 단일 SVG 렌더 트리. 화면·내보내기 공통 사용, 별도 DOM 미생성. */
function CardSvg({ values, images, layout, svgRef, cardW, cardH, titleText, infoFontSize, titleColor, infoColor, photoTransform }) {
  const W = cardW || DEFAULT_CARD_W;
  const H = cardH || DEFAULT_CARD_H;

  // 사진 프레임 중심 기준 이동/회전/배율(StudentCardRenderer와 동일 방식). 프레임 밖은 clipPath로 잘림.
  const ptX = Number(photoTransform?.x) || 0;
  const ptY = Number(photoTransform?.y) || 0;
  const ptScale = Number(photoTransform?.scale) || 1;
  const ptRotate = Number(photoTransform?.rotate) || 0;
  const photoCenterX = layout.photo.x + layout.photo.w / 2;
  const photoCenterY = layout.photo.y + layout.photo.h / 2;
  const photoTransformStr =
    ptX || ptY || ptScale !== 1 || ptRotate
      ? `translate(${ptX} ${ptY}) translate(${photoCenterX} ${photoCenterY}) rotate(${ptRotate}) scale(${ptScale}) translate(${-photoCenterX} ${-photoCenterY})`
      : null;
  const infoFs = infoFontSize || DEFAULT_INFO_FONT_SIZE;
  const tColor = titleColor || DEFAULT_TITLE_COLOR;
  const iColor = infoColor || DEFAULT_INFO_COLOR;
  const tText = titleText || DEFAULT_TITLE_TEXT;
  const valueX = layout.info.x + layout.info.labelW;
  const valueW = Math.max(10, layout.info.w - layout.info.labelW);
  const baselineOf = (top, size) => top + size * 0.8;

  const rows = ROWS.map((r, i) => {
    const top = layout.info.y + i * (layout.info.rowHeight + layout.info.rowGap);
    const value = values[r.key] || "—";
    return {
      ...r,
      top,
      baseline: baselineOf(top, infoFs),
      value,
      valueFontSize: fitFontSize(value, valueW, infoFs, 18, 700),
    };
  });

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      style={{ display: "block", width: "100%", height: "auto", maxWidth: W }}
    >
      <defs>
        {/* 사진 존재 시 프레임을 12px 확장해 배경에 인쇄된 빨간 사진 테두리 잔여 노출을 덮는다.
            사진이 없을 때의 placeholder rect는 표준 프레임(640,200,305,360) 그대로다. */}
        <clipPath id="photoClip">
          <rect
            x={layout.photo.x - PHOTO_COVER_MARGIN}
            y={layout.photo.y - PHOTO_COVER_MARGIN}
            width={layout.photo.w + PHOTO_COVER_MARGIN * 2}
            height={layout.photo.h + PHOTO_COVER_MARGIN * 2}
            rx={layout.photo.radius}
            ry={layout.photo.radius}
          />
        </clipPath>
      </defs>

      {/* 빈 배경: 글자·로고·태극기·사진 없어도 정상 작동 */}
      {images.background ? (
        <image
          href={images.background}
          x={0}
          y={0}
          width={W}
          height={H}
          preserveAspectRatio="xMidYMid slice"
        />
      ) : (
        <rect x={0} y={0} width={W} height={H} fill="#ffffff" />
      )}

      {/* 코리언클릭 로고 심볼 (좌측 정렬 contain → 기관명과 겹침 방지) */}
      {images.logo && (
        <image
          href={images.logo}
          x={layout.logo.x}
          y={layout.logo.y}
          width={layout.logo.w}
          height={layout.logo.h}
          preserveAspectRatio="xMinYMid meet"
        />
      )}

      {/* 기관명: 한글·영문 코드 렌더링. 심볼 오른쪽, 상단 곡선·태극기·제목과 겹침 없음 */}
      {/* 기관명: 흰색 계열로 변경(빨간 배경 대비). 로고 심볼 확대(90px)로 시작 x를 135→150으로 미세 조정 */}
      <text
        x={150}
        y={92}
        fontFamily='Arial, "Noto Sans KR", sans-serif'
        fontWeight={800}
        fontSize={25}
        fill="#FFFFFF"
      >
        코리언클릭 국제교육원
      </text>
      <text
        x={150}
        y={118}
        fontFamily="Arial, sans-serif"
        fontWeight={600}
        fontSize={13}
        fill="#F3F4F6"
      >
        KOREAN CLICK INTERNATIONAL EDUCATION CENTER
      </text>

      {/* 태극기 (contain) */}
      {images.flag && (
        <image
          href={images.flag}
          x={layout.flag.x}
          y={layout.flag.y}
          width={layout.flag.w}
          height={layout.flag.h}
          preserveAspectRatio="xMidYMid meet"
        />
      )}

      {/* 제목: 코드 텍스트 1회 only */}
      <text
        x={layout.title.x}
        y={baselineOf(layout.title.y, layout.title.fontSize)}
        fontFamily='Georgia, "Times New Roman", serif'
        fontWeight={700}
        fontSize={layout.title.fontSize}
        fill={tColor}
      >
        {tText}
      </text>

      {/* 학생정보 공통 행: 라벨·값 같은 baseline, 콜론 X·값 시작선 일치 */}
      {rows.map((row) => (
        <g key={row.key}>
          <text
            x={layout.info.x}
            y={row.baseline}
            fontFamily="Arial, sans-serif"
            fontWeight={800}
            fontSize={infoFs}
            fill={iColor}
          >
            {row.label}
          </text>
          <text
            x={valueX}
            y={row.baseline}
            fontFamily="Arial, sans-serif"
            fontWeight={700}
            fontSize={row.valueFontSize}
            fill={iColor}
          >
            {row.value}
          </text>
        </g>
      ))}

      {/* 학생 사진 프레임 (관리자 화면은 사진 없음 — 발급 화면에서만 업로드) */}
      {images.photo ? (
        <image
          href={images.photo}
          x={layout.photo.x - PHOTO_COVER_MARGIN}
          y={layout.photo.y - PHOTO_COVER_MARGIN}
          width={layout.photo.w + PHOTO_COVER_MARGIN * 2}
          height={layout.photo.h + PHOTO_COVER_MARGIN * 2}
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#photoClip)"
          transform={photoTransformStr || undefined}
        />
      ) : (
        <rect
          x={layout.photo.x}
          y={layout.photo.y}
          width={layout.photo.w}
          height={layout.photo.h}
          rx={layout.photo.radius}
          ry={layout.photo.radius}
          fill="#e2e8f0"
          stroke="rgba(0,0,0,0.15)"
          strokeWidth={1}
        />
      )}

    </svg>
  );
}

/**
 * 관리자 전용 샘플 학생증 생성기(SVG 단일 렌더).
 * StudentCardRenderer/StudentCardApplication/발급 집계/자격 계산/릴레이/랭킹/학습이력 미수정.
 * 기본 템플릿은 DB StudentCardTemplate(isDefault)에 영구 저장되어 자동 로드된다.
 */
export default function SampleStudentCardGenerator() {
  const { toast } = useToast();
  const [values, setValues] = useState(DEFAULTS);
  // images: 미리보기/렌더용 data URL(또는 변환된 data URL). templateUrls: DB 저장용 호스팅 URL.
  const [images, setImages] = useState({ background: null, logo: null, flag: null });
  const [templateUrls, setTemplateUrls] = useState({ background: null, logo: null, flag: null });
  // 테스트용 학생 사진: 관리자 미리보기 전용(data URL). StudentCardTemplate/DB 저장 금지, 화면 이탈 시 사라짐.
  const [testPhoto, setTestPhoto] = useState(null);
  const [testTransform, setTestTransform] = useState({ x: 0, y: 0, scale: 1, rotate: 0 });
  const [layout, setLayout] = useState(HIGH_RES_DEFAULT_LAYOUT);
  const [titleText, setTitleText] = useState(DEFAULT_TITLE_TEXT);
  const [infoFontSize, setInfoFontSize] = useState(DEFAULT_INFO_FONT_SIZE);
  const [titleColor, setTitleColor] = useState(DEFAULT_TITLE_COLOR);
  const [infoColor, setInfoColor] = useState(DEFAULT_INFO_COLOR);
  const [cardW, setCardW] = useState(DEFAULT_CARD_W);
  const [cardH, setCardH] = useState(DEFAULT_CARD_H);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [templateId, setTemplateId] = useState(null);
  const [templateLoaded, setTemplateLoaded] = useState(false);
  const [manualFlagUrl, setManualFlagUrl] = useState(null);
  const [flagIsManual, setFlagIsManual] = useState(false);
  const svgRef = useRef(null);

  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  // 기본 템플릿 1건 로드. 서버 함수가 단일 기본값을 반환하며 SDK 응답도 명시적으로 언래핑한다.
  const loadDefaultTemplate = useCallback(async ({ silent = false } = {}) => {
    setLoading(true);
    try {
      const response = await base44.functions.invoke("manageStudentCardTemplate", { action: "get_default" });
      const body = unwrapFunctionResponse(response);
      const rec = body.template || null;
      if (!rec) {
        setTemplateId(null);
        setTemplateLoaded(false);
        setTemplateUrls({ background: null, logo: null, flag: null });
        setImages((current) => ({ ...current, background: null, logo: null, flag: null }));
        if (!silent) {
          toast({
            title: "저장된 기본 학생증 템플릿이 없습니다.",
            description: "배경·로고·기본 국기를 한 번 업로드한 뒤 ‘기본 템플릿 저장’을 눌러주세요.",
          });
        }
        return;
      }

      setTemplateId(rec.id);
      setTemplateLoaded(true);
      if (rec.layout_json) {
        try { setLayout(mergeLayout(JSON.parse(rec.layout_json))); } catch {}
      }
      if (rec.title_text) setTitleText(rec.title_text);
      if (typeof rec.info_font_size === "number") setInfoFontSize(rec.info_font_size);
      if (rec.title_color) setTitleColor(rec.title_color);
      if (rec.info_color) setInfoColor(rec.info_color);
      if (typeof rec.card_width === "number") setCardW(rec.card_width);
      if (typeof rec.card_height === "number") setCardH(rec.card_height);

      const tUrls = {
        background: rec.background_url || null,
        logo: rec.logo_url || null,
        flag: rec.default_flag_url || null,
      };
      setTemplateUrls(tUrls);
      setManualFlagUrl(null);
      setFlagIsManual(false);

      const [bg, lg, fl] = await Promise.all([
        urlToDataUrl(tUrls.background),
        urlToDataUrl(tUrls.logo),
        urlToDataUrl(tUrls.flag),
      ]);
      setImages((current) => ({ ...current, background: bg, logo: lg, flag: fl }));
    } catch (error) {
      setTemplateLoaded(false);
      if (!silent) {
        toast({
          title: "기본 템플릿을 불러오지 못했습니다.",
          description: error?.message || "잠시 후 다시 시도해주세요.",
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDefaultTemplate({ silent: true });
  }, [loadDefaultTemplate]);

  // 국적 변경 시 자동 국기 적용(수동 국기 선택 중이 아닐 때만).
  // KR/알 수 없는 국가 → 기본 태극기(default_flag_url), 그 외 → flagcdn 해당 국가 국기.
  useEffect(() => {
    if (flagIsManual) return;
    let cancelled = false;
    (async () => {
      const url = resolveFlagUrl(values.nationality, templateUrls.flag);
      const dataUrl = await urlToDataUrl(url);
      if (!cancelled) setImages((s) => ({ ...s, flag: dataUrl }));
    })();
    return () => { cancelled = true; };
  }, [values.nationality, flagIsManual, templateUrls.flag]);

  // 파일 선택: 템플릿 이미지(배경·로고·태극기)는 미리보기(data URL) + 업로드(호스팅 URL) 동시 처리.
  // 학생 사진 업로드 필드는 없다 — 사진은 학생 발급 화면 전용 입력이다.
  // 새 파일을 선택한 경우에만 교체되며, 입력은 비어 있어도 기존 저장 이미지가 유지된다.
  const onUpload = useCallback((group) => async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const okType = /image\/(png|jpeg|svg\+xml)/.test(f.type);
    const okName = /\.(png|jpe?g|svg)$/i.test(f.name);
    if (!okType && !okName) {
      toast({ title: "PNG/JPG/SVG 파일만 업로드할 수 있습니다.", variant: "destructive" });
      return;
    }
    try {
      const dataUrl = await readImage(f);
      setImages((s) => ({ ...s, [group]: dataUrl }));
      if (group === "flag") {
        // 국기 업로드 = 수동 국기 세션 오버라이드. 기본 템플릿 저장 시에만 default_flag_url 반영.
        const res = await base44.integrations.Core.UploadFile({ file: f });
        const url = res?.file_url || res?.data?.file_url;
        if (!url) throw new Error("no url");
        setManualFlagUrl(url);
        setFlagIsManual(true);
      } else {
        const res = await base44.integrations.Core.UploadFile({ file: f });
        const url = res?.file_url || res?.data?.file_url;
        if (!url) throw new Error("no url");
        setTemplateUrls((s) => ({ ...s, [group]: url }));
      }
    } catch {
      toast({ title: "이미지를 불러오지 못했습니다.", variant: "destructive" });
    }
  }, [toast]);

  const setCoord = (group, prop) => (e) => {
    const n = Number(e.target.value);
    if (Number.isFinite(n)) setLayout((l) => ({ ...l, [group]: { ...l[group], [prop]: n } }));
  };

  // 테스트용 학생 사진 업로드: readImage(data URL)만 사용 — UploadFile/DB 저장 없음.
  const onTestPhotoUpload = useCallback(async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const okType = /image\/(png|jpeg)/.test(f.type);
    const okName = /\.(png|jpe?g)$/i.test(f.name);
    if (!okType && !okName) {
      toast({ title: "PNG/JPG 이미지만 업로드할 수 있습니다.", variant: "destructive" });
      return;
    }
    try {
      setTestPhoto(await readImage(f));
      setTestTransform({ x: 0, y: 0, scale: 1, rotate: 0 });
    } catch {
      toast({ title: "이미지를 불러오지 못했습니다.", variant: "destructive" });
    }
  }, [toast]);

  const setTestTf = (prop) => (e) => {
    const n = Number(e.target.value);
    if (Number.isFinite(n)) setTestTransform((t) => ({ ...t, [prop]: n }));
  };

  // 내보내기 전 폰트·이미지 로딩 완료 대기.
  const waitForReady = useCallback(async () => {
    try { await document.fonts.ready; } catch {}
    const wait = (src) =>
      src
        ? new Promise((res) => {
            const img = new Image();
            img.onload = () => res();
            img.onerror = () => res();
            img.src = src;
          })
        : Promise.resolve();
    await Promise.all([
      wait(images.background),
      wait(images.logo),
      wait(images.flag),
      wait(images.photo),
      wait(testPhoto),
    ]);
  }, [images, testPhoto]);

  // SVG 직렬화 → 카드 크기 캔버스 래스터화. html2canvas 미사용, 흐림 없음.
  const renderToCanvas = useCallback(
    () =>
      new Promise((resolve, reject) => {
        const svgEl = svgRef.current;
        if (!svgEl) return reject(new Error("SVG 없음"));
        const xml = new XMLSerializer().serializeToString(svgEl);
        const svgUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = cardW;
          canvas.height = cardH;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, cardW, cardH);
          ctx.drawImage(img, 0, 0, cardW, cardH);
          resolve(canvas);
        };
        img.onerror = () => reject(new Error("SVG 렌더 실패"));
        img.src = svgUrl;
      }),
    [cardW, cardH]
  );

  const capture = useCallback(async () => {
    await waitForReady();
    return renderToCanvas();
  }, [waitForReady, renderToCanvas]);

  const fileBase = () => `malmoonclick_student_id_sample_${safeId(values.studentId) || timestampSlug()}`;

  const downloadPng = useCallback(async () => {
    setBusy(true);
    try {
      const canvas = await capture();
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `${fileBase()}.png`;
      a.click();
    } catch (err) {
      alert("PNG 생성에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }, [capture, values.studentId]);

  const downloadPdf = useCallback(async () => {
    setBusy(true);
    try {
      const canvas = await capture();
      const img = canvas.toDataURL("image/png");
      const { default: jsPDF } = await import("@/lib/lazyCdn").then((m) => m.loadJsPDF().then((f) => ({ default: f })));
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: [85.6, 53.98] });
      const imgW = 85.6;
      const imgH = (imgW * canvas.height) / canvas.width;
      const yOff = (53.98 - imgH) / 2;
      pdf.addImage(img, "PNG", 0, yOff, imgW, imgH);
      pdf.save(`${fileBase()}.pdf`);
    } catch (err) {
      alert("PDF 생성에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }, [capture, values.studentId]);

  const print = useCallback(async () => {
    setBusy(true);
    try {
      const canvas = await capture();
      const img = canvas.toDataURL("image/png");
      const ratio = canvas.height / canvas.width;
      const w = window.open("", "_blank");
      if (!w) {
        alert("팝업이 차단되었습니다. 팝업을 허용 후 다시 시도하세요.");
        return;
      }
      w.document.write(
        `<html><head><title>샘플 학생증 인쇄</title><style>@page{size:85.6mm 53.98mm;margin:0}body{margin:0;display:flex;align-items:center;justify-content:center}img{width:85.6mm;height:${(85.6 * ratio).toFixed(2)}mm}</style></head><body><img src="${img}" onload="window.print()"></body></html>`
      );
      w.document.close();
    } catch {
      alert("인쇄 준비에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }, [capture]);

  // 기본 템플릿 저장: 현재 이미지 URL(새 파일 미선택 시 기존 URL 유지) + 좌표 + 글꼴·색상·카드크기를
  // DB StudentCardTemplate(isDefault)에 upsert. 학생 사진은 저장하지 않는다.
  const saveDefaultTemplate = async () => {
    if (!templateUrls.background) {
      toast({ title: "빈 배경 템플릿을 먼저 업로드하세요.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const nextFlagUrl = flagIsManual ? manualFlagUrl : (templateUrls.flag || null);
      const payload = {
        background_url: templateUrls.background || null,
        logo_url: templateUrls.logo || null,
        default_flag_url: nextFlagUrl,
        layout_json: JSON.stringify({ ...layout, photo: { ...layout.photo, width: layout.photo.w, height: layout.photo.h } }),
        title_text: titleText,
        info_font_size: infoFontSize,
        title_color: titleColor,
        info_color: infoColor,
        card_width: cardW,
        card_height: cardH,
        schema_version: 1,
      };
      const response = await base44.functions.invoke("manageStudentCardTemplate", {
        action: "save_default",
        template_id: templateId || undefined,
        template: payload,
      });
      const body = unwrapFunctionResponse(response);
      const saved = body.template;
      // 서버 read-back 검증 결과가 없으면 성공으로 처리하지 않는다(DB 미반영 방지).
      if (!saved || !saved.id) {
        throw new Error("DB 저장 확인에 실패했습니다. 잠시 후 다시 시도해주세요.");
      }
      setTemplateId(saved.id);
      setTemplateLoaded(true);
      setTemplateUrls({
        background: saved?.background_url || payload.background_url,
        logo: saved?.logo_url || payload.logo_url,
        flag: saved?.default_flag_url || payload.default_flag_url,
      });
      setManualFlagUrl(null);
      setFlagIsManual(false);
      toast({
        title: "학생증 기본 템플릿이 저장되었습니다.",
        description: "이제 배경·로고·좌표를 다시 업로드할 필요가 없습니다.",
      });
    } catch (error) {
      toast({
        title: "기본 템플릿 저장에 실패했습니다.",
        description: error?.message || "잠시 후 다시 시도해주세요.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  // 저장된 기본값으로 되돌리기: DB에서 재로드(로컬 편집 취소). 학생별 입력값은 유지.
  const restoreDefault = async () => {
    await loadDefaultTemplate({ silent: false });
  };

  if (loading) {
    return (
      <Card className="border-slate-200">
        <CardContent className="flex items-center gap-2 py-8 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm">저장된 기본 템플릿을 불러오는 중...</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* 입력 패널 */}
      <Card className="border-slate-200">
        <CardContent className="space-y-4 p-5">
          <div className={`rounded-xl border p-3 text-xs ${templateLoaded ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
            <div className="font-semibold">
              {templateLoaded ? "기본 학생증 템플릿이 저장되어 있습니다." : "아직 저장된 기본 학생증 템플릿이 없습니다."}
            </div>
            {templateLoaded && (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${templateUrls.background ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>배경: {templateUrls.background ? "저장됨" : "없음"}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${templateUrls.logo ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>로고: {templateUrls.logo ? "저장됨" : "없음"}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${templateUrls.flag ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>태극기: {templateUrls.flag ? "저장됨" : "없음"}</span>
              </div>
            )}
            <div className="mt-1 leading-relaxed">
              {templateLoaded
                ? "저장된 이미지는 자동으로 사용됩니다. 「이미지 변경」을 직접 누른 경우에만 새 이미지로 교체되며, 「기본 템플릿 저장」을 다시 눌렀을 때만 변경이 적용됩니다."
                : <>빈 배경·로고·태극기를 한 번만 업로드한 뒤 아래의 ‘기본 템플릿 저장’을 눌러주세요.<br />현재 이미지는 임시 상태입니다. 기본 템플릿 저장 후 영구 적용됩니다.</>}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="이름" value={values.name} onChange={set("name")} />
            <FormField label="학생번호" value={values.studentId} onChange={set("studentId")} />
            <FormField label="발급일(ISSUE DATE)" type="date" value={values.issueDate} onChange={set("issueDate")} />
            <FormField label="국적" value={values.nationality} onChange={set("nationality")} />
            <FormField label="레벨" value={values.level} onChange={set("level")} />
            <FormField label="만료일(EXP. DATE)" type="date" value={values.expDate} onChange={set("expDate")} />
          </div>

          <UploadField label="1) 빈 배경 템플릿 (PNG/JPG/SVG)" preview={images.background} uploaded={Boolean(templateUrls.background)} onChange={onUpload("background")} onClear={() => { setImages((s) => ({ ...s, background: null })); setTemplateUrls((s) => ({ ...s, background: null })); }} />
          <UploadField label="2) 코리언클릭 로고 (PNG/JPG/SVG)" preview={images.logo} uploaded={Boolean(templateUrls.logo)} onChange={onUpload("logo")} onClear={() => { setImages((s) => ({ ...s, logo: null })); setTemplateUrls((s) => ({ ...s, logo: null })); }} />
          <UploadField label="3) 태극기 (PNG/JPG/SVG) — KR/미상 fallback. 수동 국기 선택 시 해당 세션 우선, 기본 템플릿 저장 시에만 default_flag_url 반영" preview={images.flag} uploaded={Boolean(flagIsManual ? manualFlagUrl : templateUrls.flag)} onChange={onUpload("flag")} onClear={() => { setManualFlagUrl(null); setFlagIsManual(false); setTemplateUrls((s) => ({ ...s, flag: null })); }} />

          <CoordGroup title="로고 좌표 (px)" group="logo" layout={layout} fields={["x", "y", "w", "h"]} onChange={setCoord} />
          <CoordGroup title="태극기 좌표 (px)" group="flag" layout={layout} fields={["x", "y", "w", "h"]} onChange={setCoord} />
          <CoordGroup title="제목 좌표 (px)" group="title" layout={layout} fields={["x", "y", "w", "fontSize"]} fieldLabels={{ w: "너비", fontSize: "글자" }} onChange={setCoord} />
          <CoordGroup title="학생정보 영역 (px)" group="info" layout={layout} fields={["x", "y", "w", "labelW", "rowHeight", "rowGap"]} fieldLabels={{ labelW: "라벨너비", rowHeight: "행높이", rowGap: "행간격" }} onChange={setCoord} />
          <CoordGroup title="사진 프레임 좌표 (px) — 배경 빨간 사진 테두리 안쪽 정렬" group="photo" layout={layout} fields={["x", "y", "w", "h", "radius"]} fieldLabels={{ radius: "곡률" }} onChange={setCoord} />
          <TestPhotoSection
            photo={testPhoto}
            transform={testTransform}
            onUpload={onTestPhotoUpload}
            onTf={setTestTf}
            onReset={() => setTestTransform({ x: 0, y: 0, scale: 1, rotate: 0 })}
            onClear={() => { setTestPhoto(null); setTestTransform({ x: 0, y: 0, scale: 1, rotate: 0 }); }}
          />

          <StyleGroup
            titleText={titleText} setTitleText={setTitleText}
            infoFontSize={infoFontSize} setInfoFontSize={setInfoFontSize}
            titleColor={titleColor} setTitleColor={setTitleColor}
            infoColor={infoColor} setInfoColor={setInfoColor}
            cardW={cardW} setCardW={setCardW}
            cardH={cardH} setCardH={setCardH}
          />

          <div className="flex flex-wrap gap-2 pt-1">
            <Button onClick={downloadPng} disabled={busy || saving} size="sm">
              <ImageIcon className="mr-1 h-4 w-4" /> PNG
            </Button>
            <Button onClick={downloadPdf} disabled={busy || saving} size="sm" variant="outline">
              <FileText className="mr-1 h-4 w-4" /> PDF
            </Button>
            <Button onClick={print} disabled={busy || saving} size="sm" variant="outline">
              <Printer className="mr-1 h-4 w-4" /> 인쇄
            </Button>
            <Button onClick={saveDefaultTemplate} disabled={busy || saving} size="sm" variant="outline">
              <Save className="mr-1 h-4 w-4" /> 기본 템플릿 저장
            </Button>
            <Button onClick={restoreDefault} disabled={busy || saving} size="sm" variant="ghost">
              <RotateCcw className="mr-1 h-4 w-4" /> 저장된 기본값으로 되돌리기
            </Button>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            파일 선택 입력은 비어 있어도 저장된 기본 템플릿 이미지가 미리보기에 표시됩니다. 새 파일을 선택한 경우에만 이미지가 교체되며, 「기본 템플릿 저장」을 누르면 배경·로고·태극기·좌표·글꼴·색상·카드크기가 DB에 영구 저장되어 다음 열릴 때 자동 로드됩니다. 학생 사진·이름·학생번호 등은 학생별 입력으로 템플릿에 저장되지 않습니다. 국적을 변경하면 KR/알 수 없는 국가는 기본 태극기, 그 외 국가는 해당 국가 국기가 자동 적용됩니다(수동 국기 선택 중이 아닐 때).
          </p>
        </CardContent>
      </Card>

      {/* 미리보기 패널: 동일 SVG를 반응형 축소 표시 */}
      <Card className="border-slate-200">
        <CardContent className="flex flex-col items-center p-5">
          <div className="mb-3 flex items-center gap-2 self-start text-sm font-bold text-slate-700">
            <IdCard className="h-4 w-4 text-blue-600" /> 실시간 미리보기 (SVG {cardW}×{cardH} → 축소)
          </div>
          <div className="flex w-full flex-1 items-center justify-center">
            <div
              style={{
                width: "100%",
                maxWidth: cardW,
                borderRadius: 14,
                overflow: "hidden",
                boxShadow: "0 8px 24px rgba(15,23,42,0.18)",
                border: "1px solid #cbd5e1",
              }}
            >
              <CardSvg
                values={values}
                images={{ ...images, photo: testPhoto }}
                layout={layout}
                svgRef={svgRef}
                cardW={cardW}
                cardH={cardH}
                titleText={titleText}
                infoFontSize={infoFontSize}
                titleColor={titleColor}
                infoColor={infoColor}
                photoTransform={testPhoto ? testTransform : undefined}
              />
            </div>
          </div>
          {!images.background && (
            <p className="mt-4 text-[11px] text-slate-400">
              빈 배경 템플릿을 업로드하면 흰 배경 대신 해당 이미지가 카드 배경으로 적용됩니다.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function FormField({ label, value, onChange, type = "text" }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <Input type={type} value={value} onChange={onChange} className="h-10" />
    </label>
  );
}

// 업로드 상태 유지 UX: 파일 input은 브라우저 rerender 시 "No file chosen"으로 초기화되므로
// URL 기준 상태(업로드 완료·미리보기·변경·제거)를 별도 표시한다. 좌표 변경·rerender로는 절대 초기화되지 않는다.
function UploadField({ label, preview, uploaded, onChange, onClear }) {
  const inputId = React.useId();
  return (
    <div className="space-y-2">
      <Label className="text-xs text-slate-500">{label}</Label>
      <div className="flex items-center gap-3">
        {preview ? (
          <img
            src={preview}
            alt={`${label} 미리보기`}
            className="h-10 w-10 flex-none rounded border border-slate-200 bg-white object-contain"
          />
        ) : (
          <span className="h-10 w-10 flex-none rounded border border-dashed border-slate-200 bg-slate-50" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Label
              htmlFor={inputId}
              className="inline-flex h-7 cursor-pointer items-center rounded-md bg-slate-800 px-3 text-xs text-white hover:bg-slate-700"
            >
              이미지 변경
            </Label>
            <span className={`text-[11px] font-medium ${uploaded ? "text-emerald-600" : "text-slate-400"}`}>
              {uploaded ? "업로드 완료" : "선택된 이미지 없음"}
            </span>
            {uploaded && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (window.confirm("이 이미지를 화면에서 제거할까요? 저장된 템플릿은 「기본 템플릿 저장」을 다시 누르기 전까지 변경되지 않습니다.")) onClear();
                }}
                className="h-7 px-2 text-xs text-slate-500"
              >
                이미지 제거
              </Button>
            )}
          </div>
          <input
            id={inputId}
            type="file"
            accept="image/png,image/jpeg,image/svg+xml"
            onChange={onChange}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
}

function CoordGroup({ title, group, layout, fields, fieldLabels, onChange }) {
  const defaultLabels = { x: "X", y: "Y", w: "너비", h: "높이" };
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <Label className="text-xs font-semibold text-slate-600">{title}</Label>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {fields.map((f) => (
          <FrameField
            key={f}
            label={fieldLabels?.[f] || defaultLabels[f] || f}
            value={layout[group][f]}
            onChange={onChange(group, f)}
          />
        ))}
      </div>
    </div>
  );
}

function StyleGroup({ titleText, setTitleText, infoFontSize, setInfoFontSize, titleColor, setTitleColor, infoColor, setInfoColor, cardW, setCardW, cardH, setCardH }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <Label className="text-xs font-semibold text-slate-600">글꼴 · 색상 · 카드크기</Label>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-[10px] font-medium text-slate-500">제목 텍스트</span>
          <Input value={titleText} onChange={(e) => setTitleText(e.target.value)} className="h-8 px-2 text-xs" />
        </label>
        <FrameField label="정보 글자" value={infoFontSize} onChange={(e) => setInfoFontSize(Number(e.target.value) || 0)} />
        <FrameField label="카드 너비" value={cardW} onChange={(e) => setCardW(Number(e.target.value) || 0)} />
        <FrameField label="카드 높이" value={cardH} onChange={(e) => setCardH(Number(e.target.value) || 0)} />
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-medium text-slate-500">제목 색상</span>
          <Input value={titleColor} onChange={(e) => setTitleColor(e.target.value)} className="h-8 px-2 text-xs" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-medium text-slate-500">정보 색상</span>
          <Input value={infoColor} onChange={(e) => setInfoColor(e.target.value)} className="h-8 px-2 text-xs" />
        </label>
      </div>
    </div>
  );
}

function FrameField({ label, value, onChange }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-medium text-slate-500">{label}</span>
      <Input type="number" value={value} onChange={onChange} className="h-8 px-2 text-xs" />
    </label>
  );
}

// 테스트용 학생 사진 섹션: 관리자 미리보기 전용. DB/StudentCardTemplate 저장 금지, 화면 이탈 시 사라짐.
// 조정값(x/y/scale/rotate)은 학생 발급 화면의 photo_transform과 동일 방식으로 프레임 안에서만 적용된다.
function TestPhotoSection({ photo, transform, onUpload, onTf, onReset, onClear }) {
  const inputId = React.useId();
  return (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
      <Label className="text-xs font-semibold text-indigo-700">테스트용 학생 사진 (관리자 미리보기 전용)</Label>
      <p className="mt-1 text-[10px] leading-relaxed text-indigo-500">
        실제 학생 사진을 넣었을 때 현재 사진 프레임의 위치·크기가 적절한지 확인하는 용도입니다. 템플릿·DB에 저장되지 않으며 화면을 나가면 사라집니다. 조정값도 저장되지 않습니다.
      </p>
      <div className="mt-2 flex items-center gap-3">
        {photo ? (
          <img src={photo} alt="테스트 학생 사진 미리보기" className="h-10 w-10 flex-none rounded border border-slate-200 bg-white object-cover" />
        ) : (
          <span className="h-10 w-10 flex-none rounded border border-dashed border-indigo-300 bg-white" />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor={inputId} className="inline-flex h-7 cursor-pointer items-center rounded-md bg-indigo-600 px-3 text-xs text-white hover:bg-indigo-500">
            사진 업로드
          </Label>
          <input id={inputId} type="file" accept="image/png,image/jpeg" onChange={onUpload} className="hidden" />
          {photo && (
            <>
              <span className="text-[11px] font-medium text-indigo-600">업로드 완료</span>
              <Button size="sm" variant="ghost" onClick={onClear} className="h-7 px-2 text-xs text-slate-500">
                사진 제거
              </Button>
            </>
          )}
        </div>
      </div>
      {photo && (
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
          <FrameField label="X 이동" value={transform.x} onChange={onTf("x")} />
          <FrameField label="Y 이동" value={transform.y} onChange={onTf("y")} />
          <FrameField label="배율" value={transform.scale} onChange={onTf("scale")} />
          <FrameField label="회전(도)" value={transform.rotate} onChange={onTf("rotate")} />
          <Button size="sm" variant="outline" onClick={onReset} className="h-8 text-xs">초기화</Button>
        </div>
      )}
    </div>
  );
}