"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { clinicDayOfWeek, colomboNow } from "@/lib/clinic-time";
import { formatPatientDate, formatSession } from "@/lib/patient-appointments";
import {
  exceptionReasonMaxLength,
  type AvailabilityExceptionsResponse,
  type AvailabilityResponse,
} from "@/lib/schemas/availability";

const endpoint = "/api/doctor/availability/exceptions";
const wholeDay = "whole-day";
type Exception = AvailabilityExceptionsResponse["exceptions"][number];
type SessionOptions = { value: string; label: string }[];

export function BlockedDates() {
  const [exceptions, setExceptions] = useState<Exception[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [date, setDate] = useState("");
  const [scope, setScope] = useState(wholeDay);
  const [sessionOptions, setSessionOptions] = useState<{
    date: string;
    items: SessionOptions;
    error?: string;
  }>();
  const [reason, setReason] = useState("");
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const today = colomboNow().date;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        const data: AvailabilityExceptionsResponse & { error?: string } =
          await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to load blocked dates.");
        if (!controller.signal.aborted) setExceptions(data.exceptions);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setLoadError(
            cause instanceof Error ? cause.message : "Unable to load blocked dates."
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function loadSessions() {
      try {
        const response = await fetch("/api/doctor/availability", { signal });
        if (!response.ok) throw new Error("Unable to load clinic sessions.");
        const data: AvailabilityResponse = await response.json();
        const dayOfWeek = clinicDayOfWeek(date);
        const items = data.availability
          .filter((session) => session.isActive && session.dayOfWeek === dayOfWeek)
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .map(({ id, startTime, endTime }) => ({
            value: id,
            label: formatSession(startTime, endTime),
          }));
        if (!signal.aborted) setSessionOptions({ date, items });
      } catch {
        if (!signal.aborted) {
          setSessionOptions({
            date,
            items: [],
            error: "Unable to load clinic sessions.",
          });
        }
      }
    }
    void loadSessions();
    return () => controller.abort();
  }, [date]);

  async function update(
    method: "POST" | "DELETE",
    selectedDate: string,
    sessionId?: string
  ) {
    setPending(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          sessionId,
          ...(method === "POST" ? { reason } : {}),
        }),
      });
      if (!response.ok) {
        const data: { error?: string } = await response.json();
        throw new Error(data.error ?? "Unable to update blocked dates.");
      }
      if (method === "POST") {
        const { exception }: { exception: Exception } = await response.json();
        setExceptions((items) =>
          [...items, exception].sort((a, b) =>
            a.exceptionDate.localeCompare(b.exceptionDate)
          )
        );
        setDate("");
        setScope(wholeDay);
        setSessionOptions(undefined);
        setReason("");
        setStatus(sessionId ? "Session blocked." : "Date blocked.");
      } else {
        setExceptions((items) =>
          items.filter(
            (item) =>
              item.exceptionDate !== selectedDate ||
              item.sessionId !== (sessionId ?? null)
          )
        );
        setStatus(sessionId ? "Session block removed." : "Whole-day block removed.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to update blocked dates."
      );
    } finally {
      setPending(false);
    }
  }

  function blockDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (date && !pending)
      void update("POST", date, scope === wholeDay ? undefined : scope);
  }

  const upcoming = exceptions.filter((item) => item.exceptionDate >= today);
  const dateSessions = sessionOptions?.date === date ? sessionOptions : undefined;

  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Blocked dates</h2>
      <p className="text-muted-foreground text-sm">
        Block a whole day or a single clinic session.
      </p>
      <form onSubmit={blockDate} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <DatePicker
            id="blocked-date"
            label="Date"
            minDate={today}
            value={date}
            onChange={(value) => {
              if (value === date) return;
              setDate(value);
              setScope(wholeDay);
              setSessionOptions(undefined);
              setError("");
            }}
            disabled={loading || pending}
          />
          <SelectField
            id="blocked-date-scope"
            label="Block"
            value={scope}
            onValueChange={(value) => {
              setScope(value ?? wholeDay);
              setError("");
            }}
            items={[
              { value: wholeDay, label: "Whole day" },
              ...(dateSessions?.items ?? []),
            ]}
            disabled={!date || loading || pending}
          />
          <Input
            id="blocked-date-reason"
            label="Reason (optional)"
            showLabel
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={exceptionReasonMaxLength}
            disabled={loading || pending}
          />
        </div>
        {date && !dateSessions && (
          <p role="status" className="text-muted-foreground text-sm">
            Loading clinic sessions…
          </p>
        )}
        {dateSessions?.error && (
          <p role="alert" className="text-destructive text-sm">
            {dateSessions.error}
          </p>
        )}
        <Button type="submit" disabled={!date || loading || pending || !!loadError}>
          {scope === wholeDay ? "Block this date" : "Block this session"}
        </Button>
      </form>
      {(error || loadError) && (
        <p role="alert" className="text-destructive text-sm">
          {error || loadError}
        </p>
      )}
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
      {loading && <p className="text-muted-foreground text-sm">Loading blocked dates…</p>}
      {!loading && !loadError && upcoming.length === 0 && (
        <p className="text-muted-foreground text-sm">No upcoming blocked dates.</p>
      )}
      {upcoming.length > 0 && (
        <ul className="divide-y">
          {upcoming.map(({ exceptionDate, reason, sessionId, session }) => (
            <li
              key={`${exceptionDate}:${sessionId ?? wholeDay}`}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="min-w-0">
                <time dateTime={exceptionDate} className="text-sm font-medium">
                  {formatPatientDate(exceptionDate)}
                </time>
                <p className="text-muted-foreground text-sm">
                  {session
                    ? formatSession(session.startTime, session.endTime)
                    : "Whole day"}
                </p>
                {reason && (
                  <p className="text-muted-foreground text-sm wrap-break-word">
                    {reason}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Remove ${session ? formatSession(session.startTime, session.endTime) : "whole day"} block on ${formatPatientDate(exceptionDate)}`}
                disabled={pending}
                onClick={() =>
                  void update("DELETE", exceptionDate, sessionId ?? undefined)
                }
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
