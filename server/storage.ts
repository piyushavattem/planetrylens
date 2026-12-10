import fs from 'fs';
import path from 'path';
import type { EvaluationMetrics, InvestigationCaseFile } from '../src/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CACHE_DIR = path.join(DATA_DIR, 'cache');
const INVESTIGATIONS_FILE = path.join(DATA_DIR, 'investigations.json');
const EVALUATIONS_FILE = path.join(DATA_DIR, 'evaluations.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

export function readCache<T>(key: string, maxAgeMs?: number): T | null {
  ensureDirs();
  const safeKey = key.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const filePath = path.join(CACHE_DIR, `${safeKey}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as { savedAt: number; data: T };
    if (maxAgeMs !== undefined && Date.now() - parsed.savedAt > maxAgeMs) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, data: T): void {
  ensureDirs();
  const safeKey = key.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const filePath = path.join(CACHE_DIR, `${safeKey}.json`);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify({ savedAt: Date.now(), data }), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function loadInvestigations(): InvestigationCaseFile[] {
  ensureDirs();
  if (!fs.existsSync(INVESTIGATIONS_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(INVESTIGATIONS_FILE, 'utf-8')) as InvestigationCaseFile[];
  } catch {
    return [];
  }
}

export function saveInvestigation(caseFile: InvestigationCaseFile): InvestigationCaseFile[] {
  ensureDirs();
  const existing = loadInvestigations();
  const idx = existing.findIndex((c) => c.uid === caseFile.uid);
  const updated = [...existing];
  if (idx >= 0) {
    updated[idx] = caseFile;
  } else {
    updated.unshift(caseFile);
  }
  const tmpPath = `${INVESTIGATIONS_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(updated, null, 2), 'utf-8');
  fs.renameSync(tmpPath, INVESTIGATIONS_FILE);
  return updated;
}

export function loadEvaluations(): EvaluationMetrics[] {
  ensureDirs();
  if (!fs.existsSync(EVALUATIONS_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(EVALUATIONS_FILE, 'utf-8')) as EvaluationMetrics[];
  } catch {
    return [];
  }
}

export function appendEvaluation(metrics: EvaluationMetrics): EvaluationMetrics[] {
  ensureDirs();
  const existing = loadEvaluations();
  const updated = [metrics, ...existing].slice(0, 30);
  const tmpPath = `${EVALUATIONS_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(updated, null, 2), 'utf-8');
  fs.renameSync(tmpPath, EVALUATIONS_FILE);
  return updated;
}
