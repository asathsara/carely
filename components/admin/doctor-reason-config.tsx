"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { Panel } from "@/components/workspace/workspace-ui";
import {
  visitReasonCreateSchema,
  visitReasonUpdateSchema,
} from "@/lib/schemas/admin-config";

type Specialty = { id: string; name: string };
type VisitReasonDraft = z.infer<typeof visitReasonCreateSchema>;
type VisitReason = VisitReasonDraft & { id: string };
type FieldErrors = Partial<Record<keyof VisitReasonDraft, string[]>>;
type VisitReasonResponse = {
  reason?: VisitReason;
  error?: string;
  details?: FieldErrors;
};

const reasonsUrl = "/api/admin/visit-reasons";
const emptyDraft = { name: "", specialtyId: "" };

async function fetchConfiguration(signal: AbortSignal) {
  const [specialtyResponse, reasonResponse] = await Promise.all([
    fetch("/api/admin/specialties", { cache: "no-store", signal }),
    fetch(reasonsUrl, { cache: "no-store", signal }),
  ]);
  const specialtyData: { specialties?: Specialty[]; error?: string } =
    await specialtyResponse.json();
  const reasonData: { reasons?: VisitReason[]; error?: string } =
    await reasonResponse.json();
  if (!specialtyResponse.ok || !reasonResponse.ok) {
    throw new Error(
      specialtyData.error ?? reasonData.error ?? "Unable to load configuration."
    );
  }

  return {
    specialties: specialtyData.specialties ?? [],
    reasons: reasonData.reasons ?? [],
  };
}

function VisitReasonForm({
  reason,
  specialties,
  onSaved,
  onDeleted,
  onStart,
}: {
  reason?: VisitReason;
  specialties: Specialty[];
  onSaved: (reason: VisitReason) => void;
  onDeleted?: (id: string) => void;
  onStart: () => void;
}) {
  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting: saving },
  } = useForm<VisitReasonDraft>({
    resolver: zodResolver(reason ? visitReasonUpdateSchema : visitReasonCreateSchema),
    defaultValues: reason
      ? { name: reason.name, specialtyId: reason.specialtyId }
      : emptyDraft,
  });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const id = reason?.id ?? "new";
  const url = reason ? `${reasonsUrl}/${reason.id}` : reasonsUrl;
  const [name, specialtyId] = useWatch({ control, name: ["name", "specialtyId"] });
  const unchanged =
    !!reason && name.trim() === reason.name && specialtyId === reason.specialtyId;
  const specialtyError = errors.specialtyId?.message;
  const saveError = errors.root?.server?.message;

  async function save(values: VisitReasonDraft) {
    if (unchanged || deleteOpen || deleting) return;
    onStart();
    try {
      const response = await fetch(url, {
        method: reason ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data: VisitReasonResponse | null = await response.json().catch(() => null);
      if (!response.ok || !data?.reason) {
        const nameError = data?.details?.name?.[0];
        const specialtyError = data?.details?.specialtyId?.[0];
        if (nameError) setError("name", { type: "server", message: nameError });
        if (specialtyError) {
          setError("specialtyId", { type: "server", message: specialtyError });
        }
        if (!nameError && !specialtyError) {
          setError("root.server", {
            message: data?.error ?? "Unable to save the visit reason. Please try again.",
          });
        }
        return;
      }
      reset(
        reason
          ? { name: data.reason.name, specialtyId: data.reason.specialtyId }
          : emptyDraft
      );
      onSaved(data.reason);
    } catch {
      setError("root.server", {
        message: "Unable to save the visit reason. Please try again.",
      });
    }
  }

  async function remove() {
    if (!reason || !onDeleted || saving || deleting) return;
    onStart();
    setDeleteError("");
    setDeleting(true);
    try {
      const response = await fetch(url, { method: "DELETE" });
      if (!response.ok) {
        const data: { error?: string } | null = await response.json().catch(() => null);
        setDeleteError(
          data?.error ?? "Unable to delete the visit reason. Please try again."
        );
        return;
      }
      setDeleteOpen(false);
      onDeleted(reason.id);
    } catch {
      setDeleteError("Unable to delete the visit reason. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(save, onStart)}
      className={
        reason ? "bg-carely-surface rounded-xl p-3" : "mt-5 rounded-xl border p-4"
      }
    >
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Input
          id={`reason-${id}`}
          label={reason ? "Reason" : "New reason"}
          showLabel
          required
          disabled={saving || deleting}
          controlSize="compact"
          {...register("name", { onChange: () => clearErrors("root.server") })}
          error={errors.name?.message}
        />
        <div className="space-y-1.5">
          <label
            className="block text-xs font-semibold"
            htmlFor={`reason-specialty-${id}`}
          >
            Specialty
          </label>
          <select
            id={`reason-specialty-${id}`}
            required
            disabled={saving || deleting}
            aria-invalid={Boolean(specialtyError)}
            aria-describedby={specialtyError ? `reason-specialty-${id}-error` : undefined}
            className="border-input bg-background h-11 w-full rounded-md border px-3 text-sm"
            {...register("specialtyId", { onChange: () => clearErrors("root.server") })}
          >
            <option value="">Choose a specialty</option>
            {specialties.map((specialty) => (
              <option key={specialty.id} value={specialty.id}>
                {specialty.name}
              </option>
            ))}
          </select>
          {specialtyError && (
            <p
              id={`reason-specialty-${id}-error`}
              role="alert"
              className="text-destructive text-xs"
            >
              {specialtyError}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 sm:pt-5">
          <Button type="submit" disabled={saving || deleting || unchanged}>
            {saving ? "Saving…" : reason ? "Save changes" : "Add reason"}
          </Button>
          {reason && (
            <Dialog
              open={deleteOpen}
              onOpenChange={(open) => {
                if (deleting) return;
                setDeleteOpen(open);
                setDeleteError("");
              }}
            >
              <DialogTrigger
                render={<Button type="button" variant="outline" disabled={saving} />}
              >
                Delete
              </DialogTrigger>
              <DialogContent role="alertdialog" showCloseButton={false}>
                <DialogHeader>
                  <DialogTitle>Delete visit reason?</DialogTitle>
                  <DialogDescription>
                    This will permanently delete “{reason.name}”.
                  </DialogDescription>
                </DialogHeader>
                {deleteError && (
                  <p role="alert" className="text-destructive text-sm">
                    {deleteError}
                  </p>
                )}
                <DialogFooter>
                  <DialogClose
                    render={
                      <Button type="button" variant="outline" disabled={deleting} />
                    }
                  >
                    Cancel
                  </DialogClose>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleting}
                    onClick={() => void remove()}
                  >
                    {deleting ? "Deleting…" : "Delete reason"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>
      {saveError && (
        <p role="alert" className="text-destructive mt-3 text-sm">
          {saveError}
        </p>
      )}
    </form>
  );
}

export function DoctorReasonConfig() {
  const [configuration, setConfiguration] = useState<Awaited<
    ReturnType<typeof fetchConfiguration>
  > | null>(null);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loadRequest, setLoadRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetchConfiguration(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setConfiguration(data);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setLoadError(
            cause instanceof Error ? cause.message : "Unable to load configuration."
          );
        }
      });
    return () => controller.abort();
  }, [loadRequest]);

  function updateList(reason: VisitReason, status: string) {
    setConfiguration(
      (current) =>
        current && {
          ...current,
          reasons: [
            ...current.reasons.filter((item) => item.id !== reason.id),
            reason,
          ].sort((left, right) => left.name.localeCompare(right.name)),
        }
    );
    setMessage(status);
  }

  function removeFromList(id: string) {
    setConfiguration(
      (current) =>
        current && {
          ...current,
          reasons: current.reasons.filter((reason) => reason.id !== id),
        }
    );
    setMessage("Visit reason deleted.");
  }

  const clearMessage = () => setMessage("");

  return (
    <Panel title="Visit reasons" className="min-w-0">
      <p className="text-muted-foreground mb-5 text-sm">
        Each reason maps patients to active doctors in one specialty.
      </p>
      <p role="status" className={message ? "text-primary mb-3 text-sm" : "sr-only"}>
        {message}
      </p>
      {!configuration && !loadError && (
        <LoadingRows
          label="Loading visit reasons and specialties…"
          rowClassName="bg-carely-surface border-0"
        />
      )}
      {configuration && (
        <>
          <div className="space-y-3">
            {configuration.reasons.map((reason) => (
              <VisitReasonForm
                key={reason.id}
                reason={reason}
                specialties={configuration.specialties}
                onStart={clearMessage}
                onSaved={(saved) => updateList(saved, "Visit reason updated.")}
                onDeleted={removeFromList}
              />
            ))}
            {!configuration.reasons.length && (
              <p className="text-muted-foreground text-sm">
                No visit reasons have been configured.
              </p>
            )}
          </div>
          <VisitReasonForm
            specialties={configuration.specialties}
            onStart={clearMessage}
            onSaved={(saved) => updateList(saved, "Visit reason created.")}
          />
        </>
      )}
      {loadError && (
        <>
          <p role="alert" className="text-destructive mt-3 text-sm">
            {loadError}
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-3"
            onClick={() => {
              setLoadError("");
              setLoadRequest((current) => current + 1);
            }}
          >
            Try again
          </Button>
        </>
      )}
    </Panel>
  );
}
