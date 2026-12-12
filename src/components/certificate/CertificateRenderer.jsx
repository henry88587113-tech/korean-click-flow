import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { resolveCertificateFlagUrl } from "@/lib/certificateCountryFlags";

// 수료증 합성 렌더러: 템플릿 이미지 위에 학생 정보 + QR을 합성하여 PNG/PDF로 내보낸다.
// 서버 발급된 CertificateRecord + active CertificateTemplate(fileUrl)이 있을 때만 동작.
// 템플릿 파일이 없으면 렌더하지 않는다(가짜 수료증 생성 금지).
const A4 = { landscape: { w: 1123, h: 794 }, portrait: { w: 794, h: 1123 } };

function qrUrl(verifyUrl, size = 300) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=0&data=${encodeURIComponent(
    verifyUrl
  )}`;
}

function loadImage(src, crossOrigin) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image_load_failed"));
    img.src = src;
  });
}

function dateOnly(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * props: { template, record, verifyUrl }
 *   template: { fileUrl, orientation, coordinatesJson?, fileWidth?, fileHeight? }
 *   record: { holder_name, english_name, course_name, grade, issued_at, certificate_number,
 *            total_learning_seconds, total_questions, avg_accuracy, completed_games, language }
 * ref: exportPng(filename), exportPdf(filename)
 */
const CertificateRenderer = forwardRef(function CertificateRenderer(
  { template, record, verifyUrl },
  ref
) {
  const canvasRef = useRef(null);
  const [rendering, setRendering] = useState(false);

  const orientation = template?.orientation === "portrait" ? "portrait" : "landscape";
  const coords = (() => {
    if (template?.coordinatesJson) {
      try {
        const p = JSON.parse(template.coordinatesJson);
        if (p && typeof p === "object") return p;
      } catch {}
    }
    return null;
  })();
  const base = A4[orientation];
  const W = template?.fileWidth || base.w;
  const H = template?.fileHeight || base.h;
  const C = coords || (orientation === "portrait" ? DEFAULT_P : DEFAULT_L);

  const renderToCanvas = async (scale = 1) => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error("canvas 없음");
    const cw = W * scale, ch = H * scale;
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cw, ch);

    // 템플릿 배경
    if (template?.fileUrl) {
      try {
        const bg = await loadImage(template.fileUrl, true);
        ctx.drawImage(bg, 0, 0, cw, ch);
      } catch {
        // 배경 로드 실패 시 흰 배경 유지
      }
    }

    const put = (cfg, text, fontPx, color = "#1a1a1a", weight = 700) => {
      if (!cfg || text == null) return;
      const x = (cfg.x ?? 0.5) * cw;
      const y = (cfg.y ?? 0.5) * ch;
      const maxW = cfg.maxW ? cfg.maxW * scale : cw * 0.6;
      let size = fontPx ? fontPx * scale : (cfg.fontSize || 0.03) * Math.min(cw, ch);
      ctx.textAlign = cfg.align || "center";
      ctx.textBaseline = "middle";
      ctx.font = `${weight} ${size}px 'Arial','Noto Sans KR',sans-serif`;
      let measured = ctx.measureText(String(text)).width;
      while (measured > maxW && size > 9) { size -= 1; ctx.font = `${weight} ${size}px 'Arial','Noto Sans KR',sans-serif`; measured = ctx.measureText(String(text)).width; }
      ctx.fillStyle = color;
      ctx.fillText(String(text), x, y);
    };

    // 말문클릭 세로 수료증 전용 필드. 구형 템플릿 필드도 계속 지원한다.
    if (C.level) put(C.level, record?.completion_level || record?.grade || "수료", null, "#16120b", 700);
    if (C.title) put(C.title, "수료증", null, "#7b0d24", 800);
    if (C.number) put(C.number, `등록번호: ${record?.certificate_number || ""}`, null, "#7b0d24", 700);
    if (C.affiliation) put(C.affiliation, `소    속: ${record?.affiliation || "코리언클릭 국제교육원"}`, null, "#7b0d24", 700);
    if (C.name) put(C.name, `성    명: ${record?.english_name || record?.holder_name || ""}`, null, "#7b0d24", 700);
    if (C.nationality) put(C.nationality, `국    적: ${record?.nationality_label || record?.nationality_code || ""}`, null, "#7b0d24", 700);
    if (C.course) put(C.course, `교육과정: ${record?.course_name || ""}`, null, "#7b0d24", 700);
    if (C.period) put(C.period, `교육기간: ${record?.education_period || ""}`, null, "#7b0d24", 700);
    if (C.issueDate) put(C.issueDate, dateOnly(record?.issued_at).replaceAll("-", ". "), null, "#7b0d24", 700);

    // 구형 범용 좌표 호환
    if (!C.number && C.englishName) put(C.englishName, record?.english_name, null, "#444");
    if (!C.level && C.grade) put(C.grade, record?.grade, null, "#1e3a8a");
    if (!C.issueDate && C.date) put(C.date, `발급일 ${dateOnly(record?.issued_at)}`, null, "#333", 600);
    if (!C.number && C.code) put(C.code, `발급번호 ${record?.certificate_number || ""}`, null, "#333", 600);

    // 학생 국가 국기
    if (C.flag) {
      const src = record?.flag_url || resolveCertificateFlagUrl(record?.nationality_code || record?.nationality_label, template?.defaultFlagUrl || "");
      if (src) {
        try {
          const flag = await loadImage(src, true);
          const fw = (C.flag.w || 0.2) * cw;
          const fh = (C.flag.h || 0.1) * ch;
          ctx.drawImage(flag, (C.flag.x || 0.7) * cw, (C.flag.y || 0.34) * ch, fw, fh);
        } catch {}
      }
    }

    // 통계(선택)
    if (C.stats && record) {
      const x = (C.stats.x ?? 0.18) * cw;
      let y = (C.stats.y ?? 0.78) * ch;
      const size = (C.stats.fontSize || 0.014) * Math.min(cw, ch);
      ctx.fillStyle = "#444";
      ctx.font = `500 ${size}px 'Arial',sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const lines = [
        `총 학습시간: ${Math.round((record.total_learning_seconds || 0) / 3600)}시간`,
        `총 완료 문제: ${record.total_questions || 0}개`,
        `평균 정확도: ${(record.avg_accuracy || 0).toFixed(1)}%`,
      ];
      for (const l of lines) {
        ctx.fillText(l, x, y);
        y += size * 1.6;
      }
    }

    // QR (검정 QR + 흰 배경 보장: 사방 4모듌 이상 Quiet Zone)
    if (C.qr && verifyUrl) {
      try {
        const qr = await loadImage(qrUrl(verifyUrl, 600), true);
        const size = (C.qr.size || 0.16) * Math.min(cw, ch);
        const qx = (C.qr.x ?? 0.82) * cw;
        const qy = (C.qr.y ?? 0.66) * ch;
        const pad = size * 0.12;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(qx - pad, qy - pad, size + pad * 2, size + pad * 2);
        ctx.drawImage(qr, qx, qy, size, size);
      } catch {}
    }
    if (C.qrLabel) put(C.qrLabel, "진위 확인", null, "#7b0d24", 700);

    return canvas;
  };

  useImperativeHandle(ref, () => ({
    exportPng: async (filename) => {
      setRendering(true);
      try {
        const canvas = await renderToCanvas(3);
        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = filename || `MalmoonClick_Certificate_${record?.english_name || "student"}.png`;
        a.click();
      } finally {
        setRendering(false);
      }
    },
    exportPdf: async (filename) => {
      setRendering(true);
      try {
        const canvas = await renderToCanvas(3);
        const img = canvas.toDataURL("image/png");
        const { default: jsPDF } = await import("@/lib/lazyCdn").then((m) => m.loadJsPDF().then((f) => ({ default: f })));
        const isLandscape = orientation === "landscape";
        const pdf = new jsPDF({ orientation: isLandscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
        const pw = pdf.internal.pageSize.getWidth();
        const ph = pdf.internal.pageSize.getHeight();
        const imgRatio = canvas.height / canvas.width;
        let dw = pw, dh = pw * imgRatio;
        if (dh > ph) { dh = ph; dw = ph / imgRatio; }
        pdf.addImage(img, "PNG", (pw - dw) / 2, (ph - dh) / 2, dw, dh);
        pdf.save(filename || `MalmoonClick_Certificate_${record?.english_name || "student"}.pdf`);
      } finally {
        setRendering(false);
      }
    },
  }));

  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <canvas ref={canvasRef} className="block w-full" style={{ aspectRatio: `${W} / ${H}` }} />
      {rendering && <div className="px-3 py-2 text-center text-xs text-slate-500">생성 중…</div>}
    </div>
  );
});

const DEFAULT_L = {
  name: { x: 0.5, y: 0.42, fontSize: 0.04, align: "center" },
  englishName: { x: 0.5, y: 0.48, fontSize: 0.025, align: "center" },
  course: { x: 0.5, y: 0.32, fontSize: 0.035, align: "center" },
  grade: { x: 0.5, y: 0.56, fontSize: 0.03, align: "center" },
  date: { x: 0.5, y: 0.72, fontSize: 0.022, align: "center" },
  code: { x: 0.5, y: 0.82, fontSize: 0.018, align: "center" },
  qr: { x: 0.82, y: 0.66, size: 0.16 },
  stats: { x: 0.18, y: 0.78, fontSize: 0.014 },
};
const DEFAULT_P = {
  level: { x: 0.187, y: 0.109, fontSize: 0.034, align: "center", maxW: 85 },
  title: { x: 0.50, y: 0.152, fontSize: 0.042, align: "center", maxW: 300 },
  number: { x: 0.17, y: 0.295, fontSize: 0.018, align: "left", maxW: 300 },
  affiliation: { x: 0.17, y: 0.335, fontSize: 0.018, align: "left", maxW: 300 },
  name: { x: 0.17, y: 0.375, fontSize: 0.021, align: "left", maxW: 300 },
  nationality: { x: 0.17, y: 0.415, fontSize: 0.018, align: "left", maxW: 300 },
  course: { x: 0.17, y: 0.455, fontSize: 0.018, align: "left", maxW: 300 },
  period: { x: 0.17, y: 0.495, fontSize: 0.018, align: "left", maxW: 300 },
  flag: { x: 0.70, y: 0.34, w: 0.20, h: 0.10 },
  issueDate: { x: 0.50, y: 0.688, fontSize: 0.020, align: "center", maxW: 300 },
  qr: { x: 0.72, y: 0.795, size: 0.18 },
  qrLabel: { x: 0.81, y: 0.936, fontSize: 0.013, align: "center", maxW: 120 },
};

export default CertificateRenderer;