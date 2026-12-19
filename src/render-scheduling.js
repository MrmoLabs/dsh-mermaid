const LEGACY_SUPERSEDE_GRACE_MS = 1_250;

function createRenderScheduler({ render, canRender, isVisible, onViewportWait }) {
  const queue = [];
  const abortTimers = new WeakMap();
  let draining = false;

  function waitForViewport(entry) {
    entry.waitingForViewport = true;
    onViewportWait(entry);
  }

  function supersede(entry) {
    const controller = entry.renderController;
    if (!controller) return;
    if (entry.draftDirty || entry.nativeSource !== undefined && !entry.streaming) {
      controller.abort();
      return;
    }
    if (entry.streaming || abortTimers.has(entry)) return;

    // Legacy hosts expose DOM changes without indicating whether a message is
    // being appended to or replaced. Let the current draw finish if possible.
    const timer = setTimeout(() => {
      abortTimers.delete(entry);
      if (entry.renderController === controller && entry.renderQueued) controller.abort();
    }, LEGACY_SUPERSEDE_GRACE_MS);
    abortTimers.set(entry, timer);
  }

  async function drain() {
    if (draining) return;
    draining = true;
    try {
      while (queue.length) {
        const entry = queue.shift();
        entry.renderQueued = false;
        if (!entry.wrapper.isConnected || !entry.code.isConnected) continue;
        if (!canRender(entry) && entry.wrapper.dataset.view !== 'code') {
          waitForViewport(entry);
          continue;
        }
        await render(entry);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      draining = false;
      if (queue.length) void drain();
    }
  }

  function enqueue(entry) {
    if (entry.renderQueued) return;
    if (!canRender(entry)) return waitForViewport(entry);
    supersede(entry);
    entry.waitingForViewport = false;
    entry.renderQueued = true;
    if (isVisible(entry)) queue.unshift(entry);
    else queue.push(entry);
    void drain();
  }

  return {
    enqueue,
    debounce(entry, delay) {
      entry.renderTimer = setTimeout(() => {
        entry.renderTimer = null;
        enqueue(entry);
      }, delay);
    },
    cancel(entry) {
      clearTimeout(entry.renderTimer);
      clearTimeout(entry.sourceWaitTimer);
      entry.renderTimer = null;
      entry.sourceWaitTimer = null;
      entry.waitingForViewport = false;
      if (entry.renderQueued) {
        const index = queue.indexOf(entry);
        if (index !== -1) queue.splice(index, 1);
        entry.renderQueued = false;
      }
    },
    finish(entry) {
      clearTimeout(abortTimers.get(entry));
      abortTimers.delete(entry);
      entry.renderController = null;
    },
  };
}

export { createRenderScheduler };
