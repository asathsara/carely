"use client";

import { useEffect, useId, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { Plus } from "lucide-react";
import type { z } from "zod";
import { fetchSpecialties, specialtiesUrl } from "@/components/admin/specialty-select";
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
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingRows } from "@/components/workspace/loading-skeleton";
import { Panel } from "@/components/workspace/workspace-ui";
import type { Specialty } from "@/lib/db/schema/specialty";
import { specialtyCreateSchema, specialtyUpdateSchema } from "@/lib/schemas/admin-config";

type SpecialtyDraft = z.infer<typeof specialtyCreateSchema>;

function SpecialtyEditor({
  specialty,
  onSaved,
}: {
  specialty?: Specialty;
  onSaved: (saved: Specialty) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const action = specialty ? "Rename specialty" : "Add specialty";
  const {
    control,
    register,
    reset,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SpecialtyDraft>({
    resolver: zodResolver(specialty ? specialtyUpdateSchema : specialtyCreateSchema),
    defaultValues: { name: specialty?.name ?? "" },
  });
  const name = useWatch({ control, name: "name" });
  const unchanged = specialty && name.trim() === specialty.name;

  async function save(values: SpecialtyDraft) {
    if (unchanged) return;
    try {
      const response = await fetch(
        specialty ? `${specialtiesUrl}/${specialty.id}` : specialtiesUrl,
        {
          method: specialty ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        }
      );
      const data: {
        specialty?: Specialty;
        error?: string;
        details?: { name?: string[] };
      } | null = await response.json().catch(() => null);
      if (!response.ok || !data?.specialty) {
        const fieldError = data?.details?.name?.[0];
        if (fieldError || response.status === 409) {
          setError("name", {
            message: fieldError ?? data?.error ?? "This name is already in use.",
          });
        } else {
          setError("root.server", {
            message: data?.error ?? "Unable to save the specialty.",
          });
        }
        return;
      }
      onSaved(data.specialty);
      setOpen(false);
    } catch {
      setError("root.server", {
        message: "Unable to save the specialty. Please try again.",
      });
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isSubmitting) return;
        if (next) reset({ name: specialty?.name ?? "" });
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            type="button"
            variant={specialty ? "outline" : "default"}
            size="sm"
            aria-label={specialty ? `Rename ${specialty.name}` : undefined}
          >
            {specialty ? (
              "Rename"
            ) : (
              <>
                <Plus aria-hidden="true" />
                {action}
              </>
            )}
          </Button>
        }
      />
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{action}</DialogTitle>
          <DialogDescription>
            {specialty
              ? `Enter a new name for ${specialty.name}.`
              : "Enter the name of the new specialty."}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={handleSubmit(save)}>
          <Input
            id={id}
            label="Specialty name"
            showLabel
            required
            maxLength={120}
            disabled={isSubmitting}
            error={errors.name?.message}
            {...register("name")}
          />
          {errors.root?.server?.message && (
            <p role="alert" className="text-destructive text-sm">
              {errors.root.server.message}
            </p>
          )}
          <DialogFooter>
            <DialogClose
              render={<Button type="button" variant="outline" disabled={isSubmitting} />}
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={isSubmitting || unchanged}>
              {isSubmitting ? "Saving…" : specialty ? "Save changes" : "Add specialty"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SpecialtyDeleteDialog({
  specialty,
  onDeleted,
}: {
  specialty: Specialty;
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (deleting) return;
    setError("");
    setDeleting(true);
    try {
      const response = await fetch(`${specialtiesUrl}/${specialty.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data: { error?: string } | null = await response.json().catch(() => null);
        setError(data?.error ?? "Unable to delete the specialty.");
        return;
      }
      setOpen(false);
      onDeleted();
    } catch {
      setError("Unable to delete the specialty. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (deleting) return;
        setError("");
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Delete ${specialty.name}`}
          />
        }
      >
        Delete
      </DialogTrigger>
      <DialogContent role="alertdialog" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Delete specialty?</DialogTitle>
          <DialogDescription>
            This will permanently delete “{specialty.name}”.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose
            render={<Button type="button" variant="outline" disabled={deleting} />}
          >
            Cancel
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={() => void remove()}
          >
            {deleting ? "Deleting…" : "Delete specialty"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SpecialtyDirectory() {
  const [specialties, setSpecialties] = useState<Specialty[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loadRequest, setLoadRequest] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const request = new AbortController();
    void fetchSpecialties(request.signal)
      .then((data) => {
        if (!request.signal.aborted) setSpecialties(data);
      })
      .catch((cause) => {
        if (!request.signal.aborted) {
          setLoadError(
            cause instanceof Error ? cause.message : "Unable to load specialties."
          );
        }
      });
    return () => request.abort();
  }, [loadRequest]);

  function saveToList(specialty: Specialty, status: string) {
    setSpecialties((current) =>
      [...(current ?? []).filter((item) => item.id !== specialty.id), specialty].sort(
        (left, right) => left.name.localeCompare(right.name)
      )
    );
    setMessage(status);
  }

  return (
    <Panel title="Specialty directory">
      {loadError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-destructive text-sm">
            {loadError}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setLoadError("");
              setLoadRequest((current) => current + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : specialties === null ? (
        <LoadingRows label="Loading specialties…" />
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <SpecialtyEditor onSaved={(saved) => saveToList(saved, "Specialty added.")} />
          </div>
          <p role="status" className={message ? "text-primary text-sm" : "sr-only"}>
            {message}
          </p>
          {specialties.length === 0 ? (
            <EmptyState
              compact
              title="No specialties added yet"
              description="Add a specialty to assign it to doctors and visit reasons."
            />
          ) : (
            <ul className="space-y-2">
              {specialties.map((specialty) => (
                <li
                  key={specialty.id}
                  className="bg-carely-surface flex flex-wrap items-center justify-between gap-3 rounded-xl p-3"
                >
                  <span className="min-w-0 text-sm font-medium break-words">
                    {specialty.name}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <SpecialtyEditor
                      specialty={specialty}
                      onSaved={(saved) => saveToList(saved, "Specialty renamed.")}
                    />
                    <SpecialtyDeleteDialog
                      specialty={specialty}
                      onDeleted={() => {
                        setSpecialties(
                          (current) =>
                            current?.filter((item) => item.id !== specialty.id) ?? null
                        );
                        setMessage("Specialty deleted.");
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
