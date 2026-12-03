// Provider layer: every AI backend exposes the same method, complete().
// The rest of the app never needs to know which one it is talking to.
//
//   complete({ system, messages, maxTokens, json }) -> Promise<string>
//
// To add another provider (OpenAI, Gemini...), write one more function
// that returns an object with a name, a model and a complete() method.

import Anthropic from "@anthropic-ai/sdk";
import { Ollama } from "ollama";

export function anthropicProvider({ apiKey, model }) {
  const client = new Anthropic({ apiKey });
  return {
    name: "anthropic",
    model,
    async complete({ system, messages, maxTokens = 1024 }) {
      const response = await client.messages.create({
        model,
        max_tokens: maxTokens,
        system,
        messages,
      });
      // The reply is a list of content blocks. We only want the text ones.
      return response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");
    },
  };
}

export function ollamaProvider({ host, model }) {
  const client = new Ollama({ host });
  return {
    name: "ollama",
    model,
    async complete({ system, messages, json = false }) {
      const response = await client.chat({
        model,
        messages: [{ role: "system", content: system }, ...messages],
        ...(json ? { format: "json" } : {}),
      });
      return response.message.content;
    },
  };
}

// A fake provider for tests and for trying the UI without any API key.
export function mockProvider() {
  return {
    name: "mock",
    model: "mock-model",
    async complete({ messages, json = false }) {
      if (json) {
        return JSON.stringify({
          questions: [
            {
              question: "This is a sample question from the mock provider.",
              options: ["Option A", "Option B", "Option C", "Option D"],
              answerIndex: 1,
              explanation: "Option B is correct because this is only mock data.",
            },
          ],
        });
      }
      const last = messages[messages.length - 1].content;
      return `Mock reply. You sent ${last.length} characters.`;
    },
  };
}

export function createProvider(env = process.env) {
  const choice = (env.PROVIDER || "anthropic").toLowerCase();

  if (choice === "mock") return mockProvider();

  if (choice === "ollama") {
    return ollamaProvider({
      host: env.OLLAMA_HOST || "http://127.0.0.1:11434",
      model: env.OLLAMA_MODEL || "llama3.1:8b",
    });
  }

  if (choice === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) {
      throw new Error(
        "ANTHROPIC_API_KEY is missing. Copy .env.example to .env and add your key, " +
          "or set PROVIDER=ollama or PROVIDER=mock."
      );
    }
    return anthropicProvider({
      apiKey: env.ANTHROPIC_API_KEY,
      model: env.ANTHROPIC_MODEL || "claude-haiku-5-5",
    });
  }

  throw new Error(`Unknown PROVIDER "${choice}". Use anthropic, ollama or mock.`);
}
