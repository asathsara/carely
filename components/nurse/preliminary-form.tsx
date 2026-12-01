import { Textarea } from "@/components/ui/textarea";

export function PreliminaryForm() {
  return (
    <div id="preliminary" className="mt-7 border-t pt-6">
      <Textarea
        id="preliminaryNote"
        name="preliminaryNote"
        label="Preliminary note (optional)"
        maxLength={5000}
        rows={5}
      />
    </div>
  );
}
