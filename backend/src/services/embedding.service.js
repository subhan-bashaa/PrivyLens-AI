import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import axios from 'axios';
import env from '../config/env.js';
import logger from '../utils/logger.js';

export const embeddingService = {
  // 1. Text Chunking via LangChain
  async chunkText(text, metadata = {}) {
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 800,
      chunkOverlap: 150,
      separators: ['\n\n', '\n', '. ', ' '],
    });

    const docs = await splitter.createDocuments([text], [metadata]);
    return docs.map((doc, idx) => ({
      pageContent: doc.pageContent.trim(),
      metadata: {
        ...doc.metadata,
        chunkIndex: idx,
      },
    }));
  },

  // 2. Generate Vector Embeddings (Gemini gemini-embedding-001, fixed 768 dimensions)
  async getEmbedding(text) {
    if (!env.geminiApiKey) {
      throw new Error('GEMINI_API_KEY is not configured; cannot generate vector embeddings.');
    }

    const model = env.geminiEmbeddingModel || 'gemini-embedding-001';
    const expectedDim = env.embeddingDimensions || 768;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${env.geminiApiKey}`;
    const payload = {
      model: `models/${model}`,
      content: {
        parts: [{ text: String(text || '').substring(0, 4096) }],
      },
      outputDimensionality: expectedDim,
    };

    try {
      const res = await axios.post(endpoint, payload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 15000,
      });

      const values = res.data?.embedding?.values;
      if (!Array.isArray(values) || values.length !== expectedDim) {
        throw new Error(
          `Embedding dimension mismatch from ${model}: expected ${expectedDim}, got ${Array.isArray(values) ? values.length : 'none'}.`
        );
      }
      return values;
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message;
      logger.error(`Gemini embedding generation failed (${model}): ${msg}`);
      throw new Error(`Gemini embedding generation failed (${model}): ${msg}`);
    }
  },

  // Batch Embedding Generation via batchEmbedContents (consistent 768-dim vectors)
  async getBatchEmbeddings(texts) {
    if (!Array.isArray(texts) || texts.length === 0) return [];
    if (!env.geminiApiKey) {
      throw new Error('GEMINI_API_KEY is not configured; cannot generate batch vector embeddings.');
    }

    const model = env.geminiEmbeddingModel || 'gemini-embedding-001';
    const expectedDim = env.embeddingDimensions || 768;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents?key=${env.geminiApiKey}`;
    const BATCH_SIZE = 50;
    const allEmbeddings = [];

    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const slice = texts.slice(i, i + BATCH_SIZE);
      const payload = {
        requests: slice.map((text) => ({
          model: `models/${model}`,
          content: {
            parts: [{ text: String(text || '').substring(0, 4096) }],
          },
          outputDimensionality: expectedDim,
        })),
      };

      try {
        const res = await axios.post(endpoint, payload, {
          headers: { 'Content-Type': 'application/json' },
          timeout: 25000,
        });

        const batch = res.data?.embeddings || [];
        if (batch.length !== slice.length) {
          throw new Error(`Batch embedding count mismatch: expected ${slice.length}, got ${batch.length}.`);
        }
        for (const item of batch) {
          if (!Array.isArray(item?.values) || item.values.length !== expectedDim) {
            throw new Error(
              `Batch embedding dimension mismatch: expected ${expectedDim}, got ${Array.isArray(item?.values) ? item.values.length : 'none'}.`
            );
          }
          allEmbeddings.push(item.values);
        }
      } catch (err) {
        const msg = err.response?.data?.error?.message || err.message;
        logger.error(`Gemini batch embedding failed (${model}): ${msg}`);
        throw new Error(`Gemini batch embedding failed (${model}): ${msg}`);
      }
    }

    return allEmbeddings;
  },

  // High-performance deterministic fallback vector (768 dimensions)
  getLocalFallbackEmbedding(text) {
    const dimensions = 768;
    const vector = new Array(dimensions).fill(0);
    const clean = text.toLowerCase();

    for (let i = 0; i < clean.length; i++) {
      const charCode = clean.charCodeAt(i);
      const targetIdx = (charCode * 31 + i * 17) % dimensions;
      vector[targetIdx] += 1 / (1 + (i % 10));
    }

    // Normalize vector to unit length
    const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0)) || 1;
    return vector.map((v) => Math.round((v / magnitude) * 100000) / 100000);
  },
};

export default embeddingService;
