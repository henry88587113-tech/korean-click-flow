import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import { GRADE_BANDS } from "@/lib/levelExam";
import { kstDateLabel } from "@/lib/studentIdCard";

/**
 * 🪪 2027 코리언클릭 디지털 학생증 카드 (SVG 1020×642 · 모바일/인쇄 공용)
 *   · 코리언클릭 고화질 투명 로고(public/student-id/logo_koreanclick.webp → data URL) + 이름/별명 + K등급 + 발급일 + 고유 번호(KC-ID-2027-XXXX)
 *   · 가짜 직인·서명은 넣지 않는다 → 직인 자리는 "(인)" 으로 비워 두고 깔끔한 인증 마크(✔ VERIFIED · 2027)만 표기
 *   · ref: exportPng(filename) · print()
 */
const CARD_W = 1020;
const CARD_H = 642;
const EXPORT_SCALE = 2;
const LOGO_SRC = `${(import.meta.env && import.meta.env.BASE_URL) || "./"}student-id/logo_koreanclick.webp`;

let cachedLogoDataUrl = null;

function useLogoDataUrl() {
  const [href, setHref] = useState(cachedLogoDataUrl || "");
  useEffect(() => {
    if (cachedLogoDataUrl) { setHref(cachedLogoDataUrl); return; }
    let alive = true;
    (async () => {
      try {
        const res = await fetch(LOGO_SRC);
        if (!res.ok) return;
        const blob = await res.blob();
        const dataUrl = await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result || ""));
          fr.onerror = () => reject(new Error("read_failed"));
          fr.readAsDataURL(blob);
        });
        cachedLogoDataUrl = dataUrl;
        if (alive) setHref(dataUrl);
      } catch (e) { /* 로고 없이도 카드는 그린다 */ }
    })();
    return () => { alive = false; };
  }, []);
  return href;
}

function fitSize(text, maxLen) {
  const len = String(text || "").length;
  if (len <= maxLen) return 34;
  return Math.max(20, Math.floor((maxLen / len) * 34));
}

const StudentIdCardArt = forwardRef(function StudentIdCardArt({ card, lang = "ko" }, ref) {
  const { t } = useI18n();
  const svgRef = useRef(null);
  const logoHref = useLogoDataUrl();
  if (!card) return null;

  const gradeId = String(card.grade || "K1");
  const band = GRADE_BANDS.find((b) => b.id === gradeId);
  // 카드 등급 라벨 — 한국어 화면은 발급 당시 라벨, 다른 언어 화면은 그 언어 등급명
  const gradeLabel = lang === "ko" ? (card.grade_label || (band ? band.label : "")) : (band ? t(band.nameKey) : (card.grade_label || ""));
  const name = card.holder_name || "Student";
  const nameSize = fitSize(name, 16);
  const issued = kstDateLabel(card.issued_at);
  const expires = card.expires_at ? kstDateLabel(`${card.expires_at}T00:00:00+09:00`) : "—";
  const revoked = card.status === "revoked";

  const renderToCanvas = () =>
    new Promise((resolve, reject) => {
      const svgEl = svgRef.current;
      if (!svgEl) return reject(new Error("no_svg"));
      const xml = new XMLSerializer().serializeToString(svgEl);
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = CARD_W * EXPORT_SCALE;
        canvas.height = CARD_H * EXPORT_SCALE;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas);
      };
      img.onerror = () => reject(new Error("render_failed"));
      img.src = url;
    });

  useImperativeHandle(ref, () => ({
    exportPng: async (filename) => {
      const canvas = await renderToCanvas();
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = filename || `koreanclick_student_id_${card.card_no || "card"}.png`;
      a.click();
    },
    print: async () => {
      const canvas = await renderToCanvas();
      const dataUrl = canvas.toDataURL("image/png");
      const w = window.open("", "_blank");
      if (!w) return;
      w.document.write(
        `<html><head><title>${card.card_no || "Student ID"}</title><style>@page{size:A4;margin:14mm}body{margin:0;font-family:Arial,sans-serif;text-align:center}img{width:150mm;max-width:100%}</style></head><body><img src="${dataUrl}" onload="window.print()"></body></html>`
      );
      w.document.close();
    },
  }));

  const infoRows = [
    { label: t("p16.studentId.nameLabel"), value: name, size: nameSize, testid: "student-id-row-name" },
    { label: t("p16.studentId.idNoLabel"), value: card.card_no || "—", size: 28, testid: "student-id-row-number", mono: true },
    { label: t("p16.studentId.gradeLabel"), value: gradeLabel ? `${gradeId} ${gradeLabel}` : gradeId, size: 28, testid: "student-id-row-grade" },
    { label: t("p16.studentId.issueDateLabel"), value: issued, size: 26, testid: "student-id-row-issued" },
    { label: t("p16.studentId.expDateLabel"), value: expires, size: 26, testid: "student-id-row-expires" },
  ];

  return (
    <svg
      ref={svgRef}
      data-testid="student-id-card-svg"
      data-grade={gradeId}
      data-revoked={revoked ? "1" : "0"}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${CARD_W} ${CARD_H}`}
      width={CARD_W}
      height={CARD_H}
      style={{ display: "block", width: "100%", height: "auto", maxWidth: CARD_W }}
    >
      <defs>
        <linearGradient id="kcHeader" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#16215f" />
          <stop offset="55%" stopColor="#253a9e" />
          <stop offset="100%" stopColor="#3f6be0" />
        </linearGradient>
        <linearGradient id="kcAccent" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1f5fd0" />
          <stop offset="100%" stopColor="#f05a1a" />
        </linearGradient>
        <linearGradient id="kcBadge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#eef3ff" />
          <stop offset="100%" stopColor="#dbe6ff" />
        </linearGradient>
        <clipPath id="kcCardClip">
          <rect x="0" y="0" width={CARD_W} height={CARD_H} rx="34" ry="34" />
        </clipPath>
      </defs>

      {/* 카드 바탕 */}
      <g clipPath="url(#kcCardClip)">
        <rect x="0" y="0" width={CARD_W} height={CARD_H} fill="#ffffff" />
        {/* 상단 헤더 밴드 */}
        <rect x="0" y="0" width={CARD_W} height="158" fill="url(#kcHeader)" />
        <circle cx="936" cy="18" r="120" fill="#ffffff" opacity="0.06" />
        <circle cx="820" cy="150" r="90" fill="#ffffff" opacity="0.05" />
        {/* 로고 패널 */}
        <rect x="40" y="28" width="330" height="102" rx="18" ry="18" fill="#ffffff" />
        {logoHref ? (
          <image href={logoHref} x="56" y="38" width="298" height="82" preserveAspectRatio="xMidYMid meet" />
        ) : (
          <text x="205" y="92" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="30" fill="#253a9e">KOREAN CLICK</text>
        )}
        {/* 기관명 */}
        <text x="398" y="72" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="900" fontSize="28" fill="#ffffff" letterSpacing="0.5">KOREAN CLICK</text>
        <text x="398" y="102" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="700" fontSize="19" fill="#dbe6ff">INTERNATIONAL EDUCATION CENTER</text>
        <text x="398" y="128" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="700" fontSize="17" fill="#ffd9a8">코리언클릭 국제교육원 · 2027</text>

        {/* 왼쪽 얇은 강조 바 */}
        <rect x="0" y="158" width="14" height="484" fill="url(#kcAccent)" />

        {/* 제목 */}
        <text x="64" y="232" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="50" fill="#16215f">STUDENT ID CARD</text>
        <text x="66" y="262" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="700" fontSize="17" fill="#6b7aa8" letterSpacing="2">
          {lang === "ko" ? "2027 코리언클릭 자동 학습 학생증" : "2027 KOREANCLICK AUTOMATIC LEARNING · DIGITAL STUDENT ID"}
        </text>

        {/* 정보 행 */}
        {infoRows.map((row, i) => {
          const y = 318 + i * 56;
          return (
            <g key={row.label} data-testid={row.testid}>
              <text x="66" y={y} fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="800" fontSize="19" fill="#8492b8" letterSpacing="1">{row.label}</text>
              <text x="270" y={y + 2} fontFamily={row.mono ? "'Courier New', monospace" : "Arial, 'Noto Sans KR', sans-serif"} fontWeight="900" fontSize={row.size} fill="#141c3a">{row.value}</text>
              {i < infoRows.length - 1 ? <line x1="66" y1={y + 20} x2="640" y2={y + 20} stroke="#e6ebf7" strokeWidth="1.5" /> : null}
            </g>
          );
        })}

        {/* 오른쪽: K등급 배지 */}
        <g data-testid="student-id-grade-badge">
          <rect x="690" y="196" width="276" height="270" rx="26" ry="26" fill="url(#kcBadge)" stroke="#c7d6ff" strokeWidth="2" />
          <text x="828" y="228" textAnchor="middle" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="800" fontSize="16" fill="#5b6ba0" letterSpacing="2">{t("p16.studentId.gradeLabel")}</text>
          <text x="828" y="318" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="96" fill="#16215f">{gradeId}</text>
          <text x="828" y="358" textAnchor="middle" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="900" fontSize="28" fill="#253a9e">{gradeLabel}</text>
          <line x1="722" y1="384" x2="934" y2="384" stroke="#c7d6ff" strokeWidth="2" />
          <text x="828" y="414" textAnchor="middle" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="800" fontSize="17" fill="#16a34a">✔ {t("p16.studentId.verifiedMark")}</text>
          <text x="828" y="442" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="14" fill="#6b7aa8">KOREANCLICK 2027 · AUTO LEARNING</text>
        </g>

        {/* 직인 자리 — 비워 둔다 (가짜 직인·서명 금지) */}
        <g data-testid="student-id-seal-slot">
          <circle cx="828" cy="532" r="44" fill="none" stroke="#c7d6ff" strokeWidth="2" strokeDasharray="6 5" />
          <text x="828" y="542" textAnchor="middle" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="800" fontSize="22" fill="#9aa8cc">(인)</text>
        </g>

        {/* 하단 푸터 */}
        <rect x="0" y="598" width={CARD_W} height="44" fill="#f4f7ff" />
        <text x="64" y="626" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="800" fontSize="15" fill="#5b6ba0">
          {t("p16.studentId.cardFooter")}
        </text>
        <text x="956" y="626" textAnchor="end" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="15" fill="#8492b8">{card.card_no}</text>

        {/* 회수(revoked) 표시 */}
        {revoked ? (
          <g>
            <rect x="0" y="0" width={CARD_W} height={CARD_H} fill="#0f172a" opacity="0.42" />
            <rect x="290" y="280" width="440" height="86" rx="16" fill="#ffffff" opacity="0.94" />
            <text x="510" y="338" textAnchor="middle" fontFamily="Arial, 'Noto Sans KR', sans-serif" fontWeight="900" fontSize="34" fill="#dc2626">{t("p16.studentId.statusRevoked")}</text>
          </g>
        ) : null}
      </g>
      <rect x="1.5" y="1.5" width={CARD_W - 3} height={CARD_H - 3} rx="33" ry="33" fill="none" stroke="#d5def2" strokeWidth="3" />
    </svg>
  );
});

export default StudentIdCardArt;
