import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { captureSalesRef } from "@/lib/salesRef";

/**
 * 영업사원 추천코드(?ref=…) 캡처 — 어느 화면으로 들어와도 90일간 기억한다.
 * 실제 저장은 /apply 상담 신청에서 sales_leads.refCode 로 전달된다.
 */
export default function SalesRefTracker() {
  const location = useLocation();
  useEffect(() => {
    captureSalesRef();
  }, [location.pathname, location.search, location.hash]);
  return null;
}
