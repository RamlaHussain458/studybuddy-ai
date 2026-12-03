export function extractJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("No JSON object found in model reply");
  }
  return JSON.parse(text.slice(start, end + 1));
}

export function validateQuiz(data) {
  if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error("Quiz has no questions");
  }

  return data.questions.map((q, i) => {
    const label = `Question ${i + 1}`;
    if (typeof q.question !== "string" || !q.question.trim()) {
      throw new Error(`${label} has no text`);
    }
    if (
      !Array.isArray(q.options) ||
      q.options.length !== 4 ||
      !q.options.every((o) => typeof o === "string")
    ) {
      throw new Error(`${label} must have exactly 4 text options`);
    }
    if (!Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex > 3) {
      throw new Error(`${label} has an invalid answerIndex`);
    }
    return {
      question: q.question.trim(),
      options: q.options.map((o) => o.trim()),
      answerIndex: q.answerIndex,
      explanation: typeof q.explanation === "string" ? q.explanation.trim() : "",
    };
  });
}
