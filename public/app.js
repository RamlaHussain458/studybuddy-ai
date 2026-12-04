const MIN_NOTES = 50;

const $ = (id) => document.getElementById(id);
const notesEl = $("notes");

// ---------- helpers ----------

async function api(path, body) {
  let res;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the server. Is it running?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function getNotes(statusEl) {
  const notes = notesEl.value.trim();
  if (notes.length < MIN_NOTES) {
    statusEl.textContent = `Add at least ${MIN_NOTES} characters of notes first.`;
    notesEl.focus();
    return null;
  }
  return notes;
}

// Runs an async task while the button is disabled and a status message shows.
async function withBusy(button, statusEl, message, task) {
  button.disabled = true;
  statusEl.textContent = message;
  try {
    await task();
    statusEl.textContent = "";
  } catch (err) {
    statusEl.textContent = err.message;
  } finally {
    button.disabled = false;
  }
}

// ---------- notes counter and engine label ----------

notesEl.addEventListener("input", () => {
  $("count").textContent = notesEl.value.length;
});

fetch("/api/health")
  .then((r) => r.json())
  .then((h) => {
    $("engine").textContent = `Answering with ${h.provider} (${h.model})`;
  })
  .catch(() => {
    $("engine").textContent = "Server not reachable";
  });

// ---------- tabs ----------

const tabs = ["summary", "quiz", "ask"];

function selectTab(name) {
  for (const t of tabs) {
    const selected = t === name;
    $(`tab-${t}`).setAttribute("aria-selected", String(selected));
    $(`tab-${t}`).tabIndex = selected ? 0 : -1;
    $(`panel-${t}`).hidden = !selected;
  }
}

for (const t of tabs) {
  $(`tab-${t}`).addEventListener("click", () => selectTab(t));
  $(`tab-${t}`).addEventListener("keydown", (e) => {
    const i = tabs.indexOf(t);
    let next;
    if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
    if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
    if (next) {
      selectTab(next);
      $(`tab-${next}`).focus();
    }
  });
}

// ---------- summary ----------

$("summarize-btn").addEventListener("click", () => {
  const status = $("summary-status");
  const notes = getNotes(status);
  if (!notes) return;
  withBusy($("summarize-btn"), status, "Reading your notes...", async () => {
    const { summary } = await api("/api/summarize", { notes });
    // textContent (not innerHTML) so text from the AI can never run as code.
    $("summary-out").textContent = summary;
  });
});

// ---------- quiz ----------

function renderQuiz(questions) {
  const out = $("quiz-out");
  const scoreEl = $("quiz-score");
  out.replaceChildren();
  let answered = 0;
  let correct = 0;
  scoreEl.textContent = "";

  questions.forEach((q, qi) => {
    const box = document.createElement("fieldset");
    box.className = "question";
    const legend = document.createElement("legend");
    legend.textContent = `${qi + 1}. ${q.question}`;
    box.append(legend);

    const note = document.createElement("p");
    note.className = "explain";
    note.hidden = true;

    const buttons = q.options.map((text, oi) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "option";
      b.textContent = text;
      b.addEventListener("click", () => {
        if (box.dataset.done) return;
        box.dataset.done = "yes";
        answered++;
        const right = oi === q.answerIndex;
        if (right) correct++;
        b.classList.add(right ? "right" : "wrong");
        buttons[q.answerIndex].classList.add("right");
        buttons.forEach((x) => (x.disabled = true));
        note.textContent = (right ? "Correct. " : "Not quite. ") + q.explanation;
        note.hidden = false;
        if (answered === questions.length) {
          scoreEl.textContent = `You scored ${correct} out of ${questions.length}.`;
        }
      });
      return b;
    });

    box.append(...buttons, note);
    out.append(box);
  });
}

$("quiz-btn").addEventListener("click", () => {
  const status = $("quiz-status");
  const notes = getNotes(status);
  if (!notes) return;
  const count = Number($("quiz-count").value);
  withBusy($("quiz-btn"), status, "Writing your quiz...", async () => {
    const { questions } = await api("/api/quiz", { notes, count });
    renderQuiz(questions);
  });
});

// ---------- ask (chat) ----------

// The API remembers nothing, so we keep the conversation here and send it all each time.
let history = [];

function addBubble(role, text) {
  const div = document.createElement("div");
  div.className = `bubble ${role}`;
  div.textContent = text;
  $("chat-log").append(div);
  div.scrollIntoView({ block: "end" });
}

$("chat-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const status = $("chat-status");
  const input = $("chat-input");
  const question = input.value.trim();
  if (!question) return;
  const notes = getNotes(status);
  if (!notes) return;

  history.push({ role: "user", content: question });
  addBubble("user", question);
  input.value = "";

  const submitBtn = e.submitter ?? $("chat-form").querySelector(".primary");
  withBusy(submitBtn, status, "Thinking...", async () => {
    try {
      const { reply } = await api("/api/chat", { notes, messages: history });
      history.push({ role: "assistant", content: reply });
      addBubble("assistant", reply);
    } catch (err) {
      // Remove the failed question so the history stays valid, and give it back to the user.
      history.pop();
      $("chat-log").lastElementChild?.remove();
      input.value = question;
      throw err;
    }
  });
});

$("chat-clear").addEventListener("click", () => {
  history = [];
  $("chat-log").replaceChildren();
  $("chat-status").textContent = "";
});
