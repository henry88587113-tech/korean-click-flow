import React, { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { ISO_COUNTRIES } from "@/lib/isoCountries";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 프로필 국가 선택 (검색형).
 * - 한국어명·영문명·ISO 코드로 검색
 * - 선택 시 ISO 2자리 코드만 onChange로 전달 → 잘못된 코드 입력 불가
 * - 기존 저장값(country_code)이 있으면 그대로 표시
 */
export default function ProfileCountrySelect({ value, onChange, disabled }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const selected = useMemo(
    () => ISO_COUNTRIES.find((c) => c.code === value) || null,
    [value]
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={t("p2.profile.countryLabel")}
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          <span
            className={cn(
              "flex min-w-0 items-center gap-2 truncate",
              !selected && "text-slate-400"
            )}
          >
            <Globe className="h-4 w-4 shrink-0 opacity-70" />
            {selected
              ? `${selected.ko} · ${selected.name}`
              : t("p2.profile.countrySelectPlaceholder")}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[--radix-popover-trigger-width] p-0">
        <Command>
          <CommandInput placeholder={t("p2.profile.countrySearchPlaceholder")} />
          <CommandList className="max-h-64">
            <CommandEmpty>{t("p2.profile.countryNoResult")}</CommandEmpty>
            {ISO_COUNTRIES.map((c) => (
              <CommandItem
                key={c.code}
                value={`${c.ko} ${c.name} ${c.code}`}
                onSelect={() => {
                  onChange(c.code);
                  setOpen(false);
                }}
              >
                <Check
                  className={cn(
                    "mr-2 h-4 w-4 shrink-0",
                    value === c.code ? "opacity-100" : "opacity-0"
                  )}
                />
                <span className="min-w-0 flex-1 truncate">{c.ko}</span>
                <span className="ml-2 shrink-0 text-xs text-slate-400">{c.name}</span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}