/* Настройки на тренировката и изпита. Тук се сменя кои теми са отворени. */
window.SQ_CONFIG = {
  /* Отворени теми. "all" = всички. Иначе списък с ключове на теми (или на цяла група), напр.:
       ["ustroystvo", "dvigateli"]   или   ["mppsm-iala", "korabovodene"]
     Теми: ustroystvo – Устройство, теория и морско дело · dvigateli – Двигатели · zakoni – Закони и наредби ·
           mppsm – МППСМ (COLREGs) и IALA · meteo – Метеорология и райони на плаване ·
           navigacia – Навигация и карта · flagove – Флагове
     Групи: mppsm-iala · korabovodene · morsko-delo · tehnichesko · zakonodatelstvo */
  UNLOCKED_TOPICS: "all",

  /* Петте официални групи на изпита (ИАМА) и квотата на всяка. topics = кои наши теми влизат в групата.
     В тренировката филтърът е група → тема → подтема; отключва се по теми.
     Поправките по номер на въпрос (само за изпита) са в groups-map.js и са с предимство.
     Корабоводене включва метеорологията (национален стандарт, ред. 24.08.2026) и флаговете (одобрено 03.12.2026). */
  GROUPS: [
    { id: "mppsm-iala",      name: "МППСМ и IALA",           quota: 15, topics: ["mppsm"] },
    { id: "korabovodene",    name: "Корабоводене",           quota: 20, topics: ["navigacia", "meteo", "flagove"] },
    { id: "morsko-delo",     name: "Морско дело",            quota: 15, topics: ["ustroystvo"] },
    { id: "tehnichesko",     name: "Техническо обслужване",  quota: 5,  topics: ["dvigateli"] },
    { id: "zakonodatelstvo", name: "Морско законодателство", quota: 5,  topics: ["zakoni"] }
  ],

  /* Изпит на време — като истинския: 60 въпроса, до 60 минути, издържа при най-много 9 грешки (поне 51 верни).
     Ако група има по-малко отворени въпроси от квотата си, разликата се допълва от другите отворени групи. */
  EXAM: { questions: 60, minutes: 60, maxWrong: 9 },

  /* Обяснения след отговор — за платената версия. Текстовете ще са в window.BANK_EXPLANATIONS = { номер: "текст" }. */
  SHOW_EXPLANATIONS: false,

  /* Картинките към въпросите (изрязани от оригиналния bank.pdf, папка images/q/). */
  SHOW_QUESTION_IMAGES: true
};
