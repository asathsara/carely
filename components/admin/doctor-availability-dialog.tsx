"use client";

import { useState } from "react";
import { DoctorAvailabilityForm } from "@/components/doctor/availability-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { StaffListItem } from "@/lib/schemas/staff";

export function DoctorAvailabilityDialog({ member }: { member: StaffListItem }) {
  const [open, setOpen] = useState(false);
  const endpoint = `/api/admin/doctors/${encodeURIComponent(member.id)}/availability`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" />}
        aria-label={`Availability for ${member.name}`}
      >
        Availability
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Availability for {member.name}</DialogTitle>
          <DialogDescription>
            Existing appointments keep their booked dates, numbers, and hours.
          </DialogDescription>
        </DialogHeader>
        {open && <DoctorAvailabilityForm key={endpoint} endpoint={endpoint} />}
      </DialogContent>
    </Dialog>
  );
}
