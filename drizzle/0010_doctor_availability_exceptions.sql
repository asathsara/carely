CREATE TABLE "doctor_availability_exception" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doctor_id" uuid NOT NULL,
	"exception_date" date NOT NULL,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_availability_exception_doctor_date_unique" UNIQUE("doctor_id","exception_date")
);
--> statement-breakpoint
ALTER TABLE "doctor_availability_exception" ADD CONSTRAINT "doctor_availability_exception_doctor_id_doctor_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctor"("id") ON DELETE cascade ON UPDATE no action;