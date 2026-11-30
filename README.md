# Second-Brain
Local-first Chrome extension for semantic browsing memory &amp; tab clustering. Uses Transformers.js (WASM), Orama vector search, and IndexedDB to index articles you read (>20s dwell time), retrieve concepts in &lt;15ms, and auto-group open tabs into workspaces 100% offline with zero cloud telemetry.

# Second Brain — Local Semantic Tab Memory & Knowledge Graph

![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6)
![Transformers.js](https://img.shields.io/badge/AI-Transformers.js%20WASM-FFD21E)
![Vector Search](https://img.shields.io/badge/Vector%20DB-Orama%20%2B%20IndexedDB-10B981)
![Privacy](https://img.shields.io/badge/Privacy-100%25%20Local--First-brightgreen)

A local-first Chrome Manifest V3 extension that turns your browsing history into a searchable semantic knowledge base. It automatically extracts clean text from articles, documentation, and technical threads you actively read, generates dense vector embeddings locally in WebAssembly via **Transformers.js**, indexes them in **IndexedDB + Orama**, and clusters open tabs into native Chrome Tab Groups.

---

## Architecture Overview

```text
+-----------------------------------------------------------------------------+
|                        Active Browser Tab (Content Script)                  |
|  - Tracks active dwell time (>20s) + scroll depth (>15%)                    |
|  - Extracts clean article text via @mozilla/readability                     |
+--------------------------------------+--------------------------------------+
                                       | (chrome.runtime.sendMessage)
                                       v
+-----------------------------------------------------------------------------+
|                    Manifest V3 Background Service Worker                    |
|  - Receives extracted text & metadata                                       |
|  - Routes embedding jobs to Chrome Offscreen Document                       |
|  - Executes Cosine Similarity Clustering via chrome.tabGroups               |
+--------------------------------------+--------------------------------------+
                                       | (WASM Inference)
                                       v
+-----------------------------------------------------------------------------+
|                    Offscreen Document (Transformers.js)                     |
|  - Runs quantized `Xenova/all-MiniLM-L6-v2` (384-dim dense vectors)         |
|  - Bypasses Service Worker DOM/Worker restrictions cleanly                  |
+--------------------------------------+--------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|                 IndexedDB + Orama In-Memory Vector Index                    |
|  - Persists documents, URLs, timestamps, and Float32Array embeddings        |
|  - Sub-15ms hybrid lexical + vector cosine similarity retrieval             |
+--------------------------------------+--------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|                         Chrome Side Panel (React UI)                        |
|  - Live Semantic Search & Contextual Recall                                 |
|  - Auto-Clustered Tab Workspaces & One-Click Tab Grouping                   |
+-----------------------------------------------------------------------------+
```

---

## Key Features

* **Dwell-Time & Scroll Filtered Indexing:** Eliminates bounce noise by only indexing pages where you spend >20 seconds actively reading and scrolling (or >45 seconds on static documentation).
* **100% Local-First WASM Inference:** Runs an 8-bit quantized `Xenova/all-MiniLM-L6-v2` transformer model inside a Chrome Offscreen Document—zero external API keys, zero cloud latency, and complete browsing privacy.
* **Sub-15ms Hybrid Semantic Recall:** Combines BM25 lexical matching with 384-dimensional cosine similarity search via Orama and IndexedDB so you can search by concept (e.g., *"Redis Lua rate limiting"*) rather than exact page titles.
* **Auto-Clustered Tab Workspaces:** Computes pairwise cosine similarity across all open tabs in your active window and organizes related tabs into color-coded, named Chrome Tab Groups with one click.

---

## Project Structure

```text
semantic-tab-memory/
├── public/
│   ├── manifest.json                 # Chrome Manifest V3 permissions & CSP
│   └── offscreen.html                # Host document for Transformers.js WASM worker
├── src/
│   ├── types/
│   │   └── index.ts                  # Shared message & document TypeScript interfaces
│   ├── storage/
│   │   ├── db.ts                     # IndexedDB persistence layer (idb)
│   │   └── vectorEngine.ts           # Orama hybrid vector search & tab clustering
│   ├── content/
│   │   └── tracker.ts                # Dwell-time monitor + Readability DOM parser
│   ├── offscreen/
│   │   └── embedder.ts               # Transformers.js local embedding pipeline
│   ├── background/
│   │   └── serviceWorker.ts          # Event router, offscreen lifecycle & tabGroups API
│   └── sidepanel/
│       ├── index.html                # Chrome Side Panel entry HTML
│       ├── main.tsx                  # React root mount
│       ├── App.tsx                   # Semantic search, recall & cluster UI
│       └── styles.css                # Dark-mode styling
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

---

## Installation & Local Setup

### 1. Prerequisites
* **Node.js:** `v18+`
* **npm:** `v9+`
* **Google Chrome** or any Chromium-based browser supporting Manifest V3 & the Side Panel API (`Chrome 116+`)

### 2. Install Dependencies & Build
```bash
git clone [https://github.com/Parth04Dalvi/semantic-tab-memory.git](https://github.com/Parth04Dalvi/semantic-tab-memory.git)
cd semantic-tab-memory

# Install packages
npm install

# Compile TypeScript and bundle extension into dist/
npm run build
```

For active development with automatic rebuilds on file save:
```bash
npm run dev
```

### 3. Load Unpacked Extension in Chrome
1. Open Chrome and navigate to `chrome://extensions/`.
2. Toggle **Developer mode** ON in the top-right corner.
3. Click **Load unpacked** and select the `dist/` folder inside this project directory.
4. Click the **Extensions** puzzle icon in Chrome's toolbar, pin **Second Brain**, and click it to open the Side Panel.

---

## Usage Guide

1. **Build Your Memory Automatically:** Browse technical documentation, blog posts, or GitHub issues normally. Once you read and scroll a page for at least 20 seconds, it is automatically cleaned, embedded, and saved locally.
2. **Search by Concept:** Open the Side Panel and type a natural-language concept into the search bar to retrieve relevant pages ranked by semantic similarity.
3. **Clean Up Tab Clutter:** Click **Auto-Group Open Tabs** in the Side Panel to cluster open tabs by topic similarity into native Chrome Tab Groups.

---

## License

This project is licensed under the MIT License.
