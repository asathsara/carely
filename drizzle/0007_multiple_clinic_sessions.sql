ALTER TABLE "doctor_availability" DROP CONSTRAINT "doctor_availability_doctor_day_unique";--> statement-breakpoint
ALTER TABLE "appointment" ADD COLUMN "availability_id" uuid;--> statement-breakpoint
ALTER TABLE "appointment" ADD COLUMN "session_start_time" time;--> statement-breakpoint
ALTER TABLE "appointment" ADD COLUMN "session_end_time" time;--> statement-breakpoint
ALTER TABLE "doctor_availability" ADD COLUMN "session_no" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_availability_id_doctor_availability_id_fk" FOREIGN KEY ("availability_id") REFERENCES "public"."doctor_availability"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_availability" ADD CONSTRAINT "doctor_availability_doctor_day_session_unique" UNIQUE("doctor_id","day_of_week","session_no");--> statement-breakpoint
UPDATE "appointment" AS booking
SET "availability_id" = session."id",
    "session_start_time" = session."start_time",
    "session_end_time" = session."end_time"
FROM "doctor_availability" AS session
WHERE session."doctor_id" = booking."doctor_id"
  AND session."day_of_week" = EXTRACT(DOW FROM booking."appointment_date")
  AND session."session_no" = 0;
