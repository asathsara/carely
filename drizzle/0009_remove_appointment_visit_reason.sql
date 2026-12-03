ALTER TABLE "appointment" DROP CONSTRAINT "appointment_visit_reason_id_visit_reason_id_fk";
--> statement-breakpoint
ALTER TABLE "appointment" DROP COLUMN "visit_reason_id";