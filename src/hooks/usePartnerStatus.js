import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

/**
 * 현재 사용자의 Student Partner 승인 여부를 가볍게 조회.
 * - StudentPartner.list()는 RLS로 본인 파트너 레코드만 반환(단일 경량 쿼리).
 * - getPartnerDashboard 전체 통계를 부르지 않고 메뉴 노출 여부만 판별.
 */
export default function usePartnerStatus() {
  const [state, setState] = useState({
    loading: true,
    isPartner: false,
    partnerCode: "",
    partnerStatus: "",
  });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const list = await base44.entities.StudentPartner.list("-created_date", 5);
        const arr = Array.isArray(list) ? list : [];
        if (!mounted) return;
        if (arr.length === 0) {
          setState({ loading: false, isPartner: false, partnerCode: "", partnerStatus: "" });
          return;
        }
        const p = arr[0];
        setState({
          loading: false,
          isPartner: true,
          partnerCode: String(p.partner_code || ""),
          partnerStatus: String(p.partner_status || ""),
        });
      } catch {
        if (mounted) setState({ loading: false, isPartner: false, partnerCode: "", partnerStatus: "" });
      }
    })();
    return () => { mounted = false; };
  }, []);

  return state;
}