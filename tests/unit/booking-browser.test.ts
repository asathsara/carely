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
    expect(markup).toContain("1. Choose a doctor");
    expect(markup).toContain('aria-label="View available times for Dr. Chen"');
    expect(markup).toContain('aria-label="View available times for Dr. Rao"');
    expect(markup).toContain("2. Choose a date and time");
    expect(markup).not.toContain("Review booking");
  });
});
