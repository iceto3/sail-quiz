/* Hash маршрути и превключване на екраните.
   #/            начало
   #/comics      комикс история (избор)      #/comics/play  кадри и въпроси
   #/practice    настройка: тренировка       #/exam         настройка: изпит
   #/test        въпросите (един и същ екран за тренировка и изпит)
   #/grid        преглед на изпита           #/result       резултат       #/review  грешките */
(function () {
  "use strict";

  const VIEWS = ["home", "start", "comic", "quiz", "end", "setup", "test", "grid", "result", "review"];
  const handlers = {};
  let current = "";

  function $(id) { return document.getElementById(id); }

  const SQ = {
    route: "",
    config: window.SQ_CONFIG || {},

    on(route, fn) { handlers[route] = fn; },

    /* Show exactly one screen. comic/quiz/end/start belong to the comic story (app.js). */
    setView(view) {
      VIEWS.forEach((v) => {
        const el = $(v + "-view");
        if (el) el.hidden = v !== view;
      });
      current = view;
      const body = document.body;
      body.classList.toggle("showing-comic", view === "comic");
      body.classList.toggle("showing-quiz", view === "quiz" || view === "test");
      body.classList.toggle("showing-home", view === "home");
      body.classList.toggle("showing-test", view === "test");
      body.classList.toggle("showing-page", ["start", "end", "setup", "grid", "result", "review"].indexOf(view) !== -1);
      const hud = $("hud");
      hud.hidden = !(view === "comic" || view === "quiz" || view === "test");
      const isTest = view === "test";
      $("score-pill").hidden = !(view === "comic" || view === "quiz");
      if (!isTest) {
        $("tally-pill").hidden = true;
        $("timer-pill").hidden = !(SQ.examTimerVisible && (view === "grid"));
      }
      const comics = ["start", "comic", "quiz", "end"].indexOf(view) !== -1;
      $("menu-btn").hidden = !comics;
      $("home-btn").hidden = view === "home";
      if (view === "home" || !comics) {
        const panel = $("menu-panel");
        if (panel && !panel.hidden) { panel.hidden = true; $("menu-btn").setAttribute("aria-expanded", "false"); }
      }
      window.scrollTo(0, 0);
    },

    currentView() { return current; },

    parse() {
      const h = (location.hash || "").replace(/^#\/?/, "").replace(/\/+$/, "");
      return h;
    },

    go(route, opts) {
      const target = "#/" + route;
      if (opts && opts.replace) {
        if (location.hash === target) { SQ.dispatch(); return; }
        history.replaceState(history.state, "", target);
        SQ.dispatch();
        return;
      }
      if (location.hash === target) { SQ.dispatch(); return; }
      location.hash = target;
    },

    dispatch() {
      const r = SQ.parse();
      SQ.route = r;
      const fn = handlers[r] || handlers[""];
      try { fn(r); } catch (err) { if (window.console) console.error(err); }
    },

    boot() {
      window.addEventListener("hashchange", SQ.dispatch);
      SQ.dispatch();
    }
  };

  SQ.on("", function () {
    SQ.setView("home");
    if (typeof SQ.onHome === "function") SQ.onHome();
  });

  document.addEventListener("DOMContentLoaded", function () {
    const hb = $("home-btn");
    if (hb) hb.addEventListener("click", function () { SQ.go(""); });
  });

  window.SQ = SQ;
})();
