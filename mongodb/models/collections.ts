import mongoose, { Schema } from "mongoose";

export const ChatMessage = mongoose.models.ChatMessage || mongoose.model("ChatMessage", new Schema({
  userId: { type: String, required: true, index: true },
  conversationId: { type: String, required: true, index: true },
  role: { type: String, enum: ["USER", "ASSISTANT", "SYSTEM"], required: true },
  content: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, index: true }
}));

export const Notification = mongoose.models.Notification || mongoose.model("Notification", new Schema({
  userId: { type: String, required: true, index: true },
  type: { type: String, required: true },
  title: String,
  body: String,
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
}));
