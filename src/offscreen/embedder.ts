import { pipeline, env } from "@huggingface/transformers";
import { ExtensionMessage } from "../types";

// Configure Transformers.js for local Chrome Extension WASM execution
env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = "Xenova/all-MiniLM-L6-v2";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let extractorPromise: Promise<any> | null = null;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", MODEL_ID, {
      dtype: "q8" // 8-bit quantized WASM model (~23MB) for fast local inference
    });
  }
  return extractorPromise;
}

chrome.runtime.onMessage.addListener((message: ExtensionMessage) => {
  if (message.type !== "GENERATE_EMBEDDING") return;

  (async () => {
    try {
      const extractor = await getExtractor();
      const output = await extractor(message.text, {
        pooling: "mean",
        normalize: true
      });
      const embedding = Array.from(output.data as Float32Array);

      chrome.runtime.sendMessage({
        type: "EMBEDDING_RESULT",
        requestId: message.requestId,
        embedding
      } satisfies ExtensionMessage);
    } catch (err) {
      chrome.runtime.sendMessage({
        type: "EMBEDDING_RESULT",
        requestId: message.requestId,
        embedding: [],
        error: err instanceof Error ? err.message : "Embedding inference failed"
      } satisfies ExtensionMessage);
    }
  })();
});
