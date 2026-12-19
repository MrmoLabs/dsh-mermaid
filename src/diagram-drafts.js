import { FENCE_SELECTOR } from './fence-registration.js';

const CONVERSATION_SESSION = 'data-conversation-session';
const SESSION_SELECTOR = '[' + CONVERSATION_SESSION + ']';
const MAX_DRAFTS = 40;
const MAX_DRAFT_CHARACTERS = 120_000;

function conversationSession(element) {
  return element.closest(SESSION_SELECTOR)?.getAttribute(CONVERSATION_SESSION);
}

function createDiagramDrafts() {
  const byFence = new Map();

  function key(element, session) {
    if (!session) return;
    const fence = element.closest(FENCE_SELECTOR);
    const flow = fence?.closest('[data-chat-flow-key]');
    const flowKey = flow?.getAttribute('data-chat-flow-key');
    if (!flowKey || conversationSession(flow) !== session) return;
    const index = [...flow.querySelectorAll(FENCE_SELECTOR)].indexOf(fence);
    return JSON.stringify([session, flowKey, index]);
  }

  return {
    key,
    get(key) { return byFence.get(key); },
    set(key, source, draft) {
      if (!key) return;
      const record = byFence.get(key);
      if (record && record.source !== source) return 'olderSource';
      if (draft === source) {
        byFence.delete(key);
        return;
      }
      if (draft.length + source.length > MAX_DRAFT_CHARACTERS) return 'tooLarge';
      if (!record && byFence.size >= MAX_DRAFTS) return 'full';
      byFence.set(key, { source, draft });
    },
    remove(key, source) {
      if (byFence.get(key)?.source === source) byFence.delete(key);
    },
  };
}

export { CONVERSATION_SESSION, conversationSession, createDiagramDrafts };
