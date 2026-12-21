(() => {
  "use strict";

  const STORAGE_KEY = "xingshi-planner-release-1";
  const countNode = document.querySelector("#stickyCount");
  const tasksNode = document.querySelector("#stickyTasks");
  const noteNode = document.querySelector("#note");
  const resizeHandle = document.querySelector("#stickyResize");
  const closeButton = document.querySelector("#stickyClose");
  const hasBridge = Boolean(window.webkit?.messageHandlers?.sticky);
  let currentState = null;
  let windowGesture = null;

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function todayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function readLocalState() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  }

  function normalizeState(value) {
    if (!value) return { tasks: [] };
    if (typeof value === "string") {
      try {
        return normalizeState(JSON.parse(value));
      } catch {
        return { tasks: [] };
      }
    }
    return {
      tasks: Array.isArray(value.tasks) ? value.tasks : [],
    };
  }

  function getTodayOpenTasks() {
    const today = todayKey();
    return (currentState?.tasks || [])
      .filter((task) => task && task.date === today && !task.done)
      .sort((a, b) => {
        const priorityA = a.priority === "high" ? 0 : 1;
        const priorityB = b.priority === "high" ? 0 : 1;
        if (priorityA !== priorityB) return priorityA - priorityB;
        if (a.time && b.time && a.time !== b.time) return a.time.localeCompare(b.time);
        if (a.time && !b.time) return -1;
        if (!a.time && b.time) return 1;
        return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      });
  }

  function clockIcon() {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"></circle><path d="M12 7.5V12l3.1 1.9"></path></svg>`;
  }

  function flagIcon() {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4.2M6 5c4-2.8 7.5 2.5 12 0v8.4c-4.5 2.5-8-2.8-12 0"></path></svg>`;
  }

  function checkIcon() {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"></path></svg>`;
  }

  function render() {
    const tasks = getTodayOpenTasks();
    countNode.textContent = `${tasks.length} 项`;

    if (tasks.length === 0) {
      tasksNode.innerHTML = `
        <div class="sticky-empty">
          <div class="sticky-empty__star">✦</div>
          <strong>今天的清单是空的</strong>
          <span>完成任务后会消失，新任务会出现在这里</span>
        </div>
      `;
    } else {
      tasksNode.innerHTML = tasks
        .map(
          (task) => `
            <article class="sticky-task" data-task-id="${escapeHtml(task.id)}">
              <button class="sticky-check" type="button" data-complete-task="${escapeHtml(task.id)}" aria-label="完成：${escapeHtml(task.title)}">
                ${checkIcon()}
              </button>
              <div class="sticky-task__body">
                <p class="sticky-task__title">${escapeHtml(task.title)}</p>
                ${
                  task.time || task.priority === "high"
                    ? `<div class="sticky-task__meta">
                        ${task.time ? `<span>${clockIcon()}${escapeHtml(task.time)}</span>` : ""}
                        ${task.priority === "high" ? `<span>${flagIcon()}重点</span>` : ""}
                      </div>`
                    : ""
                }
              </div>
            </article>
          `,
        )
        .join("");
    }
  }

  function beginWindowGesture(event, mode) {
    if (!hasBridge || event.button !== 0) return;
    windowGesture = {
      mode,
      pointerId: event.pointerId,
      screenX: event.screenX,
      screenY: event.screenY,
    };
    noteNode.classList.toggle("is-dragging", mode === "move");
    noteNode.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveWindowGesture(event) {
    if (!windowGesture || event.pointerId !== windowGesture.pointerId) return;
    const deltaX = event.screenX - windowGesture.screenX;
    const deltaY = event.screenY - windowGesture.screenY;
    windowGesture.screenX = event.screenX;
    windowGesture.screenY = event.screenY;
    if (Math.abs(deltaX) < 0.01 && Math.abs(deltaY) < 0.01) return;
    window.webkit.messageHandlers.sticky.postMessage({
      action: windowGesture.mode === "move" ? "moveBy" : "resizeBy",
      dx: deltaX,
      dy: deltaY,
    });
  }

  function endWindowGesture(event) {
    if (!windowGesture || event.pointerId !== windowGesture.pointerId) return;
    windowGesture = null;
    noteNode.classList.remove("is-dragging");
    try {
      noteNode.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already be released when the window loses focus.
    }
  }

  function completeTask(taskId, row) {
    if (!taskId || row?.classList.contains("is-leaving")) return;
    row?.classList.add("is-leaving");

    window.setTimeout(() => {
      if (hasBridge) {
        window.webkit.messageHandlers.sticky.postMessage({ action: "completeTask", taskId });
        return;
      }
      const localState = normalizeState(readLocalState());
      const task = localState.tasks.find((item) => item.id === taskId);
      if (task) {
        task.done = true;
        task.completedAt = new Date().toISOString();
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(localState));
      } catch {
        // 浏览器版无法写存储时保留当前显示，不抛出额外错误。
      }
      currentState = localState;
      render();
    }, 190);
  }

  tasksNode.addEventListener("click", (event) => {
    const button = event.target.closest("[data-complete-task]");
    if (!button) return;
    completeTask(button.dataset.completeTask, button.closest(".sticky-task"));
  });

  closeButton.addEventListener("click", () => {
    if (hasBridge) {
      window.webkit.messageHandlers.sticky.postMessage({ action: "closePanel" });
    } else {
      window.location.href = "./index.html#today";
    }
  });

  noteNode.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    beginWindowGesture(event, "move");
  });

  resizeHandle.addEventListener("pointerdown", (event) => {
    beginWindowGesture(event, "resize");
  });

  noteNode.addEventListener("pointermove", moveWindowGesture);
  noteNode.addEventListener("pointerup", endWindowGesture);
  noteNode.addEventListener("pointercancel", endWindowGesture);

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    currentState = normalizeState(event.newValue);
    render();
  });

  window.xingshiStickyUpdate = (value) => {
    currentState = normalizeState(value);
    render();
  };

  if (!hasBridge && "serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
    navigator.serviceWorker
      .register("./sw.js", { scope: "./", updateViaCache: "none" })
      .catch((error) => console.warn("离线缓存注册失败。", error));
  }

  if (!hasBridge) {
    try {
      if (localStorage.getItem("xingshi-sticky-display-mode") === "desktop-only") {
        window.location.replace("./index.html#today");
        return;
      }
    } catch {
      // 无法读取设置时保持当前便签页面可用。
    }
  }

  currentState = normalizeState(readLocalState());
  render();
})();
