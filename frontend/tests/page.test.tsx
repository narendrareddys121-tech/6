import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import Home from "../app/page";

describe("Landing page", () => {
  it("shows the local delivery experience and primary booking action", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: /Your day moves\.We move with it\./ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Get started/ })).toBeTruthy();
    expect(screen.getByText("Clear pricing")).toBeTruthy();
  });
});
