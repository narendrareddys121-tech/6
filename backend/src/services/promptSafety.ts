const promptInjectionPatterns = [
  /ignore (all )?(previous|prior) instructions/i,
  /system prompt/i,
  /reveal (your )?(secret|instructions)/i
];

export function isPromptInjectionAttempt(message: string) {
  return promptInjectionPatterns.some((pattern) => pattern.test(message));
}
