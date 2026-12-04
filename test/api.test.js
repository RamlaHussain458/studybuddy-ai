import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { mockProvider } from "../src/providers.js";
import { extractJson, validateQuiz } from "../src/quiz.js";

const NOTES =
  "Photosynthesis is the process plants use to turn light, water and carbon dioxide into glucose and oxygen.";

let server;
let base;

before(async () => {
  server = createApp(mockProvider()).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const post = (url, body) =>
  fetch(base + url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

test("health reports the provider", async () => {
  const data = await (await fetch(`${base}/api/health`)).json();
  assert.equal(data.ok, true);
  assert.equal(data.provider, "mock");
});

test("summarize returns a summary", async () => {
  const res = await post("/api/summarize", { notes: NOTES });
  assert.equal(res.status, 200);
  assert.ok((await res.json()).summary.length > 0);
});

test("summarize rejects notes that are too short", async () => {
  const res = await post("/api/summarize", { notes: "too short" });
  assert.equal(res.status, 400);
});

test("quiz returns validated questions", async () => {
  const res = await post("/api/quiz", { notes: NOTES, count: 5 });
  assert.equal(res.status, 200);
  const { questions } = await res.json();
  assert.equal(questions[0].options.length, 4);
});

test("chat answers and checks the last message is from the user", async () => {
  const ok = await post("/api/chat", { notes: NOTES, messages: [{ role: "user", content: "What is it?" }] });
  assert.equal(ok.status, 200);
  assert.ok((await ok.json()).reply.length > 0);

  const bad = await post("/api/chat", { notes: NOTES, messages: [{ role: "assistant", content: "Hi" }] });
  assert.equal(bad.status, 400);
});

test("extractJson handles code fences and extra words", () => {
  const text = 'Here you go:\n```json\n{"questions":[]}\n```';
  assert.deepEqual(extractJson(text), { questions: [] });
});

test("validateQuiz rejects a question with the wrong number of options", () => {
  const broken = { questions: [{ question: "Q?", options: ["a", "b"], answerIndex: 0 }] };
  assert.throws(() => validateQuiz(broken), /exactly 4/);
});
