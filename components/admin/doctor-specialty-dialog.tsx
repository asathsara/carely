"use client";

import { useId, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { SpecialtySelect } from "@/components/admin/specialty-select";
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
import type { Specialty } from "@/lib/db/schema/specialty";
import { doctorSpecialtySchema } from "@/lib/schemas/admin-config";
import type { StaffListItem } from "@/lib/schemas/staff";

type Assignment = z.infer<typeof doctorSpecialtySchema>;

export function DoctorSpecialtyDialog({
  member,
  onSaved,
}: {
  member: StaffListItem;
  onSaved: (specialty: Specialty) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const currentId = member.specialty?.id ?? "";
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Assignment>({
    resolver: zodResolver(doctorSpecialtySchema),
    defaultValues: { specialtyId: currentId },
  });
  const selectedId = useWatch({ control, name: "specialtyId" });

  async function save(values: Assignment) {
    if (values.specialtyId === currentId) return;
    try {
      const response = await fetch(`/api/admin/doctors/${member.id}/specialty`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data: {
        specialty?: Specialty;
        error?: string;
        details?: { specialtyId?: string[] };
      } | null = await response.json().catch(() => null);
      if (!response.ok || !data?.specialty) {
        const fieldError = data?.details?.specialtyId?.[0];
        if (fieldError) setError("specialtyId", { message: fieldError });
        else
          setError("root.server", {
            message: data?.error ?? "Unable to update the specialty.",
          });
        return;
      }
      onSaved(data.specialty);
      setOpen(false);
    } catch {
      setError("root.server", {
        message: "Unable to update the specialty. Please try again.",
      });
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isSubmitting) return;
        if (next) reset({ specialtyId: currentId });
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button type="button" variant="link" className="text-xs" />}>
        Change specialty
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Change specialty</DialogTitle>
          <DialogDescription>Choose a specialty for {member.name}.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={handleSubmit(save)} className="space-y-4">
          <Controller
            name="specialtyId"
            control={control}
            render={({ field, fieldState }) => (
              <SpecialtySelect
                id={id}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                triggerRef={field.ref}
                currentSpecialty={member.specialty}
                disabled={isSubmitting}
                error={fieldState.error?.message}
              />
            )}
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
            <Button
              type="submit"
              disabled={isSubmitting || !selectedId || selectedId === currentId}
            >
              {isSubmitting ? "Saving…" : "Save specialty"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
