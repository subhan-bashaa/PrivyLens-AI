import { ChromaClient } from 'chromadb';
import env from './env.js';
import logger from '../utils/logger.js';

let chromaClient = null;

if (env.chromaUrl) {
  try {
    chromaClient = new ChromaClient({
      path: env.chromaUrl,
    });
    logger.info(`ChromaDB client configured at ${env.chromaUrl}`);
  } catch (error) {
    logger.error(`ChromaDB client initialization failed: ${error.message}`);
  }
} else {
  logger.error('CHROMA_URL is not configured; persistent vector storage is disabled.');
}

export async function testChromaConnection() {
  try {
    if (!chromaClient) return false;
    const version = await chromaClient.version();
    logger.info(`ChromaDB connected successfully. Version: ${version}`);
    return true;
  } catch (error) {
    logger.error(`ChromaDB unreachable at ${env.chromaUrl} (${error.message}).`);
    return false;
  }
}

export async function ensureChromaReady() {
  if (!chromaClient || !env.chromaUrl) {
    throw new Error(
      'Persistent vector storage (ChromaDB) is not configured. Set CHROMA_URL and run a persistent ChromaDB server (e.g., chroma run --path ./chroma_data --port 8000).'
    );
  }
  try {
    await chromaClient.version();
    return chromaClient;
  } catch (error) {
    throw new Error(
      `Persistent vector storage (ChromaDB) at ${env.chromaUrl} is unavailable: ${error.message}. Start ChromaDB with persistent storage (e.g., chroma run --path ./chroma_data --port 8000).`
    );
  }
}

export default chromaClient;
