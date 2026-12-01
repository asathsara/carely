import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseIntakeForm } from "@/lib/intake-form";
import { recordIntakeSchema, type RecordIntakeInput } from "@/lib/schemas/intake";
import { recordIntake } from "@/lib/services/intake";
import { auditLog } from "@/lib/db/schema/audit-log";
import { preliminaryNote } from "@/lib/db/schema/preliminary-note";
import { vitals } from "@/lib/db/schema/vitals";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  assertEncounterWritable: vi.fn(),
  transitionQueueEntry: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: { transaction: mocks.transaction } }));
vi.mock("@/lib/services/encounter", () => ({
  assertEncounterWritable: mocks.assertEncounterWritable,
}));
vi.mock("@/lib/services/queue", () => ({
  transitionQueueEntry: mocks.transitionQueueEntry,
}));

const actor = { userId: "nurse-user", role: "nurse" };
const encounterId = "11111111-1111-4111-8111-111111111111";

function prepare() {
  const select = vi.fn(() => ({
    from: () => ({ where: () => ({ limit: async () => [{ id: "queue-entry" }] }) }),
  }));
  const insert = vi.fn((table) => ({
    values: (values: object) => {
      writes.push({ table, values });
      const id = table === vitals ? "vitals-id" : "note-id";
      return { returning: async () => [{ id }] };
    },
  }));
  const writes: { table: unknown; values: object }[] = [];
  const tx = { select, insert };
  mocks.assertEncounterWritable.mockResolvedValue({
    id: encounterId,
    appointmentId: "appointment",
  });
  mocks.transaction.mockImplementation(async (run) => run(tx));
  return { tx, writes };
}

beforeEach(() => vi.resetAllMocks());

describe("Optional nurse intake fields", () => {
  it("parses a blank form and trims the single note", () => {
    const form = new FormData();
    expect(parseIntakeForm(form)).toMatchObject({ success: true, data: { vitals: {} } });
    form.set("preliminaryNote", "  Resting comfortably.  ");
    form.append("additionalName", "blood_glucose");
    form.append("additionalValue", "5.4 mmol/L");
    expect(parseIntakeForm(form)).toMatchObject({
      success: true,
      data: {
        vitals: { additional: { blood_glucose: "5.4 mmol/L" } },
        preliminaryNote: "Resting comfortably.",
      },
    });
  });

  it.each([
    { vitals: { bpSystolic: 120 } },
    { vitals: { bpSystolic: 80, bpDiastolic: 85 } },
    { vitals: { spo2: 101 } },
    { vitals: {}, preliminaryNote: "x".repeat(5001) },
  ])("still rejects invalid entered fields (%#)", (intake) => {
    expect(recordIntakeSchema.safeParse(intake).success).toBe(false);
  });

  const scenarios: {
    name: string;
    intake: RecordIntakeInput;
    vitalsId: string | null;
    preliminaryNoteId: string | null;
  }[] = [
    {
      name: "blank intake",
      intake: {
        vitals: { spo2: null, additional: { measurement: null } },
        preliminaryNote: " ",
      },
      vitalsId: null,
      preliminaryNoteId: null,
    },
    {
      name: "note only",
      intake: { vitals: {}, preliminaryNote: " Resting comfortably. " },
      vitalsId: null,
      preliminaryNoteId: "note-id",
    },
    {
      name: "vitals only",
      intake: { vitals: { spo2: 0 } },
      vitalsId: "vitals-id",
      preliminaryNoteId: null,
    },
    {
      name: "note and additional measurement",
      intake: {
        vitals: { additional: { marker: false } },
        preliminaryNote: "  Resting comfortably.",
      },
      vitalsId: "vitals-id",
      preliminaryNoteId: "note-id",
    },
  ];

  it.each(scenarios)(
    "hands off $name and writes only recorded data",
    async (scenario) => {
      const { tx, writes } = prepare();
      await expect(
        recordIntake({ encounterId, actor, intake: scenario.intake })
      ).resolves.toMatchObject({
        status: "intake_done",
        vitalsId: scenario.vitalsId,
        preliminaryNoteId: scenario.preliminaryNoteId,
      });
      expect(writes.map(({ table }) => table)).toEqual([
        ...(scenario.vitalsId ? [vitals] : []),
        ...(scenario.preliminaryNoteId ? [preliminaryNote] : []),
        auditLog,
      ]);
      if (scenario.vitalsId)
        expect(writes[0].values).toMatchObject(scenario.intake.vitals);
      if (scenario.preliminaryNoteId) {
        expect(
          writes.find(({ table }) => table === preliminaryNote)?.values
        ).toMatchObject({
          content: "Resting comfortably.",
        });
      }
      expect(mocks.transitionQueueEntry).toHaveBeenCalledExactlyOnceWith(
        { entryId: "queue-entry", from: "waiting", to: "intake_done", actor },
        tx
      );
      expect(writes.at(-1)?.values).toMatchObject({
        action: "intake.recorded",
        userId: actor.userId,
        entityId: encounterId,
      });
    }
  );
});
