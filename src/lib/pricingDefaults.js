/**
 * 국가별 가격 그룹 기본 데이터.
 * 관리자가 PricingTier / CountryPricingMapping Entity에서 변경할 수 있으며,
 * 이 파일은 최초 시드(seed) 데이터로만 사용된다.
 * 런타임 가격은 항상 Backend(getPricingData)에서 서버 권위로 조회한다.
 */

export const PRICING_TIERS = [
  {
    tier_code: "A",
    tier_name: "그룹 A",
    currency: "USD",
    currency_symbol: "$",
    plan_1m_price: 3.99,
    plan_6m_price: 20.99,
    plan_12m_price: 35.99,
    sort_order: 1,
  },
  {
    tier_code: "B",
    tier_name: "그룹 B",
    currency: "USD",
    currency_symbol: "$",
    plan_1m_price: 4.99,
    plan_6m_price: 25.99,
    plan_12m_price: 44.99,
    sort_order: 2,
  },
  {
    tier_code: "C",
    tier_name: "그룹 C",
    currency: "USD",
    currency_symbol: "$",
    plan_1m_price: 6.99,
    plan_6m_price: 36.99,
    plan_12m_price: 62.99,
    sort_order: 3,
  },
  {
    tier_code: "D",
    tier_name: "그룹 D",
    currency: "USD",
    currency_symbol: "$",
    plan_1m_price: 8.99,
    plan_6m_price: 47.99,
    plan_12m_price: 79.99,
    sort_order: 4,
  },
  {
    tier_code: "K",
    tier_name: "한국 거주 외국인",
    currency: "KRW",
    currency_symbol: "₩",
    plan_1m_price: 9900,
    plan_6m_price: 52900,
    plan_12m_price: 89000,
    sort_order: 5,
  },
];

export const COUNTRY_MAPPINGS = [
  // A 그룹
  { country_name: "Myanmar", country_code: "MM", tier_code: "A" },
  { country_name: "Cambodia", country_code: "KH", tier_code: "A" },
  { country_name: "Laos", country_code: "LA", tier_code: "A" },
  { country_name: "Nepal", country_code: "NP", tier_code: "A" },
  { country_name: "Bangladesh", country_code: "BD", tier_code: "A" },
  { country_name: "Pakistan", country_code: "PK", tier_code: "A" },
  { country_name: "Uzbekistan", country_code: "UZ", tier_code: "A" },
  { country_name: "Kyrgyzstan", country_code: "KG", tier_code: "A" },
  { country_name: "Tajikistan", country_code: "TJ", tier_code: "A" },
  { country_name: "Ghana", country_code: "GH", tier_code: "A" },
  { country_name: "Morocco", country_code: "MA", tier_code: "A" },
  { country_name: "Egypt", country_code: "EG", tier_code: "A" },
  { country_name: "Nigeria", country_code: "NG", tier_code: "A" },
  { country_name: "Uganda", country_code: "UG", tier_code: "A" },
  // B 그룹
  { country_name: "India", country_code: "IN", tier_code: "B" },
  { country_name: "Indonesia", country_code: "ID", tier_code: "B" },
  { country_name: "Philippines", country_code: "PH", tier_code: "B" },
  { country_name: "Vietnam", country_code: "VN", tier_code: "B" },
  { country_name: "Thailand", country_code: "TH", tier_code: "B" },
  { country_name: "Malaysia", country_code: "MY", tier_code: "B" },
  { country_name: "China", country_code: "CN", tier_code: "B" },
  { country_name: "Kazakhstan", country_code: "KZ", tier_code: "B" },
  { country_name: "Mongolia", country_code: "MN", tier_code: "B" },
  { country_name: "Sri Lanka", country_code: "LK", tier_code: "B" },
  // C 그룹
  { country_name: "Japan", country_code: "JP", tier_code: "C" },
  { country_name: "Singapore", country_code: "SG", tier_code: "C" },
  { country_name: "Taiwan", country_code: "TW", tier_code: "C" },
  { country_name: "Hong Kong", country_code: "HK", tier_code: "C" },
  { country_name: "United Arab Emirates", country_code: "AE", tier_code: "C" },
  { country_name: "Saudi Arabia", country_code: "SA", tier_code: "C" },
  // D 그룹
  { country_name: "United States", country_code: "US", tier_code: "D" },
  { country_name: "Canada", country_code: "CA", tier_code: "D" },
  { country_name: "United Kingdom", country_code: "GB", tier_code: "D" },
  { country_name: "Germany", country_code: "DE", tier_code: "D" },
  { country_name: "France", country_code: "FR", tier_code: "D" },
  { country_name: "Netherlands", country_code: "NL", tier_code: "D" },
  { country_name: "Switzerland", country_code: "CH", tier_code: "D" },
  { country_name: "Australia", country_code: "AU", tier_code: "D" },
  { country_name: "New Zealand", country_code: "NZ", tier_code: "D" },
  { country_name: "Sweden", country_code: "SE", tier_code: "D" },
  { country_name: "Norway", country_code: "NO", tier_code: "D" },
  { country_name: "Denmark", country_code: "DK", tier_code: "D" },
  // K 그룹 (한국 거주 외국인)
  { country_name: "South Korea (foreign residents)", country_code: "KR", tier_code: "K" },
  // Fallback (매핑되지 않은 국가의 기본 그룹)
  { country_name: "Fallback (기본)", country_code: "", tier_code: "B", is_fallback: true },
];

export const PLAN_DURATION_MONTHS = {
  "1m": 1,
  "6m": 6,
  "12m": 12,
};

export const PLAN_LABELS = {
  "1m": "1개월",
  "6m": "6개월",
  "12m": "12개월",
};