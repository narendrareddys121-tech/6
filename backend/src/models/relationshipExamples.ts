import mongoose, { Schema } from "mongoose";

const embeddedCustomerSchema = new Schema({
  userId: { type: String, required: true },
  displayName: { type: String, required: true }
}, { _id: false });

const embeddedParcelSchema = new Schema({
  parcelType: { type: String, enum: ["DOCUMENT", "PACKAGE", "FOOD", "FRAGILE", "OTHER"], required: true },
  weightKg: { type: Number, min: 0.1, max: 100, required: true }
}, { _id: false });

const embeddedDeliverySchema = new Schema({
  bookingCode: { type: String, required: true, unique: true },
  customerSnapshot: { type: embeddedCustomerSchema, required: true },
  parcels: { type: [embeddedParcelSchema], default: [] }
}, { timestamps: true });

embeddedDeliverySchema.index({ "customerSnapshot.userId": 1, createdAt: -1 });

const customerSchema = new Schema({
  displayName: { type: String, required: true },
  email: { type: String, required: true, unique: true }
});

const parcelSchema = new Schema({
  parcelType: { type: String, enum: ["DOCUMENT", "PACKAGE", "FOOD", "FRAGILE", "OTHER"], required: true },
  weightKg: { type: Number, min: 0.1, max: 100, required: true }
});

const referencedDeliverySchema = new Schema({
  bookingCode: { type: String, required: true, unique: true },
  customerId: { type: Schema.Types.ObjectId, ref: "RelationshipCustomerExample", required: true },
  parcelIds: [{ type: Schema.Types.ObjectId, ref: "RelationshipParcelExample" }]
}, { timestamps: true });

referencedDeliverySchema.index({ customerId: 1, createdAt: -1 });

export const EmbeddedDeliveryExample = mongoose.models.EmbeddedDeliveryExample
  || mongoose.model("EmbeddedDeliveryExample", embeddedDeliverySchema, "embedded_delivery_examples");
export const RelationshipCustomerExample = mongoose.models.RelationshipCustomerExample
  || mongoose.model("RelationshipCustomerExample", customerSchema, "relationship_customer_examples");
export const RelationshipParcelExample = mongoose.models.RelationshipParcelExample
  || mongoose.model("RelationshipParcelExample", parcelSchema, "relationship_parcel_examples");
export const ReferencedDeliveryExample = mongoose.models.ReferencedDeliveryExample
  || mongoose.model("ReferencedDeliveryExample", referencedDeliverySchema, "referenced_delivery_examples");
