import { isNull } from "drizzle-orm";
import {
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { doctor } from "./doctor";
import { doctorAvailability } from "./doctor-availability";
import { patient } from "./patient";
import { visitReason } from "./visit-reason";

export const appointment = pgTable(
  "appointment",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patient.id, { onDelete: "restrict" }),
    doctorId: uuid("doctor_id")
      .notNull()
      .references(() => doctor.id, { onDelete: "restrict" }),
    visitReasonId: uuid("visit_reason_id").references(() => visitReason.id, {
      onDelete: "restrict",
    }),
    appointmentDate: date("appointment_date", { mode: "string" }).notNull(),
    availabilityId: uuid("availability_id").references(() => doctorAvailability.id, {
      onDelete: "restrict",
    }),
    sessionStartTime: time("session_start_time"),
    sessionEndTime: time("session_end_time"),
    appointmentNo: integer("appointment_no").notNull(),
    status: text("status").default("booked").notNull(), // 'booked' | 'cancelled' | 'completed'
    source: text("source").default("online").notNull(), // 'online' | 'reception'
    bookedBy: text("booked_by").references(() => user.id, { onDelete: "set null" }),
    cancelledBy: text("cancelled_by").references(() => user.id, { onDelete: "set null" }),
    feeAmount: numeric("fee_amount", { precision: 10, scale: 2 }),
    paymentStatus: text("payment_status").default("unpaid"),
    paidAt: timestamp("paid_at"),
    receivedBy: text("received_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("appointment_patient_date_idx").on(table.patientId, table.appointmentDate),
    unique("appointment_session_date_no_unique").on(
      table.availabilityId,
      table.appointmentDate,
      table.appointmentNo
    ),
    uniqueIndex("appointment_legacy_doctor_date_no_unique")
      .on(table.doctorId, table.appointmentDate, table.appointmentNo)
      .where(isNull(table.availabilityId)),
  ]
);

export type Appointment = typeof appointment.$inferSelect;
export type NewAppointment = typeof appointment.$inferInsert;
