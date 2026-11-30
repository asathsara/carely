import { Textarea } from "@/components/ui/textarea";

export function PreliminaryForm() {
  return (
    <fieldset id="preliminary" className="mt-7 space-y-4 border-t pt-6">
      <legend className="text-lg font-semibold">Preliminary records</legend>
      <Textarea
        id="complaint"
        name="complaint"
        label="Initial complaint"
        required
        maxLength={2000}
        rows={3}
      />
      <Textarea
        id="preliminaryNote"
        name="preliminaryNote"
        label="Nursing observations"
        required
        maxLength={5000}
        rows={5}
      />
    </fieldset>
  );
}
