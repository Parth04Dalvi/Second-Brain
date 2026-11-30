import { Readability } from "@mozilla/readability";

const DWELL_THRESHOLD_SECONDS = 20;
const MIN_SCROLL_PERCENT = 0.15;
const MAX_CONTENT_CHARS = 4000;

let activeSeconds = 0;
let maxScrollRatio = 0;
let hasIndexedCurrentPage = false;

function updateScrollDepth(): void {
  const docHeight = Math.max(
    document.documentElement.scrollHeight - window.innerHeight,
    1
  );
  const currentRatio = Math.min(window.scrollY / docHeight, 1);
  if (currentRatio > maxScrollRatio) {
    maxScrollRatio = currentRatio;
  }
}

function extractReadableArticle(): {
  title: string;
  excerpt: string;
  content: string;
} | null {
  try {
    const clonedDoc = document.cloneNode(true) as Document;
    const reader = new Readability(clonedDoc);
    const article = reader.parse();

    if (!article || !article.textContent) return null;

    const cleanText = article.textContent.replace(/\s+/g, " ").trim();
    if (cleanText.length < 250) return null; // Skip thin navigation/login pages

    return {
      title: article.title || document.title || window.location.hostname,
      excerpt: (article.excerpt || cleanText.slice(0, 220)).trim(),
      content: cleanText.slice(0, MAX_CONTENT_CHARS)
    };
  } catch {
    return null;
  }
}

function checkQualificationAndIndex(): void {
  if (hasIndexedCurrentPage) return;
  if (document.visibilityState !== "visible") return;

  activeSeconds += 1;
  updateScrollDepth();

  const qualifiedByDwellAndScroll =
    activeSeconds >= DWELL_THRESHOLD_SECONDS && maxScrollRatio >= MIN_SCROLL_PERCENT;
  const qualifiedByLongRead = activeSeconds >= 45; // Docs read without scrolling

  if (qualifiedByDwellAndScroll || qualifiedByLongRead) {
    const parsed = extractReadableArticle();
    if (!parsed) {
      hasIndexedCurrentPage = true;
      return;
    }

    hasIndexedCurrentPage = true;
    chrome.runtime.sendMessage({
      type: "PAGE_QUALIFIED",
      payload: {
        url: window.location.href.split("#")[0],
        title: parsed.title,
        domain: window.location.hostname.replace(/^www\./, ""),
        excerpt: parsed.excerpt,
        content: parsed.content,
        dwellSeconds: activeSeconds
      }
    });
  }
}

window.addEventListener("scroll", updateScrollDepth, { passive: true });
setInterval(checkQualificationAndIndex, 1000);
