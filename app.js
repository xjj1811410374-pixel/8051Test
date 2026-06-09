const QUESTIONS = Array.isArray(window.QUESTION_BANK) ? window.QUESTION_BANK : [];
const DISPLAY_KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const TYPE_LABELS = {
  single: "单选题",
  multiple: "多选题",
  judge: "判断题",
  fill: "填空题",
};

const state = {
  mode: "all",
  queues: {
    all: [],
    wrong: [],
  },
  shown: {
    all: 0,
    wrong: 0,
  },
  wrongIds: new Set(),
  histories: {
    all: [],
    wrong: [],
  },
  historyIndex: {
    all: -1,
    wrong: -1,
  },
  emptyMode: null,
  scoredTotal: 0,
  correctTotal: 0,
};

const elements = {
  progressText: document.querySelector("#progressText"),
  accuracyText: document.querySelector("#accuracyText"),
  accuracyDetail: document.querySelector("#accuracyDetail"),
  wrongCount: document.querySelector("#wrongCount"),
  allModeBtn: document.querySelector("#allModeBtn"),
  wrongModeBtn: document.querySelector("#wrongModeBtn"),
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
  prevBtn: document.querySelector("#prevBtn"),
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

function currentSession() {
  if (state.emptyMode) {
    return null;
  }

  return state.histories[state.mode][state.historyIndex[state.mode]] || null;
}

function getPool(mode) {
  if (mode === "wrong") {
    return QUESTIONS.filter((question) => state.wrongIds.has(question.id));
  }

  return QUESTIONS;
}

function refillQueue(mode) {
  state.queues[mode] = shuffle(getPool(mode));
  state.shown[mode] = 0;
}

function takeQuestion(mode) {
  const pool = getPool(mode);
  if (!pool.length) {
    return null;
  }

  if (mode === "wrong") {
    state.queues.wrong = state.queues.wrong.filter((question) => state.wrongIds.has(question.id));
  }

  if (!state.queues[mode].length) {
    refillQueue(mode);
  }

  const question = state.queues[mode].shift();
  state.shown[mode] += 1;

  return {
    question,
    currentNumber: state.shown[mode],
    total: pool.length,
  };
}

function createSession(mode) {
  const next = takeQuestion(mode);
  if (!next) {
    return null;
  }

  return {
    mode,
    question: next.question,
    currentNumber: next.currentNumber,
    total: next.total,
    displayOptions: shuffle(next.question.options || []).map((option, index) => ({
      sourceKey: option.key,
      displayKey: DISPLAY_KEYS[index] || option.key,
      text: option.text,
    })),
    selected: new Set(),
    locked: false,
    outcome: null,
    isCorrect: null,
  };
}

function pushSession(session) {
  const history = state.histories[session.mode];
  const index = state.historyIndex[session.mode];

  if (index < history.length - 1) {
    history.splice(index + 1);
  }

  history.push(session);
  state.historyIndex[session.mode] = history.length - 1;
  renderSession(session);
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

function renderWrongCount() {
  elements.wrongCount.textContent = String(state.wrongIds.size);
}

function renderModeButtons(mode) {
  elements.allModeBtn.classList.toggle("is-active", mode === "all");
  elements.wrongModeBtn.classList.toggle("is-active", mode === "wrong");
}

function resetFeedback() {
  elements.feedback.hidden = true;
  elements.feedback.classList.remove("is-right", "is-wrong");
  elements.resultTitle.textContent = "";
  elements.answerText.textContent = "";
  elements.explanationText.textContent = "";
}

function getAnswerText(session) {
  const { question } = session;

  if (question.type === "fill") {
    return question.answerText;
  }

  return question.answer
    .map((sourceKey) => {
      const option = session.displayOptions.find((item) => item.sourceKey === sourceKey);
      return option ? `${option.displayKey}. ${option.text}` : sourceKey;
    })
    .join("；");
}

function sameAnswer(selected, answer) {
  if (selected.size !== answer.length) {
    return false;
  }

  return answer.every((key) => selected.has(key));
}

function showFeedback(session) {
  if (!session.outcome) {
    resetFeedback();
    return;
  }

  const isRight = session.outcome === "correct" || session.outcome === "fill";
  const isWrong = session.outcome === "wrong" || session.outcome === "skipped";
  elements.feedback.hidden = false;
  elements.feedback.classList.toggle("is-right", isRight);
  elements.feedback.classList.toggle("is-wrong", isWrong);

  if (session.outcome === "fill") {
    elements.resultTitle.textContent = "参考答案已显示";
  } else if (session.outcome === "skipped") {
    elements.resultTitle.textContent = "未作答，已记入错题";
  } else {
    elements.resultTitle.textContent = session.isCorrect ? "回答正确" : "回答错误";
  }

  elements.answerText.textContent = getAnswerText(session);
  elements.explanationText.textContent = session.question.explanation;
}

function applyOptionState(session) {
  document.querySelectorAll("[data-source-key]").forEach((node) => {
    const sourceKey = node.dataset.sourceKey;
    node.classList.toggle("selected", session.selected.has(sourceKey));

    if (session.locked && session.question.type !== "fill") {
      node.classList.toggle("correct", session.question.answer.includes(sourceKey));
      node.classList.toggle(
        "incorrect",
        session.selected.has(sourceKey) && !session.question.answer.includes(sourceKey),
      );
    } else {
      node.classList.remove("correct", "incorrect");
    }
  });
}

function renderChoiceOptions(session) {
  session.displayOptions.forEach((option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option-btn";
    button.dataset.sourceKey = option.sourceKey;
    button.disabled = session.locked;
    button.innerHTML = `
      <span class="option-key">${option.displayKey}</span>
      <span class="option-text"></span>
    `;
    button.querySelector(".option-text").textContent = option.text;
    button.addEventListener("click", () => {
      if (session.locked) {
        return;
      }
      session.selected = new Set([option.sourceKey]);
      submitAnswer();
    });
    elements.optionsList.append(button);
  });
}

function renderMultipleOptions(session) {
  session.displayOptions.forEach((option) => {
    const label = document.createElement("label");
    label.className = "option-check";
    label.dataset.sourceKey = option.sourceKey;
    label.innerHTML = `
      <input type="checkbox" value="${option.sourceKey}" />
      <span class="option-key">${option.displayKey}</span>
      <span class="option-text"></span>
    `;

    const checkbox = label.querySelector("input");
    checkbox.checked = session.selected.has(option.sourceKey);
    checkbox.disabled = session.locked;
    label.querySelector(".option-text").textContent = option.text;
    checkbox.addEventListener("change", (event) => {
      if (event.target.checked) {
        session.selected.add(option.sourceKey);
      } else {
        session.selected.delete(option.sourceKey);
      }
      elements.submitBtn.disabled = session.selected.size === 0;
      applyOptionState(session);
    });
    elements.optionsList.append(label);
  });
}

function renderSession(session) {
  state.emptyMode = null;
  state.mode = session.mode;
  renderModeButtons(session.mode);
  renderWrongCount();
  renderAccuracy();

  elements.progressText.textContent = `${session.currentNumber} / ${session.total}`;
  elements.typeBadge.textContent = TYPE_LABELS[session.question.type] || "题目";
  elements.groupText.textContent = session.mode === "wrong" ? `错题集 · ${session.question.group}` : session.question.group;
  elements.questionText.textContent = session.question.prompt;
  elements.optionsList.replaceChildren();
  elements.fillDraft.value = "";
  elements.fillArea.hidden = session.question.type !== "fill";
  elements.prevBtn.disabled = state.historyIndex[session.mode] <= 0;
  elements.nextBtn.disabled = false;
  elements.submitBtn.textContent = session.question.type === "fill" ? "查看答案" : "提交答案";
  elements.submitBtn.disabled =
    session.locked || (session.question.type === "multiple" && session.selected.size === 0);

  resetFeedback();

  if (session.question.type === "multiple") {
    renderMultipleOptions(session);
  } else if (session.question.type !== "fill") {
    renderChoiceOptions(session);
  }

  applyOptionState(session);
  showFeedback(session);
}

function renderEmptyMode(mode) {
  state.emptyMode = mode;
  state.mode = mode;
  renderModeButtons(mode);
  renderWrongCount();
  renderAccuracy();
  resetFeedback();

  elements.progressText.textContent = mode === "wrong" ? `0 / ${state.wrongIds.size}` : `0 / ${QUESTIONS.length}`;
  elements.typeBadge.textContent = mode === "wrong" ? "错题集" : "题目";
  elements.groupText.textContent = mode === "wrong" ? "暂无错题" : "题库为空";
  elements.questionText.textContent =
    mode === "wrong" ? "当前还没有错题。答错或跳过选择题后，这里会出现错题。" : "没有读取到题目。";
  elements.optionsList.replaceChildren();
  elements.fillDraft.value = "";
  elements.fillArea.hidden = true;
  elements.prevBtn.disabled = state.historyIndex[mode] < 0;
  elements.submitBtn.disabled = true;
  elements.nextBtn.disabled = mode === "wrong" && state.wrongIds.size === 0;
}

function showNextSession(mode = state.mode) {
  const session = createSession(mode);
  if (!session) {
    renderEmptyMode(mode);
    return;
  }

  pushSession(session);
}

function showHistoryAt(index) {
  const history = state.histories[state.mode];

  if (index < 0 || index >= history.length) {
    return;
  }

  state.historyIndex[state.mode] = index;
  renderSession(history[state.historyIndex[state.mode]]);
}

function addWrongQuestion(session) {
  if (session.question.type === "fill") {
    return;
  }

  state.wrongIds.add(session.question.id);
  renderWrongCount();
}

function markSkippedAsWrong(session) {
  if (!session || session.locked || session.question.type === "fill") {
    return;
  }

  session.locked = true;
  session.outcome = "skipped";
  session.isCorrect = false;
  state.scoredTotal += 1;
  addWrongQuestion(session);
}

function submitAnswer() {
  const session = currentSession();
  if (!session || session.locked) {
    return;
  }

  if (session.question.type === "fill") {
    session.locked = true;
    session.outcome = "fill";
    renderSession(session);
    return;
  }

  if (session.selected.size === 0) {
    return;
  }

  const isCorrect = sameAnswer(session.selected, session.question.answer);
  session.locked = true;
  session.outcome = isCorrect ? "correct" : "wrong";
  session.isCorrect = isCorrect;
  state.scoredTotal += 1;

  if (isCorrect) {
    state.correctTotal += 1;
  } else {
    addWrongQuestion(session);
  }

  renderSession(session);
}

function goNext() {
  const session = currentSession();
  markSkippedAsWrong(session);

  const history = state.histories[state.mode];
  const index = state.historyIndex[state.mode];

  if (index < history.length - 1) {
    showHistoryAt(index + 1);
    return;
  }

  showNextSession(state.mode);
}

function goPrev() {
  if (state.emptyMode && state.historyIndex[state.mode] >= 0) {
    const history = state.histories[state.mode];
    renderSession(history[state.historyIndex[state.mode]]);
    return;
  }

  if (state.historyIndex[state.mode] > 0) {
    showHistoryAt(state.historyIndex[state.mode] - 1);
  }
}

function switchMode(mode) {
  if (mode === state.mode && !state.emptyMode) {
    return;
  }

  state.mode = mode;

  const history = state.histories[mode];
  const index = state.historyIndex[mode];
  if (index >= 0 && history[index]) {
    renderSession(history[index]);
    return;
  }

  showNextSession(mode);
}

elements.submitBtn.addEventListener("click", submitAnswer);
elements.nextBtn.addEventListener("click", goNext);
elements.prevBtn.addEventListener("click", goPrev);
elements.allModeBtn.addEventListener("click", () => switchMode("all"));
elements.wrongModeBtn.addEventListener("click", () => switchMode("wrong"));

renderWrongCount();
renderAccuracy();
showNextSession("all");
