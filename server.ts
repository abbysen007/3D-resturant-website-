import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  /**
   * Server-side Vision QA using Gemini 2.5 Flash
   * Returns strict JSON: { ok, verified, matches, seen }
   * Never fakes a pass when the API key is missing or errors.
   */
  app.post('/api/vision-qa', async (req, res) => {
    const { dishName, category, description, imageDataUrl, is3DRender } = req.body ?? {};
    if (!dishName || !imageDataUrl || typeof imageDataUrl !== 'string') {
      res.status(400).json({
        ok: false,
        verified: false,
        matches: false,
        seen: 'Missing dishName or imageDataUrl',
      });
      return;
    }

    const parsed = parseDataUrl(imageDataUrl);
    if (!parsed) {
      res.status(400).json({
        ok: false,
        verified: false,
        matches: false,
        seen: 'Image must be a base64 data URL (PNG, JPEG, or WebP)',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        verified: false,
        unverified: true,
        matches: false,
        seen: 'Gemini Vision QA unavailable (server GEMINI_API_KEY not configured)',
      });
      return;
    }

    const prompt = is3DRender
      ? `You are a strict food-presentation QA inspector. Inspect this 3D studio render of a café dish.
Expected dish: "${dishName}" (Category: ${category || 'Café Menu'}, Description: ${description || ''}).
Does this 3D model reasonably and recognisably represent "${dishName}" in silhouette, vessel, and colour without bizarre stray shapes (like a butter cube or green peas floating on kulcha)?
Return JSON with:
- matches (boolean): true only if it recognisably depicts the expected dish
- seen (string): concise 1-sentence description of what is visually depicted.`
      : `You are a strict restaurant photography QA inspector. Inspect this dish photograph.
Expected dish: "${dishName}" (Category: ${category || 'Café Menu'}, Description: ${description || ''}).
Does this image authentically show "${dishName}" on its own with appetizing plating, and ZERO wrong dishes, ZERO meat/fish/egg/people/hands, and ZERO watermarks or garbled text?
Return JSON with:
- matches (boolean): true only if the image clearly and accurately matches "${dishName}"
- seen (string): concise 1-sentence description of what is actually shown.`;

    const qaModels = ['gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-2.5-flash'];
    let lastQaError = 'Vision QA request failed';

    for (const modelName of qaModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: parsed.mimeType,
                  data: parsed.data,
                },
              },
              { text: prompt },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matches: { type: Type.BOOLEAN },
                seen: { type: Type.STRING },
              },
              required: ['matches', 'seen'],
            },
          },
        });

        const rawText = response.text || '';
        const verdict = JSON.parse(rawText) as { matches?: boolean; seen?: string };

        res.json({
          ok: true,
          verified: true,
          model: modelName,
          matches: Boolean(verdict.matches),
          seen: String(verdict.seen || 'Inspected by Gemini Vision QA'),
        });
        return;
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Vision QA request failed';
        lastQaError = raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')
          ? 'Gemini Vision QA quota limit reached — falling back to 3D render'
          : raw.length > 160
          ? `${raw.slice(0, 160)}...`
          : raw;
      }
    }

    res.status(502).json({
      ok: false,
      verified: false,
      unverified: true,
      matches: false,
      seen: lastQaError,
    });
  });

  /**
   * Server-side AI Dish Photo Generation for Admin -> Menu
   * Tries Gemini image models in order; returns concise error on quota exhaustion.
   */
  app.post('/api/generate-dish-image', async (req, res) => {
    const { dishName, category, description, variantLabel } = req.body ?? {};
    if (!dishName || typeof dishName !== 'string') {
      res.status(400).json({ ok: false, error: 'Missing dishName' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'Gemini image generation unavailable (server GEMINI_API_KEY not configured)',
      });
      return;
    }

    const subject = variantLabel ? `${variantLabel} ${dishName}` : dishName;
    const prompt = `Editorial café food photography of ${subject} (${category || 'Indian café dish'}). ${
      description || ''
    } Served on warm stoneware ceramic or clear café glassware resting on a sunlit sandstone and terracotta linen table. Soft natural morning daylight, shallow depth of field, authentic Indian café plating, 4:3 framing. Strictly vegetarian, no hands, no people, no text, no logos, no watermarks, no meat, no egg.`;

    const modelsToTry = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image-preview'];
    let lastError = 'Image generation failed';

    for (const modelName of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [{ text: prompt }],
          },
          config: {
            imageConfig: {
              aspectRatio: '4:3',
            },
          },
        });

        for (const part of response.candidates?.[0]?.content?.parts ?? []) {
          if (part.inlineData?.data) {
            const mime = part.inlineData.mimeType || 'image/png';
            res.json({
              ok: true,
              model: modelName,
              dataUrl: `data:${mime};base64,${part.inlineData.data}`,
            });
            return;
          }
        }
        lastError = `No image returned from ${modelName}`;
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        lastError =
          raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')
            ? 'AI image quota is currently unavailable on this API key tier. Upload an owner photo or keep the live 3D render.'
            : raw.length > 180
            ? `${raw.slice(0, 180)}...`
            : raw;
      }
    }

    res.status(502).json({ ok: false, error: lastError });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Triveni Coffee Houzz server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
