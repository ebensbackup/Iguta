import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Audio TTS requires v1beta on @google/genai >= 3.0.0 (and works cleanly on 2.x).
const audioAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ttsCache = new Map<string, { data: string; mimeType: string }>();
const MAX_TTS_CACHE = 160;

function setCache(key: string, value: { data: string; mimeType: string }) {
  if (ttsCache.size >= MAX_TTS_CACHE) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, value);
}

const app = express();
app.use(express.json({ limit: '64kb' }));

app.post('/api/tts', async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    const rawWord = typeof body.word === 'string' ? body.word.trim() : rawText;
    const slow = Boolean(body.slow);

    if (!rawText || rawText.length > 140) {
      res.status(400).json({ error: 'Invalid pronunciation text.' });
      return;
    }

    const cacheKey = `${rawText.toLowerCase()}::${slow ? 'slow' : 'normal'}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json({
        audioBase64: cached.data,
        mimeType: cached.mimeType,
        cached: true,
        word: rawWord,
      });
      return;
    }

    if (!audioAi) {
      res.status(503).json({
        error: 'Cloud voice synthesis is unavailable; use device voice fallback.',
        fallback: true,
      });
      return;
    }

    const styleNote = slow
      ? 'Slow, super clear Nigerian Plateau language teacher enunciating every syllable carefully for a beginner student.'
      : 'Warm, crisp Nigerian Plateau language teacher pronouncing one vocabulary word naturally and clearly.';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: rawText,
          annotations: [
            {
              type: 'speech_metadata',
              style: styleNote,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-NG',
            voice: 'Kore',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({
        error: 'No audio returned by voice service.',
        fallback: true,
      });
      return;
    }

    const mimeType = audio.mime_type || 'audio/wav';
    setCache(cacheKey, { data: audio.data, mimeType });

    res.json({
      audioBase64: audio.data,
      mimeType,
      cached: false,
      word: rawWord,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TTS request failed.';
    console.error('TTS error:', message);
    res.status(502).json({
      error: message,
      fallback: true,
    });
  }
});

app.get('/.well-known/assetlinks.json', (_req, res) => {
  const configured = process.env.ANDROID_ASSETLINKS_JSON;
  if (configured) {
    try {
      res.type('application/json').send(JSON.parse(configured));
      return;
    } catch {
      // Fall through to empty array if invalid JSON
    }
  }
  res.type('application/json').send([]);
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ttsConfigured: Boolean(audioAi) });
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json');
            } else if (filePath.endsWith('/sw.js') || filePath.endsWith('\\sw.js')) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        }),
      );
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Not found' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Iguta Path server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
