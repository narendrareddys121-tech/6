import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../services/api";
import BookingPage from "../app/booking/page";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const mockedApiFetch = vi.mocked(apiFetch);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("Booking page", () => {
  afterEach(() => cleanup());
  beforeEach(() => vi.resetAllMocks());

  it("shows a clearly labeled local demo estimate", async () => {
    mockedApiFetch
      .mockResolvedValueOnce(jsonResponse({ distanceKm: 12, duration: null, provider: "LOCAL_DEMO" }))
      .mockResolvedValueOnce(jsonResponse({ fare: 199 }));
    render(<BookingPage />);

    fireEvent.change(screen.getByLabelText("Pickup address"), { target: { value: "Koramangala, Bengaluru" } });
    fireEvent.change(screen.getByLabelText("Delivery address"), { target: { value: "Whitefield, Bengaluru" } });
    fireEvent.click(screen.getByRole("button", { name: "Calculate route and fare" }));

    await waitFor(() => expect(screen.getByText("12.0 km")).toBeTruthy());
    expect(screen.getByText("₹199")).toBeTruthy();
    expect(screen.getByText("SAMPLE ROUTE · MAPS NOT CONFIGURED")).toBeTruthy();
  });

  it("offers a sign-in route when booking is unauthorized", async () => {
    mockedApiFetch.mockResolvedValueOnce(jsonResponse({ error: { message: "Unauthorized" } }, 401));
    render(<BookingPage />);

    fireEvent.change(screen.getByLabelText("Pickup address"), { target: { value: "Koramangala, Bengaluru" } });
    fireEvent.change(screen.getByLabelText("Delivery address"), { target: { value: "Whitefield, Bengaluru" } });
    fireEvent.click(screen.getByRole("button", { name: /Confirm delivery request/ }));

    await waitFor(() => expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy());
    expect(screen.getByRole("link", { name: "create an account" })).toBeTruthy();
  });
});
