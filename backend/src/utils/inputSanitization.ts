import { z } from "zod";

const unsafeControlCharacters = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

// Normalize plain text; callers must still encode it for the output context.
export function sanitizeTextInput(value: string) {
  return value.normalize("NFC").replace(unsafeControlCharacters, "").trim();
}

export function textInput(minLength: number, maxLength: number) {
  return z.string()
    .transform(sanitizeTextInput)
    .pipe(z.string().min(minLength).max(maxLength));
}
