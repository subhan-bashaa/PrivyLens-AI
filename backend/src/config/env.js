import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

function resolveJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  if (isProduction) {
    if (!secret || secret.length < 32 || /default|dev_only|replace_in_production/i.test(secret)) {
      throw new Error('FATAL: JWT_SECRET must be set to a strong random value (>= 32 chars) in production.');
    }
    return secret;
  }
  return secret || crypto.randomBytes(32).toString('hex');
}

function parseCsvList(value) {
  return (value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export const env = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv,
  databaseUrl:
    process.env.DATABASE_URL ||
    (isProduction ? '' : 'postgresql://postgres:postgres@localhost:5432/privylens'),
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'qwen/qwen3.8-27b',
  groqMaxTokens: parseInt(process.env.GROQ_MAX_TOKENS, 10) || 850,
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  embeddingDimensions: parseInt(process.env.EMBEDDING_DIMENSIONS, 10) || 768,
  chromaUrl: process.env.CHROMA_URL || (isProduction ? '' : 'http://localhost:8000'),
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT, 10) || 465,
    user: (process.env.SMTP_USER || '').trim(),
    password: (process.env.SMTP_PASSWORD || '').trim(),
    from: process.env.EMAIL_FROM || '"PrivyLens AI Intelligence" <alerts@privylens.ai>',
  },
  clientUrl: process.env.CLIENT_URL || (isProduction ? '' : 'http://localhost:5173'),
  corsOrigins: parseCsvList(process.env.CORS_ORIGINS),
  allowedExtensionIds: parseCsvList(process.env.ALLOWED_EXTENSION_IDS),
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
};

export default env;
