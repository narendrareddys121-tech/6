export async function documentIndexNotes() {
  return [
    "ChatMessage: conversationId + createdAt",
    "Notification: userId + read + createdAt",
    "AiConversation: userId + updatedAt",
    "ActivityLog: action + createdAt, TTL 90 days"
  ];
}
