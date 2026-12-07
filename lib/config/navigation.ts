import type { LucideIcon } from "lucide-react";
import {
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ClipboardPenLine,
  ClipboardPlus,
  LayoutDashboard,
  ListOrdered,
  PackageSearch,
  Pill,
  ScrollText,
  Settings,
  Stethoscope,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";

type NavItem = { href: string; icon: LucideIcon; label: string };

export const roleNavigation = {
  patient: [
    { label: "Dashboard", href: "/patient", icon: LayoutDashboard },
    { label: "Book an appointment", href: "/patient/book", icon: CalendarPlus },
    { label: "My appointments", href: "/patient/appointments", icon: CalendarDays },
    { label: "Live Queue", href: "/patient/queue", icon: ListOrdered },
    { label: "Prescriptions", href: "/patient/prescriptions", icon: Pill },
    { label: "Profile", href: "/patient/profile", icon: UserRound },
  ],
  doctor: [
    { label: "Dashboard", href: "/doctor", icon: LayoutDashboard },
    { label: "Patients", href: "/doctor/patients", icon: Users },
    { label: "Clinical Notes", href: "/doctor/notes", icon: ClipboardPenLine },
    { label: "Availability", href: "/doctor/availability", icon: CalendarClock },
  ],
  nurse: [{ label: "Nurse Intake", href: "/nurse/vitals", icon: ClipboardPlus }],
  reception: [
    { label: "Walk-in Registration", href: "/reception/register", icon: UserPlus },
    { label: "On-site Channeling", href: "/reception/channeling", icon: CalendarPlus },
    { label: "Queue Management", href: "/reception/queue", icon: ListOrdered },
    {
      label: "Appointments & Check-in",
      href: "/reception/appointments",
      icon: CalendarDays,
    },
  ],
  pharmacy: [
    { label: "Inventory", href: "/pharmacy/inventory", icon: PackageSearch },
    { label: "Prescriptions", href: "/pharmacy/prescriptions", icon: Pill },
  ],
  admin: [
    { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
    { label: "Appointments", href: "/admin/appointments", icon: CalendarDays },
    { label: "Patient Accounts", href: "/admin/patient-accounts", icon: UserRound },
    { label: "Staff Management", href: "/admin/staff", icon: Users },
    { label: "Specialties", href: "/admin/specialties", icon: Stethoscope },
    { label: "System Settings", href: "/admin/settings", icon: Settings },
    { label: "Audit Trail", href: "/admin/audit", icon: ScrollText },
    { label: "Visit Reasons", href: "/admin/visit-reasons", icon: ClipboardPlus },
  ],
} satisfies Record<string, NavItem[]>;

export function getDefaultRouteForRole(role?: string | null): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "doctor":
      return "/doctor";
    case "nurse":
      return "/nurse/vitals";
    case "reception":
    case "receptionist":
      return "/reception/register";
    case "pharmacy":
    case "pharmacist":
      return "/pharmacy/inventory";
    case "patient":
    default:
      return "/patient";
  }
}
