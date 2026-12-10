import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { generateOrbitReply } from './server/assistantService.ts';
import { getLightCurveForRecord } from './server/lightCurveService.ts';
import { getEvaluationHistory, runModelEvaluation, runPrediction } from './server/mlEngine.ts';
import {
  compareCrossMissionRecords,
  getDatasetStats,
  getEvolutionComparison,
  getFeaturedSamples,
  getRecordByUid,
  queryRecords,
} from './server/nasaService.ts';
import { findSimilarCandidates } from './server/similarityService.ts';
import { loadInvestigations, saveInvestigation } from './server/storage.ts';
import type { DatasetId, InvestigationCaseFile, ModelType } from './src/types.ts';

const PORT = Number(process.env.PORT ?? 3000);
const VALID_DATASETS = new Set<DatasetId>(['dr24', 'dr25', 'tess']);
const VALID_MODELS = new Set<ModelType>(['gbdt', 'cnn']);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Lightweight request logging for backend diagnostics
  app.use('/api', (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
    });
    next();
  });

  // Health & Assistant status
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'PlanetryLens', timestamp: new Date().toISOString() });
  });

  app.get('/api/assistant/status', (_req, res) => {
    const key = process.env.GEMINI_API_KEY?.trim();
    const configured = Boolean(key && key !== 'MY_GEMINI_API_KEY');
    res.json({
      configured,
      provider: 'Google Gemini (@google/genai)',
      model: 'gemini-4-hydrogen',
      tierNote: 'Free-tier compatible model via GEMINI_API_KEY in Settings > Secrets',
    });
  });

  // Dataset statistics
  app.get('/api/datasets/stats', async (req, res) => {
    try {
      const refresh = req.query.refresh === 'true';
      const stats = await getDatasetStats(refresh);
      res.json({ stats });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch NASA dataset statistics';
      res.status(502).json({ error: message });
    }
  });

  // Paginated dataset exploration
  app.get('/api/datasets/:dataset/records', async (req, res) => {
    const dataset = req.params.dataset as DatasetId;
    if (!VALID_DATASETS.has(dataset)) {
      res.status(400).json({ error: `Invalid dataset "${dataset}". Expected dr24, dr25, or tess.` });
      return;
    }
    try {
      const result = await queryRecords({
        dataset,
        search: typeof req.query.search === 'string' ? req.query.search : '',
        disposition: typeof req.query.disposition === 'string' ? req.query.disposition : 'ALL',
        sortBy: (req.query.sortBy as 'targetId' | 'periodDays' | 'durationHours' | 'depthPpm' | 'planetRadiusRe' | 'modelSnr') ?? 'targetId',
        sortDir: req.query.sortDir === 'desc' ? 'desc' : 'asc',
        page: Number(req.query.page ?? 1),
        pageSize: Number(req.query.pageSize ?? 20),
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to query NASA records';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/records/featured', async (_req, res) => {
    try {
      const records = await getFeaturedSamples();
      res.json({ records });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load featured records';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/records/:uid', async (req, res) => {
    try {
      const record = await getRecordByUid(req.params.uid);
      if (!record) {
        res.status(404).json({ error: `Record "${req.params.uid}" not found.` });
        return;
      }
      res.json({ record });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load record';
      res.status(502).json({ error: message });
    }
  });

  // MAST Light Curve retrieval & preprocessing
  app.get('/api/lightcurve/:uid', async (req, res) => {
    try {
      const data = await getLightCurveForRecord(req.params.uid);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to retrieve MAST light curve';
      res.status(502).json({ error: message });
    }
  });

  // AI Inference
  app.post('/api/ml/predict', async (req, res) => {
    const { uid, model } = req.body as { uid?: string; model?: ModelType };
    if (!uid || typeof uid !== 'string') {
      res.status(400).json({ error: 'Missing required record uid.' });
      return;
    }
    if (!model || !VALID_MODELS.has(model)) {
      res.status(400).json({ error: 'Invalid model. Expected "gbdt" or "cnn".' });
      return;
    }
    try {
      const prediction = await runPrediction(uid, model);
      res.json({ prediction });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Prediction failed';
      res.status(400).json({ error: message });
    }
  });

  // Group-Aware Model Evaluation
  app.post('/api/ml/evaluate', async (req, res) => {
    const { dataset, model } = req.body as { dataset?: DatasetId; model?: ModelType };
    if (!dataset || !VALID_DATASETS.has(dataset)) {
      res.status(400).json({ error: 'Invalid dataset. Expected dr24, dr25, or tess.' });
      return;
    }
    if (!model || !VALID_MODELS.has(model)) {
      res.status(400).json({ error: 'Invalid model. Expected gbdt or cnn.' });
      return;
    }
    try {
      const metrics = await runModelEvaluation(dataset, model);
      res.json({ metrics });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Evaluation failed';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/ml/evaluations', (_req, res) => {
    res.json({ history: getEvaluationHistory() });
  });

  // DR24 vs DR25 Evolution Tracker
  app.get('/api/evolution/:uid', async (req, res) => {
    try {
      const comparison = await getEvolutionComparison(req.params.uid);
      res.json(comparison);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Evolution comparison failed';
      res.status(502).json({ error: message });
    }
  });

  // Cross-Mission Explorer
  app.get('/api/cross-mission/compare', async (req, res) => {
    const uid1 = typeof req.query.uid1 === 'string' ? req.query.uid1 : '';
    const uid2 = typeof req.query.uid2 === 'string' ? req.query.uid2 : '';
    if (!uid1 || !uid2) {
      res.status(400).json({ error: 'Both uid1 and uid2 query parameters are required.' });
      return;
    }
    try {
      const comparison = await compareCrossMissionRecords(uid1, uid2);
      if (!comparison) {
        res.status(404).json({ error: 'One or both selected records could not be resolved.' });
        return;
      }
      res.json(comparison);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Cross-mission comparison failed';
      res.status(502).json({ error: message });
    }
  });

  // Candidate Similarity Search
  app.get('/api/similarity/:uid', async (req, res) => {
    try {
      const limit = Math.min(20, Math.max(3, Number(req.query.limit ?? 10)));
      const result = await findSimilarCandidates(req.params.uid, limit);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Similarity search failed';
      res.status(400).json({ error: message });
    }
  });

  // Persistent Planetary Case File Investigations
  app.get('/api/investigations', (_req, res) => {
    res.json({ investigations: loadInvestigations() });
  });

  app.post('/api/investigations', (req, res) => {
    const body = req.body as Partial<InvestigationCaseFile>;
    if (!body.uid || !body.dataset || !body.signalId || !body.targetId) {
      res.status(400).json({ error: 'Missing required case file fields (uid, dataset, signalId, targetId).' });
      return;
    }
    const now = new Date().toISOString();
    const caseFile: InvestigationCaseFile = {
      caseId: body.caseId ?? `PL-${body.uid.replace(/[^a-zA-Z0-9]/g, '-').toUpperCase()}`,
      uid: body.uid,
      dataset: body.dataset,
      signalId: body.signalId,
      targetId: body.targetId,
      status: body.status ?? 'Open Investigation',
      notes: typeof body.notes === 'string' ? body.notes : '',
      latestPrediction: body.latestPrediction ?? null,
      createdAt: body.createdAt ?? now,
      updatedAt: now,
    };
    const investigations = saveInvestigation(caseFile);
    res.json({ caseFile, investigations });
  });

  // Orbit Assistant Chat
  app.post('/api/assistant/chat', async (req, res) => {
    const { messages, context } = req.body as {
      messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
      context?: Record<string, unknown>;
    };
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Conversation messages array is required.' });
      return;
    }
    const last = messages[messages.length - 1];
    if (!last?.content || !last.content.trim()) {
      res.status(400).json({ error: 'Message content cannot be empty.' });
      return;
    }

    try {
      const result = await generateOrbitReply({ messages, context });
      res.json(result);
    } catch (err) {
      const e = err as Error & { statusCode?: number; code?: string };
      res.status(e.statusCode ?? 500).json({
        error: e.message || 'Orbit Assistant encountered an unexpected error.',
        code: e.code ?? 'ASSISTANT_ERROR',
      });
    }
  });

  // Vite middleware in dev, static serving in production
  if (process.env.NODE_ENV !== 'production') {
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
    console.log(`PlanetryLens Observatory Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PlanetryLens server:', err);
  process.exit(1);
});
