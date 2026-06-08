const QUESTIONS = Array.isArray(window.QUESTION_BANK) ? window.QUESTION_BANK : [];

const TYPE_LABELS = {
  single: "单选题",
  multiple: "多选题",
  judge: "判断题",
  fill: "填空题",
};

const state = {
  queue: [],
  shown: 0,
  currentNumber: 0,
  scoredTotal: 0,
  correctTotal: 0,
  current: null,
  selected: new Set(),
  locked: false,
};

const elements = {
  progressText: document.querySelector("#progressText"),
  accuracyText: document.querySelector("#accuracyText"),
  accuracyDetail: document.querySelector("#accuracyDetail"),
  typeBadge: document.querySelector("#typeBadge"),
  groupText: document.querySelector("#groupText"),
  questionText: document.querySelector("#questionText"),
  optionsList: document.querySelector("#optionsList"),
  fillArea: document.querySelector("#fillArea"),
  fillDraft: document.querySelector("#fillDraft"),
  feedback: document.querySelector("#feedback"),
  resultTitle: document.querySelector("#resultTitle"),
  answerText: document.querySelector("#answerText"),
  explanationText: document.querySelector("#explanationText"),
  submitBtn: document.querySelector("#submitBtn"),
  nextBtn: document.querySelector("#nextBtn"),
};

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function refillQueue() {
  state.queue = shuffle(QUESTIONS);
  state.shown = 0;
}

function getAnswerText(question) {
  if (question.type === "fill") {
    return question.answerText;
  }

  if (question.type === "judge") {
    return question.answer.includes("A") ? "对" : "错";
  }

  return question.answer
    .map((key) => {
      const option = question.options.find((item) => item.key === key);
      return option ? `${key}. ${option.text}` : key;
    })
    .join("；");
}

function sameAnswer(selected, answer) {
  if (selected.size !== answer.length) {
    return false;
  }

  return answer.every((key) => selected.has(key));
}

function resetFeedback() {
  elements.feedback.hidden = true;
  elements.feedback.classList.remove("is-right", "is-wrong");
  elements.resultTitle.textContent = "";
  elements.answerText.textContent = "";
  elements.explanationText.textContent = "";
}

function renderProgress() {
  elements.progressText.textContent = `${state.currentNumber} / ${QUESTIONS.length}`;
}

function renderAccuracy() {
  if (state.scoredTotal === 0) {
    elements.accuracyText.textContent = "--";
  } else {
    const percent = Math.round((state.correctTotal / state.scoredTotal) * 100);
    elements.accuracyText.textContent = `${percent}%`;
  }

  elements.accuracyDetail.textContent = `${state.correctTotal} / ${state.scoredTotal} 已判分`;
}

function renderQuestion() {
  if (!QUESTIONS.length) {
    elements.questionText.textContent = "没有读取到题目。";
    elements.submitBtn.disabled = true;
    return;
  }

  if (!state.queue.length) {
    refillQueue();
  }

  state.current = state.queue.shift();
  state.currentNumber = state.shown + 1;
  state.shown += 1;
  state.selected.clear();
  state.locked = false;
  resetFeedback();

  const question = state.current;
  elements.typeBadge.textContent = TYPE_LABELS[question.type] || "题目";
  elements.groupText.textContent = question.group;
  elements.questionText.textContent = question.prompt;
  elements.optionsList.replaceChildren();
  elements.fillDraft.value = "";
  elements.fillArea.hidden = question.type !== "fill";
  elements.submitBtn.disabled = question.type !== "fill";
  elements.submitBtn.textContent = question.type === "fill" ? "查看答案" : "提交答案";
  elements.nextBtn.textContent = "下一题";
  renderProgress();

  if (question.type === "multiple") {
    renderMultipleOptions(question);
    return;
  }

  if (question.type !== "fill") {
    renderChoiceOptions(question);
  }
}

function renderChoiceOptions(question) {
  question.options.forEach((option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option-btn";
    button.dataset.key = option.key;
    button.innerHTML = `
      <span class="option-key">${option.key}</span>
      <span class="option-text"></span>
    `;
    button.querySelector(".option-text").textContent = option.text;
    button.addEventListener("click", () => {
      if (state.locked) {
        return;
      }
      state.selected = new Set([option.key]);
      markSelectedOptions();
      submitAnswer();
    });
    elements.optionsList.append(button);
  });
}

function renderMultipleOptions(question) {
  question.options.forEach((option) => {
    const label = document.createElement("label");
    label.className = "option-check";
    label.dataset.key = option.key;
    label.innerHTML = `
      <input type="checkbox" value="${option.key}" />
      <span class="option-key">${option.key}</span>
      <span class="option-text"></span>
    `;
    label.querySelector(".option-text").textContent = option.text;
    label.querySelector("input").addEventListener("change", (event) => {
      if (event.target.checked) {
        state.selected.add(option.key);
      } else {
        state.selected.delete(option.key);
      }
      markSelectedOptions();
      elements.submitBtn.disabled = state.selected.size === 0;
    });
    elements.optionsList.append(label);
  });
}

function markSelectedOptions() {
  document.querySelectorAll("[data-key]").forEach((node) => {
    node.classList.toggle("selected", state.selected.has(node.dataset.key));
  });
}

function lockOptions() {
  document.querySelectorAll(".option-btn").forEach((button) => {
    button.disabled = true;
  });
  document.querySelectorAll(".option-check input").forEach((checkbox) => {
    checkbox.disabled = true;
  });
}

function markAnswerOptions() {
  const question = state.current;
  document.querySelectorAll("[data-key]").forEach((node) => {
    const key = node.dataset.key;
    if (question.answer.includes(key)) {
      node.classList.add("correct");
    } else if (state.selected.has(key)) {
      node.classList.add("incorrect");
    }
  });
}

function showFeedback(isCorrect) {
  const question = state.current;
  elements.feedback.hidden = false;
  elements.feedback.classList.toggle("is-right", isCorrect);
  elements.feedback.classList.toggle("is-wrong", !isCorrect && question.type !== "fill");
  elements.resultTitle.textContent =
    question.type === "fill" ? "参考答案已显示" : isCorrect ? "回答正确" : "回答错误";
  elements.answerText.textContent = getAnswerText(question);
  elements.explanationText.textContent = question.explanation;
}

function submitAnswer() {
  if (!state.current || state.locked) {
    return;
  }

  if (state.current.type !== "fill" && state.selected.size === 0) {
    return;
  }

  state.locked = true;
  elements.submitBtn.disabled = true;
  lockOptions();

  if (state.current.type === "fill") {
    showFeedback(true);
    renderProgress();
    return;
  }

  const isCorrect = sameAnswer(state.selected, state.current.answer);
  state.scoredTotal += 1;
  if (isCorrect) {
    state.correctTotal += 1;
  }
  markAnswerOptions();
  showFeedback(isCorrect);
  renderAccuracy();
  renderProgress();
}

elements.submitBtn.addEventListener("click", submitAnswer);
elements.nextBtn.addEventListener("click", renderQuestion);

renderAccuracy();
renderQuestion();
