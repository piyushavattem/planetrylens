export type DatasetId = 'dr24' | 'dr25' | 'tess';

export type WorkspaceScreen =
  | 'dashboard'
  | 'explorer'
  | 'lightcurve'
  | 'prediction'
  | 'performance'
  | 'casefile'
  | 'explainable'
  | 'evolution'
  | 'crossmission'
  | 'similarity'
  | 'report'
  | 'about';

export type ModelType = 'gbdt' | 'cnn';

export interface ExoplanetRecord {
  uid: string; // e.g., "dr24:11446443:1" | "dr25:11446443:1" | "tess:307210830:486.01"
  dataset: DatasetId;
  mission: 'Kepler' | 'TESS';
  datasetRelease: string;
  targetId: string; // KIC ID or TIC ID
  signalId: string; // e.g., "KIC 11446443 TCE-1" or "TOI-486.01"
  tcePlntNum: number;
  kepoiName: string | null;
  keplerName: string | null;
  toiName: string | null;
  nativeDisposition: string; // DR24: PC/AFP/NTP/UNK; DR25: CONFIRMED/CANDIDATE/FALSE POSITIVE/UNVETTED TCE; TESS: PC/CP/FP/FA/KP/APC
  nativeDispositionLabel: string;
  sourceTable: string;
  periodDays: number | null;
  durationHours: number | null;
  depthPpm: number | null;
  epochBjd: number | null;
  planetRadiusRe: number | null;
  modelSnr: number | null;
  impactParam: number | null;
  equilibriumTempK: number | null;
  insolationFlux: number | null;
  stellarTeffK: number | null;
  stellarRadiusRs: number | null;
  stellarLogg: number | null;
  raDeg: number | null;
  decDeg: number | null;
  tmagOrKepmag: number | null;
  sectorsOrQuarters: string | null;
  dvReportPath: string | null;
  dvSummaryPath: string | null;
  nasaArchiveUrl: string;
  mastUrl: string;
  // DR24 Autovetter probabilities if natively present
  avPredClass?: string | null;
  avVfPc?: number | null;
  avVfAfp?: number | null;
  avVfNtp?: number | null;
}

export interface DatasetStats {
  dataset: DatasetId;
  name: string;
  mission: 'Kepler' | 'TESS';
  sourceTable: string;
  totalRecords: number;
  dispositionCounts: Record<string, number>;
  sourceStatus: 'live' | 'cached';
  lastSyncedAt: string;
  officialDocUrl: string;
  columnsDocUrl: string;
  notes: string;
}

export interface LightCurvePoint {
  phase: number;
  flux: number;
  modelFlux?: number | null;
}

export interface LightCurveData {
  uid: string;
  dataset: DatasetId;
  targetId: string;
  tcePlntNum: number;
  available: boolean;
  unavailableReason?: string;
  source: 'MAST DV Product' | 'Unavailable';
  mastDvFile?: string;
  mastUrl: string;
  rawPointCount: number;
  clippedOutliers: number;
  periodDays: number | null;
  durationHours: number | null;
  depthPpm: number | null;
  rawSeries: LightCurvePoint[]; // Downsampled/full raw detrended phase-sorted points for interactive inspection
  globalView2001: number[]; // Exact 2001 bins across phase [-0.5, 0.5], normalized
  localView201: number[]; // Exact 201 bins around transit center, normalized
  preprocessingSteps: string[];
}

export interface PredictionExplanationFeature {
  feature: string;
  label: string;
  value: number;
  unit: string;
  contribution: number; // Log-odds SHAP contribution or normalized attribution
  direction: 'positive' | 'negative' | 'neutral';
  interpretation: string;
}

export interface PredictionResult {
  uid: string;
  dataset: DatasetId;
  model: ModelType;
  modelName: string;
  predictedClass: 'Planet Candidate' | 'Non-Candidate (FP/NTP)';
  probabilityCandidate: number; // 0..1
  rawScore: number;
  baseValue?: number;
  validationStatus:
    | 'Validated (Kepler DR24 Group-Split)'
    | 'Validated (Kepler DR25 Group-Split)'
    | 'Validated (TESS TOI Group-Split)'
    | 'Model Not Validated for This Dataset';
  validationWarning: string | null;
  nativeDisposition: string;
  scientificDisclaimer: string;
  timestamp: string;
  featureAttributions?: PredictionExplanationFeature[];
  cnnGlobalSaliency?: number[]; // 2001 bins Integrated Gradients magnitude
  cnnLocalSaliency?: number[]; // 201 bins Integrated Gradients magnitude
  explanationSummary: string;
  limitations: string[];
}

export interface EvaluationMetrics {
  id: string;
  dataset: DatasetId;
  model: ModelType;
  modelName: string;
  status: 'Evaluated' | 'Model Not Validated for This Dataset' | 'Not Evaluated';
  statusNote: string;
  evaluatedAt: string;
  splitStrategy: string;
  totalSamples: number;
  trainSamples: number;
  testSamples: number;
  trainGroups: number;
  testGroups: number;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1Score: number | null;
  rocAuc: number | null;
  confusionMatrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  } | null;
  rocCurve: Array<{ fpr: number; tpr: number; threshold: number }> | null;
  classWise: Array<{
    label: string;
    support: number;
    precision: number;
    recall: number;
    f1: number;
  }> | null;
}

export interface EvolutionMatchResult {
  queryUid: string;
  kepid: string;
  tcePlntNum: number;
  verifiedMatch: boolean;
  matchMethod: string;
  dr24Record: ExoplanetRecord | null;
  dr25Record: ExoplanetRecord | null;
  classificationTransition: string | null;
  parameterDeltas: Array<{
    parameter: string;
    unit: string;
    dr24Value: number | null;
    dr25Value: number | null;
    delta: number | null;
    percentChange: number | null;
  }>;
  explanation: string;
  sourceReferences: string[];
}

export interface CrossMissionComparison {
  primary: ExoplanetRecord;
  secondary: ExoplanetRecord;
  angularSeparationArcsec: number | null;
  verifiedCrossIdentification: boolean;
  verificationNote: string;
  parameterComparison: Array<{
    parameter: string;
    unit: string;
    primaryValue: string;
    secondaryValue: string;
  }>;
}

export interface SimilarityNeighbor {
  record: ExoplanetRecord;
  similarityScore: number; // 0..1 cosine/RBF standardized feature similarity
  distance: number;
  featureDeltas: {
    periodRatio: number | null;
    depthRatio: number | null;
    durationDiffHours: number | null;
  };
}

export interface InvestigationCaseFile {
  caseId: string;
  uid: string;
  dataset: DatasetId;
  signalId: string;
  targetId: string;
  status: 'Open Investigation' | 'Awaiting Follow-up' | 'Archived';
  notes: string;
  latestPrediction: PredictionResult | null;
  updatedAt: string;
  createdAt: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  error?: boolean;
}
