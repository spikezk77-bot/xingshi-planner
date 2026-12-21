(() => {
  "use strict";

  const STORAGE_KEY = "xingshi-planner-release-1";
  const DEMO_MODE = new URLSearchParams(window.location.search).has("demo");
  const STORE_KEY = DEMO_MODE ? `${STORAGE_KEY}-demo-v2` : STORAGE_KEY;
  const STICKY_MODE_KEY = "xingshi-sticky-display-mode";
  const HAS_DESKTOP_BRIDGE = Boolean(window.webkit?.messageHandlers?.xingshi);
  const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const WEEKDAYS_SHORT = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const MONTH_WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
  const STATUS_LABELS = {
    planned: "还在计划",
    active: "正在推进",
    done: "已经实现",
  };
  const STATUS_NEXT = {
    planned: "active",
    active: "done",
    done: "planned",
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const dom = {
    views: $$("[data-view-panel]"),
    viewLinks: $$("[data-view-link]"),
    navItems: $$(".nav-item"),
    bottomItems: $$(".bottom-nav__item[data-view-link]"),
    todayTitle: $("#todayTitle"),
    todayEyebrow: $("#todayEyebrow"),
    todayLead: $("#todayLead"),
    todayTaskList: $("#todayTaskList"),
    taskFilters: $("#taskFilters"),
    quickAddForm: $("#quickAddForm"),
    quickTaskInput: $("#quickTaskInput"),
    dailyNoteInput: $("#dailyNoteInput"),
    dailyNoteStatus: $("#dailyNoteStatus"),
    todayProgressRing: $("#todayProgressRing"),
    todayProgressValue: $("#todayProgressValue"),
    todayDoneCount: $("#todayDoneCount"),
    todayOpenCount: $("#todayOpenCount"),
    todayPriorityChip: $("#todayPriorityChip"),
    nextFocus: $("#nextFocus"),
    todayMonthGoals: $("#todayMonthGoals"),
    inAppSticky: $("#inAppSticky"),
    inAppStickyCount: $("#inAppStickyCount"),
    inAppStickyTasks: $("#inAppStickyTasks"),
    monthTitle: $("#monthTitle"),
    monthEyebrow: $("#monthEyebrow"),
    monthIntentionInput: $("#monthIntentionInput"),
    monthIntentionMeta: $("#monthIntentionMeta"),
    monthCalendar: $("#monthCalendar"),
    monthDayDetail: $("#monthDayDetail"),
    dayDialog: $("#dayDialog"),
    monthGoalList: $("#monthGoalList"),
    monthGoalCount: $("#monthGoalCount"),
    yearsTitle: $("#yearsTitle"),
    yearsEyebrow: $("#yearsEyebrow"),
    visionInput: $("#visionInput"),
    yearRoadmap: $("#yearRoadmap"),
    taskDialog: $("#taskDialog"),
    taskForm: $("#taskForm"),
    taskDialogTitle: $("#taskDialogTitle"),
    deleteTaskButton: $("#deleteTaskButton"),
    monthGoalDialog: $("#monthGoalDialog"),
    monthGoalForm: $("#monthGoalForm"),
    monthGoalDialogTitle: $("#monthGoalDialogTitle"),
    deleteMonthGoalButton: $("#deleteMonthGoalButton"),
    yearGoalDialog: $("#yearGoalDialog"),
    yearGoalForm: $("#yearGoalForm"),
    yearGoalDialogTitle: $("#yearGoalDialogTitle"),
    deleteYearGoalButton: $("#deleteYearGoalButton"),
    prefsDialog: $("#prefsDialog"),
    profileNameInput: $("#profileNameInput"),
    dataSummary: $("#dataSummary"),
    importInput: $("#importInput"),
    confirmDialog: $("#confirmDialog"),
    confirmTitle: $("#confirmTitle"),
    confirmMessage: $("#confirmMessage"),
    confirmOk: $("#confirmOk"),
    toast: $("#toast"),
  };

  let state = loadState();
  let toastTimer = null;
  let noteSaveTimer = null;
  let confirmCallback = null;
  let pendingImport = null;
  let pwaTouchDevice = false;

  function uid(prefix) {
    const random =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return `${prefix}_${random}`;
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function dateToKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseDateKey(key) {
    const [year, month, day] = String(key).split("-").map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  function todayKey() {
    return dateToKey(new Date());
  }

  function monthKeyOf(dateOrKey) {
    return typeof dateOrKey === "string" ? dateOrKey.slice(0, 7) : dateToKey(dateOrKey).slice(0, 7);
  }

  function addDays(key, amount) {
    const date = parseDateKey(key);
    date.setDate(date.getDate() + amount);
    return dateToKey(date);
  }

  function addMonths(monthKey, amount) {
    const [year, month] = monthKey.split("-").map(Number);
    const date = new Date(year, month - 1 + amount, 1, 12);
    return monthKeyOf(date);
  }

  function ensureSelectedDateInMonth(month = state.ui.monthCursor, preferredDate = null) {
    if (preferredDate && isDateKey(preferredDate)) {
      state.ui.selectedDate = preferredDate;
      return;
    }
    if (state.ui.selectedDate.startsWith(month)) return;
    state.ui.selectedDate = month === monthKeyOf(todayKey()) ? todayKey() : `${month}-01`;
  }

  function parseMonthKey(monthKey) {
    const [year, month] = monthKey.split("-").map(Number);
    return { year, month };
  }

  function formatMonth(monthKey) {
    const { year, month } = parseMonthKey(monthKey);
    return `${year}年${month}月`;
  }

  function formatMonthShort(monthKey) {
    const { year, month } = parseMonthKey(monthKey);
    return `${year}年${month}月`;
  }

  function formatDateWithWeekday(key) {
    const date = parseDateKey(key);
    return `${date.getMonth() + 1}月${date.getDate()}日 · ${WEEKDAYS[date.getDay()]}`;
  }

  function formatDateShort(key) {
    const date = parseDateKey(key);
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function isDateKey(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !Number.isNaN(parseDateKey(value).getTime());
  }

  function isMonthKey(value) {
    return /^\d{4}-\d{2}$/.test(String(value));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function icon(name, className = "") {
    return `<svg${className ? ` class="${className}"` : ""} aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function createDefaultState() {
    const today = todayKey();
    const month = monthKeyOf(today);
    return {
      version: 1,
      profile: { name: "" },
      tasks: [],
      monthlyGoals: [],
      yearlyGoals: [],
      dayNotes: {},
      monthFocus: {},
      vision: "",
      ui: {
        view: "today",
        selectedDate: today,
        monthCursor: month,
        taskFilter: "all",
      },
      meta: {
        createdAt: new Date().toISOString(),
      },
    };
  }

  function createDemoState() {
    const base = createDefaultState();
    const today = todayKey();
    const currentMonth = monthKeyOf(today);
    const nextMonth = addMonths(currentMonth, 1);
    const nowYear = Number(today.slice(0, 4));
    const now = Date.now();
    const yg1 = uid("yg");
    const yg2 = uid("yg");
    const yg3 = uid("yg");
    const yg4 = uid("yg");
    const mg1 = uid("mg");
    const mg2 = uid("mg");
    const mg3 = uid("mg");
    const mg4 = uid("mg");
    const mg5 = uid("mg");

    base.profile.name = "小禾";
    base.vision =
      "今年，我想把重要的事做深：完成职业方向的稳步转型，重新建立规律的睡眠与运动，也给家人和阅读留出固定时间。";
    base.yearlyGoals = [
      {
        id: yg1,
        year: nowYear,
        title: "完成职业方向的稳步转型",
        why: "把过去积累的能力整理成可以独立交付的作品与服务，为下一阶段争取更多选择。",
        status: "active",
        createdAt: now + 1,
      },
      {
        id: yg2,
        year: nowYear,
        title: "建立稳定且有弹性的收入结构",
        why: "让主要收入之外出现第二条可靠曲线，同时不透支身体和生活。",
        status: "planned",
        createdAt: now + 2,
      },
      {
        id: yg3,
        year: nowYear,
        title: "形成从容、可持续的生活节奏",
        why: "有固定的运动与学习习惯，有可以自由支配的长假，也有稳定而真诚的关系。",
        status: "planned",
        createdAt: now + 3,
      },
      {
        id: yg4,
        year: nowYear,
        title: "完成 12 本主题阅读并输出笔记",
        why: "围绕职业转型建立一套自己的知识地图，而不是零散收藏。",
        status: "active",
        createdAt: now + 4,
      },
    ];
    base.monthlyGoals = [
      {
        id: mg1,
        month: currentMonth,
        title: "完成年度项目复盘",
        note: "整理成果、问题与下一步建议，形成一份可以分享的复盘文档。",
        yearGoalId: yg1,
        done: false,
        createdAt: now + 11,
      },
      {
        id: mg2,
        month: currentMonth,
        title: "恢复每周三次运动",
        note: "每次至少 30 分钟，重点是把节奏重新建立起来。",
        yearGoalId: yg3,
        done: false,
        createdAt: now + 12,
      },
      {
        id: mg3,
        month: currentMonth,
        title: "读完《深度工作》并整理一页笔记",
        note: "把触动自己的方法转成下个月可以试验的三个动作。",
        yearGoalId: yg4,
        done: false,
        createdAt: now + 13,
      },
      {
        id: mg4,
        month: nextMonth,
        title: "梳理个人服务与报价",
        note: "明确服务对象、交付内容和最小可行产品。",
        yearGoalId: yg1,
        done: false,
        createdAt: now + 14,
      },
      {
        id: mg5,
        month: nextMonth,
        title: "完成第一次公开分享",
        note: "把今月复盘改造成一场 20 分钟的线上分享。",
        yearGoalId: yg1,
        done: false,
        createdAt: now + 15,
      },
    ];
    base.tasks = [
      {
        id: uid("t"),
        title: "列出年度复盘的大纲",
        date: today,
        time: "09:30",
        priority: "high",
        note: "先写三个最重要的结果，再补充过程中的关键判断。",
        goalType: "monthly",
        goalId: mg1,
        done: true,
        createdAt: now + 21,
        completedAt: new Date().toISOString(),
      },
      {
        id: uid("t"),
        title: "整理项目数据与关键截图",
        date: today,
        time: "11:00",
        priority: "normal",
        note: "",
        goalType: "monthly",
        goalId: mg1,
        done: false,
        createdAt: now + 22,
      },
      {
        id: uid("t"),
        title: "午饭后快走 30 分钟",
        date: today,
        time: "13:00",
        priority: "normal",
        note: "不带耳机，顺便晒晒太阳。",
        goalType: "monthly",
        goalId: mg2,
        done: false,
        createdAt: now + 23,
      },
      {
        id: uid("t"),
        title: "读完第三章并写下三个要点",
        date: today,
        time: "20:30",
        priority: "high",
        note: "",
        goalType: "monthly",
        goalId: mg3,
        done: false,
        createdAt: now + 24,
      },
      {
        id: uid("t"),
        title: "给下周留出一小时做月度整理",
        date: addDays(today, 1),
        time: "",
        priority: "normal",
        note: "",
        goalType: "",
        goalId: "",
        done: false,
        createdAt: now + 25,
      },
      {
        id: uid("t"),
        title: "约朋友周六打羽毛球",
        date: addDays(today, 2),
        time: "",
        priority: "normal",
        note: "",
        goalType: "monthly",
        goalId: mg2,
        done: false,
        createdAt: now + 26,
      },
      {
        id: uid("t"),
        title: "写下复盘文档的结论页",
        date: addDays(today, -1),
        time: "16:00",
        priority: "normal",
        note: "",
        goalType: "monthly",
        goalId: mg1,
        done: true,
        createdAt: now + 27,
        completedAt: new Date().toISOString(),
      },
      {
        id: uid("t"),
        title: "了解一个可持续的副业方向",
        date: addDays(today, 4),
        time: "",
        priority: "normal",
        note: "",
        goalType: "yearly",
        goalId: yg2,
        done: false,
        createdAt: now + 28,
      },
    ];
    base.dayNotes[today] = "上午先把复盘框架搭起来。下午整理数据时注意只看关键结论，不要陷入细节。";
    base.monthFocus[currentMonth] = "把年度复盘做扎实，同时重新找回运动的节奏。";
    return base;
  }

  function normalizeState(raw) {
    const base = createDefaultState();
    const input = raw && typeof raw === "object" ? raw : {};
    const ui = input.ui && typeof input.ui === "object" ? input.ui : {};
    const profile = input.profile && typeof input.profile === "object" ? input.profile : {};
    const tasks = Array.isArray(input.tasks) ? input.tasks : [];
    const monthlyGoals = Array.isArray(input.monthlyGoals) ? input.monthlyGoals : [];
    const yearlyGoals = Array.isArray(input.yearlyGoals) ? input.yearlyGoals : [];

    return {
      ...base,
      profile: {
        name: typeof profile.name === "string" ? profile.name.slice(0, 20) : "",
      },
      tasks: tasks
        .filter((task) => task && isDateKey(task.date) && typeof task.title === "string")
        .map((task) => ({
          id: typeof task.id === "string" ? task.id : uid("t"),
          title: String(task.title).slice(0, 80),
          date: task.date,
          time: /^\d{2}:\d{2}$/.test(String(task.time || "")) ? task.time : "",
          priority: task.priority === "high" ? "high" : "normal",
          note: typeof task.note === "string" ? task.note.slice(0, 300) : "",
          goalType: ["monthly", "yearly"].includes(task.goalType) ? task.goalType : "",
          goalId: typeof task.goalId === "string" ? task.goalId : "",
          done: Boolean(task.done),
          createdAt: Number(task.createdAt) || Date.now(),
          completedAt: typeof task.completedAt === "string" ? task.completedAt : null,
        })),
      monthlyGoals: monthlyGoals
        .filter((goal) => goal && isMonthKey(goal.month) && typeof goal.title === "string")
        .map((goal) => ({
          id: typeof goal.id === "string" ? goal.id : uid("mg"),
          month: goal.month,
          title: String(goal.title).slice(0, 60),
          note: typeof goal.note === "string" ? goal.note.slice(0, 260) : "",
          yearGoalId: typeof goal.yearGoalId === "string" ? goal.yearGoalId : "",
          done: Boolean(goal.done),
          createdAt: Number(goal.createdAt) || Date.now(),
        })),
      yearlyGoals: yearlyGoals
        .filter(
          (goal) =>
            goal &&
            Number.isInteger(Number(goal.year)) &&
            Number(goal.year) === Number(todayKey().slice(0, 4)) &&
            typeof goal.title === "string",
        )
        .map((goal) => ({
          id: typeof goal.id === "string" ? goal.id : uid("yg"),
          year: Number(goal.year),
          title: String(goal.title).slice(0, 60),
          why: typeof goal.why === "string" ? goal.why.slice(0, 300) : "",
          status: ["planned", "active", "done"].includes(goal.status) ? goal.status : "planned",
          createdAt: Number(goal.createdAt) || Date.now(),
        })),
      dayNotes:
        input.dayNotes && typeof input.dayNotes === "object"
          ? Object.fromEntries(
              Object.entries(input.dayNotes)
                .filter(([key, value]) => isDateKey(key) && typeof value === "string")
                .map(([key, value]) => [key, value.slice(0, 600)]),
            )
          : {},
      monthFocus:
        input.monthFocus && typeof input.monthFocus === "object"
          ? Object.fromEntries(
              Object.entries(input.monthFocus)
                .filter(([key, value]) => isMonthKey(key) && typeof value === "string")
                .map(([key, value]) => [key, value.slice(0, 70)]),
            )
          : {},
      vision: typeof input.vision === "string" ? input.vision.slice(0, 420) : "",
      ui: {
        view: ["today", "month", "years"].includes(ui.view) ? ui.view : "today",
        selectedDate: isDateKey(ui.selectedDate) ? ui.selectedDate : base.ui.selectedDate,
        monthCursor: isMonthKey(ui.monthCursor) ? ui.monthCursor : base.ui.monthCursor,
        taskFilter: ["all", "open", "done"].includes(ui.taskFilter) ? ui.taskFilter : "all",
      },
      meta: {
        createdAt:
          input.meta && typeof input.meta.createdAt === "string"
            ? input.meta.createdAt
            : base.meta.createdAt,
      },
    };
  }

  function loadState() {
    try {
      const stored = localStorage.getItem(STORE_KEY);
      if (stored) return normalizeState(JSON.parse(stored));
    } catch (error) {
      console.warn("无法读取本地计划数据，将使用新的数据。", error);
    }
    return DEMO_MODE ? createDemoState() : createDefaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error("保存失败", error);
      showToast("保存失败：浏览器存储空间可能已满");
    }
    if (HAS_DESKTOP_BRIDGE) {
      try {
        window.webkit.messageHandlers.xingshi.postMessage({
          action: "stateChanged",
          state,
        });
      } catch {
        // 原生桥接暂时不可用时，本地保存不受影响。
      }
    }
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    dom.toast.textContent = message;
    dom.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      dom.toast.classList.remove("is-visible");
    }, 2400);
  }

  function currentView() {
    return state.ui.view;
  }

  function syncViewUI(view) {
    dom.views.forEach((panel) => {
      const active = panel.dataset.viewPanel === view;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
    dom.navItems.forEach((item) => {
      const active = item.dataset.viewLink === view;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    dom.bottomItems.forEach((item) => {
      const active = item.dataset.viewLink === view;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
  }

  function setView(view, { updateHash = true } = {}) {
    if (!["today", "month", "years"].includes(view)) return;
    state.ui.view = view;
    if (view === "today") state.ui.selectedDate = todayKey();
    if (view === "month") ensureSelectedDateInMonth();
    saveState();
    syncViewUI(view);
    if (updateHash) {
      try {
        history.replaceState(null, "", `#${view}`);
      } catch {
        // file:// 下的某些浏览器可能限制 history，本地视图切换不受影响。
      }
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    if (view === "today") renderToday();
    if (view === "month") renderMonth();
    if (view === "years") renderYears();
  }

  function getTasksForDate(dateKey) {
    return state.tasks
      .filter((task) => task.date === dateKey)
      .sort((a, b) => {
        if (a.done !== b.done) return Number(a.done) - Number(b.done);
        const priorityA = a.priority === "high" ? 0 : 1;
        const priorityB = b.priority === "high" ? 0 : 1;
        if (priorityA !== priorityB) return priorityA - priorityB;
        if (a.time && b.time && a.time !== b.time) return a.time.localeCompare(b.time);
        if (a.time && !b.time) return -1;
        if (!a.time && b.time) return 1;
        return a.createdAt - b.createdAt;
      });
  }

  function getLinkedGoalText(task) {
    if (task.goalType === "monthly") {
      const goal = state.monthlyGoals.find((item) => item.id === task.goalId);
      return goal ? `今月 · ${goal.title}` : "";
    }
    if (task.goalType === "yearly") {
      const goal = state.yearlyGoals.find((item) => item.id === task.goalId);
      return goal ? `${goal.year} · ${goal.title}` : "";
    }
    return "";
  }

  function getMonthlyGoalStats(goal) {
    const linked = state.tasks.filter(
      (task) => task.goalType === "monthly" && task.goalId === goal.id,
    );
    const completed = linked.filter((task) => task.done).length;
    const percent = goal.done
      ? 100
      : linked.length
        ? Math.round((completed / linked.length) * 100)
        : 0;
    return {
      linked,
      total: linked.length,
      completed,
      percent,
      label: goal.done
        ? "已标记完成"
        : linked.length
          ? `${completed}/${linked.length} 项任务完成`
          : "还没有关联每日任务",
    };
  }

  function getYearGoalStats(goal) {
    const linkedMonthlyGoals = state.monthlyGoals.filter(
      (monthGoal) => monthGoal.yearGoalId === goal.id,
    );
    const monthlyIds = new Set(linkedMonthlyGoals.map((item) => item.id));
    const monthlyTasks = state.tasks.filter(
      (task) => task.goalType === "monthly" && monthlyIds.has(task.goalId),
    );
    const directTasks = state.tasks.filter(
      (task) => task.goalType === "yearly" && task.goalId === goal.id,
    );
    const allTasks = [...monthlyTasks, ...directTasks];
    const completed = allTasks.filter((task) => task.done).length;
    const percent =
      goal.status === "done"
        ? 100
        : allTasks.length
          ? Math.round((completed / allTasks.length) * 100)
          : 0;
    return {
      linkedMonthlyGoals,
      monthlyTaskCount: monthlyTasks.length,
      directTaskCount: directTasks.length,
      total: allTasks.length,
      completed,
      percent,
      label: allTasks.length
        ? `${completed}/${allTasks.length} 项行动完成`
        : goal.status === "active"
          ? "等待拆成月度目标或任务"
          : "等待开始",
    };
  }

  function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 5) return "夜深了";
    if (hour < 11) return "早上好";
    if (hour < 13) return "中午好";
    if (hour < 18) return "下午好";
    return "晚上好";
  }

  function renderSidebarDate() {
    const now = new Date();
    $("#sidebarDateDay").textContent = String(now.getDate());
    $("#sidebarDateMonth").textContent = `${now.getMonth() + 1}月`;
    $("#sidebarDateWeekday").textContent = WEEKDAYS[now.getDay()];
  }

  function renderNavCounts() {
    const todayOpen = getTasksForDate(todayKey()).filter((task) => !task.done).length;
    const monthOpen = state.monthlyGoals.filter(
      (goal) => goal.month === state.ui.monthCursor && !goal.done,
    ).length;
    const years = getYearRange();
    const yearOpen = state.yearlyGoals.filter(
      (goal) => years.includes(goal.year) && goal.status !== "done",
    ).length;
    $("#navTodayCount").textContent = String(todayOpen);
    $("#navMonthCount").textContent = String(monthOpen);
    $("#navYearsCount").textContent = String(yearOpen);
  }

  function renderToday() {
    const today = todayKey();
    const selectedDate = today;
    const isToday = true;
    const tasks = getTasksForDate(selectedDate);
    const done = tasks.filter((task) => task.done).length;
    const open = tasks.length - done;
    const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
    const name = state.profile.name.trim();

    dom.todayEyebrow.textContent = `${isToday ? "今天 · " : ""}${formatDateWithWeekday(selectedDate)}`;
    if (isToday) {
      dom.todayTitle.textContent = name ? `${getGreeting()}，${name}。` : "把今天过清楚。";
      dom.todayLead.textContent =
        open > 0
          ? `今天还有 ${open} 件事要做。先完成最重要的那一件。`
          : tasks.length > 0
            ? "今天的清单已经全部完成，剩下的时间留给自己。"
            : "先写下真正重要的事，再开始一天。";
    } else {
      const date = parseDateKey(selectedDate);
      dom.todayTitle.textContent = `${date.getMonth() + 1}月${date.getDate()}日，${WEEKDAYS_SHORT[date.getDay()]}。`;
      dom.todayLead.textContent =
        tasks.length > 0
          ? `这一天共有 ${tasks.length} 项安排，已完成 ${done} 项。`
          : "这一天还没有安排，可以补记任务，也可以写下当天记录。";
    }

    const visibleTasks = tasks.filter((task) => {
      if (state.ui.taskFilter === "open") return !task.done;
      if (state.ui.taskFilter === "done") return task.done;
      return true;
    });

    renderTaskList(visibleTasks, tasks.length);
    renderTodayProgress(tasks, done, open, percent);
    renderTodayMonthGoals(selectedDate);
    renderDailyNote(selectedDate);
    dom.taskFilters.querySelectorAll("[data-task-filter]").forEach((button) => {
      const active = button.dataset.taskFilter === state.ui.taskFilter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
  }

  function renderTaskList(visibleTasks, totalCount) {
    if (visibleTasks.length === 0) {
      let title = "今天还没有任务";
      let description = "从一件能在 30 分钟内开始的小事写起。";
      let action = `<button class="button button--secondary" type="button" data-new-task>${icon("plus")}写第一件事</button>`;
      if (totalCount > 0 && state.ui.taskFilter === "open") {
        title = "待完成清单是空的";
        description = "当前筛选下没有待完成任务。";
        action = `<button class="button button--secondary" type="button" data-task-filter-reset>查看全部任务</button>`;
      } else if (totalCount > 0 && state.ui.taskFilter === "done") {
        title = "还没有完成记录";
        description = "勾选一项任务后，它会出现在这里。";
        action = `<button class="button button--secondary" type="button" data-task-filter-reset>查看全部任务</button>`;
      }
      dom.todayTaskList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__art">${icon("spark")}</div>
          <h3>${title}</h3>
          <p>${description}</p>
          ${action}
        </div>
      `;
      return;
    }

    dom.todayTaskList.innerHTML = visibleTasks.map(renderTaskRow).join("");
  }

  function renderTaskRow(task) {
    const goalText = getLinkedGoalText(task);
    const meta = [];
    if (task.time) {
      meta.push(`<span class="task-meta">${icon("clock")}${escapeHtml(task.time)}</span>`);
    }
    if (task.priority === "high") {
      meta.push(`<span class="task-meta task-meta--priority">${icon("flag")}重点</span>`);
    }
    if (goalText) {
      meta.push(
        `<span class="task-meta task-meta--goal" title="${escapeHtml(goalText)}">${icon("link")}${escapeHtml(goalText)}</span>`,
      );
    }
    if (task.note) {
      meta.push(`<span class="task-meta">${icon("more")}有备注</span>`);
    }
    return `
      <article class="task-row${task.done ? " is-done" : ""}" data-task-id="${escapeHtml(task.id)}">
        <button class="task-check" type="button" data-task-toggle="${escapeHtml(task.id)}" aria-label="${
          task.done ? "标记为未完成" : "标记为已完成"
        }：${escapeHtml(task.title)}" aria-pressed="${task.done}">
          ${icon("check")}
        </button>
        <div class="task-row__body">
          <p class="task-row__title">${escapeHtml(task.title)}</p>
          ${meta.length ? `<div class="task-row__meta">${meta.join("")}</div>` : ""}
        </div>
        <div class="task-row__actions">
          <button class="row-action" type="button" data-task-edit="${escapeHtml(task.id)}" aria-label="编辑任务：${escapeHtml(task.title)}">
            ${icon("more")}
          </button>
          <button class="row-action row-action--delete" type="button" data-task-delete="${escapeHtml(task.id)}" aria-label="删除任务：${escapeHtml(task.title)}">
            ${icon("trash")}
          </button>
        </div>
      </article>
    `;
  }

  function renderTodayProgress(tasks, done, open, percent) {
    dom.todayProgressRing.style.setProperty("--progress", String(percent));
    dom.todayProgressValue.textContent = `${percent}%`;
    dom.todayDoneCount.textContent = String(done);
    dom.todayOpenCount.textContent = String(open);
    const highOpen = tasks.filter((task) => !task.done && task.priority === "high");
    dom.todayPriorityChip.hidden = highOpen.length === 0;
    dom.todayPriorityChip.textContent = `${highOpen.length} 项重点`;

    const next = tasks.find((task) => !task.done);
    if (next) {
      dom.nextFocus.classList.remove("is-empty");
      dom.nextFocus.innerHTML = `
        <small>${next.time ? `下一步 · ${escapeHtml(next.time)}` : "下一步"}</small>
        <strong>${escapeHtml(next.title)}</strong>
      `;
    } else if (tasks.length > 0) {
      dom.nextFocus.classList.add("is-empty");
      dom.nextFocus.innerHTML = `
        <small>今天</small>
        <strong>清单已经全部完成，可以安心收尾。</strong>
      `;
    } else {
      dom.nextFocus.classList.add("is-empty");
      dom.nextFocus.innerHTML = `
        <small>下一步</small>
        <strong>先写下一件今天最值得完成的事。</strong>
      `;
    }
  }

  function renderTodayMonthGoals(selectedDate) {
    const month = monthKeyOf(selectedDate);
    const goals = state.monthlyGoals
      .filter((goal) => goal.month === month)
      .sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt - b.createdAt)
      .slice(0, 3);
    if (goals.length === 0) {
      dom.todayMonthGoals.innerHTML = `
        <div class="rail-empty">
          <strong>${formatMonthShort(month)}还没有月度目标</strong>
          <span>给这个月定下一两件真正想完成的事，日计划会更有方向。</span>
        </div>
      `;
      return;
    }
    dom.todayMonthGoals.innerHTML = goals
      .map((goal) => {
        const stats = getMonthlyGoalStats(goal);
        return `
          <button class="mini-goal" type="button" data-jump-month="${escapeHtml(goal.month)}" aria-label="查看月度目标：${escapeHtml(goal.title)}">
            <span class="mini-goal__head">
              <span class="mini-goal__title">${escapeHtml(goal.title)}</span>
              <span class="mini-goal__percent">${stats.percent}%</span>
            </span>
            <span class="progress-track" aria-hidden="true"><span style="--value:${stats.percent}%"></span></span>
            <span class="mini-goal__meta">${escapeHtml(stats.label)}</span>
          </button>
        `;
      })
      .join("");
  }

  function renderDailyNote(dateKey) {
    if (document.activeElement !== dom.dailyNoteInput) {
      dom.dailyNoteInput.value = state.dayNotes[dateKey] || "";
    }
    dom.dailyNoteStatus.textContent = "自动保存";
    dom.dailyNoteStatus.classList.remove("is-saving");
  }

  function buildMonthGrid(monthKey) {
    const { year, month } = parseMonthKey(monthKey);
    const first = new Date(year, month - 1, 1, 12);
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = new Date(year, month - 1, 1 - mondayOffset, 12);
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return dateToKey(date);
    });
  }

  function renderMonth() {
    const cursor = state.ui.monthCursor;
    if (currentView() === "month") ensureSelectedDateInMonth(cursor);
    const detailDate = state.ui.selectedDate.startsWith(cursor)
      ? state.ui.selectedDate
      : cursor === monthKeyOf(todayKey())
        ? todayKey()
        : `${cursor}-01`;
    const { year, month } = parseMonthKey(cursor);
    dom.monthTitle.textContent = formatMonth(cursor);
    dom.monthEyebrow.textContent = cursor === monthKeyOf(todayKey()) ? "今月计划 · 当前月份" : "月度计划";

    const monthTasks = state.tasks.filter((task) => task.date.startsWith(cursor));
    const monthGoals = state.monthlyGoals
      .filter((goal) => goal.month === cursor)
      .sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt - b.createdAt);
    const monthTaskDone = monthTasks.filter((task) => task.done).length;
    if (document.activeElement !== dom.monthIntentionInput) {
      dom.monthIntentionInput.value = state.monthFocus[cursor] || "";
    }
    dom.monthIntentionMeta.textContent = monthTasks.length
      ? `今月 ${monthTasks.length} 项任务 · ${monthTaskDone} 项完成`
      : "今月还没有任务";
    dom.monthGoalCount.textContent = `${monthGoals.length} 项`;

    renderCalendar(cursor);
    renderMonthDayDetail(detailDate);
    renderMonthGoals(monthGoals);
  }

  function renderCalendar(cursor) {
    const today = todayKey();
    const days = buildMonthGrid(cursor);
    const head = MONTH_WEEKDAYS.map(
      (day) => `<div class="calendar__weekday" role="columnheader">${day}</div>`,
    ).join("");
    const cells = days
      .map((key) => {
        const tasks = getTasksForDate(key);
        const done = tasks.filter((task) => task.done).length;
        const hasOpen = tasks.some((task) => !task.done);
        const hasDone = done > 0;
        const date = parseDateKey(key);
        const classes = [
          "calendar-day",
          key.slice(0, 7) !== cursor ? "is-outside" : "",
          key === today ? "is-today" : "",
          key === state.ui.selectedDate ? "is-selected" : "",
          hasOpen ? "has-open" : "",
          hasDone ? "has-done" : "",
        ]
          .filter(Boolean)
          .join(" ");
        const visibleLimit = tasks.length > 4 ? 3 : 4;
        const visible = tasks.slice(0, visibleLimit);
        const titleText = tasks.map((task) => `${task.done ? "已完成" : "待完成"}：${task.title}`).join("；");
        return `
          <button
            class="${classes}"
            type="button"
            data-calendar-date="${key}"
            aria-label="${date.getMonth() + 1}月${date.getDate()}日，${WEEKDAYS[date.getDay()]}，${
              tasks.length ? `${tasks.length}项任务，${titleText}` : "没有任务"
            }"
          >
            <span class="calendar-day__top">
              <span class="calendar-day__number">${date.getDate()}</span>
              ${tasks.length ? `<span class="calendar-day__count">${tasks.length}</span>` : ""}
            </span>
            ${
              tasks.length
                ? `<span class="calendar-day__tasks">
                    ${visible
                      .map(
                        (task) =>
                          `<span class="calendar-day__task${task.done ? " is-done" : ""}">${
                            task.time ? `<small>${escapeHtml(task.time)}</small>` : ""
                          }<span>${escapeHtml(task.title)}</span></span>`,
                      )
                      .join("")}
                    ${
                      tasks.length > visibleLimit
                        ? `<span class="calendar-day__more">还有 ${tasks.length - visibleLimit} 项</span>`
                        : ""
                    }
                  </span>`
                : ""
            }
          </button>
        `;
      })
      .join("");
    dom.monthCalendar.setAttribute("role", "grid");
    dom.monthCalendar.setAttribute("aria-label", `${formatMonth(cursor)}月历`);
    dom.monthCalendar.innerHTML = head + cells;
  }

  function renderMonthDayDetail(dateKey) {
    const date = parseDateKey(dateKey);
    const tasks = getTasksForDate(dateKey);
    const isToday = dateKey === todayKey();
    const note = state.dayNotes[dateKey] || "";

    dom.monthDayDetail.innerHTML = `
      <div class="month-day-detail__head">
        <div>
          <p class="section-kicker">DAY EDITOR</p>
          <div class="month-day-detail__title">
            <h2 id="dayDialogTitle">${date.getMonth() + 1}月${date.getDate()}日 · ${WEEKDAYS[date.getDay()]}</h2>
            ${isToday ? `<span class="today-badge">今天</span>` : ""}
          </div>
        </div>
        <div class="month-day-detail__actions">
          <button class="button button--secondary button--compact" type="button" data-month-add-task>
            ${icon("plus")}添加任务
          </button>
          <button class="icon-button icon-button--quiet" type="button" data-close-day-dialog aria-label="关闭日期编辑窗口">
            ${icon("close")}
          </button>
        </div>
      </div>
      <div class="month-day-tasks" aria-live="polite">
        ${
          tasks.length
            ? tasks.map(renderTaskRow).join("")
            : `<div class="month-day-empty">${icon("spark")}<span>这一天还没有任务，可以补记或提前安排。</span></div>`
        }
      </div>
      <label class="month-day-note">
        <span>这一天的记录</span>
        <textarea id="monthDayNoteInput" rows="3" maxlength="600" placeholder="记下完成情况、想法，或者留给未来的自己…">${escapeHtml(
          note,
        )}</textarea>
      </label>
    `;
  }

  function renderMonthGoals(goals) {
    if (goals.length === 0) {
      dom.monthGoalList.innerHTML = `
        <div class="panel-empty">
          <div class="panel-empty__icon">${icon("flag")}</div>
          <h3>给这个月一个清楚的方向</h3>
          <p>定下一到三件最想完成的事，再把它们拆成日历里的具体任务。</p>
          <button class="button button--secondary" type="button" data-new-month-goal>${icon("plus")}添加第一个目标</button>
        </div>
      `;
      return;
    }
    dom.monthGoalList.innerHTML = goals
      .map((goal) => {
        const stats = getMonthlyGoalStats(goal);
        const yearGoal = state.yearlyGoals.find((item) => item.id === goal.yearGoalId);
        return `
          <article class="goal-card${goal.done ? " is-done" : ""}" data-month-goal-id="${escapeHtml(goal.id)}">
            <div class="goal-card__head">
              <button class="goal-check" type="button" data-month-goal-toggle="${escapeHtml(goal.id)}" aria-label="${
                goal.done ? "恢复为未完成" : "标记为已完成"
              }：${escapeHtml(goal.title)}" aria-pressed="${goal.done}">
                ${icon("check")}
              </button>
              <div class="goal-card__main">
                <h3 class="goal-card__title">${escapeHtml(goal.title)}</h3>
                ${goal.note ? `<p class="goal-card__note">${escapeHtml(goal.note)}</p>` : ""}
              </div>
              <div class="goal-card__actions">
                <button class="row-action" type="button" data-month-goal-edit="${escapeHtml(goal.id)}" aria-label="编辑目标：${escapeHtml(goal.title)}">${icon("more")}</button>
                <button class="row-action row-action--delete" type="button" data-month-goal-delete="${escapeHtml(goal.id)}" aria-label="删除目标：${escapeHtml(goal.title)}">${icon("trash")}</button>
              </div>
            </div>
            <div class="goal-card__progress">
              <div class="goal-card__progress-row">
                <span>${escapeHtml(stats.label)}</span>
                <strong>${stats.percent}%</strong>
              </div>
              <div class="progress-track" aria-hidden="true"><span style="--value:${stats.percent}%"></span></div>
            </div>
            ${
              yearGoal
                ? `<span class="goal-card__link">${icon("link")}服务于 ${yearGoal.year} · ${escapeHtml(yearGoal.title)}</span>`
                : ""
            }
          </article>
        `;
      })
      .join("");
  }

  function getYearRange() {
    return [Number(todayKey().slice(0, 4))];
  }

  function renderYears() {
    const years = getYearRange();
    const currentYear = years[0];
    dom.yearsTitle.textContent = `${currentYear}年`;
    dom.yearsEyebrow.textContent = "今年计划 · 从今月开始";
    if (document.activeElement !== dom.visionInput) {
      dom.visionInput.value = state.vision || "";
    }
    const goals = state.yearlyGoals
      .filter((goal) => goal.year === currentYear)
      .sort((a, b) => {
        const rank = { active: 0, planned: 1, done: 2 };
        return rank[a.status] - rank[b.status] || a.createdAt - b.createdAt;
      });
    const done = goals.filter((goal) => goal.status === "done").length;
    const monthGroups = [];
    state.monthlyGoals
      .filter((goal) => goal.month.startsWith(String(currentYear)))
      .sort((a, b) => a.month.localeCompare(b.month) || a.createdAt - b.createdAt)
      .forEach((goal) => {
        let group = monthGroups.find((item) => item.month === goal.month);
        if (!group) {
          group = { month: goal.month, goals: [] };
          monthGroups.push(group);
        }
        group.goals.push(goal);
      });

    const yearColumn = `
      <section class="year-column is-current" aria-labelledby="yearTitle${currentYear}">
        <header class="year-column__head">
          <div>
            <h2 class="year-column__year" id="yearTitle${currentYear}">${currentYear}</h2>
            <p class="year-column__sub">今年 · ${
              goals.length ? `${goals.length} 项目标 · 完成 ${done} 项` : "还没有今年目标"
            }</p>
          </div>
          <button class="year-column__add" type="button" data-add-year="${currentYear}" aria-label="给今年添加目标">
            ${icon("plus")}
          </button>
        </header>
        <div class="year-column__goals year-column__goals--wide">
          ${
            goals.length
              ? goals.map(renderYearGoalCard).join("")
              : `<div class="year-empty">
                  ${icon("flag")}
                  <strong>写下今年最想完成的事</strong>
                  <span>不用写满，只写这一年真正重要的一到三件目标。</span>
                </div>`
          }
        </div>
      </section>
    `;

    const monthsPanel = `
      <aside class="year-months-panel" aria-labelledby="yearMonthsTitle">
        <div class="panel-heading">
          <div>
            <p class="section-kicker">MONTHLY RHYTHM</p>
            <h2 id="yearMonthsTitle">今年的行动节奏</h2>
          </div>
          <span class="count-label">${monthGroups.length} 个月</span>
        </div>
        ${
          monthGroups.length
            ? `<div class="year-month-list">
                ${monthGroups
                  .map((group) => {
                    const { month } = parseMonthKey(group.month);
                    const groupDone = group.goals.filter((goal) => goal.done).length;
                    const titles = group.goals.slice(0, 2).map((goal) => goal.title).join(" · ");
                    return `
                      <button class="year-month-row" type="button" data-jump-month="${group.month}" aria-label="查看 ${month} 月的月度目标">
                        <span class="year-month-row__month">${pad(month)}<small>月</small></span>
                        <span class="year-month-row__body">
                          <strong>${escapeHtml(titles)}</strong>
                          <span>${group.goals.length} 项目标 · ${groupDone} 项完成</span>
                        </span>
                        ${icon("arrow-right")}
                      </button>
                    `;
                  })
                  .join("")}
              </div>`
            : `<div class="year-months-empty">
                ${icon("calendar")}
                <strong>把今年目标拆进月份</strong>
                <span>先到今月定下一两个目标，再关联每一天的具体任务。</span>
                <button class="button button--secondary" type="button" data-jump-month="${monthKeyOf(todayKey())}">
                  ${icon("calendar")}去今月添加
                </button>
              </div>`
        }
      </aside>
    `;

    dom.yearRoadmap.classList.add("is-single");
    dom.yearRoadmap.innerHTML = yearColumn + monthsPanel;
  }

  function renderYearGoalCard(goal) {
    const stats = getYearGoalStats(goal);
    const statusLabel = STATUS_LABELS[goal.status];
    return `
      <article class="year-goal${goal.status === "done" ? " is-done" : ""}" data-year-goal-id="${escapeHtml(goal.id)}">
        <div class="year-goal__top">
          <h3 class="year-goal__title">${escapeHtml(goal.title)}</h3>
          <button class="status-pill" type="button" data-year-status-cycle="${escapeHtml(goal.id)}" data-status="${goal.status}" title="点击切换到下一状态" aria-label="状态：${statusLabel}，点击切换">
            ${statusLabel}
          </button>
        </div>
        ${goal.why ? `<p class="year-goal__why">${escapeHtml(goal.why)}</p>` : ""}
        <div class="year-goal__progress">
          <div class="year-goal__progress-row">
            <span>${escapeHtml(stats.label)}</span>
            <strong>${stats.percent}%</strong>
          </div>
          <div class="progress-track" aria-hidden="true"><span style="--value:${stats.percent}%"></span></div>
        </div>
        <div class="year-goal__foot">
          <div class="year-goal__links">
            <span>${stats.linkedMonthlyGoals.length} 个月度目标</span>
            <span>${stats.total} 项行动</span>
          </div>
          <div class="year-goal__actions">
            <button class="row-action" type="button" data-year-goal-edit="${escapeHtml(goal.id)}" aria-label="编辑今年目标：${escapeHtml(goal.title)}">${icon("more")}</button>
            <button class="row-action row-action--delete" type="button" data-year-goal-delete="${escapeHtml(goal.id)}" aria-label="删除今年目标：${escapeHtml(goal.title)}">${icon("trash")}</button>
          </div>
        </div>
      </article>
    `;
  }

  function getTodayOpenTasksForSticky() {
    const today = todayKey();
    return state.tasks
      .filter((task) => task.date === today && !task.done)
      .sort((a, b) => {
        const priorityA = a.priority === "high" ? 0 : 1;
        const priorityB = b.priority === "high" ? 0 : 1;
        if (priorityA !== priorityB) return priorityA - priorityB;
        if (a.time && b.time && a.time !== b.time) return a.time.localeCompare(b.time);
        if (a.time && !b.time) return -1;
        if (!a.time && b.time) return 1;
        return a.createdAt - b.createdAt;
      });
  }

  function renderInAppSticky() {
    if (!dom.inAppSticky) return;
    const tasks = getTodayOpenTasksForSticky();
    dom.inAppStickyCount.textContent = `${tasks.length} 项`;

    if (tasks.length === 0) {
      dom.inAppStickyTasks.innerHTML = `
        <div class="in-app-sticky__empty">
          <div class="in-app-sticky__empty-star" aria-hidden="true">✦</div>
          <strong>今天的任务都完成了</strong>
          <span>新任务会出现在这里，完成后就会消失</span>
        </div>
      `;
      return;
    }

    dom.inAppStickyTasks.innerHTML = tasks
      .map(
        (task) => `
          <article class="app-note-task" data-app-sticky-task="${escapeHtml(task.id)}">
            <button class="app-note-check" type="button" data-app-sticky-complete="${escapeHtml(task.id)}" aria-label="完成：${escapeHtml(task.title)}">
              ${icon("check")}
            </button>
            <div class="app-note-task__body">
              <p class="app-note-task__title">${escapeHtml(task.title)}</p>
              ${
                task.time || task.priority === "high"
                  ? `<div class="app-note-task__meta">
                      ${task.time ? `<span>${icon("clock")}${escapeHtml(task.time)}</span>` : ""}
                      ${task.priority === "high" ? `<span>${icon("flag")}重点</span>` : ""}
                    </div>`
                  : ""
              }
            </div>
          </article>
        `,
      )
      .join("");
  }

  function openInAppSticky({ updateHash = true } = {}) {
    if (!dom.inAppSticky) return;
    renderInAppSticky();
    dom.inAppSticky.hidden = false;
    document.body.classList.add("app-sticky-open");
    if (updateHash) {
      try {
        history.replaceState(null, "", "#sticky");
      } catch {
        // 某些本地预览环境不允许改写地址，便签仍可正常打开。
      }
    }
    window.setTimeout(() => $("[data-close-app-sticky]", dom.inAppSticky)?.focus(), 40);
  }

  function closeInAppSticky({ updateHash = true } = {}) {
    if (!dom.inAppSticky) return;
    dom.inAppSticky.hidden = true;
    document.body.classList.remove("app-sticky-open");
    if (updateHash) {
      try {
        history.replaceState(null, "", `#${currentView()}`);
      } catch {
        // 本地预览环境可忽略地址恢复。
      }
    }
  }

  function getSavedStickyMode() {
    try {
      const value = localStorage.getItem(STICKY_MODE_KEY);
      return ["desktop-only", "everywhere"].includes(value) ? value : null;
    } catch {
      return null;
    }
  }

  function getStickyMode() {
    const saved = getSavedStickyMode();
    if (saved) return saved;
    return pwaTouchDevice && !HAS_DESKTOP_BRIDGE ? "everywhere" : "desktop-only";
  }

  function applyStickyMode(mode, { autoOpen = false } = {}) {
    const normalized = mode === "everywhere" ? "everywhere" : "desktop-only";
    document.body.classList.toggle("sticky-mode-desktop-only", normalized === "desktop-only");
    document.body.classList.toggle("sticky-mode-everywhere", normalized === "everywhere");

    $$('input[name="stickyDisplayMode"]').forEach((input) => {
      input.checked = input.value === normalized;
    });
    const hint = $("#stickyModeHint");
    if (hint) {
      hint.textContent =
        normalized === "desktop-only"
          ? "当前：仅固定在桌面。"
          : "当前：桌面、软件和网页都会显示今日便签。";
    }

    if (normalized === "desktop-only") {
      if (dom.inAppSticky && !dom.inAppSticky.hidden) {
        closeInAppSticky();
      }
      return;
    }

    if (autoOpen) {
      openInAppSticky();
    }
  }

  function setStickyMode(mode) {
    const normalized = mode === "everywhere" ? "everywhere" : "desktop-only";
    try {
      localStorage.setItem(STICKY_MODE_KEY, normalized);
    } catch {
      // 存储不可用时仍在当前会话内生效。
    }
    applyStickyMode(normalized, { autoOpen: normalized === "everywhere" });
    showToast(
      normalized === "desktop-only"
        ? "便签已设为仅在桌面显示"
        : "便签将在桌面、软件和网页中显示",
    );
  }

  function renderAll() {
    renderSidebarDate();
    renderNavCounts();
    renderToday();
    renderMonth();
    renderYears();
    renderInAppSticky();
    syncViewUI(currentView());
  }

  function clearFormErrors(form) {
    $$("[data-error-for]", form).forEach((node) => {
      node.textContent = "";
    });
    $$('[aria-invalid="true"]', form).forEach((node) => node.removeAttribute("aria-invalid"));
  }

  function setFieldError(form, fieldName, message) {
    const field = form.elements[fieldName];
    const error = $(`[data-error-for="${fieldName}"]`, form);
    if (field) field.setAttribute("aria-invalid", "true");
    if (error) error.textContent = message;
    if (field) field.focus();
  }

  function populateGoalLinkOptions(selectedValue = "") {
    const select = dom.taskForm.elements.goalLink;
    const monthlyGoals = [...state.monthlyGoals].sort(
      (a, b) => a.month.localeCompare(b.month) || a.createdAt - b.createdAt,
    );
    const yearlyGoals = state.yearlyGoals
      .filter((goal) => getYearRange().includes(goal.year))
      .sort((a, b) => a.year - b.year || a.createdAt - b.createdAt);
    const monthlyGroup = monthlyGoals
      .map(
        (goal) =>
          `<option value="monthly:${escapeHtml(goal.id)}">月度 · ${formatMonthShort(goal.month)} · ${escapeHtml(
            goal.title,
          )}</option>`,
      )
      .join("");
    const yearlyGroup = yearlyGoals
      .map(
        (goal) =>
          `<option value="yearly:${escapeHtml(goal.id)}">今年 · ${goal.year} · ${escapeHtml(goal.title)}</option>`,
      )
      .join("");
    select.innerHTML = `
      <option value="">不关联目标</option>
      ${monthlyGroup ? `<optgroup label="月度目标">${monthlyGroup}</optgroup>` : ""}
      ${yearlyGroup ? `<optgroup label="今年目标">${yearlyGroup}</optgroup>` : ""}
    `;
    if (selectedValue && $$("option", select).some((option) => option.value === selectedValue)) {
      select.value = selectedValue;
    }
  }

  function openTaskDialog(taskId = null, dateOverride = null) {
    clearFormErrors(dom.taskForm);
    dom.taskForm.reset();
    const task = taskId ? state.tasks.find((item) => item.id === taskId) : null;
    dom.taskDialogTitle.textContent = task ? "编辑任务" : "添加任务";
    dom.deleteTaskButton.hidden = !task;
    dom.taskForm.elements.id.value = task?.id || "";
    dom.taskForm.elements.title.value = task?.title || "";
    dom.taskForm.elements.date.value =
      task?.date || (dateOverride && isDateKey(dateOverride) ? dateOverride : state.ui.selectedDate);
    dom.taskForm.elements.time.value = task?.time || "";
    dom.taskForm.elements.priority.value = task?.priority || "normal";
    dom.taskForm.elements.note.value = task?.note || "";
    const goalValue = task?.goalType && task?.goalId ? `${task.goalType}:${task.goalId}` : "";
    populateGoalLinkOptions(goalValue);
    dom.taskDialog.showModal();
    window.setTimeout(() => dom.taskForm.elements.title.focus(), 40);
  }

  function saveTaskFromForm(event) {
    event.preventDefault();
    clearFormErrors(dom.taskForm);
    const form = dom.taskForm.elements;
    const title = form.title.value.trim();
    const date = form.date.value;
    if (!title) {
      setFieldError(dom.taskForm, "title", "写下这项任务要做什么。");
      return;
    }
    if (!title || !isDateKey(date)) {
      setFieldError(dom.taskForm, "date", "选择一个有效日期。");
      return;
    }
    const linkValue = form.goalLink.value;
    const [goalType, goalId] = linkValue ? linkValue.split(":") : ["", ""];
    const id = form.id.value;
    const existing = id ? state.tasks.find((task) => task.id === id) : null;
    const payload = {
      title,
      date,
      time: form.time.value || "",
      priority: form.priority.value === "high" ? "high" : "normal",
      note: form.note.value.trim(),
      goalType,
      goalId,
    };
    if (existing) {
      Object.assign(existing, payload);
    } else {
      state.tasks.push({
        id: uid("t"),
        ...payload,
        done: false,
        createdAt: Date.now(),
        completedAt: null,
      });
    }
    state.ui.selectedDate = date;
    saveState();
    dom.taskDialog.close();
    renderAll();
    showToast(existing ? "任务已更新" : "任务已加入清单");
  }

  function quickAddTask(title) {
    const clean = title.trim().slice(0, 80);
    if (!clean) {
      dom.quickTaskInput.focus();
      showToast("先写下要做的事");
      return;
    }
    state.tasks.push({
      id: uid("t"),
      title: clean,
      date: state.ui.selectedDate,
      time: "",
      priority: "normal",
      note: "",
      goalType: "",
      goalId: "",
      done: false,
      createdAt: Date.now(),
      completedAt: null,
    });
    saveState();
    renderAll();
    dom.quickTaskInput.value = "";
    dom.quickTaskInput.focus();
  }

  function toggleTask(taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) return;
    task.done = !task.done;
    task.completedAt = task.done ? new Date().toISOString() : null;
    saveState();
    renderAll();
    showToast(task.done ? "完成一件事，进度已同步" : "任务已恢复为待完成");
  }

  function requestDeleteTask(taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) return;
    askConfirm({
      title: "删除这项任务？",
      message: `“${task.title}”将从清单中移除，关联目标的进度也会随之调整。`,
      confirmLabel: "删除任务",
      onConfirm: () => {
        state.tasks = state.tasks.filter((item) => item.id !== taskId);
        if (dom.taskDialog.open) dom.taskDialog.close();
        saveState();
        renderAll();
        showToast("任务已删除");
      },
    });
  }

  function populateYearGoalSelect(select, selectedId = "", includeEmpty = true) {
    const goals = state.yearlyGoals
      .filter((goal) => getYearRange().includes(goal.year))
      .sort((a, b) => a.year - b.year || a.createdAt - b.createdAt);
    select.innerHTML =
      (includeEmpty ? `<option value="">独立月度目标</option>` : "") +
      goals
        .map(
          (goal) =>
            `<option value="${escapeHtml(goal.id)}">${goal.year} · ${escapeHtml(goal.title)}</option>`,
        )
        .join("");
    if (selectedId && goals.some((goal) => goal.id === selectedId)) {
      select.value = selectedId;
    }
  }

  function openMonthGoalDialog(goalId = null) {
    clearFormErrors(dom.monthGoalForm);
    dom.monthGoalForm.reset();
    const goal = goalId ? state.monthlyGoals.find((item) => item.id === goalId) : null;
    dom.monthGoalDialogTitle.textContent = goal ? "编辑月度目标" : "添加月度目标";
    dom.deleteMonthGoalButton.hidden = !goal;
    const form = dom.monthGoalForm.elements;
    form.id.value = goal?.id || "";
    form.month.value = goal?.month || state.ui.monthCursor;
    form.title.value = goal?.title || "";
    form.note.value = goal?.note || "";
    populateYearGoalSelect(form.yearGoalId, goal?.yearGoalId || "");
    dom.monthGoalDialog.showModal();
    window.setTimeout(() => form.title.focus(), 40);
  }

  function saveMonthGoalFromForm(event) {
    event.preventDefault();
    clearFormErrors(dom.monthGoalForm);
    const form = dom.monthGoalForm.elements;
    const title = form.title.value.trim();
    const month = form.month.value;
    if (!title) {
      setFieldError(dom.monthGoalForm, "title", "写下这个月想完成的目标。");
      return;
    }
    if (!isMonthKey(month)) {
      setFieldError(dom.monthGoalForm, "title", "目标月份无效，请返回今月重新添加。");
      return;
    }
    const id = form.id.value;
    const existing = id ? state.monthlyGoals.find((goal) => goal.id === id) : null;
    const payload = {
      month,
      title,
      note: form.note.value.trim(),
      yearGoalId: form.yearGoalId.value || "",
    };
    if (existing) Object.assign(existing, payload);
    else {
      state.monthlyGoals.push({
        id: uid("mg"),
        ...payload,
        done: false,
        createdAt: Date.now(),
      });
    }
    state.ui.monthCursor = month;
    saveState();
    dom.monthGoalDialog.close();
    renderAll();
    showToast(existing ? "月度目标已更新" : "月度目标已添加");
  }

  function toggleMonthGoal(goalId) {
    const goal = state.monthlyGoals.find((item) => item.id === goalId);
    if (!goal) return;
    goal.done = !goal.done;
    saveState();
    renderAll();
    showToast(goal.done ? "月度目标已标记完成" : "月度目标已恢复为进行中");
  }

  function requestDeleteMonthGoal(goalId) {
    const goal = state.monthlyGoals.find((item) => item.id === goalId);
    if (!goal) return;
    const linkedCount = state.tasks.filter(
      (task) => task.goalType === "monthly" && task.goalId === goalId,
    ).length;
    askConfirm({
      title: "删除这个月度目标？",
      message: linkedCount
        ? `目标会被删除，${linkedCount} 项关联任务会保留，但不再计入目标进度。`
        : `“${goal.title}”将从今月目标中移除。`,
      confirmLabel: "删除目标",
      onConfirm: () => {
        state.monthlyGoals = state.monthlyGoals.filter((item) => item.id !== goalId);
        state.tasks.forEach((task) => {
          if (task.goalType === "monthly" && task.goalId === goalId) {
            task.goalType = "";
            task.goalId = "";
          }
        });
        if (dom.monthGoalDialog.open) dom.monthGoalDialog.close();
        saveState();
        renderAll();
        showToast("月度目标已删除，关联任务已保留");
      },
    });
  }

  function openYearGoalDialog(goalId = null, yearOverride = null) {
    clearFormErrors(dom.yearGoalForm);
    dom.yearGoalForm.reset();
    const goal = goalId ? state.yearlyGoals.find((item) => item.id === goalId) : null;
    dom.yearGoalDialogTitle.textContent = goal ? "编辑今年目标" : "添加今年目标";
    dom.deleteYearGoalButton.hidden = !goal;
    const form = dom.yearGoalForm.elements;
    form.year.innerHTML = getYearRange()
      .map((year) => `<option value="${year}">${year}年</option>`)
      .join("");
    form.id.value = goal?.id || "";
    form.title.value = goal?.title || "";
    form.year.value = String(goal?.year || yearOverride || getYearRange()[0]);
    form.why.value = goal?.why || "";
    form.status.value = goal?.status || "planned";
    dom.yearGoalDialog.showModal();
    window.setTimeout(() => form.title.focus(), 40);
  }

  function saveYearGoalFromForm(event) {
    event.preventDefault();
    clearFormErrors(dom.yearGoalForm);
    const form = dom.yearGoalForm.elements;
    const title = form.title.value.trim();
    if (!title) {
      setFieldError(dom.yearGoalForm, "title", "写下今年想实现的目标。");
      return;
    }
    const year = Number(form.year.value);
    if (!getYearRange().includes(year)) {
      setFieldError(dom.yearGoalForm, "year", "请选择今年。");
      return;
    }
    const id = form.id.value;
    const existing = id ? state.yearlyGoals.find((goal) => goal.id === id) : null;
    const payload = {
      year,
      title,
      why: form.why.value.trim(),
      status: ["planned", "active", "done"].includes(form.status.value)
        ? form.status.value
        : "planned",
    };
    if (existing) Object.assign(existing, payload);
    else {
      state.yearlyGoals.push({
        id: uid("yg"),
        ...payload,
        createdAt: Date.now(),
      });
    }
    saveState();
    dom.yearGoalDialog.close();
    renderAll();
    showToast(existing ? "今年目标已更新" : "今年目标已添加");
  }

  function cycleYearGoalStatus(goalId) {
    const goal = state.yearlyGoals.find((item) => item.id === goalId);
    if (!goal) return;
    goal.status = STATUS_NEXT[goal.status];
    saveState();
    renderAll();
    showToast(`状态已切换为“${STATUS_LABELS[goal.status]}”`);
  }

  function requestDeleteYearGoal(goalId) {
    const goal = state.yearlyGoals.find((item) => item.id === goalId);
    if (!goal) return;
    const linkedMonths = state.monthlyGoals.filter((item) => item.yearGoalId === goalId).length;
    const directTasks = state.tasks.filter(
      (task) => task.goalType === "yearly" && task.goalId === goalId,
    ).length;
    const extras = [];
    if (linkedMonths) extras.push(`${linkedMonths} 个月度目标会保留并变为独立目标`);
    if (directTasks) extras.push(`${directTasks} 项每日任务会保留但解除关联`);
    askConfirm({
      title: "删除这个今年目标？",
      message: extras.length
        ? `“${goal.title}”会被删除，${extras.join("；")}。`
        : `“${goal.title}”将从今年计划中移除。`,
      confirmLabel: "删除今年目标",
      onConfirm: () => {
        state.yearlyGoals = state.yearlyGoals.filter((item) => item.id !== goalId);
        state.monthlyGoals.forEach((item) => {
          if (item.yearGoalId === goalId) item.yearGoalId = "";
        });
        state.tasks.forEach((task) => {
          if (task.goalType === "yearly" && task.goalId === goalId) {
            task.goalType = "";
            task.goalId = "";
          }
        });
        if (dom.yearGoalDialog.open) dom.yearGoalDialog.close();
        saveState();
        renderAll();
        showToast("今年目标已删除，月度目标和任务已保留");
      },
    });
  }

  function askConfirm({ title, message, confirmLabel = "确认删除", onConfirm }) {
    dom.confirmTitle.textContent = title;
    dom.confirmMessage.textContent = message;
    dom.confirmOk.textContent = confirmLabel;
    confirmCallback = onConfirm;
    dom.confirmDialog.showModal();
    window.setTimeout(() => $("#confirmCancel").focus(), 30);
  }

  function closeConfirm() {
    confirmCallback = null;
    if (dom.confirmDialog.open) dom.confirmDialog.close();
  }

  function openPrefs() {
    dom.profileNameInput.value = state.profile.name || "";
    updateDataSummary();
    dom.prefsDialog.showModal();
  }

  function updateDataSummary() {
    const taskCount = state.tasks.length;
    const monthCount = state.monthlyGoals.length;
    const yearCount = state.yearlyGoals.length;
    dom.dataSummary.textContent =
      taskCount + monthCount + yearCount > 0
        ? `当前有 ${taskCount} 项任务、${monthCount} 个月度目标、${yearCount} 个今年目标。`
        : "还没有任何记录。";
  }

  function savePreferences() {
    state.profile.name = dom.profileNameInput.value.trim().slice(0, 20);
    saveState();
    dom.prefsDialog.close();
    renderAll();
    showToast("偏好已保存");
  }

  function exportData() {
    const payload = {
      app: "星时",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state,
    };
    const filename = `星时-备份-${todayKey()}.json`;
    const content = JSON.stringify(payload, null, 2);
    if (HAS_DESKTOP_BRIDGE) {
      window.webkit.messageHandlers.xingshi.postMessage({
        action: "export",
        filename,
        content,
      });
      showToast("请选择备份的保存位置");
      return;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("备份文件已导出");
  }

  function prepareImportText(text) {
    try {
      const parsed = JSON.parse(text);
      const candidate = parsed?.data ?? parsed;
      if (
        !candidate ||
        typeof candidate !== "object" ||
        !Array.isArray(candidate.tasks) ||
        !Array.isArray(candidate.monthlyGoals) ||
        !Array.isArray(candidate.yearlyGoals)
      ) {
        throw new Error("invalid");
      }
      pendingImport = normalizeState(candidate);
      askConfirm({
        title: "导入这份备份？",
        message: "当前设备上的任务、目标和记录会被备份文件替换。",
        confirmLabel: "确认导入",
        onConfirm: () => {
          state = pendingImport;
          pendingImport = null;
          saveState();
          if (dom.prefsDialog.open) dom.prefsDialog.close();
          renderAll();
          showToast("备份已导入");
        },
      });
    } catch {
      showToast("无法读取这份文件，请选择星时导出的 JSON 备份");
    }
  }

  async function handleImportFile(event) {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    try {
      prepareImportText(await file.text());
    } catch {
      showToast("无法读取这份文件，请选择星时导出的 JSON 备份");
    }
  }

  function requestReset() {
    askConfirm({
      title: "清空全部数据？",
      message: "所有任务、月度目标、今年目标和每日记录都会从此设备移除，无法恢复。",
      confirmLabel: "清空全部数据",
      onConfirm: () => {
        state = createDefaultState();
        saveState();
        if (dom.prefsDialog.open) dom.prefsDialog.close();
        renderAll();
        showToast("已恢复为空白计划");
      },
    });
  }

  function openContextualAdd() {
    if (currentView() === "today") openTaskDialog();
    else if (currentView() === "month") openMonthGoalDialog();
    else openYearGoalDialog();
  }

  function handleTaskListAction(event) {
    const filterReset = event.target.closest("[data-task-filter-reset]");
    if (filterReset) {
      state.ui.taskFilter = "all";
      saveState();
      renderToday();
      return;
    }
    const toggle = event.target.closest("[data-task-toggle]");
    if (toggle) {
      toggleTask(toggle.dataset.taskToggle);
      return;
    }
    const edit = event.target.closest("[data-task-edit]");
    if (edit) {
      openTaskDialog(edit.dataset.taskEdit);
      return;
    }
    const remove = event.target.closest("[data-task-delete]");
    if (remove) requestDeleteTask(remove.dataset.taskDelete);
  }

  function bindEvents() {
    dom.viewLinks.forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        setView(link.dataset.viewLink);
      });
    });

    $$("[data-open-prefs]").forEach((button) => button.addEventListener("click", openPrefs));
    $$('input[name="stickyDisplayMode"]').forEach((input) =>
      input.addEventListener("change", () => {
        if (input.checked) setStickyMode(input.value);
      }),
    );
    $$("[data-show-sticky]").forEach((button) =>
      button.addEventListener("click", () => {
        if (HAS_DESKTOP_BRIDGE) {
          window.webkit.messageHandlers.xingshi.postMessage({ action: "showSticky" });
        } else {
          showToast("桌面便签可在星时桌面版中使用");
        }
      }),
    );
    $$("[data-open-app-sticky]").forEach((button) =>
      button.addEventListener("click", () => openInAppSticky()),
    );
    dom.inAppSticky.addEventListener("click", (event) => {
      if (event.target.closest("[data-close-app-sticky]")) {
        closeInAppSticky();
        return;
      }
      const button = event.target.closest("[data-app-sticky-complete]");
      if (!button) return;
      const row = button.closest(".app-note-task");
      if (!row || row.classList.contains("is-leaving")) return;
      const taskId = button.dataset.appStickyComplete;
      row.classList.add("is-leaving");
      window.setTimeout(() => toggleTask(taskId), 190);
    });
    dom.inAppSticky.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeInAppSticky();
    });
    $$("[data-new-task]").forEach((button) => button.addEventListener("click", () => openTaskDialog()));
    $$("[data-new-month-goal]").forEach((button) =>
      button.addEventListener("click", () => openMonthGoalDialog()),
    );
    $$("[data-new-year-goal]").forEach((button) =>
      button.addEventListener("click", () => openYearGoalDialog()),
    );
    $$("[data-mobile-add]").forEach((button) => button.addEventListener("click", openContextualAdd));

    $$("[data-close-dialog]").forEach((button) => {
      button.addEventListener("click", () => {
        const dialog = button.closest("dialog");
        if (dialog?.open) dialog.close();
      });
    });

    $$("dialog.modal").forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });

    $$("[data-month-step]").forEach((button) => {
      button.addEventListener("click", () => {
        state.ui.monthCursor = addMonths(state.ui.monthCursor, Number(button.dataset.monthStep));
        ensureSelectedDateInMonth();
        saveState();
        renderAll();
      });
    });
    $("[data-month-now]").addEventListener("click", () => {
      state.ui.monthCursor = monthKeyOf(todayKey());
      ensureSelectedDateInMonth(state.ui.monthCursor, todayKey());
      saveState();
      renderAll();
    });

    dom.taskFilters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-task-filter]");
      if (!button) return;
      state.ui.taskFilter = button.dataset.taskFilter;
      saveState();
      renderToday();
    });

    dom.todayTaskList.addEventListener("click", handleTaskListAction);

    dom.quickAddForm.addEventListener("submit", (event) => {
      event.preventDefault();
      quickAddTask(dom.quickTaskInput.value);
    });

    dom.dailyNoteInput.addEventListener("input", () => {
      const date = todayKey();
      const value = dom.dailyNoteInput.value.slice(0, 600);
      if (value) state.dayNotes[date] = value;
      else delete state.dayNotes[date];
      saveState();
      dom.dailyNoteStatus.textContent = "正在保存…";
      dom.dailyNoteStatus.classList.add("is-saving");
      window.clearTimeout(noteSaveTimer);
      noteSaveTimer = window.setTimeout(() => {
        dom.dailyNoteStatus.textContent = "已保存";
        dom.dailyNoteStatus.classList.remove("is-saving");
      }, 450);
    });

    dom.todayMonthGoals.addEventListener("click", (event) => {
      const goal = event.target.closest("[data-jump-month]");
      if (!goal) return;
      state.ui.monthCursor = goal.dataset.jumpMonth;
      ensureSelectedDateInMonth(
        state.ui.monthCursor,
        state.ui.monthCursor === monthKeyOf(todayKey()) ? todayKey() : null,
      );
      saveState();
      setView("month");
    });

    dom.monthIntentionInput.addEventListener("input", () => {
      const value = dom.monthIntentionInput.value.slice(0, 70);
      if (value) state.monthFocus[state.ui.monthCursor] = value;
      else delete state.monthFocus[state.ui.monthCursor];
      saveState();
    });

    dom.monthCalendar.addEventListener("click", (event) => {
      const day = event.target.closest("[data-calendar-date]");
      if (!day) return;
      state.ui.selectedDate = day.dataset.calendarDate;
      state.ui.monthCursor = monthKeyOf(day.dataset.calendarDate);
      saveState();
      renderAll();
      if (!dom.dayDialog.open) dom.dayDialog.showModal();
    });

    dom.monthDayDetail.addEventListener("click", (event) => {
      const close = event.target.closest("[data-close-day-dialog]");
      if (close) {
        dom.dayDialog.close();
        return;
      }
      const addTask = event.target.closest("[data-month-add-task]");
      if (addTask) {
        openTaskDialog(null, state.ui.selectedDate);
        return;
      }
      handleTaskListAction(event);
    });

    dom.monthDayDetail.addEventListener("input", (event) => {
      if (event.target.id !== "monthDayNoteInput") return;
      const date = state.ui.selectedDate;
      const value = event.target.value.slice(0, 600);
      if (value) state.dayNotes[date] = value;
      else delete state.dayNotes[date];
      saveState();
    });

    dom.monthGoalList.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-month-goal-toggle]");
      if (toggle) {
        toggleMonthGoal(toggle.dataset.monthGoalToggle);
        return;
      }
      const edit = event.target.closest("[data-month-goal-edit]");
      if (edit) {
        openMonthGoalDialog(edit.dataset.monthGoalEdit);
        return;
      }
      const remove = event.target.closest("[data-month-goal-delete]");
      if (remove) requestDeleteMonthGoal(remove.dataset.monthGoalDelete);
    });

    dom.visionInput.addEventListener("input", () => {
      state.vision = dom.visionInput.value.slice(0, 420);
      saveState();
    });

    dom.yearRoadmap.addEventListener("click", (event) => {
      const jump = event.target.closest("[data-jump-month]");
      if (jump) {
        state.ui.monthCursor = jump.dataset.jumpMonth;
        ensureSelectedDateInMonth(
          state.ui.monthCursor,
          state.ui.monthCursor === monthKeyOf(todayKey()) ? todayKey() : null,
        );
        saveState();
        setView("month");
        return;
      }
      const add = event.target.closest("[data-add-year]");
      if (add) {
        openYearGoalDialog(null, Number(add.dataset.addYear));
        return;
      }
      const status = event.target.closest("[data-year-status-cycle]");
      if (status) {
        cycleYearGoalStatus(status.dataset.yearStatusCycle);
        return;
      }
      const edit = event.target.closest("[data-year-goal-edit]");
      if (edit) {
        openYearGoalDialog(edit.dataset.yearGoalEdit);
        return;
      }
      const remove = event.target.closest("[data-year-goal-delete]");
      if (remove) requestDeleteYearGoal(remove.dataset.yearGoalDelete);
    });

    dom.taskForm.addEventListener("submit", saveTaskFromForm);
    dom.monthGoalForm.addEventListener("submit", saveMonthGoalFromForm);
    dom.yearGoalForm.addEventListener("submit", saveYearGoalFromForm);
    dom.deleteTaskButton.addEventListener("click", () => {
      const id = dom.taskForm.elements.id.value;
      if (id) requestDeleteTask(id);
    });
    dom.deleteMonthGoalButton.addEventListener("click", () => {
      const id = dom.monthGoalForm.elements.id.value;
      if (id) requestDeleteMonthGoal(id);
    });
    dom.deleteYearGoalButton.addEventListener("click", () => {
      const id = dom.yearGoalForm.elements.id.value;
      if (id) requestDeleteYearGoal(id);
    });

    dom.confirmOk.addEventListener("click", () => {
      const callback = confirmCallback;
      closeConfirm();
      if (callback) callback();
    });
    $("#confirmCancel").addEventListener("click", closeConfirm);
    dom.confirmDialog.addEventListener("cancel", () => {
      confirmCallback = null;
      pendingImport = null;
    });

    $("#savePrefsButton").addEventListener("click", savePreferences);
    $("#exportButton").addEventListener("click", exportData);
    $("#importButton").addEventListener("click", () => {
      if (HAS_DESKTOP_BRIDGE) {
        window.webkit.messageHandlers.xingshi.postMessage({ action: "import" });
      } else {
        dom.importInput.click();
      }
    });
    dom.importInput.addEventListener("change", handleImportFile);
    $("#resetButton").addEventListener("click", requestReset);

    window.addEventListener("hashchange", () => {
      if (window.location.hash === "#sticky") {
        openInAppSticky({ updateHash: false });
      } else {
        closeInAppSticky({ updateHash: false });
      }
    });
    window.addEventListener("storage", (event) => {
      if (event.key === STICKY_MODE_KEY) {
        applyStickyMode(event.newValue || getStickyMode(), {
          autoOpen: event.newValue === "everywhere",
        });
        return;
      }
      if (event.key !== STORE_KEY || !event.newValue) return;
      try {
        state = normalizeState(JSON.parse(event.newValue));
        renderAll();
      } catch {
        // 忽略其他页面写入的无效内容。
      }
    });
    window.addEventListener("beforeunload", saveState);
  }

  function createSeededRandom(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6d2b79f5;
      let result = Math.imul(value ^ (value >>> 15), 1 | value);
      result ^= result + Math.imul(result ^ (result >>> 7), 61 | result);
      return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
    };
  }

  function initSkyStars() {
    const container = $("#skyStars");
    if (!container) return;

    const compact = window.matchMedia("(max-width: 680px)").matches;
    const count = compact ? 36 : 64;
    const random = createSeededRandom(20261221);
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < count; index += 1) {
      const star = document.createElement("i");
      const isSpark = index % 9 === 3 || index % 13 === 7;
      const isGold = random() < 0.4;
      const size = isSpark ? 5.2 + random() * 4.4 : 1.3 + random() * 2.4;
      const duration = isSpark ? 3.4 + random() * 3.2 : 2.8 + random() * 4.8;
      const delay = -(random() * duration);
      const baseOpacity = isSpark ? 0.4 + random() * 0.22 : 0.28 + random() * 0.28;
      const peakOpacity = isSpark ? 0.82 + random() * 0.18 : 0.72 + random() * 0.26;
      const turn = 8 + random() * 22;

      star.className = [
        "sky-star",
        isGold ? "sky-star--gold" : "",
        isSpark ? "sky-star--spark" : "",
      ]
        .filter(Boolean)
        .join(" ");
      star.style.setProperty("--star-x", `${(2 + random() * 96).toFixed(2)}%`);
      star.style.setProperty("--star-y", `${(1.5 + random() * 97).toFixed(2)}%`);
      star.style.setProperty("--star-size", `${size.toFixed(2)}px`);
      star.style.setProperty("--star-duration", `${duration.toFixed(2)}s`);
      star.style.setProperty("--star-delay", `${delay.toFixed(2)}s`);
      star.style.setProperty("--star-base", baseOpacity.toFixed(2));
      star.style.setProperty("--star-peak", peakOpacity.toFixed(2));
      star.style.setProperty("--star-turn", `${turn.toFixed(1)}deg`);
      fragment.appendChild(star);
    }

    container.replaceChildren(fragment);
  }

  function setupPwaExperience() {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    const isIPad =
      /iPad/i.test(navigator.userAgent) ||
      (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const touchDevice = isIPad || navigator.maxTouchPoints > 1;
    pwaTouchDevice = touchDevice;

    if (HAS_DESKTOP_BRIDGE) {
      document.body.classList.add("desktop-native");
      document.body.classList.remove("sticky-mode-everywhere", "app-sticky-open");
      document.body.classList.add("sticky-mode-desktop-only");
      $$("[data-open-app-sticky]").forEach((node) => node.remove());
      $("[data-sticky-mode-setting]")?.remove();
      dom.inAppSticky?.remove();
      dom.inAppSticky = null;
    } else {
      applyStickyMode(getStickyMode());
    }

    if (!HAS_DESKTOP_BRIDGE && touchDevice) {
      document.body.classList.add("pwa-touch");
    }

    const installGuide = $("#pwaInstallGuide");
    if (installGuide && isIPad && !standalone) {
      installGuide.hidden = false;
    }

    if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
      navigator.serviceWorker
        .register("./sw.js", { updateViaCache: "none" })
        .catch((error) => console.warn("离线缓存注册失败，当前仍可在线使用。", error));
    }
  }

  function init() {
    if (!state.tasks.length && !state.monthlyGoals.length && !state.yearlyGoals.length && !localStorage.getItem(STORE_KEY)) {
      saveState();
    }
    bindEvents();
    initSkyStars();
    setupPwaExperience();
    const hashView = window.location.hash.replace("#", "");
    if (["today", "month", "years"].includes(hashView)) state.ui.view = hashView;
    if (hashView === "sticky") {
      state.ui.view = "today";
      state.ui.selectedDate = todayKey();
    }
    if (state.ui.view === "today") state.ui.selectedDate = todayKey();
    renderAll();
    if (!HAS_DESKTOP_BRIDGE) {
      const savedStickyMode = getSavedStickyMode();
      const stickyMode = getStickyMode();
      if (stickyMode === "desktop-only") {
        closeInAppSticky({ updateHash: hashView === "sticky" });
      } else if (savedStickyMode === "everywhere" || hashView === "sticky") {
        openInAppSticky({ updateHash: false });
      }
    }
  }

  window.xingshiImport = (text) => prepareImportText(String(text ?? ""));
  window.xingshiNotice = (message) => showToast(String(message ?? ""));
  window.xingshiGetState = () => JSON.stringify(state);
  window.xingshiToggleTaskFromSticky = (taskId) => {
    const task = state.tasks.find((item) => item.id === taskId && !item.done);
    if (!task) return;
    task.done = true;
    task.completedAt = new Date().toISOString();
    saveState();
    renderAll();
    showToast(`已完成：${task.title}`);
  };
  window.xingshiStickyUpsertTask = (payload) => {
    const title = String(payload?.title ?? "")
      .trim()
      .slice(0, 80);
    if (!title) return;
    const taskId = String(payload?.taskId ?? "");
    const time = /^\d{2}:\d{2}$/.test(String(payload?.time ?? "")) ? String(payload.time) : "";
    const priority = payload?.priority === "high" ? "high" : "normal";
    const existing = taskId ? state.tasks.find((task) => task.id === taskId) : null;
    if (existing) {
      existing.title = title;
      existing.time = time;
      existing.priority = priority;
      showToast("每日任务已修改");
    } else {
      state.tasks.push({
        id: uid("t"),
        title,
        date: todayKey(),
        time,
        priority,
        note: "",
        goalType: "",
        goalId: "",
        done: false,
        createdAt: Date.now(),
        completedAt: null,
      });
      showToast("已添加今日任务");
    }
    saveState();
    renderAll();
  };
  window.xingshiStickyDeleteTask = (taskId) => {
    const target = state.tasks.find((task) => task.id === taskId);
    if (!target) return;
    state.tasks = state.tasks.filter((task) => task.id !== taskId);
    saveState();
    renderAll();
    showToast(`已删除：${target.title}`);
  };

  init();
})();
