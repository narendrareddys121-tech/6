import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import {
  EmbeddedDeliveryExample,
  ReferencedDeliveryExample,
  RelationshipCustomerExample
} from "../models/mongo.js";

describe("MongoDB relationship examples", () => {
  it("validates an embedded customer snapshot and parcel subdocument", () => {
    const delivery = new EmbeddedDeliveryExample({
      bookingCode: "PICK-DEMO-1",
      customerSnapshot: { userId: "customer-7", displayName: "Asha" },
      parcels: [{ parcelType: "PACKAGE", weightKg: 2 }]
    });

    expect(delivery.validateSync()).toBeUndefined();
    expect(EmbeddedDeliveryExample.schema.path("customerSnapshot")).toBeDefined();
    expect(EmbeddedDeliveryExample.schema.path("parcels")).toBeDefined();
  });

  it("validates ObjectId references to independently stored documents", () => {
    const delivery = new ReferencedDeliveryExample({
      bookingCode: "PICK-DEMO-2",
      customerId: new Types.ObjectId(),
      parcelIds: [new Types.ObjectId()]
    });

    expect(delivery.validateSync()).toBeUndefined();
    expect(ReferencedDeliveryExample.schema.path("customerId")?.options.ref)
      .toBe(RelationshipCustomerExample.modelName);
    expect(ReferencedDeliveryExample.schema.path("parcelIds")).toBeDefined();
  });

  it("uses a compound index for lookups by referenced customer and creation time", () => {
    const indexFields = ReferencedDeliveryExample.schema.indexes().map(([fields]) => fields);
    expect(indexFields).toContainEqual({ customerId: 1, createdAt: -1 });
  });
});
