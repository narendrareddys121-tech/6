import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../services/api";
import TechnicalLab from "../app/technical-lab/page";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const mockedApiFetch = vi.mocked(apiFetch);

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" }
  });
}

function runDemo(title: string) {
  const card = screen.getByRole("heading", { name: title }).closest("article");
  if (!card) throw new Error(`Missing demo card: ${title}`);
  fireEvent.click(within(card).getByRole("button", { name: "Run example" }));
}

describe("Technical Lab concepts", () => {
  afterEach(() => cleanup());
  beforeEach(() => vi.resetAllMocks());

  it("runs hoisting and callback-versus-Promise examples", async () => {
    render(<TechnicalLab />);

    runDemo("Hoisting");
    expect(screen.getByText("Called the function declaration before its source position.")).toBeTruthy();

    runDemo("Promises vs callbacks");
    await waitFor(() => expect(screen.getByText(/Callback API: callback result · Promise\/await API: promise result/)).toBeTruthy());
  });

  it("loads embedding and referencing examples from the demo API", async () => {
    mockedApiFetch.mockResolvedValueOnce(jsonResponse({
      relationshipPatterns: {
        embedded: { customer: { id: "customer-7", name: "Asha" } },
        referenced: { customerId: "customer-7", itemIds: ["parcel-12"] }
      }
    }));
    render(<TechnicalLab />);

    runDemo("Embedding vs referencing relationships");

    await waitFor(() => expect(screen.getByText(/customerId/)).toBeTruthy());
    expect(mockedApiFetch).toHaveBeenCalledWith("/technical-lab");
  });

  it("shows normalized input safety guidance from the backend", async () => {
    mockedApiFetch.mockResolvedValueOnce(jsonResponse({
      inputPreview: '"  café\\u0000  "',
      normalized: "café",
      sqlProtection: "Prisma values are parameterized.",
      htmlProtection: "React escapes text by default."
    }));
    render(<TechnicalLab />);

    runDemo("Input sanitization & injection awareness");

    await waitFor(() => expect(screen.getByText(/café · Prisma values are parameterized/)).toBeTruthy());
    expect(mockedApiFetch).toHaveBeenCalledWith("/system/input-safety-demo");
  });

  it("demonstrates responsive columns, SSR route, and the reviewed Git flow", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390, writable: true });
    render(<TechnicalLab />);

    runDemo("Responsive layout & styling competence");
    expect(screen.getByText(/390px · Technical Lab cards: 1 column/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open server-rendered status/ })).toBeTruthy();

    runDemo("Git workflow");
    expect(screen.getByText(/feature branch → implement and test/)).toBeTruthy();
  });
});
