import { GrammyError } from "grammy";

export function isMessageNotModifiedError(error: unknown): boolean {
  return (
    error instanceof GrammyError &&
    error.error_code === 400 &&
    error.description.toLowerCase().includes("message is not modified")
  );
}

export async function ignoreMessageNotModified<T>(operation: Promise<T>): Promise<T | undefined> {
  try {
    return await operation;
  } catch (error) {
    if (isMessageNotModifiedError(error)) return undefined;
    throw error;
  }
}
