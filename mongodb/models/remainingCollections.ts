import mongoose, { Schema } from "mongoose";

export const AiConversation = mongoose.models.AiConversation || mongoose.model("AiConversation", new Schema({
  userId: { type: String, required: true, index: true },
  messages: [{ role: String, content: String, toolCalls: [Schema.Types.Mixed] }],
  tokenUsage: { input: Number, output: Number, estimatedCost: Number },
  status: { type: String, enum: ["ACTIVE", "COMPLETED"], default: "ACTIVE" }
}, { timestamps: true }));

export const ActivityLog = mongoose.models.ActivityLog || mongoose.model("ActivityLog", new Schema({
  actorId: String,
  action: { type: String, required: true, index: true },
  targetType: String,
  targetId: String,
  metadata: Schema.Types.Mixed,
  createdAt: { type: Date, default: Date.now, expires: 7776000 }
}));
