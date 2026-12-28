import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StatusPage from "../app/status/page";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" }
  });
}

describe("Server-rendered status page", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders API and integration status with a request-time server timestamp", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(jsonResponse({ status: "ok" }))
      .mockResolvedValueOnce(jsonResponse({ postgres: "IN_MEMORY_DEMO" })));

    render(await StatusPage());

    expect(screen.getByRole("heading", { name: "System status" })).toBeTruthy();
    expect(screen.getByText("Healthy")).toBeTruthy();
    const time = document.querySelector("time");
    expect(time?.dateTime).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(time?.textContent).toBe(time?.dateTime);
  });
});
