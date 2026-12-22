import { createWebhookApp } from "$interfaces/webhook/server.ts";

const app = createWebhookApp();

export default {
  fetch: app.fetch,
};
