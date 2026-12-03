(() => {
  "use strict";

  const LETTERS = ["А", "Б", "В", "Г"];
  const KEY_TO_INDEX = {
    "1": 0, "2": 1, "3": 2, "4": 3,
    a: 0, A: 0, а: 0, А: 0,
    b: 1, B: 1, б: 1, Б: 1,
    c: 2, C: 2, v: 2, V: 2, в: 2, В: 2,
    d: 3, D: 3, g: 3, G: 3, г: 3, Г: 3
  };

  const STORAGE_KEY = "sail-quiz-place";
  const ASSET_V = window.SITE_VERSION || "";
  const asset = (path) => path + "?v=" + encodeURIComponent(ASSET_V);

  const els = {
    startView: document.getElementById("start-view"),
    comicView: document.getElementById("comic-view"),
    quizView: document.getElementById("quiz-view"),
    endView: document.getElementById("end-view"),
    hud: document.getElementById("hud"),
    progressLabel: document.getElementById("progress-label"),
    barFill: document.getElementById("bar-fill"),
    scoreValue: document.getElementById("score-value"),
    sceneChip: document.getElementById("scene-chip"),
    examChip: document.getElementById("exam-chip"),
    questionText: document.getElementById("question-text"),
    answers: document.getElementById("answers"),
    explain: document.getElementById("explain"),
    explainKicker: document.getElementById("explain-kicker"),
    explainText: document.getElementById("explain-text"),
    nextBtn: document.getElementById("next-btn"),
    startBtn: document.getElementById("start-btn"),
    continueBtn: document.getElementById("continue-btn"),
    fsBtn: document.getElementById("fs-btn"),
    menuBtn: document.getElementById("menu-btn"),
    menuPanel: document.getElementById("menu-panel"),
    menuNav: document.getElementById("menu-nav"),
    menuCloseBtn: document.getElementById("menu-close-btn"),
    storyPicker: document.getElementById("story-picker"),
    retryWrongBtn: document.getElementById("retry-wrong-btn"),
    restartBtn: document.getElementById("restart-btn"),
    endCorrect: document.getElementById("end-correct"),
    endTotal: document.getElementById("end-total"),
    endMessage: document.getElementById("end-message"),
    endEyebrow: document.getElementById("end-eyebrow"),
    comicChip: document.getElementById("comic-chip"),
    comicSource: document.getElementById("comic-source"),
    comicImg: document.getElementById("comic-img"),
    toQuestionsBtn: document.getElementById("to-questions-btn"),
    comicBackBtn: document.getElementById("comic-back-btn"),
    quizBackBtn: document.getElementById("quiz-back-btn")
  };

  const state = {
    queue: [],
    index: 0,
    score: 0,
    locked: false,
    missed: [],
    shuffled: [],
    mode: "all",
    slides: [],
    slide: 0,
    recorded: {},
    scope: { type: "all" },
    ended: false
  };

  function track(name, params) {
    try {
      if (typeof window.track === "function") window.track(name, params);
    } catch (err) { /* analytics must never break the quiz */ }
  }

  function allScenes() {
    const list = [];
    STORIES.forEach((story) => {
      story.scenes.forEach((scene) => {
        list.push({ story, scene });
      });
    });
    return list;
  }

  function scenesForScope(scope) {
    const all = allScenes();
    if (!scope || scope.type === "all") return all;
    if (scope.type === "story") {
      const idx = all.findIndex((p) => p.story.id === scope.storyId);
      return idx >= 0 ? all.slice(idx) : all;
    }
    if (scope.type === "scene") {
      const idx = all.findIndex((p) => p.story.id === scope.storyId && p.scene.id === scope.sceneId);
      return idx >= 0 ? all.slice(idx) : all;
    }
    return all;
  }

  function questionsFromScenes(pairs) {
    const questions = [];
    pairs.forEach(({ story, scene }) => {
      scene.questions.forEach((q) => {
        questions.push({
          ...q,
          storyId: story.id,
          storyN: story.n,
          sceneId: scene.id,
          sceneN: scene.n,
          sceneTitle: scene.title,
          sceneLabel: "Сцена " + scene.n
        });
      });
    });
    return questions;
  }

  function buildSlides(pairs, queue, mode) {
    if (mode === "retry") {
      return queue.map((_, i) => ({ type: "question", qIndex: i }));
    }
    const slides = [];
    let qCursor = 0;
    pairs.forEach(({ story, scene }) => {
      scene.frames.forEach((frame, i) => {
        slides.push({
          type: "frame",
          story,
          scene,
          frame,
          frameIndex: i,
          frameTotal: scene.frames.length
        });
      });
      scene.questions.forEach(() => {
        slides.push({ type: "question", qIndex: qCursor });
        qCursor += 1;
      });
    });
    return slides;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function locationLabel(slide) {
    if (!slide) return "";
    if (slide.type === "frame") {
      return (
        "История " + slide.story.n +
        " · Сцена " + slide.scene.n +
        " · Кадър " + (slide.frameIndex + 1) + "/" + slide.frameTotal
      );
    }
    const q = state.queue[slide.qIndex];
    if (!q) return "";
    const sceneQs = state.queue.filter((x) => x.storyId === q.storyId && x.sceneId === q.sceneId);
    const local = sceneQs.findIndex((x) => x.id === q.id) + 1;
    return (
      "История " + q.storyN +
      " · Сцена " + q.sceneN +
      " · Въпрос " + local + "/" + sceneQs.length
    );
  }

  // Screens are switched by router.js (SQ.setView) so the home page / practice test stay hidden.
  function show(view) {
    window.SQ.setView(view);
    if (view === "start") closeMenu();
  }


  function focusIfKeyboard(el) {
    if (!el) return;
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return;
    el.focus();
  }

  function isIOSLike() {
    const ua = navigator.userAgent || "";
    if (/iP(hone|od|ad)/.test(ua)) return true;
    if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return true;
    return false;
  }

  function canUseFullscreen() {
    const root = document.documentElement;
    if (!(root.requestFullscreen || root.webkitRequestFullscreen)) return false;
    if (isIOSLike()) return false;
    return true;
  }

  let suppressClickUntil = 0;
  let suppressForwardUntil = 0;

  function swallowGhostClick(ms) {
    suppressClickUntil = Date.now() + ms;
  }

  function isInteractiveTarget(el) {
    if (!el || !el.closest) return false;
    return !!el.closest("button, a, input, textarea, select, label, .answer");
  }

  function setFrameImage(frame) {
    const webp = asset(frame.webp);
    const jpg = asset(frame.jpg);
    if (els.comicSource) els.comicSource.srcset = webp;
    els.comicImg.onerror = function () {
      els.comicImg.onerror = null;
      els.comicImg.src = jpg;
    };
    els.comicImg.src = webp;
    const picture = els.comicImg.closest("picture");
    if (picture && els.comicSource && els.comicSource.parentNode === picture) {
      picture.insertBefore(els.comicSource, els.comicImg);
    }
  }

  function preloadNeighborFrames() {
    [state.slide - 1, state.slide + 1].forEach((i) => {
      const s = state.slides[i];
      if (!s || s.type !== "frame" || !s.frame) return;
      const img = new Image();
      img.src = asset(s.frame.webp);
    });
  }

  function countAnswered() {
    return Object.keys(state.recorded).length;
  }

  // Short HUD form: "История 1 · Сцена 2 · Въпрос 1/3" → "И1 · С2 · В1/3".
  // Only this format is shortened. Frames stay "История 1 · Сцена 1 · Кадър 1/3".
  // The yellow chip in the card keeps the full locationLabel().
  function hudLocationLabel(slide) {
    const label = locationLabel(slide);
    const m = /^История (\d+) · Сцена (\d+) · Въпрос (\d+\/\d+)$/.exec(label);
    if (m) return "И" + m[1] + " · С" + m[2] + " · В" + m[3];
    return label;
  }

  function updateProgress(beforeAnswer) {
    const total = state.queue.length || 1;
    const s = currentSlide();
    els.progressLabel.textContent = hudLocationLabel(s) || ((state.index + 1) + " / " + total);
    let done;
    if (s && s.type === "frame") {
      done = countAnswered();
    } else {
      done = beforeAnswer ? countAnswered() : Math.max(countAnswered(), state.index + 1);
    }
    els.barFill.style.width = Math.min(100, (done / total) * 100) + "%";
  }

  function updateBackButtons() {
    const atStart = state.slide <= 0;
    if (els.comicBackBtn) els.comicBackBtn.hidden = atStart;
    if (els.quizBackBtn) els.quizBackBtn.hidden = atStart;
  }

  function currentQuestion() {
    return state.queue[state.index];
  }

  function currentSlide() {
    return state.slides[state.slide];
  }

  function persist() {
    if (state.mode === "retry") return;
    try {
      const data = {
        scope: state.scope,
        mode: state.mode,
        slide: state.slide,
        score: state.score,
        missedIds: state.missed.map((q) => q.id),
        recorded: state.recorded,
        queueIds: state.queue.map((q) => q.id)
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) { /* ignore quota / private mode */ }
  }

  function readSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.scope) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function start(scope, opts) {
    const options = opts || {};
    const mode = options.mode || "all";
    const saved = options.saved || null;

    let pairs;
    let queue;
    if (mode === "retry") {
      pairs = [];
      queue = (options.queue || []).slice();
      track("retry_wrong_start");
    } else {
      pairs = scenesForScope(scope);
      queue = questionsFromScenes(pairs);
    }

    state.scope = scope || { type: "all" };
    state.queue = queue;
    state.index = 0;
    state.score = saved ? saved.score : 0;
    state.locked = false;
    state.mode = mode;
    state.recorded = saved && saved.recorded ? saved.recorded : {};
    state.slides = buildSlides(pairs, state.queue, mode);
    state.slide = 0;

    if (saved && Array.isArray(saved.missedIds)) {
      state.missed = state.queue.filter((q) => saved.missedIds.indexOf(q.id) !== -1);
    } else {
      state.missed = [];
    }

    if (saved && Number.isInteger(saved.slide) && saved.slide >= 0 && saved.slide < state.slides.length) {
      state.slide = saved.slide;
    } else if (options.jumpTo) {
      const j = options.jumpTo;
      const idx = state.slides.findIndex((s) =>
        s.type === "frame" && s.story.id === j.storyId && s.scene.id === j.sceneId && s.frameIndex === 0
      );
      if (idx >= 0) state.slide = idx;
    }

    state.ended = false;
    els.scoreValue.textContent = String(state.score);
    closeMenu();
    renderSlide();
    persist();
    if (window.SQ.route !== "comics/play") window.SQ.go("comics/play");
  }

  function renderSlide() {
    const s = currentSlide();
    if (!s) {
      showEnd();
      return;
    }
    if (s.type === "frame") {
      showFrame(s);
    } else {
      state.index = s.qIndex;
      show("quiz");
      renderQuestion();
    }
    updateBackButtons();
    persist();
  }

  function showFrame(s) {
    const label = locationLabel(s);
    els.comicChip.textContent = label;
    setFrameImage(s.frame);
    els.comicImg.alt = s.frame.alt || label;
    const isCover = !!s.frame.cover;
    els.comicImg.classList.toggle("is-cover", isCover);
    els.comicView.classList.toggle("showing-cover", isCover);
    if (isCover) {
      track("scene_open", { story: s.story.n, scene: s.scene.n });
    }
    const lastFrame = s.frameIndex === s.frameTotal - 1;
    const isLastSlide = state.slide === state.slides.length - 1;
    const next = state.slides[state.slide + 1];
    if (!lastFrame) {
      els.toQuestionsBtn.textContent = "Напред";
    } else if (isLastSlide) {
      els.toQuestionsBtn.textContent = "Резултат";
    } else if (next && next.type === "question") {
      els.toQuestionsBtn.textContent = "Към въпросите";
    } else {
      els.toQuestionsBtn.textContent = "Напред";
    }
    // Keep question index pointed at this scene's first question for the HUD bar.
    const firstQ = state.queue.findIndex((q) => q.storyId === s.story.id && q.sceneId === s.scene.id);
    if (firstQ >= 0) state.index = firstQ;
    updateProgress(true);
    show("comic");
    preloadNeighborFrames();
    focusIfKeyboard(els.toQuestionsBtn);
  }

  // ----- One-screen fit: shrink fonts only as far as needed, never below a readable size -----
  const FIT_STEP = 0.03;
  const FIT_MIN_Q = 0.72;   // ~15px question on a phone
  const FIT_MIN_A = 0.75;   // ~14.5px answers on a phone
  const FIT_MIN_E = 0.9;   // ~14px explanation
  const fit = { q: 1, a: 1, e: 1 };
  let fitRaf = 0;

  function fitApply() {
    const st = els.quizView.style;
    st.setProperty("--fq", fit.q.toFixed(3));
    st.setProperty("--fa", fit.a.toFixed(3));
    st.setProperty("--fe", fit.e.toFixed(3));
  }

  function fitOverflows() {
    const qv = els.quizView;
    if (qv.scrollHeight > qv.clientHeight + 1) return true;
    if (qv.scrollWidth > qv.clientWidth + 1) return true;
    const btns = els.answers.children;
    for (let i = 0; i < btns.length; i++) {
      if (btns[i].scrollWidth > btns[i].clientWidth + 1) return true;
    }
    return false;
  }

  // Shrink in stages: answers/question a little, then the explanation, then down to the readable minimum.
  // keepQuestion: the question was already fitted before answering, so it only shrinks as a last resort.
  const FIT_STAGES = [
    { q: 0.88, a: 0.88, e: 1 },
    { q: 0.88, a: 0.88, e: FIT_MIN_E },
    { q: FIT_MIN_Q, a: FIT_MIN_A, e: FIT_MIN_E }
  ];

  function fitQuiz(opts) {
    if (els.quizView.hidden) return;
    const keepQuestion = !!(opts && opts.keepQuestion);
    const keepScroll = !!(opts && opts.keepScroll);
    const prevScroll = els.quizView.scrollTop;
    if (keepQuestion) {
      fit.e = 1;
    } else {
      fit.q = 1; fit.a = 1; fit.e = 1;
    }
    fitApply();
    const hasExplain = !els.explain.hidden;
    let guard = 0;
    for (let s = 0; s < FIT_STAGES.length && fitOverflows() && guard < 120; s++) {
      const floor = FIT_STAGES[s];
      const lastStage = s === FIT_STAGES.length - 1;
      for (; guard < 120 && fitOverflows(); guard++) {
        let moved = false;
        const keys = ["q", "a", "e"];
        for (let k = 0; k < keys.length; k++) {
          const key = keys[k];
          if (key === "e" && !hasExplain) continue;
          if (key === "q" && keepQuestion && !lastStage) continue;
          if (fit[key] > floor[key] + 0.001) {
            fit[key] = Math.max(floor[key], fit[key] - FIT_STEP);
            moved = true;
          }
        }
        if (!moved) break;
        fitApply();
      }
    }
    els.quizView.scrollTop = keepScroll ? prevScroll : 0;
    els.quizView.classList.toggle("is-scrolling", els.quizView.scrollHeight > els.quizView.clientHeight + 1);
  }

  let fitTimer = 0;
  function scheduleFit() {
    if (fitRaf) cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(function () {
      fitRaf = 0;
      fitQuiz({ reset: true, keepScroll: true });
    });
    // Some browsers settle the new viewport height a moment after the resize event.
    clearTimeout(fitTimer);
    fitTimer = setTimeout(function () { fitQuiz({ reset: true, keepScroll: true }); }, 200);
  }

  window.addEventListener("resize", scheduleFit);
  window.addEventListener("orientationchange", function () {
    scheduleFit();
    setTimeout(scheduleFit, 350);
  });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", scheduleFit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);

  function renderQuestion() {
    const q = currentQuestion();
    const saved = state.recorded[q.id];

    els.sceneChip.textContent = locationLabel(currentSlide());
    els.examChip.textContent = "Въпрос " + q.examNumber;
    els.questionText.textContent = q.text;
    updateProgress(!saved);

    els.explain.classList.remove("is-yes", "is-no");
    els.answers.classList.remove("is-locked");
    els.answers.innerHTML = "";

    if (saved) {
      state.shuffled = saved.shuffled;
      state.locked = true;
    } else {
      state.shuffled = shuffle(q.answers);
      state.locked = false;
    }

    state.shuffled.forEach((ans, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "answer";
      btn.dataset.index = String(i);
      btn.innerHTML =
        '<span class="letter">' + LETTERS[i] + "</span>" +
        '<span class="answer-text"></span>' +
        '<span class="mark" aria-hidden="true"></span>';
      btn.querySelector(".answer-text").textContent = ans.text;
      btn.addEventListener("click", () => choose(i));
      els.answers.appendChild(btn);
    });

    const isLast = state.slide === state.slides.length - 1;
    els.nextBtn.textContent = isLast ? "Резултат" : "Напред";

    if (saved) {
      paintAnswers(saved.pickedId, q.correct);
      els.explain.classList.add(saved.correct ? "is-yes" : "is-no");
      els.explainKicker.textContent = saved.correct ? "Вярно ✓" : "Грешно ✗";
      els.explainText.textContent = q.explanation;
      els.explain.hidden = false;
      els.answers.classList.add("is-locked");
      updateProgress(false);
      focusIfKeyboard(els.nextBtn);
    } else {
      els.explain.hidden = true;
    }
    fitQuiz({ reset: true });
  }

  function paintAnswers(pickedId, correctId) {
    els.answers.querySelectorAll(".answer").forEach((btn, idx) => {
      const ans = state.shuffled[idx];
      const mark = btn.querySelector(".mark");
      btn.classList.remove("is-correct", "is-wrong");
      mark.textContent = "";
      if (ans.id === correctId) {
        btn.classList.add("is-correct");
        mark.textContent = "✓";
      } else if (ans.id === pickedId) {
        btn.classList.add("is-wrong");
        mark.textContent = "✗";
      }
    });
  }

  function choose(i) {
    if (state.locked) return;
    const q = currentQuestion();
    const picked = state.shuffled[i];
    if (!picked) return;

    state.locked = true;
    const correct = picked.id === q.correct;
    paintAnswers(picked.id, q.correct);
    els.answers.classList.add("is-locked");

    if (correct) {
      state.score += 1;
      els.scoreValue.textContent = String(state.score);
      els.explain.classList.add("is-yes");
      els.explain.classList.remove("is-no");
      els.explainKicker.textContent = "Вярно ✓";
    } else {
      if (!state.missed.some((m) => m.id === q.id)) state.missed.push(q);
      els.explain.classList.add("is-no");
      els.explain.classList.remove("is-yes");
      els.explainKicker.textContent = "Грешно ✗";
    }

    state.recorded[q.id] = {
      pickedId: picked.id,
      correct: correct,
      shuffled: state.shuffled.slice()
    };

    els.explainText.textContent = q.explanation;
    els.explain.hidden = false;
    fitQuiz({ keepQuestion: true });
    updateProgress(false);
    focusIfKeyboard(els.nextBtn);
    swallowGhostClick(400);
    suppressForwardUntil = Date.now() + 400;
    persist();
    track("question_answer", {
      question_number: Number(q.examNumber || q.id),
      story: q.storyN,
      scene: q.sceneN,
      correct: !!correct,
      attempt: state.mode === "retry" ? "retry" : "first"
    });
  }

  let lastNavAt = 0;
  function goForward() {
    if (Date.now() < suppressForwardUntil) return;
    if (Date.now() - lastNavAt < 80) return;
    lastNavAt = Date.now();
    const s = currentSlide();
    if (!s) return;
    if (s.type === "question" && !state.locked) return;
    if (s.type === "question" && state.mode !== "retry") {
      const q = state.queue[s.qIndex];
      const nxt = state.slides[state.slide + 1];
      const nextQ = nxt && nxt.type === "question" ? state.queue[nxt.qIndex] : null;
      const sameScene = !!(q && nextQ && nextQ.storyId === q.storyId && nextQ.sceneId === q.sceneId);
      if (q && !sameScene) {
        track("scene_complete", { story: q.storyN, scene: q.sceneN });
      }
    }
    if (state.slide < state.slides.length - 1) {
      state.slide += 1;
      renderSlide();
    } else {
      showEnd();
    }
  }

  function goBack() {
    if (Date.now() - lastNavAt < 80) return;
    if (state.slide <= 0) return;
    lastNavAt = Date.now();
    state.slide -= 1;
    renderSlide();
  }

  function showEnd() {
    state.ended = true;
    const total = state.queue.length;
    const score = state.score;
    els.endCorrect.textContent = String(score);
    els.endTotal.textContent = String(total);
    els.endEyebrow.textContent = state.mode === "retry" ? "Поправка" : "Резултат";

    let message;
    const ratio = total ? score / total : 0;
    if (score === total) message = "Отличен резултат — всички отговори са верни.";
    else if (ratio >= 0.75) message = "Много добре. Преговорете само пропуснатите въпроси.";
    else if (ratio >= 0.5) message = "Добра основа. Още един рунд с грешните ще помогне.";
    else message = "Струва си да минете грешните въпроси още веднъж.";

    els.endMessage.textContent = message;
    els.retryWrongBtn.hidden = state.missed.length === 0;
    show("end");
    track("quiz_finish", { score: score, total: total });
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    if (state.missed.length) focusIfKeyboard(els.retryWrongBtn);
    else focusIfKeyboard(els.restartBtn);
  }

  function toggleFullscreen() {
    if (!canUseFullscreen()) return;
    const root = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (req) req.call(root).catch(() => {});
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document);
    }
  }

  function openMenu() {
    fillMenu(els.menuNav);
    els.menuPanel.hidden = false;
    els.menuBtn.setAttribute("aria-expanded", "true");
    focusIfKeyboard(els.menuCloseBtn);
  }

  function closeMenu() {
    if (!els.menuPanel || els.menuPanel.hidden) return;
    els.menuPanel.hidden = true;
    els.menuBtn.setAttribute("aria-expanded", "false");
  }

  function toggleMenu() {
    if (els.menuPanel.hidden) openMenu();
    else closeMenu();
  }

  function sceneMeta(scene) {
    const f = scene.frames.length;
    const q = scene.questions.length;
    return f + " кадъра · " + q + " въпроса";
  }

  function fillPicker(root, inMenu) {
    if (!root) return;
    root.innerHTML = "";
    STORIES.forEach((story) => {
      const wrap = document.createElement("div");
      wrap.className = inMenu ? "menu-story" : "picker-story";

      const storyBtn = document.createElement("button");
      storyBtn.type = "button";
      storyBtn.className = inMenu ? "menu-story-btn" : "picker-story-btn";
      storyBtn.textContent = "История " + story.n + ": " + story.title;
      storyBtn.addEventListener("click", () => start({ type: "story", storyId: story.id }));
      wrap.appendChild(storyBtn);

      const list = document.createElement("div");
      list.className = inMenu ? "menu-scenes" : "picker-scenes";
      story.scenes.forEach((scene) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = inMenu ? "menu-scene" : "picker-scene";
        const title = document.createElement("span");
        title.textContent = "Сцена " + scene.n + ". " + scene.title;
        const meta = document.createElement("span");
        meta.className = inMenu ? "menu-scene-meta" : "picker-scene-meta";
        meta.textContent = sceneMeta(scene);
        btn.appendChild(title);
        btn.appendChild(meta);
        btn.addEventListener("click", () => start({ type: "scene", storyId: story.id, sceneId: scene.id }));
        list.appendChild(btn);
      });
      wrap.appendChild(list);
      root.appendChild(wrap);
    });
  }

  function fillMenu(root) {
    fillPicker(root, true);
  }

  function updateContinueButton() {
    const saved = readSaved();
    const has = !!(saved && Number.isInteger(saved.slide));
    els.continueBtn.hidden = !has;
  }

  function resume() {
    const saved = readSaved();
    if (!saved) {
      start({ type: "all" });
      return;
    }
    start(saved.scope || { type: "all" }, { saved: saved, mode: saved.mode === "retry" ? "all" : (saved.mode || "all") });
  }

  fillPicker(els.storyPicker, false);
  updateContinueButton();

  // Routes: #/comics = story picker, #/comics/play = frames and questions (browser back returns to the picker).
  window.SQ.on("comics", () => {
    updateContinueButton();
    show("start");
  });
  window.SQ.on("comics/play", () => {
    const v = window.SQ.currentView();
    if (v === "comic" || v === "quiz" || v === "end") return;
    if (state.slides.length) {
      if (state.ended) show("end");
      else renderSlide();
      return;
    }
    if (readSaved()) resume();
    else window.SQ.go("comics", { replace: true });
  });

  els.startBtn.addEventListener("click", () => start({ type: "all" }));
  els.continueBtn.addEventListener("click", resume);
  els.nextBtn.addEventListener("click", goForward);
  els.toQuestionsBtn.addEventListener("click", goForward);
  els.comicBackBtn.addEventListener("click", goBack);
  els.quizBackBtn.addEventListener("click", goBack);
  els.restartBtn.addEventListener("click", () => start({ type: "all" }));
  els.retryWrongBtn.addEventListener("click", () => {
    if (!state.missed.length) return;
    start({ type: "all" }, { mode: "retry", queue: state.missed });
  });
  els.fsBtn.addEventListener("click", toggleFullscreen);
  els.menuBtn.addEventListener("click", toggleMenu);
  els.menuCloseBtn.addEventListener("click", closeMenu);
  els.menuPanel.addEventListener("click", (e) => {
    if (e.target === els.menuPanel) closeMenu();
  });

  if (els.fsBtn && !canUseFullscreen()) {
    els.fsBtn.hidden = true;
    els.fsBtn.setAttribute("aria-hidden", "true");
    els.fsBtn.tabIndex = -1;
  }

  let swipeStartX = 0;
  let swipeStartY = 0;
  let swipeTracking = false;
  let swipeFromInteractive = false;
  const SWIPE_THRESH = 50;

  function onComicCoverActivate(e) {
    if (els.comicView.hidden) return;
    if (!els.comicView.classList.contains("showing-cover")) return;
    if (e.target.closest && e.target.closest("button")) return;
    if (Date.now() < suppressClickUntil) return;
    e.preventDefault();
    goForward();
  }

  els.comicFrame = els.comicImg && els.comicImg.closest(".comic-frame");
  if (els.comicFrame) {
    els.comicFrame.addEventListener("click", onComicCoverActivate);
  }

  function swipeTargetActive() {
    if (!els.menuPanel.hidden) return false;
    if (!els.comicView.hidden) return true;
    if (!els.quizView.hidden) return true;
    return false;
  }

  document.addEventListener("click", (e) => {
    if (Date.now() >= suppressClickUntil) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  function beginSwipe(x, y, target) {
    if (!swipeTargetActive()) {
      swipeTracking = false;
      return;
    }
    swipeStartX = x;
    swipeStartY = y;
    swipeFromInteractive = isInteractiveTarget(target);
    swipeTracking = true;
  }

  function endSwipe(x, y) {
    if (!swipeTracking) return;
    swipeTracking = false;
    if (!swipeTargetActive()) return;
    if (swipeFromInteractive) return;
    const dx = x - swipeStartX;
    const dy = y - swipeStartY;
    if (Math.abs(dx) < SWIPE_THRESH) return;
    if (Math.abs(dx) <= Math.abs(dy) * 1.25) return;
    swallowGhostClick(450);
    if (dx < 0) goForward();
    else goBack();
  }

  document.addEventListener("touchstart", (e) => {
    if (!e.touches || e.touches.length !== 1) {
      swipeTracking = false;
      return;
    }
    beginSwipe(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });

  document.addEventListener("touchend", (e) => {
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) {
      swipeTracking = false;
      return;
    }
    endSwipe(t.clientX, t.clientY);
  }, { passive: true });

  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    if (e.isPrimary === false) return;
    beginSwipe(e.clientX, e.clientY, e.target);
  }, { passive: true });

  document.addEventListener("pointerup", (e) => {
    if (e.pointerType === "mouse") return;
    if (e.isPrimary === false) return;
    endSwipe(e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key;

    if (key === "Escape" && !els.menuPanel.hidden) {
      e.preventDefault();
      closeMenu();
      return;
    }

    if (key === "f" || key === "F" || key === "ф" || key === "Ф") {
      if (!els.menuPanel.hidden) return;
      e.preventDefault();
      toggleFullscreen();
      return;
    }

    if (!els.menuPanel.hidden) return;

    if (!els.startView.hidden && (key === "Enter" || key === " ")) {
      e.preventDefault();
      if (!els.continueBtn.hidden) resume();
      else start({ type: "all" });
      return;
    }

    if (!els.endView.hidden) {
      if (key === "Enter" || key === " ") {
        e.preventDefault();
        if (state.missed.length) start({ type: "all" }, { mode: "retry", queue: state.missed });
        else start({ type: "all" });
      }
      return;
    }

    if (els.comicView.hidden && els.quizView.hidden) return;

    if (key === "ArrowLeft") {
      e.preventDefault();
      goBack();
      return;
    }

    if (!els.comicView.hidden && (key === "Enter" || key === " " || key === "ArrowRight")) {
      e.preventDefault();
      goForward();
      return;
    }

    if (!els.quizView.hidden && state.locked && (key === "Enter" || key === " " || key === "ArrowRight")) {
      e.preventDefault();
      goForward();
      return;
    }

    if (!els.quizView.hidden && !state.locked && KEY_TO_INDEX[key] !== undefined) {
      e.preventDefault();
      choose(KEY_TO_INDEX[key]);
    }
  });
})();
