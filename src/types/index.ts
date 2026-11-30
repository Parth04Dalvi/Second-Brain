export interface IndexedPage {
  id: string; // Normalized URL hash/key
  url: string;
  title: string;
  domain: string;
  excerpt: string;
  content: string;
  embedding: number[]; // 384-dim dense vector from all-MiniLM-L6-v2
  dwellSeconds: number;
  indexedAt: number;
}

export interface SearchResult {
  page: IndexedPage;
  score: number;
}

export interface TabCluster {
  clusterId: number;
  label: string;
  color: chrome.tabGroups.ColorEnum;
  tabs: Array<{
    tabId: number;
    title: string;
    url: string;
  }>;
}

export type ExtensionMessage =
  | {
      type: "PAGE_QUALIFIED";
      payload: {
        url: string;
        title: string;
        domain: string;
        excerpt: string;
        content: string;
        dwellSeconds: number;
      };
    }
  | {
      type: "GENERATE_EMBEDDING";
      requestId: string;
      text: string;
    }
  | {
      type: "EMBEDDING_RESULT";
      requestId: string;
      embedding: number[];
      error?: string;
    }
  | {
      type: "SEARCH_MEMORY";
      query: string;
      limit?: number;
    }
  | {
      type: "CLUSTER_OPEN_TABS";
    }
  | {
      type: "GET_STATS";
    };
