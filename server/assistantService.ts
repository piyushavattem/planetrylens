import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface AssistantChatRequest {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  context?: {
    currentScreen?: string;
    activeDataset?: string;
    activeRecord?: Record<string, unknown> | null;
    latestPrediction?: Record<string, unknown> | null;
    caseNotes?: string | null;
  };
}

const SYSTEM_INSTRUCTION = `You are Orbit Assistant, the integrated scientific AI astronomy copilot inside PlanetryLens ("Discovering Hidden Worlds Through Artificial Intelligence").

Your mission is to assist researchers, students, and citizen scientists investigating exoplanet transit signals across NASA Kepler DR24, Kepler DR25, and the TESS TOI Catalog.

Scientific & Platform Rules you MUST obey:
1. Be scientifically accurate, clear, and concise. Use astronomical units explicitly (days, hours, ppm, Earth radii R⊕, Kelvin K).
2. Always honor the live Workspace Context provided in the system prompt when answering context-dependent questions (such as "explain the selected record", "why was this classified as a candidate?", or "compare this signal"). Cite the exact Target ID, Signal ID, Dataset, NASA native disposition, and parameters from the live context when present. If no record is selected, state that clearly and invite the user to select one in Dataset Explorer.
3. CRITICAL DISTINCTION: Clearly distinguish official NASA catalog dispositions (Kepler DR24 PC/AFP/NTP, Kepler DR25 CONFIRMED/CANDIDATE/FALSE POSITIVE, TESS TFOPWG PC/CP/KP/FP/FA/APC) from PlanetryLens AI model predictions (Gradient Boosting & Two-Branch 1D CNN).
4. SCIENTIFIC INTEGRITY: Always clarify when relevant that an AI-generated "Planet Candidate" prediction is a statistical triage signal, NOT a confirmed exoplanet discovery—follow-up vetting (centroid tests, radial velocity, high-contrast imaging, or TTVs) is required.
5. Never invent unseen parameters, metrics, or light curve details that are not present in the provided context.
6. You can explain: exoplanets, transit photometry, transit depth (δ ≈ (R_p/R_★)²), orbital period, transit duration, false positives (eclipsing binaries, background blends, stellar variability, instrumental artifacts), Kepler DR24 vs DR25 (Autovetter vs Robovetter + Mathur et al. stellar updates), TESS TOI dispositions, Gradient Boosting + TreeSHAP, Two-Branch 1D CNN (2,001-bin global + 201-bin local views) + Integrated Gradients, precision, recall, F1, confusion matrices, ROC-AUC, Evolution Tracker, Cross-Mission Explorer, Candidate Similarity Search, and Scientific Investigation Reports.`;

export async function generateOrbitReply(payload: AssistantChatRequest): Promise<{
  reply: string;
  modelUsed: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Open Settings > Secrets in AI Studio (or set GEMINI_API_KEY in your local environment) to connect Orbit Assistant to Google Gemini free-tier access.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { statusCode?: number; code?: string }).code = 'API_KEY_MISSING';
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const ctx = payload.context ?? {};
  const contextBlock = [
    `Current Screen: ${ctx.currentScreen ?? 'Unknown'}`,
    `Active Dataset: ${ctx.activeDataset ?? 'None'}`,
    ctx.activeRecord
      ? `Selected Signal Context: ${JSON.stringify(ctx.activeRecord)}`
      : 'Selected Signal Context: None currently selected',
    ctx.latestPrediction
      ? `Latest PlanetryLens AI Prediction: ${JSON.stringify(ctx.latestPrediction)}`
      : 'Latest PlanetryLens AI Prediction: None run yet on this signal',
    ctx.caseNotes ? `Investigator Case Notes: ${ctx.caseNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const historyText = payload.messages
    .slice(-14)
    .map((m) => `${m.role === 'user' ? 'User' : 'Orbit Assistant'}: ${m.content}`)
    .join('\n\n');

  const fullPrompt = `=== LIVE WORKSPACE CONTEXT ===\n${contextBlock}\n\n=== CONVERSATION ===\n${historyText}\n\nOrbit Assistant:`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: fullPrompt,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        const text = response.text?.trim();
        if (!text) {
          throw new Error('Gemini returned an empty response.');
        }

        return { reply: text, modelUsed: 'gemini-4-hydrogen' };
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('overloaded');
        if (isTransient && attempt < 2) {
          await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    let cleanMsg = rawMsg;
    try {
      const parsed = JSON.parse(rawMsg);
      if (parsed?.error?.message) cleanMsg = parsed.error.message;
    } catch {
      // keep rawMsg
    }
    const wrapped = new Error(cleanMsg);
    if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      (wrapped as Error & { statusCode?: number; code?: string }).statusCode = 429;
      (wrapped as Error & { statusCode?: number; code?: string }).code = 'RATE_LIMITED';
      wrapped.message =
        'Gemini API free-tier rate limit or quota reached (429 RESOURCE_EXHAUSTED). Wait a moment and retry, or check your Gemini API tier in Settings > Secrets.';
    } else if (rawMsg.includes('403') || rawMsg.includes('400') || rawMsg.includes('API_KEY_INVALID')) {
      (wrapped as Error & { statusCode?: number; code?: string }).statusCode = 403;
      (wrapped as Error & { statusCode?: number; code?: string }).code = 'API_KEY_INVALID';
      wrapped.message =
        'Gemini API key was rejected (invalid or lacks permission). Please verify GEMINI_API_KEY in AI Studio Settings > Secrets.';
    } else if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')) {
      (wrapped as Error & { statusCode?: number; code?: string }).statusCode = 503;
      (wrapped as Error & { statusCode?: number; code?: string }).code = 'MODEL_BUSY';
      wrapped.message = `Gemini service is temporarily experiencing high demand: ${cleanMsg}`;
    } else {
      (wrapped as Error & { statusCode?: number; code?: string }).statusCode = 502;
      (wrapped as Error & { statusCode?: number; code?: string }).code = 'UPSTREAM_ERROR';
    }
    throw wrapped;
  } finally {
    clearTimeout(timeout);
  }
}
