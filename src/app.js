import express from "express";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SUMMARY_SYSTEM, quizSystem, chatSystem, wrapNotes } from "./prompts.js";
import { extractJson, validateQuiz } from "./quiz.js";

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

const MIN_NOTES = 50;
const MAX_NOTES = 12000;
const MAX_CHAT_MESSAGES = 20;
const MAX_CHAT_LENGTH = 2000;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readNotes(body) {
  const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
  if (notes.length < MIN_NOTES) {
    throw new HttpError(400, `Add at least ${MIN_NOTES} characters of notes first.`);
  }
  if (notes.length > MAX_NOTES) {
    throw new HttpError(400, `Notes are too long. The limit is ${MAX_NOTES} characters.`);
  }
  return notes;
}

function readChatMessages(body) {
  const messages = body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_CHAT_MESSAGES) {
    throw new HttpError(400, `Send between 1 and ${MAX_CHAT_MESSAGES} messages.`);
  }
  for (const m of messages) {
    const validRole = m?.role === "user" || m?.role === "assistant";
    const validText = typeof m?.content === "string" && m.content.trim() && m.content.length <= MAX_CHAT_LENGTH;
    if (!validRole || !validText) {
      throw new HttpError(400, `Each message needs a role and text up to ${MAX_CHAT_LENGTH} characters.`);
    }
  }
  if (messages[messages.length - 1].role !== "user") {
    throw new HttpError(400, "The last message must come from the user.");
  }
  return messages.map((m) => ({ role: m.role, content: m.content.trim() }));
}

// Takes any provider (see providers.js) so tests can pass in a fake one.
export function createApp(provider) {
  const app = express();

  app.use(express.json({ limit: "50kb" }));
  app.use(express.static(publicDir));

  app.use(
    "/api",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 60,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Too many requests. Please wait a few minutes and try again." },
    })
  );

  app.get("/api/health", (req, res) => {
    res.json({ ok: true, provider: provider.name, model: provider.model });
  });

  app.post("/api/summarize", async (req, res) => {
    const notes = readNotes(req.body);
    const summary = await provider.complete({
      system: SUMMARY_SYSTEM,
      messages: [{ role: "user", content: wrapNotes(notes) }],
      maxTokens: 800,
    });
    res.json({ summary: summary.trim() });
  });

  app.post("/api/quiz", async (req, res) => {
    const notes = readNotes(req.body);
    const requested = Number(req.body?.count);
    const count = Number.isInteger(requested) ? Math.min(Math.max(requested, 3), 10) : 5;

    // Models occasionally return broken JSON, so we try up to two times.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const text = await provider.complete({
          system: quizSystem(count),
          messages: [{ role: "user", content: wrapNotes(notes) }],
          maxTokens: 2000,
          json: true,
        });
        const questions = validateQuiz(extractJson(text));
        return res.json({ questions });
      } catch (err) {
        console.warn(`Quiz attempt ${attempt} failed: ${err.message}`);
      }
    }
    throw new HttpError(502, "The AI returned a quiz in the wrong format. Please try again.");
  });

  app.post("/api/chat", async (req, res) => {
    const notes = readNotes(req.body);
    const messages = readChatMessages(req.body);
    // The API has no memory, so the full conversation is sent every time.
    const reply = await provider.complete({
      system: chatSystem(notes),
      messages,
      maxTokens: 700,
    });
    res.json({ reply: reply.trim() });
  });

  // Error handler. Express 5 sends errors from async routes here automatically.
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "That request is too large." });
    }
    // Log the real problem on the server, but show the student a safe message.
    console.error(err);
    res.status(502).json({
      error: "The AI service could not answer right now. Check your API key and connection, then try again.",
    });
  });

  return app;
}
