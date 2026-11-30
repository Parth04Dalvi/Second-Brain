import React, { useEffect, useState } from "react";
import { Search, Layers, Clock, ExternalLink, Sparkles, Database } from "lucide-react";
import { IndexedPage, SearchResult, TabCluster } from "../types";

export default function App() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [recentPages, setRecentPages] = useState<IndexedPage[]>([]);
  const [totalIndexed, setTotalIndexed] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isClustering, setIsClustering] = useState(false);
  const [clusters, setClusters] = useState<TabCluster[]>([]);

  const loadStats = () => {
    chrome.runtime.sendMessage({ type: "GET_STATS" }, (response) => {
      if (response) {
        setTotalIndexed(response.totalIndexed || 0);
        setRecentPages(response.recentPages || []);
      }
    });
  };

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLatencyMs(null);
      return;
    }

    const timer = setTimeout(() => {
      setIsSearching(true);
      chrome.runtime.sendMessage(
        { type: "SEARCH_MEMORY", query: trimmed, limit: 12 },
        (response) => {
          setIsSearching(false);
          if (response) {
            setResults(response.results || []);
            setLatencyMs(response.latencyMs ?? null);
          }
        }
      );
    }, 220);

    return () => clearTimeout(timer);
  }, [query]);

  const handleClusterTabs = () => {
    setIsClustering(true);
    chrome.runtime.sendMessage({ type: "CLUSTER_OPEN_TABS" }, (response) => {
      setIsClustering(false);
      if (response?.clusters) {
        setClusters(response.clusters);
      }
    });
  };

  const openUrl = (url: string) => {
    chrome.tabs.create({ url });
  };

  return (
    <div className="app-shell">
      <header className="header">
        <div className="brand">
          <Sparkles size={18} className="accent-icon" />
          <h1>Second Brain</h1>
        </div>
        <span className="badge">
          <Database size={12} /> {totalIndexed} pages
        </span>
      </header>

      <div className="search-box">
        <Search size={16} className="search-icon" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search concepts (e.g. 'Redis Lua rate limiting')..."
          autoFocus
        />
      </div>

      <div className="actions-bar">
        <button
          className="cluster-btn"
          onClick={handleClusterTabs}
          disabled={isClustering}
        >
          <Layers size={15} />
          {isClustering ? "Clustering Open Tabs..." : "Auto-Group Open Tabs"}
        </button>
      </div>

      {clusters.length > 0 && (
        <div className="clusters-banner">
          <strong>Created {clusters.length} Tab Workspaces:</strong>
          <div className="cluster-tags">
            {clusters.map((c) => (
              <span key={c.clusterId} className="cluster-pill">
                {c.label} ({c.tabs.length})
              </span>
            ))}
          </div>
        </div>
      )}

      <main className="results-list">
        {isSearching && <div className="status-text">Running local vector search...</div>}

        {!isSearching && query.trim() !== "" && (
          <>
            <div className="meta-row">
              <span>{results.length} semantic matches</span>
              {latencyMs !== null && <span>{latencyMs} ms</span>}
            </div>

            {results.map(({ page, score }) => (
              <article
                key={page.id}
                className="memory-card"
                onClick={() => openUrl(page.url)}
              >
                <div className="card-header">
                  <span className="domain">{page.domain}</span>
                  <span className="score">{Math.round(score * 100)}% match</span>
                </div>
                <h3 className="card-title">
                  {page.title} <ExternalLink size={12} />
                </h3>
                <p className="card-excerpt">{page.excerpt}</p>
              </article>
            ))}
          </>
        )}

        {!query.trim() && (
          <>
            <div className="meta-row">
              <span>
                <Clock size={12} /> Recently Indexed Memories (>20s dwell)
              </span>
            </div>

            {recentPages.length === 0 ? (
              <div className="empty-state">
                Read and scroll any article or docs page for 20+ seconds to automatically index it into your local vector memory.
              </div>
            ) : (
              recentPages.map((page) => (
                <article
                  key={page.id}
                  className="memory-card"
                  onClick={() => openUrl(page.url)}
                >
                  <div className="card-header">
                    <span className="domain">{page.domain}</span>
                    <span className="dwell">{page.dwellSeconds}s read</span>
                  </div>
                  <h3 className="card-title">
                    {page.title} <ExternalLink size={12} />
                  </h3>
                  <p className="card-excerpt">{page.excerpt}</p>
                </article>
              ))
            )}
          </>
        )}
      </main>
    </div>
  );
}
