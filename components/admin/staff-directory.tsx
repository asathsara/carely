"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Loader2, Mail, Plus, UserCheck, UserX } from "lucide-react";
import { DoctorAvailabilityDialog } from "@/components/admin/doctor-availability-dialog";
import { DoctorSpecialtyDialog } from "@/components/admin/doctor-specialty-dialog";
import { SpecialtySelect } from "@/components/admin/specialty-select";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel } from "@/components/workspace/workspace-ui";
import { LoadingSkeleton } from "@/components/workspace/loading-skeleton";
import {
  createStaffSchema,
  type CreateStaffInput,
  type StaffListItem,
  type StaffRole,
} from "@/lib/schemas/staff";

const AVAILABLE_ROLES: { value: StaffRole; label: string }[] = [
  { value: "doctor", label: "Doctor" },
  { value: "nurse", label: "Nurse" },
  { value: "pharmacist", label: "Pharmacist" },
  { value: "receptionist", label: "Receptionist" },
];

const staffRowClassName =
  "bg-carely-surface flex flex-col gap-4 rounded-xl p-4 xl:grid xl:grid-cols-12 xl:items-center";

function StaffDirectorySkeleton() {
  return (
    <LoadingSkeleton label="Loading hospital staff…">
      <div className="space-y-3">
        {[0, 1, 2].map((row) => (
          <div key={row} className={staffRowClassName}>
            <div className="flex min-w-0 items-center gap-3 xl:col-span-4">
              <Skeleton className="size-9 shrink-0 rounded-full" />
              <div className="min-w-0 space-y-1">
                <Skeleton className="h-5 w-28 max-w-full" />
                <Skeleton className="h-4 w-36 max-w-full" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 xl:col-span-4">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-24 max-w-full" />
            </div>
            <div className="flex items-center justify-between gap-3 xl:col-span-4 xl:justify-end">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-8 w-24" />
            </div>
          </div>
        ))}
      </div>
    </LoadingSkeleton>
  );
}

export function StaffDirectory() {
  const [staff, setStaff] = useState<StaffListItem[] | null>(null);
  const [directoryError, setDirectoryError] = useState("");
  const [directoryRequest, setDirectoryRequest] = useState(0);
  const [query, setQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);

  const [message, setMessage] = useState("");
  const [inviteWarning, setInviteWarning] = useState("");
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // React Hook Form with Zod validation
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateStaffInput>({
    resolver: zodResolver(createStaffSchema),
    defaultValues: {
      name: "",
      email: "",
      role: "nurse",
      department: "",
      specialtyId: "",
    },
  });

  const selectedRole = useWatch({ control, name: "role" });

  const roleItems = AVAILABLE_ROLES.map((r) => ({
    value: r.value,
    label: r.label,
  }));

  useEffect(() => {
    const request = new AbortController();
    const { signal } = request;
    void fetch("/api/admin/staff", { cache: "no-store", signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load the staff directory.");
        const data: { staff?: StaffListItem[] } = await response.json();
        if (!signal.aborted) setStaff(data.staff ?? []);
      })
      .catch(() => {
        if (!signal.aborted) setDirectoryError("Unable to load the staff directory.");
      });
    return () => request.abort();
  }, [directoryRequest]);

  function reloadDirectory() {
    setDirectoryError("");
    setDirectoryRequest((current) => current + 1);
  }

  const filtered = (staff ?? []).filter((item) =>
    `${item.name} ${item.email} ${item.role === "doctor" ? item.specialty?.name ?? "Unassigned" : item.department} ${item.role}`
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );

  function openAddModal() {
    reset({
      name: "",
      email: "",
      role: "nurse",
      department: "",
      specialtyId: "",
    });
    setMessage("");
    setError("");
    setInviteWarning("");
    setShowAddForm(true);
  }

  const handleCreateStaff = async (values: CreateStaffInput) => {
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to create staff member.");
        return;
      }

      // Show a warning banner if the account was created but the invite email failed
      if (data.inviteSent === false) {
        setInviteWarning(
          data.message ||
            "Staff account created, but the invitation email could not be sent. Use 'Resend Invite' from the directory."
        );
      } else {
        setMessage(data.message || "Staff member created and invitation email sent.");
      }

      setShowAddForm(false);
      reset();
      reloadDirectory();
    } catch {
      setError("Network error while creating staff member.");
    }
  };

  async function handleToggleStatus(member: StaffListItem) {
    setError("");
    setMessage("");
    setActionLoadingId(member.id);

    try {
      const response = await fetch(`/api/admin/staff/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !member.active }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Failed to update staff status.");
        return;
      }

      setStaff(
        (prev) =>
          prev?.map((item) =>
            item.id === member.id ? { ...item, active: !member.active } : item
          ) ?? null
      );
      setMessage(
        `Staff member "${member.name}" marked as ${!member.active ? "active" : "inactive"}.`
      );
    } catch {
      setError("Failed to update staff status.");
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleResendInvite(member: StaffListItem) {
    setError("");
    setMessage("");
    setActionLoadingId(member.id);

    try {
      const response = await fetch(`/api/admin/staff/${member.id}/resend-invite`, {
        method: "POST",
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Failed to resend invite.");
        return;
      }

      setMessage(`Invitation email resent to ${member.email}.`);
    } catch {
      setError("Network error while resending invitation.");
    } finally {
      setActionLoadingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Input
              id="staff-search"
              label="Search staff"
              showLabel
              placeholder="Search staff by name, email or department"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              controlSize="compact"
            />
          </div>
          <Button onClick={openAddModal}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add staff member
          </Button>
        </div>
      </Card>

      {message && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
        >
          {message}
        </div>
      )}

      {inviteWarning && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
        >
          {inviteWarning}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      {showAddForm && (
        <Panel title="Add New Staff Member">
          <form
            onSubmit={(event) => void handleSubmit(handleCreateStaff)(event)}
            className="space-y-5"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="new-staff-name"
                label="Full name"
                showLabel
                maxLength={120}
                placeholder="e.g. Dr. Kasun Bandara"
                disabled={isSubmitting}
                error={errors.name?.message}
                {...register("name")}
              />

              <Input
                id="new-staff-email"
                label="Hospital email address"
                showLabel
                type="email"
                placeholder="e.g. k.bandara@carely.local"
                disabled={isSubmitting}
                error={errors.email?.message}
                {...register("email")}
              />

              <div className="space-y-1.5">
                <label htmlFor="new-staff-role" className="block text-xs font-semibold">
                  Role
                </label>
                <Controller
                  name="role"
                  control={control}
                  render={({ field }) => (
                    <Select
                      items={roleItems}
                      value={field.value}
                      onValueChange={(val) => {
                        if (!val) return;
                        field.onChange(val as StaffRole);
                        if (val !== "doctor") setValue("specialtyId", "");
                      }}
                    >
                      <SelectTrigger id="new-staff-role">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AVAILABLE_ROLES.map((r) => (
                          <SelectItem key={r.value} value={r.value}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.role && (
                  <p className="text-destructive text-xs">{errors.role.message}</p>
                )}
              </div>

              {selectedRole === "doctor" ? (
                <Controller
                  name="specialtyId"
                  control={control}
                  render={({ field, fieldState }) => (
                    <SpecialtySelect
                      id="new-staff-specialty"
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                      triggerRef={field.ref}
                      disabled={isSubmitting}
                      error={fieldState.error?.message}
                    />
                  )}
                />
              ) : (
                <Input
                  id="new-staff-dept"
                  label="Department"
                  showLabel
                  maxLength={120}
                  placeholder={
                    selectedRole === "nurse"
                      ? "e.g. OPD / Emergency"
                      : selectedRole === "receptionist"
                        ? "e.g. Main Lobby"
                        : "e.g. Inpatient Pharmacy"
                  }
                  disabled={isSubmitting}
                  error={errors.department?.message}
                  {...register("department")}
                />
              )}
            </div>

            <p className="text-muted-foreground text-xs">
              <strong>Zero-Knowledge Security:</strong> You do not need to create a temporary password.
              An activation invitation will be dispatched automatically to the staff member&apos;s email.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving &amp; Dispatching Invite...
                  </>
                ) : (
                  "Create Staff & Send Invite"
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => {
                  setShowAddForm(false);
                  reset();
                  setError("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Panel>
      )}

      <Panel title="Staff Directory">
        {directoryError && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <p role="alert" className="text-destructive text-sm">
              {directoryError}
            </p>
            <Button variant="outline" size="sm" onClick={reloadDirectory}>
              Try again
            </Button>
          </div>
        )}
        {staff === null && !directoryError && <StaffDirectorySkeleton />}
        {staff !== null && (
          <div className="space-y-3">
            {filtered.map((member) => (
              <article key={member.id} className={staffRowClassName}>
                <div className="flex min-w-0 items-center gap-3 xl:col-span-4">
                  <Avatar
                    alt={member.name}
                    fallback={member.name
                      .replace(/^Dr\.\s*/, "")
                      .split(" ")
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join("")
                      .toUpperCase() || "ST"}
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold">{member.name}</h3>
                    <p className="text-muted-foreground mt-0.5 text-xs break-all">
                      {member.email}
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-sm xl:col-span-4">
                  <div>
                    <dt className="text-muted-foreground text-xs xl:sr-only">Role</dt>
                    <dd className="mt-1 font-medium capitalize xl:mt-0">
                      {member.role}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground text-xs xl:sr-only">
                      {member.role === "doctor" ? "Specialty" : "Department"}
                    </dt>
                    <dd className="mt-1 xl:mt-0">
                      {member.role === "doctor" ? (
                        <div className="space-y-0.5">
                          <p>{member.specialty?.name ?? "Unassigned"}</p>
                          <DoctorSpecialtyDialog
                            member={member}
                            onSaved={(specialty) => {
                              setStaff(
                                (current) =>
                                  current?.map((item) =>
                                    item.id === member.id
                                      ? { ...item, specialty, department: specialty.name }
                                      : item
                                  ) ?? null
                              );
                              setError("");
                              setMessage(`Specialty updated for ${member.name}.`);
                            }}
                          />
                        </div>
                      ) : (
                        member.department
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-3 xl:col-span-4 xl:justify-end">
                  {!member.active ? (
                    <Badge className="bg-slate-100 text-slate-600">
                      Inactive
                    </Badge>
                  ) : member.inviteStatus === "pending" ? (
                    <Badge className="bg-amber-100 text-amber-800 border-amber-200">
                      Pending Invite
                    </Badge>
                  ) : (
                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                      Active
                    </Badge>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {member.role === "doctor" && member.active && (
                      <DoctorAvailabilityDialog member={member} />
                    )}
                    {member.active && member.inviteStatus === "pending" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={actionLoadingId === member.id}
                        onClick={() => handleResendInvite(member)}
                        title="Resend invitation email"
                      >
                        {actionLoadingId === member.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <Mail className="mr-1.5 h-3.5 w-3.5" />
                            Resend
                          </>
                        )}
                      </Button>
                    )}

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={actionLoadingId === member.id}
                      onClick={() => handleToggleStatus(member)}
                      title={member.active ? "Deactivate account" : "Re-activate account"}
                    >
                      {actionLoadingId === member.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : member.active ? (
                        <>
                          <UserX className="mr-1.5 h-3.5 w-3.5" />
                          Deactivate
                        </>
                      ) : (
                        <>
                          <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                          Activate
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </article>
            ))}

            {!directoryError && !filtered.length && (
              <EmptyState
                compact
                title={
                  staff.length
                    ? "No staff members match your search"
                    : "No staff members in the directory yet"
                }
                description={
                  staff.length
                    ? undefined
                    : "Add a staff member to send them an invitation."
                }
                action={
                  staff.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setQuery("")}
                    >
                      Clear search
                    </Button>
                  )
                }
              />
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
