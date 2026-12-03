"use client";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PatientDoctorOption } from "@/lib/schemas/booking";
import { cn } from "@/lib/utils";

export function DoctorFinder({
  doctors,
  selectedId,
  onSelect,
}: {
  doctors: PatientDoctorOption[];
  selectedId?: string;
  onSelect: (doctor: PatientDoctorOption) => void;
}) {
  const [query, setQuery] = useState("");
  const [specialty, setSpecialty] = useState("");
  const specialties = Array.from(
    new Set(
      doctors
        .map((doctor) => doctor.specialtyName)
        .filter((value): value is string => value !== null)
    )
  ).sort();
  const search = query.trim().toLowerCase();
  const visible = doctors.filter(
    (doctor) =>
      (!specialty || doctor.specialtyName === specialty) &&
      `${doctor.name} ${doctor.specialtyName ?? ""}`.toLowerCase().includes(search)
  );
  return (
    <div className="space-y-5">
      <Input
        id="patient-doctor-search"
        type="search"
        label="Search by doctor name or specialty"
        showLabel
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search doctors..."
      />
      {specialties.length > 1 && (
        <div role="group" aria-label="Specialty filters" className="flex flex-wrap gap-2">
          {["", ...specialties].map((value) => (
            <Button
              key={value}
              size="sm"
              variant={specialty === value ? "default" : "outline"}
              aria-pressed={specialty === value}
              onClick={() => setSpecialty(value)}
            >
              {value || "All specialties"}
            </Button>
          ))}
        </div>
      )}
      <section className="@container space-y-3">
        <h3 aria-live="polite" className="font-semibold">
          Doctors ({visible.length})
        </h3>
        {visible.length ? (
          <ul className="grid gap-3 @min-[34rem]:grid-cols-2">
            {visible.map((doctor) => {
              const selected = selectedId === doctor.id;
              const action = selected ? "Viewing times" : "View available times";

              return (
                <li
                  key={doctor.id}
                  className={cn(
                    "flex min-w-0 flex-col gap-4 rounded-xl border p-4",
                    selected ? "border-primary bg-carely-surface" : "bg-card"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <Image
                      src="/doctor.svg"
                      alt=""
                      width={42}
                      height={62}
                      className="bg-secondary size-16 shrink-0 rounded-xl object-contain p-1.5"
                    />
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <h4 className="text-base font-semibold">{doctor.name}</h4>
                      <p className="text-muted-foreground mt-1 text-sm">
                        {doctor.specialtyName ?? "General clinic"}
                      </p>
                    </div>
                  </div>
                  <Button
                    className="mt-auto"
                    fullWidth
                    variant={selected ? "secondary" : "outline"}
                    onClick={() => onSelect(doctor)}
                    aria-label={`${action} for ${doctor.name}`}
                  >
                    {action}
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p role="status" className="text-muted-foreground text-sm">
            {doctors.length || search
              ? "No doctors match your search. Try a different name or specialty."
              : "No doctors are currently available. Contact reception for help."}
          </p>
        )}
      </section>
    </div>
  );
}
