import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { PRICING_TIERS } from "@/lib/pricingDefaults";
import { useI18n } from "@/i18n/I18nContext";

const PLAN_FIELDS = [
  { key: "plan_1m_price", labelKey: "premium.plan.oneMonth" },
  { key: "plan_6m_price", labelKey: "premium.plan.sixMonths" },
  { key: "plan_12m_price", labelKey: "premium.plan.twelveMonths" },
];

export default function PricingTierPanel() {
  const { t } = useI18n();
  const [tiers, setTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [seedNeeded, setSeedNeeded] = useState(false);

  const fetchTiers = async () => {
    setLoading(true);
    try {
      const rows = await base44.entities.PricingTier.list("sort_order", 50);
      const list = Array.isArray(rows) ? rows : [];
      if (list.length === 0) {
        setSeedNeeded(true);
      } else {
        setTiers(list);
        setSeedNeeded(false);
      }
    } catch {
      setTiers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTiers();
  }, []);

  const handleSeed = async () => {
    setSaving(true);
    try {
      await base44.entities.PricingTier.bulkCreate(
        PRICING_TIERS.map((tier) => ({
          tier_code: tier.tier_code,
          tier_name: tier.tier_name,
          currency: tier.currency,
          currency_symbol: tier.currency_symbol,
          plan_1m_price: tier.plan_1m_price,
          plan_6m_price: tier.plan_6m_price,
          plan_12m_price: tier.plan_12m_price,
          is_active: true,
          sort_order: tier.sort_order,
        }))
      );
      await fetchTiers();
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (tier) => {
    setEditing({
      id: tier.id,
      tier_code: tier.tier_code,
      tier_name: tier.tier_name,
      currency: tier.currency,
      currency_symbol: tier.currency_symbol,
      plan_1m_price: tier.plan_1m_price,
      plan_6m_price: tier.plan_6m_price,
      plan_12m_price: tier.plan_12m_price,
    });
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await base44.entities.PricingTier.update(editing.id, {
        tier_name: editing.tier_name,
        currency: editing.currency,
        currency_symbol: editing.currency_symbol,
        plan_1m_price: Number(editing.plan_1m_price),
        plan_6m_price: Number(editing.plan_6m_price),
        plan_12m_price: Number(editing.plan_12m_price),
      });
      setEditing(null);
      await fetchTiers();
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (seedNeeded) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm text-slate-500">{t("premium.admin.pricingNoData")}</p>
        <Button onClick={handleSeed} disabled={saving} className="mt-4 rounded-xl">
          {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
          {t("premium.admin.pricingSeed")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {editing && (
        <div className="rounded-2xl border-2 border-blue-200 bg-blue-50 p-4">
          <h4 className="text-sm font-bold text-blue-800">
            {t("premium.admin.pricingEditTitle", { tier: editing.tier_code })}
          </h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {PLAN_FIELDS.map((f) => (
              <div key={f.key}>
                <Label className="text-xs text-slate-600">{t(f.labelKey)} {t("premium.admin.pricingPrice")}</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing[f.key]}
                  onChange={(e) => setEditing({ ...editing, [f.key]: e.target.value })}
                  className="mt-1"
                />
              </div>
            ))}
            <div>
              <Label className="text-xs text-slate-600">{t("premium.currency")}</Label>
              <Input
                value={editing.currency}
                onChange={(e) => setEditing({ ...editing, currency: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs text-slate-600">{t("premium.admin.pricingSymbol")}</Label>
              <Input
                value={editing.currency_symbol}
                onChange={(e) => setEditing({ ...editing, currency_symbol: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Button onClick={handleSave} disabled={saving} size="sm">
              {saving ? <Loader2 className="me-1 h-3 w-3 animate-spin" /> : <Save className="me-1 h-3 w-3" />}
              {t("common.save")}
            </Button>
            <Button onClick={() => setEditing(null)} variant="outline" size="sm">
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="px-3 py-2 text-start font-semibold text-slate-600">{t("premium.admin.pricingGroup")}</th>
              <th className="px-3 py-2 text-start font-semibold text-slate-600">{t("premium.admin.pricingName")}</th>
              <th className="px-3 py-2 text-end font-semibold text-slate-600">{t("premium.plan.oneMonth")}</th>
              <th className="px-3 py-2 text-end font-semibold text-slate-600">{t("premium.plan.sixMonths")}</th>
              <th className="px-3 py-2 text-end font-semibold text-slate-600">{t("premium.plan.twelveMonths")}</th>
              <th className="px-3 py-2 text-center font-semibold text-slate-600">{t("premium.currency")}</th>
              <th className="px-3 py-2 text-center font-semibold text-slate-600">{t("premium.admin.pricingEdit")}</th>
            </tr>
          </thead>
          <tbody>
            {tiers.map((tier) => (
              <tr key={tier.id} className="border-b border-slate-100 last:border-0">
                <td className="px-3 py-2 font-bold text-slate-800">{tier.tier_code}</td>
                <td className="px-3 py-2 text-slate-600">{tier.tier_name}</td>
                <td className="px-3 py-2 text-end text-slate-700">{tier.currency_symbol}{Number(tier.plan_1m_price).toLocaleString()}</td>
                <td className="px-3 py-2 text-end text-slate-700">{tier.currency_symbol}{Number(tier.plan_6m_price).toLocaleString()}</td>
                <td className="px-3 py-2 text-end text-slate-700">{tier.currency_symbol}{Number(tier.plan_12m_price).toLocaleString()}</td>
                <td className="px-3 py-2 text-center text-slate-500">{tier.currency}</td>
                <td className="px-3 py-2 text-center">
                  <Button onClick={() => handleEdit(tier)} variant="outline" size="sm">
                    {t("premium.admin.pricingEdit")}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}