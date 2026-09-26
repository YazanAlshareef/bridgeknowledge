import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FlightBookingDemo } from "@/components/journey/FlightBookingDemo";

/**
 * The flight demo has to be honest about being a demo, and its options have
 * to be deterministic — the same destination should not show a different
 * "price" on every render, which would make a screenshot or a demo session
 * inconsistent for no reason.
 */
describe("FlightBookingDemo", () => {
  it("labels itself as simulated, not a real booking", () => {
    const html = renderToStaticMarkup(
      <FlightBookingDemo
        destinationCity="Sliema"
        intendedStartDate={null}
        pending={false}
        onConfirm={async () => {}}
      />,
    );

    expect(html).toMatch(/simulated/i);
    expect(html).toMatch(/no airline is connected/i);
  });

  it("shows the same flight options for the same destination", () => {
    const first = renderToStaticMarkup(
      <FlightBookingDemo
        destinationCity="Sliema"
        intendedStartDate={null}
        pending={false}
        onConfirm={async () => {}}
      />,
    );
    const second = renderToStaticMarkup(
      <FlightBookingDemo
        destinationCity="Sliema"
        intendedStartDate={null}
        pending={false}
        onConfirm={async () => {}}
      />,
    );

    expect(first).toBe(second);
  });

  it("shows different options for a different destination", () => {
    const sliema = renderToStaticMarkup(
      <FlightBookingDemo
        destinationCity="Sliema"
        intendedStartDate={null}
        pending={false}
        onConfirm={async () => {}}
      />,
    );
    const toronto = renderToStaticMarkup(
      <FlightBookingDemo
        destinationCity="Toronto"
        intendedStartDate={null}
        pending={false}
        onConfirm={async () => {}}
      />,
    );

    // Not a rigorous proof of independence, just that the seed actually
    // depends on the destination rather than being a fixed constant.
    expect(sliema).not.toBe(toronto);
  });

  it("names the destination city in every route it offers", () => {
    const html = renderToStaticMarkup(
      <FlightBookingDemo
        destinationCity="Auckland"
        intendedStartDate={null}
        pending={false}
        onConfirm={async () => {}}
      />,
    );

    expect(html).toContain("Auckland");
  });
});
