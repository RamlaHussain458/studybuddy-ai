# StudyBuddy

A web app that turns your lecture notes into a summary, a multiple choice quiz, and a chat where you can ask questions about them. It talks to an AI model through an API, either Anthropic's Claude (cloud) or a local Ollama model (free, runs on your laptop).

I built it to practise integrating AI APIs into a real full stack app: a Node and Express backend that keeps the API key secret, a plain HTML, CSS and JavaScript frontend, automated tests, and CI on GitHub.

## Features

- **Summary**: overview, key points and terms from your notes.
- **Quiz**: 3, 5 or 8 questions with instant feedback and explanations. The model returns JSON, which the server parses and validates before the browser sees it.
- **Ask**: a chat grounded in your notes. The browser sends the whole conversation each time because the API itself has no memory.
- **Switchable AI backend**: one environment variable switches between Claude, Ollama and a mock provider.

## How it works

```
Browser (public/)  ->  Express API (src/app.js)  ->  Provider (src/providers.js)  ->  Claude or Ollama
```

- The API key stays on the server in `.env`. It is never sent to the browser.
- Every provider has the same `complete()` method, so adding another one (OpenAI, Gemini) is one small function.
- Prompts are in `src/prompts.js`, quiz parsing and checks are in `src/quiz.js`.
- Input is validated, requests are rate limited, and the AI's text is shown with `textContent` so it cannot run as code.

## Run it locally

Requirements: Node.js 20 or newer.

```bash
git clone https://github.com/YOUR-USERNAME/studybuddy-ai.git
cd studybuddy-ai
npm install
cp .env.example .env
```

Open `.env` and choose a backend:

| Backend | Settings |
| --- | --- |
| Claude | `PROVIDER=anthropic` and your `ANTHROPIC_API_KEY` from the [Anthropic Console](https://console.anthropic.com) |
| Ollama | `PROVIDER=ollama`, then run `ollama pull llama3.1:8b` once and keep Ollama running |
| Mock | `PROVIDER=mock` for fake answers, no key needed |

Then start it and open http://localhost:3000.

```bash
npm start
```

## Tests

```bash
npm test
```

The tests use the mock provider, so they need no API key and cost nothing. GitHub Actions runs them on every push.

## Project structure

```
server.js            starts the server
src/app.js           routes, validation, error handling, rate limit
src/providers.js     Claude, Ollama and mock providers
src/prompts.js       all prompts
src/quiz.js          JSON extraction and quiz validation
public/              the frontend
test/api.test.js     automated tests
```
