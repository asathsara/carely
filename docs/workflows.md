# Carely workflows and APIs

This guide describes the live application. See [deployment](deployment.md) for setup and [testing](testing.md) for current verification commands.

## Authentication and access

- Patients register with email verification. **Forgot password** uses an emailed code. Signed-in patients change their password in Profile through Better Auth, which revokes their other sessions.
- Admins provision staff through Staff Management. The invitation lets staff claim the account and set their password.
- The server takes the actor from the session and checks role, account status, and record access. Patients see their own records. Doctors can review patients with a non-cancelled appointment or an encounter with them. Nurses can read the current waiting intake context. Reception and pharmacy have access scoped to their workflows.
- Use the shared [access policy](../lib/services/access-policy.ts) for record authorization and the [audit contract](../lib/audit/README.md) for writes.

## Doctor availability and booking

| Screen or API                                                   | Behavior                                                                                                                                                                                                                               |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/doctor/availability` and `GET/POST /api/doctor/availability`  | Doctors view and update their own weekly sessions. Each day starts with one row, and doctors can add more sessions. A write updates only submitted sessions. Disable a session with `isActive: false`.                                 |
| `/patient/book` and `GET /api/patient/doctor-finder?reasonId=…` | Search for a doctor and choose a date, or browse by visit reason. The reason-based finder lists active doctors in the mapped specialty, ordered by earliest open clinic date.                                                          |
| `GET /api/appointments/open-dates?doctorId=…`                   | Returns bookable sessions for today and the following 13 calendar days in `Asia/Colombo`. Sessions the patient has already booked are omitted. Reception staff can include `patientId` to check availability for the selected patient. |
| `GET/POST /api/patient/appointments`                            | Lists the signed-in patient's appointments or books with `doctorId` and `date`. Both doctor discovery paths use the same booking request. The server resolves the patient and actor.                                                   |
| `/reception/channeling` and `POST /api/reception/appointments`  | Staff can select an existing patient, including a walk-in, and book an open clinic date. The request includes `patientId`, `doctorId`, and `date`.                                                                                     |
| `POST /api/appointments/:id/cancel`                             | Patients can cancel their own bookings. Receptionists and admins can cancel for a patient. The service rejects past, checked-in, and completed visits.                                                                                 |

Enabled sessions on the same weekday cannot overlap. Each has its own capacity. Patient and reception bookings select a session and store its hours with the appointment. Appointment numbers start at 1 for each session on each date. Previously issued numbers are preserved.

The [booking service](../lib/services/booking.ts) locks the doctor row while checking session capacity and existing appointments. Each patient can have one non-cancelled appointment per session on a given date. Cancelling frees a place in its session and allows the patient to rebook with a new appointment number. A session closes at its end time. Visit reasons are used only to find doctors. See [booking validation](../lib/schemas/booking.ts) and [availability validation](../lib/schemas/availability.ts) for the full input contracts.

## Reception and live queue

- `/reception/register` uses `POST /api/reception/patients` and `GET /api/reception/patients/search?q=…` to register and find patients.
- `/reception/appointments` uses receptionist-only `GET /api/reception/appointments`. Search today's paged results by booking reference, appointment number, patient identifier, or name.
- At check-in, reception selects **Nurse first** or **Direct to doctor**, then tells the patient where to go. `POST /api/queue/check-in` accepts an `appointmentId` and a `destination` of `nurse` or `doctor`. Requests that omit `destination` use the nurse route. The service locks today's booking and creates or reuses its queue entry and encounter in one transaction. Retries use the saved queue entry.
- `/reception/queue` shows the live queue by doctor and date. `/patient/queue` uses `GET /api/patient/queue` to show where to go next. The doctor queue position covers visits ready for or in consultation, ordered by check-in time with the entry ID as a tiebreaker.

The [queue schema](../lib/schemas/queue.ts) defines allowed transitions. The [queue service](../lib/services/queue.ts) rechecks the actor and expected state before a change.

## Intake, consultation, and history

- **Nurse first** follows `waiting` → `intake_done` → `with_doctor` → `completed`.
- **Direct to doctor** starts at `intake_skipped` → `with_doctor` → `completed`.

Clinical writes use the shared appointment → encounter → queue lock order.

| Screen or API                                                                 | Behavior                                                                                                                                                             |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/nurse/vitals` and `GET /api/nurse/queue`                                    | Shows today's waiting visits. The selected visit can be opened with an `encounterId` in the URL.                                                                     |
| `POST /api/encounters/:id/intake`                                             | Validates `vitals`, `complaint`, and `preliminaryNote`. It saves the measurements and observations, advances the queue, and records audit events in one transaction. |
| `/doctor` and `GET /api/doctor/queue`                                         | Shows the active doctor's own checked-in appointments for today.                                                                                                     |
| `POST /api/doctor/queue/:entryId/open`                                        | Only the treating doctor can open a visit routed directly to the doctor or a visit with completed nurse intake. The request body can be empty or `{}`.               |
| `GET /api/doctor/visits/:queueEntryId`                                        | Returns the treating doctor's authorized view of intake, vitals, and clinical notes.                                                                                 |
| `POST /api/encounters/:id/notes` and `POST /api/encounters/:id/prescriptions` | Saves a clinical note or prescription while the encounter is writable by the treating doctor.                                                                        |
| `POST /api/encounters/:id/complete`                                           | Requires a visit note and completes the encounter and queue entry in one transaction. The signed-in patient can read the visit notes after completion.               |
| `/doctor/patients` and `GET /api/doctor/patients/:patientId/history`          | The page lists patients in the doctor's care. Completed visit history includes recorded vitals, notes, and prescriptions.                                            |

A nurse can record vitals, add a preliminary note, or hand off the visit with both sections blank. The [intake schema](../lib/schemas/intake.ts) validates entered measurements, including paired blood-pressure values. After handoff, a nurse can reload their own same-day receipt, which shows only the encounter ID and recorded time. The doctor workspace covers consultation and the later clinical workflow.

## Prescriptions and pharmacy

- Doctors can search the catalogue or type a medicine name. They enter the dose, schedule, duration, and quantity to dispense, and can add instructions. See the [prescription schema](../lib/schemas/prescription.ts).
- Patients can open a completed visit from **Appointments → Past** to read the doctor’s visit notes and see medicines for that visit. **Prescriptions** groups medicines by visit.
- `/pharmacy` and `/pharmacy/stock` use the [medicine and batch API](../app/api/pharmacy/medicines/) for live catalogue management and stock receipt.
- `/pharmacy/prescriptions` searches by patient name or patient number. Staff select the prescription using the patient number, doctor, and issue date.
- Dispensing consumes eligible, unexpired stock from the earliest-expiring batches first. It records the dispense and updates stock, prescription status, and audit together. Insufficient stock rolls back the transaction. Outside-catalogue items consume no stock. A prescription with no catalogue items has nothing to dispense.

## Administration

| Screen                 | Data and actions                                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin`               | Shows active staff, doctors scheduled today, live queues with unfinished entries, and recent audit events.                                     |
| `/admin/staff`         | Manages staff accounts, roles, activation, and invitations through the admin staff API.                                                        |
| `/admin/settings`      | Uses `GET/PUT /api/admin/settings` for the hospital name, address, phone, and email. The shared UI reads the saved hospital details.           |
| `/admin/doctor-finder` | Manages visit reasons and their specialty mappings. Specialties and doctor reassignment use the admin specialty and doctor routes.             |
| `/admin/audit`         | Uses `GET /api/admin/audit` for read-only event history with user, action, date filters, and pagination. CSV export contains the current page. |

## Manual release walkthrough

Use synthetic accounts and a separate test database. Set up an active doctor with a clinic session and a mapped visit reason, plus medicines and stock. Walk one booking through **Nurse first** and one through **Direct to doctor**. Check the patient directions and confirm that the doctor can open the direct visit at check-in and the nurse-routed visit after intake. Continue through prescriptions and pharmacy dispensing. Verify the audit entries, role permissions, stock-shortage rollback, and duplicate-dispense rejection. Record the tested revision, environment, and actual results.

The [test guide](testing.md) describes the current automated suite. The [recovery plan](Carely%20Overdue%20Sprint%20Recovery%20Plan.md) retains the original acceptance checklist.
