// Semantic embeddings for historical correlation.
//
// This uses @huggingface/transformers (the successor to transformers.js /
// @xenova/transformers) to run a REAL Sentence-BERT model
// (Xenova/all-MiniLM-L6-v2, an ONNX port of the well-known sentence-transformers
// all-MiniLM-L6-v2) entirely in JavaScript via ONNX Runtime — no Python
// process required. The model (~90MB) is downloaded once on first use and
// cached on disk.
//
// Similarity search itself uses Postgres + pgvector (via a SQL function,
// see the migration) instead of a separate FAISS index — the same role
// FAISS plays, but native to the database we already use, which is a
// common, legitimate architectural substitution at this scale.
//
// If the model can't be loaded (no internet access to the Hugging Face CDN,
// a restricted/offline deployment, etc.) we fall back to a deterministic
// hashed bag-of-words vector of the same dimensionality, so correlation
// keeps working — just with lower semantic quality than real Sentence-BERT.

const EMBEDDING_DIM = 384;
const MODEL_ID = "Xenova/all-MiniLM-L6-v2";

type FeatureExtractionPipeline = (
  text: string,
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{ data: Float32Array | number[] }>;

let pipelinePromise: Promise<FeatureExtractionPipeline | null> | null = null;
let warnedFallback = false;

async function getPipeline(): Promise<FeatureExtractionPipeline | null> {
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      try {
        const { pipeline } = await import("@huggingface/transformers");
        const extractor = await pipeline("feature-extraction", MODEL_ID);
        return extractor as unknown as FeatureExtractionPipeline;
      } catch (err) {
        if (!warnedFallback) {
          console.warn(
            "[intelligence] Could not load the Sentence-BERT model (no internet access to Hugging Face, or first-run download blocked). " +
              "Falling back to a lower-quality hashed-vector embedding for correlation. Error:",
            err instanceof Error ? err.message : err,
          );
          warnedFallback = true;
        }
        return null;
      }
    })();
  }
  return pipelinePromise;
}

/** Deterministic fallback: a hashed bag-of-words vector, L2-normalized. */
function hashEmbedFallback(text: string): number[] {
  const vec = new Array(EMBEDDING_DIM).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  for (const token of tokens) {
    let hash = 0;
    for (let i = 0; i < token.length; i++) {
      hash = (hash * 31 + token.charCodeAt(i)) >>> 0;
    }
    vec[hash % EMBEDDING_DIM] += 1;
  }

  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

/** Generates a semantic embedding for the given text (real Sentence-BERT if available, hashed fallback otherwise). */
export async function embedText(text: string): Promise<number[]> {
  const trimmed = text.slice(0, 2000); // keep inference fast; the model truncates internally too
  const extractor = await getPipeline();
  if (!extractor) return hashEmbedFallback(trimmed);

  try {
    const output = await extractor(trimmed, { pooling: "mean", normalize: true });
    return Array.from(output.data as ArrayLike<number>);
  } catch (err) {
    console.warn("[intelligence] Embedding inference failed, using hashed fallback for this incident:", err);
    return hashEmbedFallback(trimmed);
  }
}

export { EMBEDDING_DIM };
