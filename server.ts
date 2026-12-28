import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'peekamind' });
  });

  // Optional Deep-Reasoning Puzzle Coach powered by Gemini 4 Carbon (ThinkingLevel.HIGH)
  // Core gameplay remains 100% offline-capable without calling this endpoint.
  app.post('/api/coach', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error: 'Deep Coach is offline because no server API key is configured. Use the free built-in 4-tier hints anytime!',
        });
        return;
      }

      const { mode, title, prompt, explanation, locale } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Missing puzzle prompt.' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const langNote = locale === 'id-ID' ? 'Respond warmly in clear Indonesian.' : 'Respond warmly in clear English (US).';

      const interaction = await ai.interactions.create({
        model: 'gemini-4-carbon',
        store: false,
        system_instruction:
          'You are Piko, a friendly, encouraging puzzle coach in Peekamind: 3D Brain Puzzle. Explain the underlying reasoning step by step in 3 to 4 short sentences without condescension, never mention IQ scores, and help the player build intuition. ' +
          langNote,
        input: `Puzzle mode: ${String(mode ?? 'puzzle')}\nTitle: ${String(title ?? '')}\nQuestion: ${prompt}\nCore rule/solution summary: ${String(explanation ?? '')}\n\nGive a super clear, encouraging mini lesson explaining how to spot this pattern next time.`,
        generation_config: {
          thinking_level: 'high',
        },
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({ error: 'Coach returned an empty response.' });
        return;
      }
      res.json({ coachText: text });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to reach Deep Coach right now.';
      res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Peekamind server ready on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
