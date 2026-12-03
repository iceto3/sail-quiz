/* Тренировка и изпит на време: един екран за въпроси (#test-view), настроен по различен начин.
   Данни: bank.js (window.BANK), настройки: config.js (window.SQ_CONFIG). */
(() => {
  "use strict";

  const SQ = window.SQ;
  const CFG = window.SQ_CONFIG || {};
  const EXAM = Object.assign({ questions: 60, minutes: 60, maxWrong: 9 }, CFG.EXAM || {});
  const SHOW_EXPLANATIONS = CFG.SHOW_EXPLANATIONS === true; // платена версия: обяснения след отговор
  const SHOW_IMAGES = CFG.SHOW_QUESTION_IMAGES !== false;
  const EXPLANATIONS = window.BANK_EXPLANATIONS || {};       // { номер: "текст" } — попълва се по-късно
  const LETTERS = ["А", "Б", "В", "Г"];
  const KEY_TO_INDEX = {
    "1": 0, "2": 1, "3": 2, "4": 3,
    a: 0, A: 0, а: 0, А: 0, b: 1, B: 1, б: 1, Б: 1,
    c: 2, C: 2, v: 2, V: 2, в: 2, В: 2, d: 3, D: 3, g: 3, G: 3, г: 3, Г: 3
  };
  const ASSET_V = window.SITE_VERSION || "";
  const asset = (path) => path + "?v=" + encodeURIComponent(ASSET_V);

  const K = {
    setup: "sq-setup",
    practice: "sq-practice",
    exam: "sq-exam",
    current: "sq-current",
    last: "sq-last-result",
    history: "sq-exam-history",
    stats: "sq-stats"
  };

  // ----- Data -----
  // Three levels: official exam group (5, config GROUPS) → our topic (7, bank.js) → subtopic.
  // Practice unlocking is by topic, subtopic and/or question number. The exam always uses the full bank.
  const TOPICS = window.BANK.topics.map((t, i) => ({ index: i, id: t.id, name: t.name, subs: t.subs, group: -1 }));
  const GROUP_CFG = (CFG.GROUPS && CFG.GROUPS.length) ? CFG.GROUPS
    : TOPICS.map((t) => ({ id: t.id, name: t.name, quota: 0, topics: [t.id] }));
  const GROUPS = GROUP_CFG.map((g, i) => ({ index: i, id: g.id, name: g.name, quota: g.quota || 0, topics: [] }));
  const topicByKey = (key) => TOPICS.findIndex((t) => t.id === key || t.name === key);
  GROUP_CFG.forEach((g, gi) => (g.topics || []).forEach((key) => {
    const ti = topicByKey(key);
    if (ti >= 0 && TOPICS[ti].group === -1) { TOPICS[ti].group = gi; GROUPS[gi].topics.push(ti); }
  }));
  // Topics not listed in any group get their own (quota 0) so they still show in practice.
  TOPICS.forEach((t) => {
    if (t.group !== -1) return;
    const gi = GROUPS.length;
    GROUPS.push({ index: gi, id: t.id, name: t.name, quota: 0, topics: [t.index] });
    t.group = gi;
  });
  const GROUP_MAP = window.SQ_GROUP_MAP || {}; // optional per-question override for the exam groups
  const groupIndexById = {};
  GROUPS.forEach((g) => { groupIndexById[g.id] = g.index; });

  const Q = {};
  const ALL = [];
  window.BANK.q.forEach((r) => {
    const n = r[0];
    let g = GROUP_MAP[n] !== undefined ? groupIndexById[GROUP_MAP[n]] : undefined;
    if (g === undefined) g = TOPICS[r[4]].group;
    const q = { n: n, text: r[1], answers: r[2], correct: r[3], t: r[4], s: r[5], g: g, img: r[6] || null };
    Q[n] = q;
    ALL.push(n);
  });

  function topicMatches(t, key) {
    const grp = GROUPS[t.group];
    return t.id === key || t.name === key || (grp && (grp.id === key || grp.name === key));
  }
  function findTopic(key) {
    return TOPICS.find((t) => t.id === key || t.name === key);
  }
  function findSubIndex(t, key) {
    if (typeof key === "number" && key >= 0 && key < t.subs.length) return key;
    const raw = String(key).trim();
    if (/^\d+$/.test(raw)) {
      const i = Number(raw);
      if (i >= 0 && i < t.subs.length) return i;
    }
    const k = raw.toLowerCase();
    let i = t.subs.findIndex((s) => s.toLowerCase() === k);
    if (i >= 0) return i;
    if (k === "метеоуреди" || k === "метео уреди") {
      i = t.subs.findIndex((s) => s.toLowerCase().indexOf("метеорологични уреди") === 0);
      if (i >= 0) return i;
    }
    const hits = [];
    t.subs.forEach((s, si) => {
      if (s.toLowerCase().indexOf(k) !== -1 || k.indexOf(s.toLowerCase()) !== -1) hits.push(si);
    });
    return hits.length === 1 ? hits[0] : -1;
  }

  // Practice-only: which questions are open. Exam ignores this and uses ALL.
  const practiceOpenNums = (() => {
    const u = CFG.UNLOCKED_TOPICS;
    const allOn = (u === "all" || u === undefined || u === null);
    const topicSet = new Set();
    if (allOn) {
      TOPICS.forEach((t) => topicSet.add(t.index));
    } else {
      const list = Array.isArray(u) ? u : (u ? [u] : []);
      TOPICS.forEach((t) => {
        if (list.some((key) => topicMatches(t, key))) topicSet.add(t.index);
      });
    }
    const subSet = new Set();
    const subCfg = CFG.UNLOCKED_SUBTOPICS;
    if (subCfg && typeof subCfg === "object") {
      Object.keys(subCfg).forEach((key) => {
        const topic = findTopic(key);
        if (!topic) return;
        const subs = Array.isArray(subCfg[key]) ? subCfg[key] : [subCfg[key]];
        subs.forEach((s) => {
          const si = findSubIndex(topic, s);
          if (si >= 0) subSet.add(topic.index + ":" + si);
        });
      });
    }
    const qSet = new Set();
    const qList = CFG.UNLOCKED_QUESTIONS;
    (Array.isArray(qList) ? qList : (qList != null ? [qList] : [])).forEach((n) => {
      const num = Number(n);
      if (Q[num]) qSet.add(num);
    });
    const set = new Set();
    ALL.forEach((n) => {
      const q = Q[n];
      if (topicSet.has(q.t) || subSet.has(q.t + ":" + q.s) || qSet.has(n)) set.add(n);
    });
    return set;
  })();
  const isQuestionOpen = (n) => practiceOpenNums.has(n);
  const isSubOpen = (ti, si) => ALL.some((n) => Q[n].t === ti && Q[n].s === si && isQuestionOpen(n));
  const openSubIndexes = (ti) => {
    const out = [];
    TOPICS[ti].subs.forEach((_, si) => { if (isSubOpen(ti, si)) out.push(si); });
    return out;
  };
  const isOpen = (ti) => openSubIndexes(ti).length > 0;
  const unlockedSet = new Set(TOPICS.filter((t) => isOpen(t.index)).map((t) => t.index));
  const openNums = () => ALL.filter((n) => isQuestionOpen(n));
  const practiceHasLocks = () => {
    const u = CFG.UNLOCKED_TOPICS;
    if (u === "all" || u === undefined || u === null) return false;
    return openNums().length < ALL.length;
  };

  // ----- Storage -----
  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode / quota */ }
  }
  function drop(key) {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }

  function track(name, params) {
    try { if (typeof window.track === "function") window.track(name, params); } catch (e) { /* never break */ }
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function fmtTime(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function plural(n, one, many) { return n === 1 ? one : many; }

  const $ = (id) => document.getElementById(id);
  const els = {
    setupView: $("setup-view"),
    modePractice: $("mode-practice"),
    modeExam: $("mode-exam"),
    setupLead: $("setup-lead"),
    setupResume: $("setup-resume"),
    setupResumeText: $("setup-resume-text"),
    resumeBtn: $("resume-btn"),
    discardBtn: $("discard-btn"),
    topicList: $("topic-list"),
    practiceOptions: $("practice-options"),
    orderNumber: $("order-number"),
    orderShuffle: $("order-shuffle"),
    examHistory: $("exam-history"),
    setupCount: $("setup-count"),
    wrongOnlyBtn: $("wrong-only-btn"),
    setupStartBtn: $("setup-start-btn"),

    view: $("test-view"),
    topicChip: $("t-topic-chip"),
    numChip: $("t-num-chip"),
    question: $("t-question"),
    figure: $("t-figure"),
    figureImg: $("t-figure-img"),
    figureNote: $("t-figure-note"),
    answers: $("t-answers"),
    nav: document.querySelector("#test-view .quiz-nav"),
    backBtn: $("t-back-btn"),
    verdict: $("t-verdict"),
    verdictKicker: $("t-verdict-kicker"),
    explainText: $("t-explain-text"),
    nextBtn: $("t-next-btn"),
    examNav: $("t-exam-nav"),
    prevBtn: $("t-prev-btn"),
    gridBtn: $("t-grid-btn"),
    fwdBtn: $("t-fwd-btn"),

    progressLabel: $("progress-label"),
    barFill: $("bar-fill"),
    tallyPill: $("tally-pill"),
    tallyYes: $("tally-yes"),
    tallyNo: $("tally-no"),
    timerPill: $("timer-pill"),
    timerValue: $("timer-value"),

    gridLead: $("grid-lead"),
    qGrid: $("q-grid"),
    gridCloseBtn: $("grid-close-btn"),
    gridSubmitBtn: $("grid-submit-btn"),

    rEyebrow: $("r-eyebrow"),
    rVerdict: $("r-verdict"),
    rCorrect: $("r-correct"),
    rTotal: $("r-total"),
    rMessage: $("r-message"),
    rRetryBtn: $("r-retry-btn"),
    rReviewBtn: $("r-review-btn"),
    rAgainBtn: $("r-again-btn"),

    reviewTitle: $("review-title"),
    reviewList: $("review-list"),

    zoom: $("zoom"),
    zoomImg: $("zoom-img"),
    zoomClose: $("zoom-close"),

    tilePracticeSub: $("tile-practice-sub"),
    tileExamSub: $("tile-exam-sub")
  };

  // ----- Setup state (remembered between visits) -----
  const setup = Object.assign({ mode: "practice", order: "number", sel: null }, load(K.setup, {}));
  // sel: { "<topic index>": [sub indexes] }  (all subs = whole topic)
  function defaultSel() {
    const sel = {};
    TOPICS.forEach((t) => {
      const subs = openSubIndexes(t.index);
      if (subs.length) sel[t.index] = subs;
    });
    return sel;
  }
  function cleanSel(sel) {
    const out = {};
    Object.keys(sel || {}).forEach((k) => {
      const ti = Number(k);
      if (!TOPICS[ti] || !isOpen(ti)) return;
      const allowed = openSubIndexes(ti);
      const subs = (sel[k] || []).filter((s) => allowed.indexOf(s) !== -1);
      if (subs.length) out[ti] = subs;
    });
    return out;
  }
  setup.sel = cleanSel(setup.sel || defaultSel());
  if (!Object.keys(setup.sel).length) setup.sel = defaultSel();
  const persistSetup = () => save(K.setup, setup);

  const expanded = new Set();

  function selectedNums() {
    return ALL.filter((n) => {
      const q = Q[n];
      const subs = setup.sel[q.t];
      return isQuestionOpen(n) && subs && subs.indexOf(q.s) !== -1;
    });
  }

  function countIn(ti, si) {
    return ALL.filter((n) => Q[n].t === ti && (si === undefined || Q[n].s === si) && isQuestionOpen(n)).length;
  }

  // ----- Exam draw by quota (config GROUPS[].quota) -----
  function examGroups() {
    const groups = GROUPS.map((g) => ({
      name: g.name,
      quota: g.quota,
      topics: g.topics,
      pool: ALL.filter((n) => Q[n].g === g.index)
    }));
    return {
      groups: groups.filter((g) => g.quota > 0),
      unmapped: [].concat(...groups.filter((g) => !g.quota).map((g) => g.pool))
    };
  }

  function drawExam() {
    const total = EXAM.questions;
    const { groups, unmapped } = examGroups();
    const picked = [];
    const notes = [];
    const leftovers = [];
    if (groups.length) {
      groups.forEach((g) => {
        const sh = shuffle(g.pool);
        const take = sh.slice(0, g.quota);
        picked.push(...take);
        leftovers.push(...sh.slice(g.quota));
        if (take.length < g.quota) {
          notes.push(g.name + ": " + take.length + " от " + g.quota + (g.pool.length ? "" : " (темата е заключена)"));
        }
      });
      leftovers.push(...unmapped);
    } else {
      leftovers.push(...openNums());
    }
    let missing = total - picked.length;
    if (missing > 0) {
      const extra = shuffle(leftovers).slice(0, missing);
      picked.push(...extra);
      missing = total - picked.length;
    }
    let note = "";
    if (notes.length) note = "Някои групи нямат достатъчно отворени въпроси (" + notes.join("; ") + "). Разликата е допълнена от другите отворени теми.";
    if (missing > 0) note = "Отворени са само " + picked.length + " въпроса — изпитът е с всички тях, вместо с " + total + ".";
    // Real exam order: grouped as drawn, questions shuffled inside the whole test.
    return { nums: shuffle(picked), note };
  }

  // ----- Sessions -----
  function getPractice() { return load(K.practice, null); }
  function getExam() {
    const e = load(K.exam, null);
    return e && !e.finished ? e : null;
  }
  function examRemaining(e) {
    return e.startedAt + e.durationMs - Date.now();
  }
  let session = null; // the running one (practice or exam)

  function startPractice(nums, opts) {
    const o = opts || {};
    if (!nums.length) return;
    session = {
      mode: "practice",
      nums: nums,
      idx: 0,
      answers: {},
      retry: !!o.retry,
      label: o.label || "Тренировка",
      startedAt: Date.now()
    };
    save(K.practice, session);
    save(K.current, "practice");
    const topicIds = Array.from(new Set(nums.map((n) => TOPICS[Q[n].t].id))).sort();
    track(o.retry ? "practice_retry_start" : "practice_start", {
      topics: topicIds.join(","),
      topic_count: topicIds.length,
      question_count: nums.length,
      order: o.order || setup.order,
      kind: o.kind || "topics"
    });
    SQ.go("test");
  }

  function startExam() {
    const draw = drawExam();
    if (!draw.nums.length) return;
    session = {
      mode: "exam",
      nums: draw.nums,
      idx: 0,
      answers: {},
      note: draw.note,
      startedAt: Date.now(),
      durationMs: EXAM.minutes * 60 * 1000,
      finished: false
    };
    save(K.exam, session);
    save(K.current, "exam");
    track("exam_start", {
      question_count: draw.nums.length,
      topics_open: unlockedSet.size,
      short: draw.note ? 1 : 0
    });
    SQ.go("test");
  }

  function persistSession() {
    if (!session) return;
    save(session.mode === "exam" ? K.exam : K.practice, session);
  }

  function resumeSession() {
    const cur = load(K.current, null);
    const exam = getExam();
    if (cur === "exam" && exam) session = exam;
    else if (cur === "practice") session = getPractice();
    else session = exam || getPractice();
    if (session && session.mode === "practice" && session.done) session = null;
    return session;
  }

  // ----- Stats (per question: last result) -----
  function recordStat(n, ok) {
    const st = load(K.stats, {});
    st[n] = ok ? 1 : 0;
    save(K.stats, st);
  }
  function myWrong() {
    const st = load(K.stats, {});
    return ALL.filter((n) => st[n] === 0 && isQuestionOpen(n));
  }
  function solvedCount() {
    const st = load(K.stats, {});
    return Object.keys(st).length;
  }

  // ----- Timer -----
  let timerInt = 0;
  function tick() {
    const e = getExam();
    if (!e) {
      stopTimer();
      return;
    }
    const left = examRemaining(e);
    els.timerValue.textContent = fmtTime(left);
    els.timerPill.classList.toggle("is-low", left <= 5 * 60 * 1000);
    if (left <= 0) {
      if (session && session.mode === "exam") session = e;
      finishExam(true);
    }
  }
  function startTimer() {
    if (!timerInt) timerInt = setInterval(tick, 500);
    tick();
  }
  function stopTimer() {
    if (timerInt) clearInterval(timerInt);
    timerInt = 0;
  }
  // Phone sleep / tab switch: the clock is wall time (startedAt in localStorage), so just re-check.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkExamExpiry(); });
  window.addEventListener("pageshow", checkExamExpiry);
  window.addEventListener("focus", checkExamExpiry);

  function checkExamExpiry() {
    const e = getExam();
    if (!e) return false;
    if (examRemaining(e) <= 0) {
      session = e;
      finishExam(true);
      return true;
    }
    if (SQ.currentView() === "test" || SQ.currentView() === "grid") startTimer();
    return false;
  }

  // ----- One-screen fit (same rules as the story questions) -----
  const FIT_STEP = 0.03;
  const fit = { q: 1, a: 1, e: 1, i: 1 };
  const FIT_STAGES = [
    { q: 0.88, a: 0.88, e: 1, i: 0.7 },
    { q: 0.88, a: 0.88, e: 0.9, i: 0.5 },
    { q: 0.72, a: 0.75, e: 0.9, i: 0.35 }
  ];
  function fitApply() {
    const st = els.view.style;
    st.setProperty("--fq", fit.q.toFixed(3));
    st.setProperty("--fa", fit.a.toFixed(3));
    st.setProperty("--fe", fit.e.toFixed(3));
    st.setProperty("--fi", fit.i.toFixed(3));
  }
  function fitOverflows() {
    const v = els.view;
    if (v.scrollHeight > v.clientHeight + 1) return true;
    if (v.scrollWidth > v.clientWidth + 1) return true;
    const btns = els.answers.children;
    for (let i = 0; i < btns.length; i++) {
      if (btns[i].scrollWidth > btns[i].clientWidth + 1) return true;
    }
    return false;
  }
  function fitTest(opts) {
    if (els.view.hidden) return;
    const keepScroll = !!(opts && opts.keepScroll);
    const prev = els.view.scrollTop;
    fit.q = 1; fit.a = 1; fit.e = 1; fit.i = 1;
    fitApply();
    const hasFig = !els.figure.hidden || !!els.answers.querySelector(".answer-img");
    let guard = 0;
    for (let s = 0; s < FIT_STAGES.length && fitOverflows() && guard < 150; s++) {
      const floor = FIT_STAGES[s];
      for (; guard < 150 && fitOverflows(); guard++) {
        let moved = false;
        ["i", "q", "a", "e"].forEach((key) => {
          if (key === "i" && !hasFig) return;
          if (fit[key] > floor[key] + 0.001) {
            fit[key] = Math.max(floor[key], fit[key] - (key === "i" ? 0.06 : FIT_STEP));
            moved = true;
          }
        });
        if (!moved) break;
        fitApply();
      }
    }
    els.view.scrollTop = keepScroll ? prev : 0;
    els.view.classList.toggle("is-scrolling", els.view.scrollHeight > els.view.clientHeight + 1);
  }
  let fitRaf = 0;
  let fitTimer = 0;
  function scheduleFit() {
    if (els.view.hidden) return;
    if (fitRaf) cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(() => { fitRaf = 0; fitTest({ keepScroll: true }); });
    clearTimeout(fitTimer);
    fitTimer = setTimeout(() => fitTest({ keepScroll: true }), 200);
  }
  window.addEventListener("resize", scheduleFit);
  window.addEventListener("orientationchange", () => { scheduleFit(); setTimeout(scheduleFit, 350); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", scheduleFit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);

  // Grid rows: only visible parts get a row, the answers row takes the spare height.
  function layoutRows() {
    const parts = [els.question, els.figure, els.figureNote, els.answers, els.verdict, els.examNav];
    const rows = ["auto"];
    let r = 2;
    parts.forEach((el) => {
      if (el.hidden) { el.style.gridRow = ""; return; }
      el.style.gridRow = String(r);
      rows.push(el === els.answers ? "minmax(auto, 1fr)" : "auto");
      r += 1;
    });
    els.view.style.gridTemplateRows = rows.join(" ");
  }

  // ----- Render one question -----
  function imgEl(spec, cls) {
    const img = document.createElement("img");
    img.className = cls;
    img.src = asset("images/q/" + spec[0] + ".webp");
    img.width = spec[1];
    img.height = spec[2];
    img.alt = "";
    img.decoding = "async";
    img.addEventListener("load", scheduleFit);
    return img;
  }

  function topicLabel(q) {
    const t = TOPICS[q.t];
    return t.subs[q.s] || t.name;
  }

  function renderTest() {
    if (!session) return;
    const isExam = session.mode === "exam";
    const n = session.nums[session.idx];
    const q = Q[n];
    if (!q) return;

    els.view.classList.toggle("is-exam", isExam);
    els.topicChip.textContent = topicLabel(q);
    els.topicChip.title = GROUPS[q.g].name + " · " + TOPICS[q.t].name + " · " + topicLabel(q);
    els.numChip.textContent = "№ " + q.n;
    els.question.textContent = q.text;

    // Picture from the original PDF (or a note when there is none).
    const qImg = q.img && q.img.q;
    els.figure.hidden = !(SHOW_IMAGES && qImg);
    els.figureNote.hidden = !(q.img && !SHOW_IMAGES);
    if (SHOW_IMAGES && qImg) {
      els.figureImg.onload = scheduleFit;
      els.figureImg.src = asset("images/q/" + qImg[0] + ".webp");
      els.figureImg.width = qImg[1];
      els.figureImg.height = qImg[2];
      els.figureImg.alt = "Картинка към въпрос " + q.n;
    } else {
      els.figureImg.removeAttribute("src");
    }

    els.answers.innerHTML = "";
    els.answers.classList.remove("is-locked");
    q.answers.forEach((text, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "answer";
      btn.dataset.index = String(i);
      btn.innerHTML = '<span class="letter">' + LETTERS[i] + '</span><span class="answer-text"></span><span class="mark" aria-hidden="true"></span>';
      const at = btn.querySelector(".answer-text");
      const aImg = q.img && q.img.a && q.img.a[String(i)];
      if (SHOW_IMAGES && aImg) {
        if (text && text !== "[изображение]") {
          const span = document.createElement("span");
          span.textContent = text + " ";
          at.appendChild(span);
        }
        at.appendChild(imgEl(aImg, "answer-img"));
        at.classList.add("has-img");
      } else {
        at.textContent = text === "[изображение]" ? "(картинка — вижте учебния материал)" : text;
      }
      btn.addEventListener("click", () => choose(i));
      els.answers.appendChild(btn);
    });

    const picked = session.answers[n];
    if (isExam) {
      els.nav.hidden = true;
      els.verdict.hidden = true;
      els.examNav.hidden = false;
      paintPicked(picked);
      els.prevBtn.disabled = session.idx === 0;
      const last = session.idx === session.nums.length - 1;
      els.fwdBtn.textContent = last ? "Предай ›" : "Напред ›";
      els.tallyPill.hidden = true;
      els.timerPill.hidden = false;
      startTimer();
    } else {
      els.examNav.hidden = true;
      els.nav.hidden = false;
      els.backBtn.hidden = session.idx === 0;
      els.timerPill.hidden = true;
      els.tallyPill.hidden = false;
      if (picked !== undefined) showVerdict(q, picked);
      else els.verdict.hidden = true;
      const last = session.idx === session.nums.length - 1;
      els.nextBtn.textContent = last ? "Резултат" : "Напред";
    }
    updateHud();
    layoutRows();
    fitTest();
  }

  function paintPicked(picked) {
    els.answers.querySelectorAll(".answer").forEach((btn, idx) => {
      const on = picked === idx;
      btn.classList.toggle("is-picked", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.querySelector(".mark").textContent = on ? "●" : "";
    });
  }

  function showVerdict(q, picked) {
    const ok = picked === q.correct;
    els.answers.classList.add("is-locked");
    els.answers.querySelectorAll(".answer").forEach((btn, idx) => {
      const mark = btn.querySelector(".mark");
      btn.classList.remove("is-correct", "is-wrong");
      mark.textContent = "";
      if (idx === q.correct) { btn.classList.add("is-correct"); mark.textContent = "✓"; }
      else if (idx === picked) { btn.classList.add("is-wrong"); mark.textContent = "✗"; }
    });
    els.verdict.classList.toggle("is-yes", ok);
    els.verdict.classList.toggle("is-no", !ok);
    els.verdictKicker.textContent = ok ? "Вярно ✓" : "Грешно ✗ · верен е " + LETTERS[q.correct];
    // Платена версия: обяснението се показва тук, когато SHOW_EXPLANATIONS = true и има текст.
    const ex = SHOW_EXPLANATIONS ? EXPLANATIONS[q.n] : "";
    els.explainText.hidden = !ex;
    els.explainText.textContent = ex || "";
    els.verdict.hidden = false;
  }

  function tally() {
    let yes = 0;
    let no = 0;
    session.nums.forEach((n) => {
      const a = session.answers[n];
      if (a === undefined) return;
      if (a === Q[n].correct) yes += 1;
      else no += 1;
    });
    return { yes, no };
  }

  function updateHud() {
    const total = session.nums.length;
    const answered = Object.keys(session.answers).length;
    els.progressLabel.textContent = (session.mode === "exam" ? "Изпит · " : "") + (session.idx + 1) + " / " + total;
    els.barFill.style.width = Math.min(100, (answered / total) * 100) + "%";
    if (session.mode === "practice") {
      const t = tally();
      els.tallyYes.textContent = String(t.yes);
      els.tallyNo.textContent = String(t.no);
    }
  }

  let suppressUntil = 0;
  function choose(i) {
    if (!session) return;
    const n = session.nums[session.idx];
    const q = Q[n];
    if (session.mode === "exam") {
      session.answers[n] = i;
      paintPicked(i);
      persistSession();
      updateHud();
      scheduleFit();
      return;
    }
    if (session.answers[n] !== undefined) return;
    session.answers[n] = i;
    recordStat(n, i === q.correct);
    showVerdict(q, i);
    persistSession();
    updateHud();
    layoutRows();
    fitTest();
    suppressUntil = Date.now() + 350;
    focusIfKeyboard(els.nextBtn);
  }

  function focusIfKeyboard(el) {
    if (!el) return;
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return;
    el.focus();
  }

  function next() {
    if (!session || Date.now() < suppressUntil) return;
    if (session.mode === "practice" && session.answers[session.nums[session.idx]] === undefined) return;
    if (session.idx < session.nums.length - 1) {
      session.idx += 1;
      persistSession();
      renderTest();
    } else if (session.mode === "practice") {
      finishPractice();
    } else {
      SQ.go("grid");
    }
  }

  function prev() {
    if (!session || session.idx === 0) return;
    session.idx -= 1;
    persistSession();
    renderTest();
  }

  // ----- Finish -----
  function buildResult() {
    const nums = session.nums.slice();
    let correct = 0;
    const wrong = [];
    const unanswered = [];
    nums.forEach((n) => {
      const a = session.answers[n];
      if (a === undefined) { unanswered.push(n); wrong.push(n); }
      else if (a === Q[n].correct) correct += 1;
      else wrong.push(n);
    });
    return { mode: session.mode, nums, answers: Object.assign({}, session.answers), correct, wrong, unanswered, total: nums.length, at: Date.now() };
  }

  function finishPractice() {
    const res = buildResult();
    res.retry = !!session.retry;
    save(K.last, res);
    session.done = true;
    drop(K.practice);
    track("practice_finish", { correct: res.correct, total: res.total, retry: res.retry ? 1 : 0 });
    session = null;
    SQ.go("result", { replace: true });
  }

  function finishExam(timeout) {
    if (!session || session.mode !== "exam") session = getExam();
    if (!session) return;
    stopTimer();
    const res = buildResult();
    res.timeout = !!timeout;
    res.usedMs = Math.min(session.durationMs, Date.now() - session.startedAt);
    res.maxWrong = EXAM.maxWrong;
    res.passed = res.wrong.length <= EXAM.maxWrong && res.total > 0;
    res.note = session.note || "";
    save(K.last, res);
    const hist = load(K.history, []);
    hist.unshift({ at: res.at, correct: res.correct, total: res.total, wrong: res.wrong.length, passed: res.passed, timeout: res.timeout, usedMs: res.usedMs });
    save(K.history, hist.slice(0, 20));
    res.nums.forEach((n) => {
      const a = res.answers[n];
      if (a !== undefined) recordStat(n, a === Q[n].correct);
    });
    drop(K.exam);
    track("exam_finish", {
      correct: res.correct,
      wrong: res.wrong.length,
      unanswered: res.unanswered.length,
      total: res.total,
      passed: res.passed ? 1 : 0,
      timeout: res.timeout ? 1 : 0,
      minutes_used: Math.round(res.usedMs / 60000)
    });
    session = null;
    els.timerPill.hidden = true;
    SQ.go("result", { replace: true });
  }

  // ----- Screens -----
  function renderSetup(mode) {
    setup.mode = mode;
    persistSetup();
    const isExam = mode === "exam";
    els.modePractice.classList.toggle("is-on", !isExam);
    els.modeExam.classList.toggle("is-on", isExam);
    els.modePractice.setAttribute("aria-selected", String(!isExam));
    els.modeExam.setAttribute("aria-selected", String(isExam));
    els.setupView.classList.toggle("is-exam", isExam);
    const passMin = EXAM.questions - EXAM.maxWrong;
    els.setupLead.textContent = isExam
      ? EXAM.questions + " въпроса, " + EXAM.minutes + " минути. Имаш право на " + EXAM.maxWrong + " грешки, което означава " + passMin + " верни въпроса от " + EXAM.questions + ". Верните отговори се виждат след предаване."
      : "Изберете теми. След всеки отговор веднага виждате дали е верен.";
    if (els.resetBtn) els.resetBtn.hidden = isExam;
    if (isExam && els.resetDone) els.resetDone.hidden = true;

    // Resume box
    const exam = getExam();
    const pr = getPractice();
    let resumeText = "";
    if (isExam && exam) {
      const left = examRemaining(exam);
      const answered = Object.keys(exam.answers).length;
      resumeText = left > 0 ? "Изпит в ход: " + answered + " от " + exam.nums.length + " отговорени, остават " + fmtTime(left) + "." : "";
    } else if (!isExam && pr && !pr.done) {
      const answered = Object.keys(pr.answers).length;
      resumeText = "Незавършена тренировка: " + answered + " от " + pr.nums.length + " въпроса.";
    }
    els.setupResume.hidden = !resumeText;
    els.setupResumeText.textContent = resumeText;
    els.discardBtn.textContent = "Откажи";
    els.discardBtn.dataset.confirm = "";

    els.practiceOptions.hidden = isExam;
    els.orderNumber.classList.toggle("is-on", setup.order !== "shuffle");
    els.orderShuffle.classList.toggle("is-on", setup.order === "shuffle");
    els.orderNumber.setAttribute("aria-checked", String(setup.order !== "shuffle"));
    els.orderShuffle.setAttribute("aria-checked", String(setup.order === "shuffle"));

    if (isExam) renderExamGroups();
    else renderTopicList();
    renderExamHistory(isExam);
    updateSetupCount();
    if (isExam) hidePracticeNote();
    else maybeShowPracticeNote();
  }



  const LOCK_SVG = {
    closed: '<svg class="lock-icon lock-icon-closed" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false"><path d="M8 11V7.2a4 4 0 0 1 8 0V11" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/><rect x="5.25" y="11" width="13.5" height="10" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.85"/><path d="M12 14.35v2.5" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/></svg>',
    open: '<svg class="lock-icon lock-icon-open" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false"><path d="M16 11V7.2a4 4 0 0 0-8 0" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/><rect x="5.25" y="11" width="13.5" height="10" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.85"/><path d="M12 14.35v2.5" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/></svg>'
  };
  const lockSoonHtml = () => LOCK_SVG.closed + " скоро";
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const PRACTICE_NOTE_KEY = "sq-practice-unlock-note";
  function hidePracticeNote() {
    if (els.practiceNote) els.practiceNote.hidden = true;
  }
  function dismissPracticeNote() {
    try { sessionStorage.setItem(PRACTICE_NOTE_KEY, "1"); } catch (e) { /* private mode */ }
    hidePracticeNote();
  }
  function maybeShowPracticeNote() {
    if (!els.practiceNote) return;
    if (setup.mode !== "practice" || !practiceHasLocks()) {
      hidePracticeNote();
      return;
    }
    let seen = false;
    try { seen = sessionStorage.getItem(PRACTICE_NOTE_KEY) === "1"; } catch (e) { /* ignore */ }
    if (seen) {
      hidePracticeNote();
      return;
    }
    els.practiceNote.hidden = false;
    if (els.practiceNoteBtn) els.practiceNoteBtn.focus();
  }

  function renderTopicList() {
    const root = els.topicList;
    root.innerHTML = "";
    const openList = TOPICS.filter((t) => isOpen(t.index));
    const allOn = openList.length > 0 && openList.every((t) => (setup.sel[t.index] || []).length === openSubIndexes(t.index).length);

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "topic-row topic-all" + (allOn ? " is-on" : "");
    allBtn.setAttribute("aria-pressed", String(allOn));
    allBtn.innerHTML = '<span class="tick" aria-hidden="true"></span><span class="topic-name">Всички отворени теми</span><span class="topic-count"></span>';
    allBtn.querySelector(".topic-count").textContent = String(openNums().length);
    allBtn.addEventListener("click", () => {
      setup.sel = allOn ? {} : defaultSel();
      persistSetup();
      renderTopicList();
      updateSetupCount();
    });
    root.appendChild(allBtn);

    GROUPS.forEach((g) => {
      const openTopics = g.topics.filter(isOpen);
      const gFull = openTopics.length > 0 && openTopics.every((ti) => (setup.sel[ti] || []).length === openSubIndexes(ti).length);
      const gPart = !gFull && openTopics.some((ti) => (setup.sel[ti] || []).length > 0);
      const box = document.createElement("div");
      box.className = "group" + (openTopics.length ? "" : " is-locked");
      const gb = document.createElement("button");
      gb.type = "button";
      gb.className = "topic-row group-row-btn" + (gFull ? " is-on" : "") + (gPart ? " is-part" : "");
      gb.disabled = !openTopics.length;
      gb.setAttribute("aria-pressed", String(gFull));
      gb.innerHTML = '<span class="tick" aria-hidden="true"></span><span class="topic-name"></span><span class="topic-count"></span>';
      gb.querySelector(".topic-name").textContent = g.name;
      const gCount = ALL.filter((n) => TOPICS[Q[n].t].group === g.index && isQuestionOpen(n)).length;
      if (openTopics.length) gb.querySelector(".topic-count").textContent = String(gCount);
      else gb.querySelector(".topic-count").innerHTML = lockSoonHtml();
      gb.addEventListener("click", () => {
        if (!openTopics.length) return;
        openTopics.forEach((ti) => {
          if (gFull) delete setup.sel[ti];
          else setup.sel[ti] = openSubIndexes(ti);
        });
        persistSetup();
        renderTopicList();
        updateSetupCount();
      });
      box.appendChild(gb);
      // With one topic named like the group there is nothing to add; otherwise list our topics under the group.
      const showTopics = !(g.topics.length === 1 && TOPICS[g.topics[0]].subs.length <= 1);
      if (showTopics) {
        const inner = document.createElement("div");
        inner.className = "group-topics-list";
        g.topics.forEach((ti) => inner.appendChild(topicNode(TOPICS[ti])));
        box.appendChild(inner);
      }
      root.appendChild(box);
    });
  }

  function topicNode(t) {
    const openSubs = openSubIndexes(t.index);
    const open = openSubs.length > 0;
    const subsOn = setup.sel[t.index] || [];
    const full = open && subsOn.length === openSubs.length;
    const part = open && subsOn.length > 0 && !full;
    const wrap = document.createElement("div");
    wrap.className = "topic" + (open ? "" : " is-locked");

    const row = document.createElement("div");
    row.className = "topic-line";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "topic-row" + (full ? " is-on" : "") + (part ? " is-part" : "");
    btn.disabled = !open;
    btn.setAttribute("aria-pressed", String(full));
    btn.innerHTML = '<span class="tick" aria-hidden="true"></span><span class="topic-name"></span><span class="topic-count"></span>';
    btn.querySelector(".topic-name").textContent = t.name;
    if (open) btn.querySelector(".topic-count").textContent = String(countIn(t.index));
    else btn.querySelector(".topic-count").innerHTML = lockSoonHtml();
    if (!open) btn.setAttribute("aria-label", t.name + " — заключена, скоро");
    btn.addEventListener("click", () => {
      if (!open) return;
      if (full) delete setup.sel[t.index];
      else setup.sel[t.index] = openSubs.slice();
      persistSetup();
      renderTopicList();
      updateSetupCount();
    });
    row.appendChild(btn);

    if (open && t.subs.length > 1) {
      const exp = document.createElement("button");
      exp.type = "button";
      exp.className = "topic-expand" + (expanded.has(t.index) ? " is-open" : "");
      exp.setAttribute("aria-expanded", String(expanded.has(t.index)));
      exp.setAttribute("aria-label", "Подтеми: " + t.name);
      exp.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9 L12 15 L18 9"/></svg>';
      exp.addEventListener("click", () => {
        if (expanded.has(t.index)) expanded.delete(t.index);
        else expanded.add(t.index);
        renderTopicList();
      });
      row.appendChild(exp);
    }
    wrap.appendChild(row);

    if (open && expanded.has(t.index)) {
      const subs = document.createElement("div");
      subs.className = "subtopics";
      t.subs.forEach((name, si) => {
        const subOpen = isSubOpen(t.index, si);
        const on = subOpen && subsOn.indexOf(si) !== -1;
        const sb = document.createElement("button");
        sb.type = "button";
        sb.className = "sub-chip" + (on ? " is-on" : "") + (subOpen ? "" : " is-locked");
        sb.disabled = !subOpen;
        sb.setAttribute("aria-pressed", String(on));
        if (subOpen) sb.textContent = name + " · " + countIn(t.index, si);
        else sb.innerHTML = escapeHtml(name) + " · " + lockSoonHtml();
        if (!subOpen) sb.setAttribute("aria-label", name + " — заключена, скоро");
        sb.addEventListener("click", () => {
          if (!subOpen) return;
          const cur = (setup.sel[t.index] || []).slice();
          const at = cur.indexOf(si);
          if (at === -1) cur.push(si);
          else cur.splice(at, 1);
          if (cur.length) setup.sel[t.index] = cur.sort((a, b) => a - b);
          else delete setup.sel[t.index];
          persistSetup();
          renderTopicList();
          updateSetupCount();
        });
        subs.appendChild(sb);
      });
      wrap.appendChild(subs);
    }
    return wrap;
  }

  function renderExamGroups() {
    const root = els.topicList;
    root.innerHTML = "";
    const { groups } = examGroups();
    const head = document.createElement("p");
    head.className = "groups-head";
    head.textContent = "Въпросите се теглят на случаен принцип от отворените теми:";
    root.appendChild(head);
    groups.forEach((g) => {
      const row = document.createElement("div");
      row.className = "group-row" + (g.pool.length ? "" : " is-locked");
      const name = document.createElement("span");
      name.className = "topic-name";
      name.textContent = g.name;
      const sub = document.createElement("span");
      sub.className = "group-topics";
      sub.textContent = g.topics.map((ti) => TOPICS[ti].name).join(" · ");
      const txt = document.createElement("span");
      txt.className = "group-text";
      txt.appendChild(name);
      txt.appendChild(sub);
      row.appendChild(txt);
      root.appendChild(row);
    });
  }

  function renderExamHistory(isExam) {
    const hist = load(K.history, []);
    els.examHistory.hidden = !isExam || !hist.length;
    if (!isExam || !hist.length) return;
    els.examHistory.innerHTML = "";
    const h = document.createElement("p");
    h.className = "opt-label";
    h.textContent = "Последни опити";
    els.examHistory.appendChild(h);
    const ul = document.createElement("ul");
    ul.className = "history-list";
    hist.slice(0, 5).forEach((x) => {
      const li = document.createElement("li");
      li.className = x.passed ? "is-pass" : "is-fail";
      const d = new Date(x.at);
      const when = String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
      li.textContent = when + " — " + x.correct + "/" + x.total + " верни, " + x.wrong + " " + plural(x.wrong, "грешка", "грешки") + " — " + (x.passed ? "издържан" : "неиздържан");
      ul.appendChild(li);
    });
    els.examHistory.appendChild(ul);
  }

  let examNote = "";
  function updateSetupCount() {
    if (setup.mode === "exam") {
      const avail = ALL.length;
      const { groups } = examGroups();
      const short = groups.filter((g) => g.pool.length < g.quota);
      examNote = "";
      if (avail < EXAM.questions) examNote = "Отворени са само " + avail + " въпроса — изпитът ще е с всички тях.";
      else if (short.length) examNote = "Част от групите са заключени — липсващите въпроси се допълват от отворените теми.";
      els.setupCount.textContent = examNote || (Math.min(EXAM.questions, avail) + " въпроса от " + avail + " отворени");
      els.setupCount.classList.toggle("is-note", !!examNote);
      els.setupStartBtn.textContent = "Започни изпита";
      els.setupStartBtn.disabled = avail === 0;
      els.wrongOnlyBtn.hidden = true;
      return;
    }
    const n = selectedNums().length;
    els.setupCount.classList.remove("is-note");
    els.setupCount.textContent = n ? "Избрани: " + n + " " + plural(n, "въпрос", "въпроса") : "Изберете поне една тема";
    els.setupStartBtn.textContent = "Започни";
    els.setupStartBtn.disabled = n === 0;
    const w = myWrong().length;
    els.wrongOnlyBtn.hidden = w === 0;
    els.wrongOnlyBtn.textContent = "Само грешните ми (" + w + ")";
  }

  function renderGrid() {
    const s = session;
    const answered = Object.keys(s.answers).length;
    const missing = s.nums.length - answered;
    els.gridLead.textContent = answered + " от " + s.nums.length + " отговорени" + (missing ? " · " + missing + " без отговор (броят се за грешни)" : "");
    els.qGrid.innerHTML = "";
    s.nums.forEach((n, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "q-cell" + (s.answers[n] !== undefined ? " is-done" : "") + (i === s.idx ? " is-current" : "");
      b.textContent = String(i + 1);
      b.setAttribute("aria-label", "Въпрос " + (i + 1) + (s.answers[n] !== undefined ? ", отговорен" : ", без отговор"));
      b.addEventListener("click", () => {
        s.idx = i;
        persistSession();
        SQ.go("test", { replace: true });
      });
      els.qGrid.appendChild(b);
    });
    els.gridSubmitBtn.dataset.confirm = "";
    els.gridSubmitBtn.textContent = "Предай изпита";
  }

  function renderResult() {
    const res = load(K.last, null);
    if (!res) { SQ.go("", { replace: true }); return; }
    const isExam = res.mode === "exam";
    els.rCorrect.textContent = String(res.correct);
    els.rTotal.textContent = String(res.total);
    els.rVerdict.hidden = !isExam;
    els.rVerdict.className = "result-verdict";
    if (isExam) {
      const passMin = res.total - (res.maxWrong === undefined ? EXAM.maxWrong : res.maxWrong);
      els.rEyebrow.textContent = res.timeout ? "Изпит · времето изтече" : "Изпит";
      els.rVerdict.textContent = res.passed ? "Издържа ✓" : "Не издържа ✗";
      els.rVerdict.classList.add(res.passed ? "is-pass" : "is-fail");
      const maxWrong = res.maxWrong === undefined ? EXAM.maxWrong : res.maxWrong;
      els.rMessage.textContent =
        "Имаш право на " + maxWrong + " грешки — нужни са " + passMin + " верни от " + res.total + ". " +
        "Грешки: " + res.wrong.length + (res.unanswered.length ? " (от тях без отговор: " + res.unanswered.length + ")" : "") +
        " · време " + fmtTime(res.usedMs || 0) + ".";
    } else {
      els.rEyebrow.textContent = res.retry ? "Поправка" : "Тренировка";
      const ratio = res.total ? res.correct / res.total : 0;
      let m;
      if (res.correct === res.total) m = "Отлично — всички отговори са верни.";
      else if (ratio >= 0.85) m = "Много добре. Повторете само грешните.";
      else if (ratio >= 0.6) m = "Добра основа. Още един рунд с грешните ще помогне.";
      else m = "Струва си да минете грешните въпроси още веднъж.";
      els.rMessage.textContent = m;
    }
    els.rRetryBtn.hidden = res.wrong.length === 0;
    els.rReviewBtn.hidden = res.wrong.length === 0;
    els.rAgainBtn.textContent = isExam ? "Нов изпит" : "Нова тренировка";
  }

  function renderReview() {
    const res = load(K.last, null);
    if (!res) { SQ.go("", { replace: true }); return; }
    els.reviewTitle.textContent = (res.mode === "exam" ? "Грешките от изпита" : "Грешките от тренировката") + " (" + res.wrong.length + ")";
    els.reviewList.innerHTML = "";
    res.wrong.forEach((n) => {
      const q = Q[n];
      const li = document.createElement("li");
      li.className = "review-item";
      const head = document.createElement("p");
      head.className = "review-q";
      head.textContent = "№ " + q.n + ". " + q.text;
      li.appendChild(head);
      if (SHOW_IMAGES && q.img && q.img.q) li.appendChild(imgEl(q.img.q, "review-img"));
      const picked = res.answers[n];
      const ul = document.createElement("ul");
      ul.className = "review-answers";
      q.answers.forEach((text, i) => {
        const a = document.createElement("li");
        a.className = i === q.correct ? "is-correct" : i === picked ? "is-wrong" : "";
        const label = document.createElement("span");
        label.className = "letter";
        label.textContent = LETTERS[i];
        const t = document.createElement("span");
        const aImg = q.img && q.img.a && q.img.a[String(i)];
        if (SHOW_IMAGES && aImg) t.appendChild(imgEl(aImg, "answer-img"));
        else t.textContent = text;
        a.appendChild(label);
        a.appendChild(t);
        if (i === q.correct) a.appendChild(Object.assign(document.createElement("span"), { className: "review-tag", textContent: "верен" }));
        else if (i === picked) a.appendChild(Object.assign(document.createElement("span"), { className: "review-tag", textContent: "ваш" }));
        ul.appendChild(a);
      });
      li.appendChild(ul);
      if (picked === undefined) {
        const p = document.createElement("p");
        p.className = "review-none";
        p.textContent = "Без отговор";
        li.appendChild(p);
      }
      els.reviewList.appendChild(li);
    });
  }

  // ----- Home tile subtitles -----
  SQ.onHome = function () {
    const total = openNums().length;
    const solved = solvedCount();
    const bank = ALL.length;
    const label = (total === bank)
      ? ("Всички " + bank + " въпроса по теми")
      : (total + " от " + bank + " въпроса по теми");
    els.tilePracticeSub.textContent = label + (solved ? " · решени " + Math.min(solved, ALL.length) : "");
    const e = getExam();
    if (e && examRemaining(e) > 0) {
      els.tileExamSub.textContent = "Изпит в ход · остават " + fmtTime(examRemaining(e));
    } else {
      const hist = load(K.history, []);
      els.tileExamSub.textContent = EXAM.questions + " въпроса · " + EXAM.minutes + " минути · до " + EXAM.maxWrong + " грешки" +
        (hist.length ? " · последно " + hist[0].correct + "/" + hist[0].total : "");
    }
    checkExamExpiry();
  };

  // ----- Routes -----
  const setupScroll = els.setupView.querySelector(".setup-scroll");
  SQ.on("practice", () => { checkExamExpiry(); SQ.setView("setup"); renderSetup("practice"); setupScroll.scrollTop = 0; });
  SQ.on("exam", () => { if (checkExamExpiry()) return; SQ.setView("setup"); renderSetup("exam"); setupScroll.scrollTop = 0; });
  SQ.on("test", () => {
    if (!session || (session.mode === "practice" && session.done)) resumeSession();
    if (session && session.mode === "exam" && checkExamExpiry()) return;
    if (!session) { SQ.go(setup.mode === "exam" ? "exam" : "practice", { replace: true }); return; }
    SQ.setView("test");
    renderTest();
  });
  SQ.on("grid", () => {
    if (checkExamExpiry()) return;
    const e = getExam();
    if (!e) { SQ.go("exam", { replace: true }); return; }
    session = e;
    SQ.setView("grid");
    els.timerPill.hidden = false;
    document.getElementById("hud").hidden = false;
    els.progressLabel.textContent = "Изпит · преглед";
    startTimer();
    renderGrid();
  });
  SQ.on("result", () => { checkExamExpiry(); SQ.setView("result"); renderResult(); });
  SQ.on("review", () => { SQ.setView("review"); renderReview(); });

  // ----- Events -----
  els.modePractice.addEventListener("click", () => SQ.go("practice", { replace: true }));
  els.modeExam.addEventListener("click", () => SQ.go("exam", { replace: true }));
  els.orderNumber.addEventListener("click", () => { setup.order = "number"; renderSetup(setup.mode); });
  els.orderShuffle.addEventListener("click", () => { setup.order = "shuffle"; renderSetup(setup.mode); });
  els.setupStartBtn.addEventListener("click", () => {
    if (setup.mode === "exam") { startExam(); return; }
    const nums = selectedNums();
    startPractice(setup.order === "shuffle" ? shuffle(nums) : nums, { order: setup.order });
  });
  els.wrongOnlyBtn.addEventListener("click", () => {
    const w = myWrong();
    startPractice(setup.order === "shuffle" ? shuffle(w) : w, { retry: true, kind: "my_wrong", order: setup.order });
  });
  els.resumeBtn.addEventListener("click", () => {
    save(K.current, setup.mode === "exam" ? "exam" : "practice");
    session = setup.mode === "exam" ? getExam() : getPractice();
    SQ.go("test");
  });
  els.discardBtn.addEventListener("click", () => {
    if (!els.discardBtn.dataset.confirm) {
      els.discardBtn.dataset.confirm = "1";
      els.discardBtn.textContent = setup.mode === "exam" ? "Да, откажи изпита" : "Да, откажи";
      return;
    }
    if (setup.mode === "exam") { drop(K.exam); stopTimer(); track("exam_abandon"); }
    else drop(K.practice);
    if (session && session.mode === setup.mode) session = null;
    renderSetup(setup.mode);
  });

  els.nextBtn.addEventListener("click", next);
  els.backBtn.addEventListener("click", prev);
  els.prevBtn.addEventListener("click", prev);
  els.fwdBtn.addEventListener("click", next);
  els.gridBtn.addEventListener("click", () => SQ.go("grid"));
  els.gridCloseBtn.addEventListener("click", () => SQ.go("test", { replace: true }));
  els.gridSubmitBtn.addEventListener("click", () => {
    const missing = session.nums.length - Object.keys(session.answers).length;
    if (!els.gridSubmitBtn.dataset.confirm) {
      els.gridSubmitBtn.dataset.confirm = "1";
      els.gridSubmitBtn.textContent = missing ? "Предай въпреки това (" + missing + " без отговор)" : "Да, предай";
      return;
    }
    finishExam(false);
  });

  els.rRetryBtn.addEventListener("click", () => {
    const res = load(K.last, null);
    if (!res || !res.wrong.length) return;
    startPractice(res.wrong.slice(), { retry: true, kind: res.mode === "exam" ? "exam_wrong" : "session_wrong", label: "Поправка" });
  });
  els.rReviewBtn.addEventListener("click", () => SQ.go("review"));
  els.rAgainBtn.addEventListener("click", () => {
    const res = load(K.last, null);
    SQ.go(res && res.mode === "exam" ? "exam" : "practice");
  });

  // Zoom for the question picture
  els.figure.addEventListener("click", () => {
    if (!els.figureImg.src) return;
    els.zoomImg.src = els.figureImg.src;
    els.zoomImg.alt = els.figureImg.alt;
    els.zoom.hidden = false;
  });
  els.zoom.addEventListener("click", () => { els.zoom.hidden = true; });

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape" && !els.zoom.hidden) { els.zoom.hidden = true; return; }
    if (SQ.currentView() !== "test" || !session) return;
    const k = e.key;
    if (KEY_TO_INDEX[k] !== undefined) {
      e.preventDefault();
      choose(KEY_TO_INDEX[k]);
      return;
    }
    if (k === "Enter" || k === " " || k === "ArrowRight") {
      if (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("answer") && k !== "ArrowRight") return;
      e.preventDefault();
      next();
      return;
    }
    if (k === "ArrowLeft") { e.preventDefault(); prev(); }
  });


  // Reset all progress on this device, but keep the internal-traffic flag.
  let resetDoneTimer = 0;
  function openResetDialog() {
    els.resetDone.hidden = true;
    els.resetDialog.hidden = false;
    focusIfKeyboard(els.resetCancelBtn);
  }
  function closeResetDialog() {
    if (!els.resetDialog || els.resetDialog.hidden) return;
    els.resetDialog.hidden = true;
  }
  function resetProgress() {
    stopTimer();
    session = null;
    try {
      const keep = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k === "sq_internal") keep[k] = localStorage.getItem(k);
      }
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      keys.forEach((k) => {
        if (k && k !== "sq_internal") localStorage.removeItem(k);
      });
      if (keep.sq_internal) localStorage.setItem("sq_internal", keep.sq_internal);
    } catch (e) { /* private mode */ }
    setup.mode = "practice";
    setup.order = "number";
    setup.sel = defaultSel();
    persistSetup();
    expanded.clear();
    closeResetDialog();
    if (typeof SQ.onHome === "function") SQ.onHome();
    SQ.go("practice", { replace: true });
    renderSetup("practice");
    if (els.resetDone) {
      els.resetDone.hidden = false;
      clearTimeout(resetDoneTimer);
      resetDoneTimer = setTimeout(() => { if (els.resetDone) els.resetDone.hidden = true; }, 4000);
    }
  }


  els.practiceNote = $("practice-note");
  els.practiceNoteBtn = $("practice-note-btn");
  if (els.practiceNoteBtn) els.practiceNoteBtn.addEventListener("click", dismissPracticeNote);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && els.practiceNote && !els.practiceNote.hidden) {
      e.preventDefault();
      dismissPracticeNote();
    }
  });

  els.resetBtn = $("reset-btn");
  els.resetDone = $("reset-done");
  els.resetDialog = $("reset-dialog");
  els.resetConfirmBtn = $("reset-confirm-btn");
  els.resetCancelBtn = $("reset-cancel-btn");
  if (els.resetBtn) els.resetBtn.addEventListener("click", openResetDialog);
  if (els.resetConfirmBtn) els.resetConfirmBtn.addEventListener("click", resetProgress);
  if (els.resetCancelBtn) els.resetCancelBtn.addEventListener("click", closeResetDialog);
  if (els.resetDialog) els.resetDialog.addEventListener("click", (e) => { if (e.target === els.resetDialog) closeResetDialog(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && els.resetDialog && !els.resetDialog.hidden) {
      e.preventDefault();
      closeResetDialog();
    }
  });

  // Debug/QA hook (no personal data): lets tests jump to a state.
  window.SQTest = {
    Q, ALL, TOPICS, GROUPS, unlockedSet, isQuestionOpen, openNums, drawExam, examGroups, K,
    show(i) { if (session) { session.idx = i; renderTest(); } }
  };
})();
