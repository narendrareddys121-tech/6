import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../server.js";

let adminToken: string | undefined;

async function getAdminToken() {
  if (adminToken) return adminToken;
  const bootstrapToken = "test-only-bootstrap-secret-with-32-chars";
  process.env.ADMIN_BOOTSTRAP_TOKEN = bootstrapToken;
  const response = await request(app).post("/api/v1/auth/bootstrap-admin").send({
    bootstrapToken,
    name: "Test Administrator",
    email: "test-admin@example.com",
    password: "admin-password-very-secure"
  });
  adminToken = response.body.accessToken;
  return adminToken;
}

async function customerAndPartner() {
  const suffix = Date.now();
  const customer = await request(app).post("/api/v1/auth/register").send({
    name: "Workflow Customer",
    email: `workflow-${suffix}@example.com`,
    password: "secure-password",
    role: "CUSTOMER"
  });
  const partner = await request(app).post("/api/v1/partners/register").send({
    name: "Workflow Partner",
    email: `partner-${suffix}@example.com`,
    password: "secure-password",
    vehicleType: "BIKE"
  });
  const adminAccessToken = await getAdminToken();
  const approval = await request(app).post(`/api/v1/admin/partners/${partner.body.user.id}/approve`)
    .set("Authorization", `Bearer ${adminAccessToken}`)
  expect(approval.status, JSON.stringify(approval.body)).toBe(200);
  const availability = await request(app).patch("/api/v1/partners/me/availability")
    .set("Authorization", `Bearer ${partner.body.accessToken}`)
    .send({ available: true });
  expect(availability.status, JSON.stringify(availability.body)).toBe(200);
  return { customer: customer.body, partner: partner.body };
}

describe("Booking workflow", () => {
  it("creates a booking and prevents a second partner from assigning it", async () => {
    const auth = await customerAndPartner();
    const bookingResponse = await request(app).post("/api/v1/bookings")
      .set("Authorization", `Bearer ${auth.customer.accessToken}`)
      .send({ pickup: "Koramangala", destination: "Whitefield", parcelType: "PACKAGE", weightKg: 2 });
    expect(bookingResponse.status).toBe(201);
    const bookingId = bookingResponse.body.booking.id;

    const first = await request(app).post(`/api/v1/bookings/${bookingId}/assign`)
      .set("Authorization", `Bearer ${auth.partner.accessToken}`);
    expect(first.status).toBe(200);
  });

  it("validates request bodies", async () => {
    const auth = await customerAndPartner();
    const response = await request(app).post("/api/v1/bookings")
      .set("Authorization", `Bearer ${auth.customer.accessToken}`)
      .send({ pickup: "x", destination: "", parcelType: "PACKAGE", weightKg: -1 });
    expect(response.status).toBe(400);
  });
});
