import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BookingBrowser } from "@/components/patient/booking-browser";

describe("Patient booking first screen", () => {
  it("offers doctor search across specialties before a visit reason is selected", () => {
    const markup = renderToStaticMarkup(
      createElement(BookingBrowser, {
        doctors: [
          {
            id: "doctor-1",
            name: "Dr. Chen",
            specialtyId: "cardiology",
            specialtyName: "Cardiology",
            consultationFee: null,
          },
          {
            id: "doctor-2",
            name: "Dr. Rao",
            specialtyId: "neurology",
            specialtyName: "Neurology",
            consultationFee: null,
          },
        ],
        reasons: [
          {
            id: "reason-1",
            name: "Heart health",
            specialtyId: "cardiology",
            specialtyName: "Cardiology",
          },
        ],
      })
    );

    expect(markup).toContain('type="search"');
    expect(markup).toContain("Browse by visit reason");
    expect(markup).toContain('aria-label="Choose Dr. Chen"');
    expect(markup).toContain('aria-label="Choose Dr. Rao"');
    expect(markup).not.toContain("Choose a clinic date");
  });
});
