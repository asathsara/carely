import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const app = "http://app:3000";
const mailpit = "http://mailpit:8025";
const password = process.env.DEMO_PASSWORD;
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;

const staff = [
  {
    name: "Dr Maya Perera",
    email: "doctor1@example.test",
    role: "doctor",
    page: "/doctor",
  },
  {
    name: "Dr Ravi Silva",
    email: "doctor2@example.test",
    role: "doctor",
    page: "/doctor",
  },
  {
    name: "Leah Demo",
    email: "reception@example.test",
    role: "receptionist",
    page: "/reception/queue",
  },
  { name: "Sam Demo", email: "nurse@example.test", role: "nurse", page: "/nurse/vitals" },
  {
    name: "Kim Demo",
    email: "pharmacy@example.test",
    role: "pharmacist",
    page: "/pharmacy/prescriptions",
  },
];
const patients = [
  {
    name: "Anika Demo",
    email: "patient1@example.test",
    destination: "nurse",
    stage: "complete",
  },
  {
    name: "Nimal Demo",
    email: "patient2@example.test",
    destination: "doctor",
    stage: "complete",
  },
  {
    name: "Meera Demo",
    email: "patient3@example.test",
    destination: "nurse",
    stage: "check-in",
  },
  {
    name: "Rohan Demo",
    email: "patient4@example.test",
    destination: "doctor",
    stage: "check-in",
  },
  {
    name: "Tara Demo",
    email: "patient5@example.test",
    destination: "nurse",
    stage: "intake",
  },
  {
    name: "Amal Demo",
    email: "patient6@example.test",
    destination: "doctor",
    stage: "booked",
  },
];

function validateEnvironment() {
  const database = new URL(process.env.DATABASE_URL ?? "postgresql://invalid");
  assert.ok(
    process.env.COMPOSE_PROJECT_NAME === "carely-demo" &&
      database.protocol === "postgresql:" &&
      database.host === "postgres:5432" &&
      database.pathname === "/carely_demo" &&
      process.env.SMTP_HOST === "mailpit" &&
      process.env.SMTP_PORT === "1025" &&
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(process.env.BETTER_AUTH_URL ?? ""),
    "Run this script in the carely-demo Compose project with its own carely_demo database and Mailpit."
  );
  assert.ok(
    adminEmail && !adminEmail.includes(",") && adminPassword?.length >= 12,
    "Set the local admin credentials."
  );
  assert.ok(password?.length >= 12, "Set DEMO_PASSWORD to at least 12 characters.");
}

// Each role has its own cookie jar. Honor Better Auth's rate limits during onboarding.
function createClient() {
  const cookies = new Map();
  return async (path, { method = "GET", body, status = 200 } = {}) => {
    const headers = { cookie: [...cookies.values()].join("; ") };
    if (method !== "GET") headers.origin = app;
    if (path.startsWith("/api/auth/")) headers.origin = process.env.BETTER_AUTH_URL;
    if (body !== undefined) headers["content-type"] = "application/json";
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(app + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
      });
      if (response.status === 429 && attempt < 4) {
        const retryAfter =
          response.headers.get("retry-after") ?? response.headers.get("x-retry-after");
        const seconds = Number(retryAfter) || 60;
        await response.body?.cancel();
        await delay(seconds * 1000 + 250);
        continue;
      }
      for (const header of response.headers.getSetCookie()) {
        const cookie = header.split(";", 1)[0];
        cookies.set(cookie.split("=", 1)[0], cookie);
      }
      const isJson = response.headers.get("content-type")?.includes("application/json");
      const data = isJson ? await response.json() : await response.text();
      if (![status].flat().includes(response.status)) {
        const detail = data?.code || data?.error || data?.message;
        throw new Error(
          `${method} ${path} returned ${response.status}${detail ? ` (${detail})` : ""}`
        );
      }
      return { data, status: response.status };
    }
  };
}

async function readMail(email, pattern) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const inbox = await fetch(`${mailpit}/api/v1/messages`, {
      signal: AbortSignal.timeout(5000),
    });
    assert.ok(inbox.ok, "Mailpit inbox is unavailable.");
    const { messages = [] } = await inbox.json();
    for (const item of messages) {
      if (!item.To.some((recipient) => recipient.Address === email)) continue;
      const detail = await fetch(`${mailpit}/api/v1/message/${item.ID}`, {
        signal: AbortSignal.timeout(5000),
      });
      assert.ok(detail.ok, "Mailpit message is unavailable.");
      const message = await detail.json();
      const match = message.Text?.match(pattern);
      if (match) return match[1];
    }
    await delay(500);
  }
  throw new Error(`No matching Mailpit message for ${email}.`);
}

function signIn(client, email, accountPassword, status = 200) {
  return client("/api/auth/sign-in/email", {
    method: "POST",
    status,
    body: { email, password: accountPassword },
  });
}

async function openStaffAccount(admin, existingStaff, account, specialty) {
  const client = createClient();
  let member = existingStaff.find((item) => item.email === account.email);
  if (!member) {
    const { data } = await admin("/api/admin/staff", {
      method: "POST",
      status: 201,
      body: {
        name: account.name,
        email: account.email,
        role: account.role,
        ...(account.role === "doctor" && { specialtyId: specialty.id }),
      },
    });
    assert.ok(data.inviteSent, `Invitation failed for ${account.email}.`);
    member = data.staff;
  } else if (member.inviteStatus === "pending") {
    await admin(`/api/admin/staff/${member.id}/resend-invite`, { method: "POST" });
  }

  if (member.inviteStatus === "pending") {
    const token = await readMail(account.email, /\/reset-password\?token=([^\s]+)/);
    await client("/api/auth/reset-password", {
      method: "POST",
      body: { token: decodeURIComponent(token), newPassword: password },
    });
  }
  await signIn(client, account.email, password);
  await client(account.page);

  if (account.role === "doctor") {
    const schedule = `/api/admin/doctors/${member.id}/availability`;
    const {
      data: { availability },
    } = await admin(schedule);
    if (availability.length === 0) {
      await admin(schedule, {
        method: "POST",
        body: {
          sessions: Array.from({ length: 7 }, (_, dayOfWeek) => ({
            dayOfWeek,
            startTime: "00:00",
            endTime: "23:59",
            maxPatients: 20,
            isActive: true,
          })),
        },
      });
    }
  }
  return client;
}

async function openPatientAccount(account) {
  const client = createClient();
  const result = await signIn(client, account.email, password, [200, 401, 403]);
  if (result.status === 200) return client;
  if (result.status === 401) {
    await client("/api/auth/sign-up/email", {
      method: "POST",
      body: { email: account.email, name: account.name, password },
    });
  } else {
    assert.equal(result.data.code, "EMAIL_NOT_VERIFIED");
    await client("/api/auth/email-otp/send-verification-otp", {
      method: "POST",
      body: { email: account.email, type: "email-verification" },
    });
  }
  const otp = await readMail(account.email, /Your verification code is:\s*(\d{6})/);
  await client("/api/auth/email-otp/verify-email", {
    method: "POST",
    body: { email: account.email, otp },
  });
  await signIn(client, account.email, password);
  return client;
}

async function bookToday(patient, doctor, today) {
  const path = "/api/patient/appointments";
  const {
    data: { appointments },
  } = await patient(path);
  const existing = appointments.find(
    (item) =>
      item.date === today && item.doctorId === doctor.id && item.status !== "cancelled"
  );
  if (existing) return existing;

  const {
    data: { dates },
  } = await patient(`/api/appointments/open-dates?doctorId=${doctor.id}`);
  const session = dates.find(({ date }) => date === today);
  assert.ok(session, `No session is bookable today for ${doctor.name}.`);
  const { data } = await patient(path, {
    method: "POST",
    status: 201,
    body: { doctorId: doctor.id, date: today, sessionId: session.sessionId },
  });
  assert.ok(data.success && data.appointment?.id);
  return data.appointment;
}

async function completeVisit({ doctor, patient, queueEntry, medicineId }) {
  const { id, patient: record } = queueEntry;
  if (queueEntry.status !== "completed") {
    const {
      data: { consultation },
    } = await doctor(`/api/doctor/queue/${id}/open`, { method: "POST" });
    assert.equal(consultation.status, "with_doctor");
    const encounter = `/api/encounters/${consultation.encounterId}`;
    const {
      data: { notes },
    } = await doctor(encounter + "/notes");
    if (!notes.length) {
      await doctor(encounter + "/notes", {
        method: "POST",
        status: 201,
        body: { content: "Synthetic visit completed for the Carely demo." },
      });
    }
    const {
      data: { prescriptions },
    } = await patient("/api/patient/prescriptions");
    if (!prescriptions.some((item) => item.encounterId === consultation.encounterId)) {
      await doctor(encounter + "/prescriptions", {
        method: "POST",
        status: 201,
        body: {
          items: [
            {
              medicineId,
              dosage: "Demo dose",
              frequency: "Demo schedule",
              durationDays: 1,
              quantity: 2,
            },
          ],
        },
      });
    }
    const { data } = await doctor(encounter + "/complete", { method: "POST" });
    assert.equal(data.consultation.status, "completed");
  }
  await doctor(`/api/doctor/visits/${id}`);
  await doctor(`/api/doctor/patients/${record.id}/history`);
  const {
    data: { prescriptions },
  } = await patient("/api/patient/prescriptions");
  const prescription = prescriptions.find(
    (item) => item.appointmentId === queueEntry.appointmentId
  );
  assert.ok(prescription?.hasVisitSummary);
  await patient(`/patient/appointments/${queueEntry.appointmentId}`);
  return prescription;
}

async function seedDemo() {
  validateEnvironment();
  const seed = spawnSync("pnpm", ["seed:admin"], { stdio: "inherit" });
  if (seed.error) throw seed.error;
  assert.equal(seed.status, 0, "Administrator seed did not complete.");

  const anonymous = createClient();
  await anonymous("/login");
  await anonymous("/api/admin/staff", { status: 401 });

  const admin = createClient();
  await signIn(admin, adminEmail, adminPassword);
  const {
    data: { specialties },
  } = await admin("/api/admin/specialties");
  const specialty = specialties.find((item) => item.name === "General Medicine");
  assert.ok(specialty, "The default General Medicine specialty is missing.");
  const {
    data: { staff: existingStaff },
  } = await admin("/api/admin/staff");
  const staffClients = [];
  for (const account of staff) {
    staffClients.push(await openStaffAccount(admin, existingStaff, account, specialty));
  }
  console.log("Verified admin and all five staff logins.");
  const [doctor, secondDoctor, reception, nurse, pharmacy] = staffClients;

  const reasonName = "General check-up";
  const {
    data: { reasons },
  } = await admin("/api/admin/visit-reasons");
  let reason = reasons.find((item) => item.name === reasonName);
  if (!reason) {
    const { data } = await admin("/api/admin/visit-reasons", {
      method: "POST",
      status: 201,
      body: { name: reasonName, specialtyId: specialty.id },
    });
    reason = data.reason;
  }

  const catalogue = "/api/pharmacy/medicines";
  const {
    data: { medicines, today },
  } = await pharmacy(catalogue);
  const medicineName = "Carely Demo Tablet";
  let medicine = medicines.find((item) => item.name === medicineName);
  if (!medicine) {
    const { data } = await pharmacy(catalogue, {
      method: "POST",
      status: 201,
      body: { name: medicineName, form: "Tablet", strength: "Demo" },
    });
    medicine = data.medicine;
  }

  const demoVisits = [];
  for (const account of patients) {
    const patient = await openPatientAccount(account);
    const {
      data: { doctors },
    } = await patient(`/api/patient/doctor-finder?reasonId=${reason.id}`);
    assert.ok(
      staff
        .slice(0, 2)
        .every((item) => doctors.some((candidate) => candidate.name === item.name))
    );
    const doctorIndex = account.stage === "booked" ? 1 : 0;
    const treatingDoctor = doctors.find((item) => item.name === staff[doctorIndex].name);
    const appointment = await bookToday(patient, treatingDoctor, today);
    const queuePath = `/api/queue?doctorId=${treatingDoctor.id}&date=${today}`;
    const {
      data: { entries },
    } = await reception(queuePath);
    let queueEntry = entries.find((item) => item.appointmentId === appointment.id);
    if (!queueEntry && account.stage !== "booked") {
      const { data } = await reception("/api/queue/check-in", {
        method: "POST",
        status: 201,
        body: { appointmentId: appointment.id, destination: account.destination },
      });
      assert.equal(
        data.entry.status,
        account.destination === "nurse" ? "waiting" : "intake_skipped"
      );
      const { data: updated } = await reception(queuePath);
      queueEntry = updated.entries.find((item) => item.id === data.entry.id);
      assert.ok(queueEntry, "Reception queue is missing a checked-in demo patient.");
    }

    let prescription;
    if (queueEntry) {
      if (
        queueEntry.status === "waiting" &&
        ["intake", "complete"].includes(account.stage)
      ) {
        const {
          data: { entries: waiting },
        } = await nurse("/api/nurse/queue");
        const intake = waiting.find((item) => item.id === queueEntry.id);
        assert.ok(intake);
        const { data } = await nurse(`/api/encounters/${intake.encounterId}/intake`, {
          method: "POST",
          status: 201,
          body: {
            vitals: { heartRate: 72 },
            preliminaryNote: "Synthetic nurse intake for the Carely demo.",
          },
        });
        assert.equal(data.intake.status, "intake_done");
      }
      if (account.stage === "complete") {
        prescription = await completeVisit({
          doctor,
          patient,
          queueEntry,
          medicineId: medicine.id,
        });
      }
    }
    const {
      data: { entry },
    } = await patient("/api/patient/queue");
    assert.equal(entry?.appointmentId, queueEntry ? appointment.id : undefined);
    if (prescription) assert.equal(entry.status, "completed");
    if (entry?.status === "intake_skipped" || entry?.status === "intake_done") {
      assert.ok(entry.position > 0);
    }
    demoVisits.push({ account, state: entry?.status ?? "booked", prescription });
    console.log(`Verified ${account.email} through ${entry?.status ?? "booking"}.`);
  }

  const completed = demoVisits[0].prescription;
  assert.ok(completed);
  const prescriptionPath = `/api/prescriptions/${completed.id}`;
  const dispensePath = `/api/pharmacy/prescriptions/${completed.id}/dispense`;
  const {
    data: { prescription },
  } = await pharmacy(prescriptionPath);
  if (prescription.dispensing.status === "insufficient_stock") {
    const { data } = await pharmacy(dispensePath, {
      method: "POST",
      body: {},
      status: 409,
    });
    assert.match(data.error, /^Insufficient stock for:/);
    const expiry = new Date(`${today}T00:00:00Z`);
    expiry.setUTCFullYear(expiry.getUTCFullYear() + 1);
    await pharmacy(`${catalogue}/${medicine.id}/batches`, {
      method: "POST",
      status: 201,
      body: {
        batchNo: `DEMO-${today}`,
        expiryDate: expiry.toISOString().slice(0, 10),
        quantity: 50,
      },
    });
  }
  if (prescription.dispensing.status !== "dispensed") {
    const { data } = await pharmacy(dispensePath, { method: "POST", body: {} });
    assert.equal(data.status, "dispensed");
  }
  const { data: duplicate } = await pharmacy(dispensePath, {
    method: "POST",
    body: {},
    status: 409,
  });
  assert.equal(duplicate.error, "This prescription was already dispensed.");
  const { data: after } = await pharmacy(prescriptionPath);
  assert.equal(after.prescription.dispensing.status, "dispensed");

  await doctor("/api/doctor/queue");
  await secondDoctor("/api/doctor/queue");
  await admin("/admin/patient-accounts");
  await admin("/admin/appointments");
  await admin("/api/admin/audit");
  console.log(`Demo visits for ${today} in Asia/Colombo:`);
  for (const { account, state } of demoVisits)
    console.log(`  ${account.email}  ${state}`);
  console.log(
    "Verified both consultation paths, patient visit history, and pharmacy dispensing."
  );
}

seedDemo().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
