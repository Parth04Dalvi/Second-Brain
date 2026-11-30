import { ExtensionMessage, IndexedPage } from "../types";
import { saveIndexedPage, getAllIndexedPages, getPageById } from "../storage/db";
import {
  initVectorEngine,
  upsertVectorDocument,
  semanticSearch,
  clusterTabsByEmbeddings
} from "../storage/vectorEngine";

const OFFSCREEN_PATH = "offscreen.html";
const pendingRequests = new Map<
  string,
  { resolve: (vec: number[]) => void; reject: (err: Error) => void }
>();

// Open Side Panel when user clicks extension toolbar icon
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(console.error);

async function ensureOffscreenDocument(): Promise<void> {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)]
  });

  if (existingContexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [chrome.offscreen.Reason.WORKERS],
    justification: "Run Transformers.js WASM embedding inference locally"
  });
}

async function computeEmbedding(text: string): Promise<number[]> {
  await ensureOffscreenDocument();
  const requestId = crypto.randomUUID();

  return new Promise((resolve, reject) => {
    pendingRequests.set(requestId, { resolve, reject });
    chrome.runtime.sendMessage({
      type: "GENERATE_EMBEDDING",
      requestId,
      text
    } satisfies ExtensionMessage);

    setTimeout(() => {
      if (pendingRequests.has(requestId)) {
        pendingRequests.delete(requestId);
        reject(new Error("Embedding generation timed out"));
      }
    }, 30000);
  });
}

function normalizeUrlId(url: string): string {
  return url.replace(/\/+$/, "").toLowerCase();
}

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  if (message.type === "EMBEDDING_RESULT") {
    const handler = pendingRequests.get(message.requestId);
    if (handler) {
      pendingRequests.delete(message.requestId);
      if (message.error) {
        handler.reject(new Error(message.error));
      } else {
        handler.resolve(message.embedding);
      }
    }
    return false;
  }

  if (message.type === "PAGE_QUALIFIED") {
    (async () => {
      try {
        const { url, title, domain, excerpt, content, dwellSeconds } = message.payload;
        const id = normalizeUrlId(url);
        const textToEmbed = `${title}\n${excerpt}\n${content.slice(0, 1500)}`;
        const embedding = await computeEmbedding(textToEmbed);

        const pageRecord: IndexedPage = {
          id,
          url,
          title,
          domain,
          excerpt,
          content,
          embedding,
          dwellSeconds,
          indexedAt: Date.now()
        };

        await saveIndexedPage(pageRecord);
        await upsertVectorDocument(pageRecord);
      } catch (err) {
        console.error("[SecondBrain] Failed to index page:", err);
      }
    })();
    return false;
  }

  if (message.type === "SEARCH_MEMORY") {
    (async () => {
      try {
        const start = performance.now();
        const queryEmbedding = await computeEmbedding(message.query);
        const results = await semanticSearch(
          message.query,
          queryEmbedding,
          message.limit ?? 12
        );
        const latencyMs = Number((performance.now() - start).toFixed(2));
        sendResponse({ results, latencyMs });
      } catch (err) {
        sendResponse({
          results: [],
          latencyMs: 0,
          error: err instanceof Error ? err.message : "Search failed"
        });
      }
    })();
    return true; // Keep message channel open for async response
  }

  if (message.type === "CLUSTER_OPEN_TABS") {
    (async () => {
      try {
        const tabs = await chrome.tabs.query({ currentWindow: true });
        const embeddableTabs: Array<{
          tabId: number;
          title: string;
          url: string;
          embedding: number[];
        }> = [];

        for (const tab of tabs) {
          if (!tab.id || !tab.url || !tab.url.startsWith("http")) continue;
          const id = normalizeUrlId(tab.url.split("#")[0]);
          const existing = await getPageById(id);

          const embedding = existing
            ? existing.embedding
            : await computeEmbedding(`${tab.title || ""} ${tab.url}`);

          embeddableTabs.push({
            tabId: tab.id,
            title: tab.title || tab.url,
            url: tab.url,
            embedding
          });
        }

        const clusters = clusterTabsByEmbeddings(embeddableTabs, 0.58);

        for (const cluster of clusters) {
          const tabIds = cluster.tabs.map((t) => t.tabId);
          const groupId = await chrome.tabs.group({ tabIds });
          await chrome.tabGroups.update(groupId, {
            title: cluster.label,
            color: cluster.color,
            collapsed: false
          });
        }

        sendResponse({ clusters });
      } catch (err) {
        sendResponse({
          clusters: [],
          error: err instanceof Error ? err.message : "Tab clustering failed"
        });
      }
    })();
    return true;
  }

  if (message.type === "GET_STATS") {
    (async () => {
      await initVectorEngine();
      const pages = await getAllIndexedPages();
      sendResponse({
        totalIndexed: pages.length,
        recentPages: pages.slice(-8).reverse()
      });
    })();
    return true;
  }

  return false;
});
