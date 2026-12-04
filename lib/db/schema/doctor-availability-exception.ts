import { isNotNull, isNull } from "drizzle-orm";
import { date, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { doctor } from "./doctor";
import { doctorAvailability } from "./doctor-availability";

export const doctorAvailabilityException = pgTable(
  "doctor_availability_exception",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    doctorId: uuid("doctor_id")
      .notNull()
      .references(() => doctor.id, { onDelete: "cascade" }),
    exceptionDate: date("exception_date", { mode: "string" }).notNull(),
    availabilityId: uuid("availability_id").references(() => doctorAvailability.id, {
      onDelete: "cascade",
    }),
    reason: text("reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("doctor_availability_exception_whole_day_unique")
      .on(table.doctorId, table.exceptionDate)
      .where(isNull(table.availabilityId)),
    uniqueIndex("doctor_availability_exception_session_unique")
      .on(table.doctorId, table.exceptionDate, table.availabilityId)
      .where(isNotNull(table.availabilityId)),
  ]
);
