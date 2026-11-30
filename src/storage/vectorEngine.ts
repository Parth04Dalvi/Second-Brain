import { create, insert, search, remove, Orama } from "@orama/orama";
import { IndexedPage, SearchResult, TabCluster } from "../types";
import { getAllIndexedPages } from "./db";

const EMBEDDING_DIM = 384;

const schema = {
  id: "string",
  url: "string",
  title: "string",
  domain: "string",
  excerpt: "string",
  content: "string",
  embedding: `vector[${EMBEDDING_DIM}]`,
  indexedAt: "number"
} as const;

type VectorDB = Orama<typeof schema>;

let oramaInstance: VectorDB | null = null;
const pageCache = new Map<string, IndexedPage>();

export async function initVectorEngine(): Promise<VectorDB> {
  if (oramaInstance) return oramaInstance;

  oramaInstance = await create({ schema });
  const storedPages = await getAllIndexedPages();

  for (const page of storedPages) {
    pageCache.set(page.id, page);
    await insert(oramaInstance, {
      id: page.id,
      url: page.url,
      title: page.title,
      domain: page.domain,
      excerpt: page.excerpt,
      content: page.content,
      embedding: page.embedding,
      indexedAt: page.indexedAt
    });
  }

  return oramaInstance;
}

export async function upsertVectorDocument(page: IndexedPage): Promise<void> {
  const db = await initVectorEngine();
  if (pageCache.has(page.id)) {
    try {
      await remove(db, page.id);
    } catch {
      // Ignore if missing in memory index
    }
  }
  pageCache.set(page.id, page);
  await insert(db, {
    id: page.id,
    url: page.url,
    title: page.title,
    domain: page.domain,
    excerpt: page.excerpt,
    content: page.content,
    embedding: page.embedding,
    indexedAt: page.indexedAt
  });
}

export async function semanticSearch(
  queryText: string,
  queryEmbedding: number[],
  limit = 10
): Promise<SearchResult[]> {
  const db = await initVectorEngine();

  const results = await search(db, {
    mode: "hybrid",
    term: queryText,
    vector: {
      value: queryEmbedding,
      property: "embedding"
    },
    similarity: 0.55,
    limit
  });

  const output: SearchResult[] = [];
  for (const hit of results.hits) {
    const cached = pageCache.get(hit.id);
    if (cached) {
      output.push({
        page: cached,
        score: Number(hit.score.toFixed(4))
      });
    }
  }
  return output;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

const GROUP_COLORS: chrome.tabGroups.ColorEnum[] = [
  "blue",
  "purple",
  "cyan",
  "green",
  "yellow",
  "pink",
  "orange"
];

/**
 * Agglomerative cosine-similarity clustering for open browser tabs
 */
export function clusterTabsByEmbeddings(
  items: Array<{
    tabId: number;
    title: string;
    url: string;
    embedding: number[];
  }>,
  threshold = 0.62
): TabCluster[] {
  const visited = new Set<number>();
  const clusters: TabCluster[] = [];

  for (let i = 0; i < items.length; i++) {
    if (visited.has(i)) continue;
    visited.add(i);

    const members = [items[i]];
    for (let j = i + 1; j < items.length; j++) {
      if (visited.has(j)) continue;
      const sim = cosineSimilarity(items[i].embedding, items[j].embedding);
      if (sim >= threshold) {
        visited.add(j);
        members.push(items[j]);
      }
    }

    if (members.length >= 2) {
      const label = extractClusterLabel(members.map((m) => m.title));
      clusters.push({
        clusterId: clusters.length + 1,
        label,
        color: GROUP_COLORS[clusters.length % GROUP_COLORS.length],
        tabs: members.map(({ tabId, title, url }) => ({ tabId, title, url }))
      });
    }
  }

  return clusters;
}

function extractClusterLabel(titles: string[]): string {
  const stopWords = new Set([
    "the", "and", "for", "with", "how", "what", "why", "from", "into",
    "using", "guide", "tutorial", "docs", "documentation", "github", "stackoverflow"
  ]);
  const freq = new Map<string, number>();

  for (const title of titles) {
    const words = title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stopWords.has(w));

    for (const word of words) {
      freq.set(word, (freq.get(word) || 0) + 1);
    }
  }

  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([word]) => word.charAt(0).toUpperCase() + word.slice(1));

  return topKeywords.length > 0 ? topKeywords.join(" & ") : "Research Cluster";
}
