"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Specialty } from "@/lib/db/schema/specialty";
import { cn } from "@/lib/utils";

export const specialtiesUrl = "/api/admin/specialties";

export async function fetchSpecialties(signal: AbortSignal): Promise<Specialty[]> {
  const response = await fetch(specialtiesUrl, { cache: "no-store", signal });
  const data: { specialties?: Specialty[]; error?: string } | null = await response
    .json()
    .catch(() => null);
  if (!response.ok || !data?.specialties) {
    throw new Error(data?.error ?? "Unable to load specialties.");
  }
  return data.specialties;
}

export function SpecialtySelect({
  id,
  value,
  onValueChange,
  onBlur,
  triggerRef,
  currentSpecialty,
  disabled,
  error,
  compact,
}: {
  id: string;
  value?: string;
  onValueChange: (value: string) => void;
  onBlur: () => void;
  triggerRef: Ref<HTMLButtonElement>;
  currentSpecialty?: Specialty | null;
  disabled?: boolean;
  error?: string;
  compact?: boolean;
}) {
  const [options, setOptions] = useState<Specialty[] | null>(null);
  const [loadState, setLoadState] = useState<"idle" | "loading" | "error">("idle");
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => () => requestRef.current?.abort(), []);

  async function refresh() {
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;
    setLoadState("loading");
    try {
      const specialties = await fetchSpecialties(request.signal);
      if (!request.signal.aborted) {
        setOptions(specialties);
        setLoadState("idle");
      }
    } catch {
      if (!request.signal.aborted) setLoadState("error");
    }
  }

  const selected =
    options?.find((option) => option.id === value) ??
    (options === null && currentSpecialty?.id === value ? currentSpecialty : null);
  const items = options?.map(({ id, name }) => ({ value: id, label: name })) ?? [];

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold">
        Specialty
      </label>
      <Select
        items={items}
        value={value || null}
        disabled={disabled}
        onOpenChange={(open) => {
          if (open) void refresh();
        }}
        onValueChange={(next) => {
          if (next !== null && loadState === "idle") onValueChange(next);
        }}
      >
        <SelectTrigger
          id={id}
          ref={triggerRef}
          onBlur={onBlur}
          aria-required="true"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(compact && "min-h-11 sm:min-h-11", error && "border-destructive")}
        >
          <SelectValue>
            {() =>
              selected?.name ?? (value ? "Specialty unavailable" : "Choose a specialty")
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {loadState === "loading" && (
            <SelectItem value="loading" disabled>
              Loading specialties…
            </SelectItem>
          )}
          {loadState === "error" && (
            <SelectItem value="error" disabled>
              Couldn’t load specialties. Reopen to retry.
            </SelectItem>
          )}
          {loadState === "idle" && options?.length === 0 && (
            <SelectItem value="empty" disabled>
              No specialties available.
            </SelectItem>
          )}
          {loadState === "idle" &&
            items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
