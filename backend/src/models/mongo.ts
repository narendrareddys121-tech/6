import mongoose, { Schema } from "mongoose";

const chatMessageSchema = new Schema({
  userId: { type: String, required: true, index: true },
  conversationId: { type: String, required: true, index: true },
  role: { type: String, enum: ["USER", "ASSISTANT", "SYSTEM"], required: true },
  content: { type: String, required: true, maxlength: 5000 }
}, { timestamps: true });

chatMessageSchema.index({ conversationId: 1, createdAt: 1 });

export const PersistedChatMessage = mongoose.models.PersistedChatMessage ||
  mongoose.model("PersistedChatMessage", chatMessageSchema, "chat_messages");

const notificationSchema = new Schema({
  userId: { type: String, required: true, index: true },
  type: { type: String, required: true, maxlength: 60 },
  title: { type: String, required: true, maxlength: 160 },
  body: { type: String, required: true, maxlength: 1000 },
  read: { type: Boolean, default: false, index: true }
}, { timestamps: true });

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const PersistedNotification = mongoose.models.PersistedNotification ||
  mongoose.model("PersistedNotification", notificationSchema, "notifications");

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

const relationshipCustomerSchema = new Schema({
  displayName: { type: String, required: true },
  email: { type: String, required: true, unique: true }
});

const relationshipParcelSchema = new Schema({
  parcelType: { type: String, enum: ["DOCUMENT", "PACKAGE", "FOOD", "FRAGILE", "OTHER"], required: true },
  weightKg: { type: Number, min: 0.1, max: 100, required: true }
});

const referencedDeliverySchema = new Schema({
  bookingCode: { type: String, required: true, unique: true },
  customerId: { type: Schema.Types.ObjectId, ref: "RelationshipCustomerExample", required: true },
  parcelIds: [{ type: Schema.Types.ObjectId, ref: "RelationshipParcelExample" }]
}, { timestamps: true });

referencedDeliverySchema.index({ customerId: 1, createdAt: -1 });

export const EmbeddedDeliveryExample = mongoose.models.EmbeddedDeliveryExample ||
  mongoose.model("EmbeddedDeliveryExample", embeddedDeliverySchema, "embedded_delivery_examples");
export const RelationshipCustomerExample = mongoose.models.RelationshipCustomerExample ||
  mongoose.model("RelationshipCustomerExample", relationshipCustomerSchema, "relationship_customer_examples");
export const RelationshipParcelExample = mongoose.models.RelationshipParcelExample ||
  mongoose.model("RelationshipParcelExample", relationshipParcelSchema, "relationship_parcel_examples");
export const ReferencedDeliveryExample = mongoose.models.ReferencedDeliveryExample ||
  mongoose.model("ReferencedDeliveryExample", referencedDeliverySchema, "referenced_delivery_examples");
