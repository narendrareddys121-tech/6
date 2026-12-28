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
