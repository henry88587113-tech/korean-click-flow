import { base44 } from "@/api/base44Client";

function unwrap(response) {
  return response?.data ?? response;
}

/**
 * 서버 권위 가격 데이터 조회.
 * 클라이언트가 가격을 조작할 수 없도록 Backend getPricingData에서
 * country_code → tier → plan → server price 순서로 재계산한 결과만 반환받는다.
 *
 * @param {string} countryCode - ISO 3166-1 alpha-2
 * @returns {Promise<{ok:boolean, tier_code?:string, tier_name?:string, currency?:string, currency_symbol?:string, plans?:Array<{code,label,price,duration_months}>, fallback?:boolean, error?:string}>}
 */
export async function getPricingData(countryCode = "") {
  try {
    const response = await base44.functions.invoke("getPricingData", {
      country_code: countryCode,
    });
    return unwrap(response);
  } catch (error) {
    return {
      ok: false,
      error: error?.message || "pricing_data_fetch_failed",
    };
  }
}

/**
 * 서버 검증 결제 주문 생성 (PG 연동 전 — 주문 구조만 준비).
 * 클라이언트 amount를 신뢰하지 않고 서버가 재계산한 금액을 저장한다.
 *
 * @param {{plan_code:string, country_code?:string}} params
 * @returns {Promise<{ok:boolean, order_id?:string, amount?:number, currency?:string, status?:string, error?:string}>}
 */
export async function createPaymentOrder({ planCode, countryCode = "" }) {
  try {
    const response = await base44.functions.invoke("createPaymentOrder", {
      plan_code: planCode,
      country_code: countryCode,
    });
    return unwrap(response);
  } catch (error) {
    return {
      ok: false,
      error: error?.message || "order_creation_failed",
    };
  }
}