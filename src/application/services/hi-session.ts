import type { Message } from "@grammyjs/types";

import type { SessionData } from "./session-data.ts";

export interface SessionStore {
  use<T>(callback: (session: SessionData) => T | Promise<T>): Promise<T>;
}

export class HiSession {
  constructor(private readonly store: SessionStore) {}

  async isHiRequestReply(message: Message): Promise<boolean> {
    const replyToMessageId = message.reply_to_message?.message_id;
    if (!replyToMessageId) return false;
    return await this.store.use((session) => session.hiRequestId === replyToMessageId);
  }

  async removeHiRequest(message: Message) {
    const replyToMessageId = message.reply_to_message?.message_id;
    if (!replyToMessageId) return;
    await this.store.use((session) => {
      if (session.hiRequestId === replyToMessageId) {
        session.hiRequestId = null;
      }
    });
  }

  async setHiRequest(message: Message) {
    await this.store.use((session) => {
      session.hiRequestId = message.message_id;
    });
  }
}
