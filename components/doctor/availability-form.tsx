"use client";

import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { TimeInput } from "@/components/ui/time-input";
import { AvailabilitySkeleton } from "@/components/doctor/availability-skeleton";
import {
  saveAvailabilitySchema,
  type AvailabilityResponse,
  type SaveAvailabilityInput,
} from "@/lib/schemas/availability";

const weekdays = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

function weeklyFormValues(
  availability: AvailabilityResponse["availability"]
): SaveAvailabilityInput {
  return {
    sessions: weekdays.flatMap(({ value }) => {
      const saved = availability.filter((session) => session.dayOfWeek === value);
      if (saved.length) {
        return saved.map(
          ({ dayOfWeek, sessionNo, startTime, endTime, maxPatients, isActive }) => ({
            dayOfWeek,
            sessionNo,
            startTime: startTime.slice(0, 5),
            endTime: endTime.slice(0, 5),
            maxPatients,
            isActive,
          })
        );
      }
      return {
        dayOfWeek: value,
        sessionNo: 0,
        startTime: "09:00",
        endTime: "12:00",
        maxPatients: 10,
        isActive: false,
      };
    }),
  };
}

export function DoctorAvailabilityForm({
  endpoint = "/api/doctor/availability",
  initialAvailability,
  initialError = "",
}: {
  endpoint?: string;
  initialAvailability?: AvailabilityResponse["availability"];
  initialError?: string;
}) {
  const [isLoading, setIsLoading] = useState(
    initialAvailability === undefined && !initialError
  );
  const [loadError, setLoadError] = useState(initialError);
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty, defaultValues },
  } = useForm<SaveAvailabilityInput>({
    resolver: zodResolver(saveAvailabilitySchema),
    defaultValues: weeklyFormValues(initialAvailability ?? []),
  });
  const { fields, append, remove } = useFieldArray({ control, name: "sessions" });

  useEffect(() => {
    if (!isLoading) return;

    const controller = new AbortController();
    const { signal } = controller;
    async function loadAvailability() {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal });
        const data = await response.json();
        if (signal.aborted) return;
        if (!response.ok) {
          throw new Error(data.error || "Unable to load the weekly schedule.");
        }
        reset(weeklyFormValues((data as AvailabilityResponse).availability));
        setLoadError("");
      } catch (error) {
        if (!signal.aborted) {
          setLoadError(
            error instanceof Error ? error.message : "Unable to load the weekly schedule."
          );
        }
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    }

    void loadAvailability();
    return () => controller.abort();
  }, [endpoint, isLoading, reset]);

  async function saveAvailability(values: SaveAvailabilityInput) {
    setSaveError("");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to save the weekly schedule.");
      }
      reset(weeklyFormValues((data as AvailabilityResponse).availability));
      setMessage("Weekly availability saved.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Unable to save the weekly schedule."
      );
    }
  }

  if (isLoading) {
    return <AvailabilitySkeleton />;
  }

  if (loadError) {
    return (
      <Card className="space-y-4 p-6">
        <p role="alert" className="text-destructive text-sm">
          {loadError}
        </p>
        <Button type="button" variant="outline" onClick={() => setIsLoading(true)}>
          Try again
        </Button>
      </Card>
    );
  }

  return (
    <Card className="p-4 sm:p-6">
      <div className="mb-5 space-y-2">
        <h2 className="text-lg font-semibold">Weekly clinic schedule</h2>
        <p className="text-muted-foreground text-sm">
          Enable the sessions you want patients to book. Add another session to any day.
          Times repeat weekly in Sri Lanka time (Asia/Colombo).
        </p>
      </div>
      <form onSubmit={handleSubmit(saveAvailability)} className="space-y-4" noValidate>
        <fieldset disabled={isSubmitting} className="space-y-4">
          <legend className="sr-only">Recurring weekly clinic sessions</legend>
          {weekdays.map((day) => {
            const sessions = fields
              .map((field, index) => ({ field, index }))
              .filter(({ field }) => field.dayOfWeek === day.value);
            return (
              <fieldset key={day.value} className="space-y-4 rounded-lg border p-4">
                <legend className="px-1 text-sm font-semibold">{day.label}</legend>
                {sessions.map(({ field: session, index }) => {
                  const sessionErrors = errors.sessions?.[index];
                  const canRemove = !defaultValues?.sessions?.some(
                    (saved) =>
                      saved?.dayOfWeek === day.value &&
                      saved.sessionNo === session.sessionNo
                  );
                  return (
                    <div key={session.id} className="space-y-3 border-b pb-4">
                      <input
                        type="hidden"
                        {...register(`sessions.${index}.dayOfWeek`, {
                          valueAsNumber: true,
                        })}
                      />
                      <input
                        type="hidden"
                        {...register(`sessions.${index}.sessionNo`, {
                          valueAsNumber: true,
                        })}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Controller
                          name={`sessions.${index}.isActive`}
                          control={control}
                          render={({ field }) => (
                            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
                              <Checkbox
                                ref={field.ref}
                                checked={field.value}
                                disabled={isSubmitting}
                                onCheckedChange={field.onChange}
                                onBlur={field.onBlur}
                              />
                              Session enabled
                            </label>
                          )}
                        />
                        {canRemove && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => remove(index)}
                          >
                            Remove session
                          </Button>
                        )}
                      </div>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <Controller
                          name={`sessions.${index}.startTime`}
                          control={control}
                          render={({ field, fieldState }) => (
                            <TimeInput
                              {...field}
                              id={`clinic-${session.id}-start`}
                              label="Start time"
                              required
                              disabled={isSubmitting}
                              controlSize="compact"
                              error={fieldState.error?.message}
                            />
                          )}
                        />
                        <Controller
                          name={`sessions.${index}.endTime`}
                          control={control}
                          render={({ field, fieldState }) => (
                            <TimeInput
                              {...field}
                              id={`clinic-${session.id}-end`}
                              label="End time"
                              required
                              disabled={isSubmitting}
                              controlSize="compact"
                              error={fieldState.error?.message}
                            />
                          )}
                        />
                        <Input
                          id={`clinic-${session.id}-capacity`}
                          label="Maximum patients"
                          showLabel
                          type="number"
                          min={1}
                          max={32767}
                          step={1}
                          controlSize="compact"
                          error={sessionErrors?.maxPatients?.message}
                          {...register(`sessions.${index}.maxPatients`, {
                            valueAsNumber: true,
                          })}
                        />
                      </div>
                    </div>
                  );
                })}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const sessionNo =
                      Math.max(...sessions.map(({ field }) => field.sessionNo ?? 0)) + 1;
                    append({
                      dayOfWeek: day.value,
                      sessionNo,
                      startTime: "",
                      endTime: "",
                      maxPatients: 10,
                      isActive: true,
                    });
                  }}
                >
                  Add session
                </Button>
              </fieldset>
            );
          })}
        </fieldset>
        {saveError && (
          <p role="alert" className="text-destructive text-sm">
            {saveError}
          </p>
        )}
        {message && !isDirty && (
          <p role="status" className="text-carely-success text-sm">
            {message}
          </p>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting && (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            )}
            {isSubmitting ? "Saving..." : "Save weekly availability"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting || !isDirty}
            onClick={() => {
              reset();
              setSaveError("");
              setMessage("");
            }}
          >
            Discard changes
          </Button>
        </div>
      </form>
    </Card>
  );
}
