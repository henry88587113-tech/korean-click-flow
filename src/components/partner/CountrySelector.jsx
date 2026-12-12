import React, { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from "@/components/ui/command";
import { ISO_COUNTRIES, OTHER_COUNTRY_CODE } from "@/lib/isoCountries";
import { cn } from "@/lib/utils";

/**
 * Partner 신청 전용 검색형 국가 셀렉터.
 * - 전 세계 ISO 3166-1 국가 검색/선택(영문/한국어/코드).
 * - 목록 마지막 "기타 / 목록에 없음(Other)" 옵션 → 직접 국가명 입력.
 * - Other인 경우 country_code = OTHER(임의 ISO 코드 추측 금지).
 * - 모바일 키보드 오픈 시에도 검색 입력/결과/선택 가능(Popover portal + 스크롤).
 */
export default function CountrySelector({
  value,
  onChange,
  disabled,
  otherCountryName,
  onOtherCountryNameChange,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => ISO_COUNTRIES.find((c) => c.code === value) || null,
    [value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ISO_COUNTRIES;
    return ISO_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.ko.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [query]);

  const handleSelect = (code) => {
    if (code === OTHER_COUNTRY_CODE) {
      onChange(OTHER_COUNTRY_CODE, "");
    } else {
      const c = ISO_COUNTRIES.find((x) => x.code === code);
      onChange(code, c ? c.ko || c.name : "");
    }
    setOpen(false);
    setQuery("");
  };

  const triggerLabel =
    value === OTHER_COUNTRY_CODE
      ? "기타 / 목록에 없음"
      : selected
      ? `${selected.name}${selected.ko ? ` · ${selected.ko}` : ""}`
      : "국가를 검색하여 선택하세요";

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className="w-full justify-between font-normal"
          >
            <span className={cn("flex min-w-0 items-center gap-2", !selected && value !== OTHER_COUNTRY_CODE && "text-muted-foreground")}>
              <Globe className="h-4 w-4 shrink-0 opacity-60" />
              <span className="truncate">{triggerLabel}</span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="국가명 검색 (예: myan, 미얀, nep)"
              value={query}
              onValueChange={setQuery}
            />
            <CommandList className="max-h-[280px]">
              {filtered.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  일치하는 국가가 없습니다.
                </p>
              )}
              <CommandGroup>
                {filtered.map((c) => (
                  <CommandItem
                    key={c.code}
                    value={c.code}
                    onSelect={() => handleSelect(c.code)}
                    className="gap-2"
                  >
                    <span className="w-7 shrink-0 text-xs font-bold text-slate-400">{c.code}</span>
                    <span className="truncate">{c.name}</span>
                    {c.ko && <span className="ml-auto shrink-0 text-xs text-slate-500">{c.ko}</span>}
                    {value === c.code && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem
                  value={OTHER_COUNTRY_CODE}
                  onSelect={() => handleSelect(OTHER_COUNTRY_CODE)}
                  className="gap-2"
                >
                  <Globe className="h-4 w-4 shrink-0 opacity-60" />
                  <span>기타 / 목록에 없음</span>
                  <span className="ml-auto text-xs text-slate-500">Other</span>
                  {value === OTHER_COUNTRY_CODE && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {value === OTHER_COUNTRY_CODE && (
        <div className="space-y-1">
          <Input
            value={otherCountryName}
            onChange={(e) => onOtherCountryNameChange(e.target.value)}
            placeholder="국가명을 직접 입력하세요"
            maxLength={64}
            disabled={disabled}
          />
          <p className="text-[11px] text-slate-500">기타 국가는 관리자 확인 후 처리됩니다.</p>
        </div>
      )}
    </div>
  );
}