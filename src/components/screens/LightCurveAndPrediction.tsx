import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  FolderOpen,
  Save,
  Sparkles,
} from 'lucide-react';
import type {
  DatasetId,
  ExoplanetRecord,
  LightCurveData,
  ModelType,
  PredictionResult,
  WorkspaceScreen,
} from '../../types';
import { datasetLabel, fmtInt, fmtNum, getDispositionTone } from '../../utils/formatters';
import { LightCurveChart } from '../ScientificCharts';

// ---------------------------------------------------------------------------
// Screen 3: Light Curve Analyzer
// ---------------------------------------------------------------------------
interface LightCurveAnalyzerProps {
  dataset: DatasetId;
  onChangeDataset: (ds: DatasetId) => void;
  activeRecord: ExoplanetRecord | null;
  featuredRecords: ExoplanetRecord[];
  onSelectRecord: (rec: ExoplanetRecord, targetScreen?: WorkspaceScreen) => void;
  lightCurve: LightCurveData | null;
  lightCurveLoading: boolean;
  lightCurveError: string | null;
}

export const LightCurveAnalyzerScreen: React.FC<LightCurveAnalyzerProps> = ({
  dataset,
  onChangeDataset,
  activeRecord,
  featuredRecords,
  onSelectRecord,
  lightCurve,
  lightCurveLoading,
  lightCurveError,
}) => {
  const [viewMode, setViewMode] = useState<'raw' | 'global' | 'local'>('raw');
  const [datasetSignals, setDatasetSignals] = useState<ExoplanetRecord[]>([]);
  const [signalsLoading, setSignalsLoading] = useState(false);

  // When user switches dataset on Light Curve Analyzer, load actual signals for that dataset
  useEffect(() => {
    let cancelled = false;
    const loadSignals = async () => {
      setSignalsLoading(true);
      try {
        const res = await fetch(`/api/datasets/${dataset}/records?page=1&pageSize=20`);
        const json = await res.json();
        if (!cancelled && res.ok && Array.isArray(json.records)) {
          const featuredMatch = featuredRecords.filter((f) => f.dataset === dataset);
          const merged = [...featuredMatch];
          for (const r of json.records as ExoplanetRecord[]) {
            if (!merged.some((m) => m.uid === r.uid)) merged.push(r);
          }
          setDatasetSignals(merged);
          if (!activeRecord || activeRecord.dataset !== dataset) {
            if (merged[0]) onSelectRecord(merged[0]);
          }
        }
      } finally {
        if (!cancelled) setSignalsLoading(false);
      }
    };
    loadSignals();
    return () => {
      cancelled = true;
    };
  }, [dataset]);

  const tone = activeRecord ? getDispositionTone(activeRecord.nativeDisposition) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            MAST Time-Series Photometry &amp; Folding Pipeline
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Light Curve Analyzer
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 glass-inset rounded-xl">
          {(['dr24', 'dr25', 'tess'] as DatasetId[]).map((ds) => (
            <button
              key={ds}
              onClick={() => onChangeDataset(ds)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                dataset === ds
                  ? 'bg-cyan-400 text-slate-950 font-semibold shadow-[0_2px_14px_rgba(34,211,238,0.4)]'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/40'
              }`}
            >
              {datasetLabel(ds)}
            </button>
          ))}
        </div>
      </div>

      {/* Target / Signal Selector */}
      <div className="glass-panel rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 min-w-0 space-y-1">
          <label htmlFor="lc-signal-select" className="block text-xs font-mono text-slate-400">
            Select Target Signal ({datasetLabel(dataset)})
          </label>
          <select
            id="lc-signal-select"
            value={activeRecord?.uid ?? ''}
            disabled={signalsLoading}
            onChange={(e) => {
              const found = datasetSignals.find((s) => s.uid === e.target.value);
              if (found) onSelectRecord(found);
            }}
            className="w-full max-w-xl glass-inset focus:border-cyan-400/70 rounded-xl px-3 py-2 text-sm text-white outline-none transition-colors"
          >
            {activeRecord && !datasetSignals.some((s) => s.uid === activeRecord.uid) && (
              <option value={activeRecord.uid} className="bg-slate-900">
                {activeRecord.signalId} — NASA: {activeRecord.nativeDisposition}
              </option>
            )}
            {datasetSignals.map((sig) => (
              <option key={sig.uid} value={sig.uid} className="bg-slate-900">
                {sig.signalId} {sig.keplerName ? `(${sig.keplerName})` : ''} — NASA:{' '}
                {sig.nativeDisposition} · P={fmtNum(sig.periodDays, 3)}d
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 glass-inset rounded-xl self-start lg:self-auto">
          {[
            { id: 'raw', label: 'Detrended Phase-Fold' },
            { id: 'global', label: 'Global View (2,001 bins)' },
            { id: 'local', label: 'Local View (201 bins)' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setViewMode(tab.id as typeof viewMode)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                viewMode === tab.id
                  ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 shadow-[0_0_12px_-3px_rgba(34,211,238,0.4)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Chart + Metadata Panel */}
      <div className="grid xl:grid-cols-12 gap-6">
        <div className="xl:col-span-9 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
            <div>
              {activeRecord ? (
                <span>
                  {activeRecord.signalId} · {lightCurve?.mastDvFile ?? 'MAST DV Photometry'}
                </span>
              ) : (
                'No signal selected'
              )}
            </div>
            {lightCurve?.available && (
              <div className="text-cyan-400">
                {fmtInt(lightCurve.rawPointCount)} cadences · {lightCurve.clippedOutliers} outliers
                clipped
              </div>
            )}
          </div>

          {lightCurveLoading ? (
            <div className="h-[340px] glass-inset rounded-xl flex flex-col items-center justify-center text-sm text-slate-300 font-mono space-y-4 p-6">
              <div className="w-10 h-10 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner" />
              <span>Retrieving real light curve product from STScI MAST Archive…</span>
              <div className="w-64 h-2 rounded-full glass-shimmer" />
            </div>
          ) : lightCurveError ? (
            <div className="h-[340px] flex flex-col items-center justify-center text-center p-6 border border-rose-500/35 backdrop-blur-md bg-rose-950/25 rounded-xl space-y-2">
              <AlertCircle className="w-6 h-6 text-rose-400" />
              <div className="text-sm font-semibold text-rose-200">Light Curve Retrieval Error</div>
              <p className="text-xs text-rose-300 max-w-md">{lightCurveError}</p>
            </div>
          ) : lightCurve && !lightCurve.available ? (
            <div className="h-[340px] flex flex-col items-center justify-center text-center p-6 border border-amber-500/35 glass-inset rounded-xl space-y-3">
              <AlertTriangle className="w-7 h-7 text-amber-400" />
              <div className="text-base font-semibold text-white">
                MAST Light Curve Product Unavailable
              </div>
              <p className="text-xs text-slate-300 max-w-lg leading-relaxed">
                {lightCurve.unavailableReason}
              </p>
              <p className="text-[11px] font-mono text-slate-500">
                PlanetryLens never fabricates synthetic transit curves when real MAST data is absent.
              </p>
            </div>
          ) : lightCurve ? (
            <>
              <LightCurveChart
                mode={viewMode}
                rawSeries={lightCurve.rawSeries}
                globalView2001={lightCurve.globalView2001}
                localView201={lightCurve.localView201}
                periodDays={lightCurve.periodDays}
                durationHours={lightCurve.durationHours}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-2 border-t border-slate-700/50">
                <div className="flex items-center gap-4 font-mono">
                  <span className="text-cyan-400">— Observed Detrended Flux</span>
                  {viewMode === 'raw' && (
                    <span className="text-amber-400">-- MAST Transit Model Fit</span>
                  )}
                </div>
                <a
                  href={lightCurve.mastUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  Inspect on Exo.MAST <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </>
          ) : null}
        </div>

        {/* Signal Metadata + Preprocessing Steps */}
        <div className="xl:col-span-3 space-y-5">
          {activeRecord && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="text-xs font-mono text-slate-400 uppercase">Record Telemetry</div>
              <div className="text-base font-bold text-white">{activeRecord.signalId}</div>
              {tone && (
                <div className={`text-xs font-mono ${tone.text}`}>
                  {tone.symbol} NASA: {activeRecord.nativeDisposition}
                </div>
              )}
              <dl className="space-y-2 pt-2 border-t border-slate-700/50 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-400">Period</dt>
                  <dd className="font-mono text-white">{fmtNum(activeRecord.periodDays, 5)} d</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Duration</dt>
                  <dd className="font-mono text-white">{fmtNum(activeRecord.durationHours, 3)} hr</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Depth</dt>
                  <dd className="font-mono text-white">{fmtNum(activeRecord.depthPpm, 1)} ppm</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Epoch (BJD)</dt>
                  <dd className="font-mono text-white">{fmtNum(activeRecord.epochBjd, 3)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Host Teff</dt>
                  <dd className="font-mono text-white">{fmtNum(activeRecord.stellarTeffK, 0)} K</dd>
                </div>
              </dl>
              <button
                onClick={() => onSelectRecord(activeRecord, 'prediction')}
                className="btn-glow w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Run AI Classification
              </button>
            </div>
          )}

          {lightCurve?.available && lightCurve.preprocessingSteps.length > 0 && (
            <div className="glass-panel rounded-2xl p-5 space-y-2.5">
              <div className="text-xs font-mono text-slate-400 uppercase">
                6-Step Preprocessing Pipeline
              </div>
              <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                {lightCurve.preprocessingSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Screen 4: Exoplanet Prediction
// ---------------------------------------------------------------------------
interface PredictionScreenProps {
  activeRecord: ExoplanetRecord | null;
  latestPrediction: PredictionResult | null;
  onPredictionComplete: (pred: PredictionResult) => void;
  onSaveInvestigation: (rec: ExoplanetRecord, pred: PredictionResult) => Promise<void>;
  onNavigate: (screen: WorkspaceScreen) => void;
}

export const PredictionScreen: React.FC<PredictionScreenProps> = ({
  activeRecord,
  latestPrediction,
  onPredictionComplete,
  onSaveInvestigation,
  onNavigate,
}) => {
  const [model, setModel] = useState<ModelType>('gbdt');
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    if (!activeRecord || running) return;
    setRunning(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await fetch('/api/ml/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: activeRecord.uid, model }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Prediction failed');
      onPredictionComplete(json.prediction as PredictionResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inference error');
    } finally {
      setRunning(false);
    }
  };

  if (!activeRecord) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center space-y-4">
        <Sparkles className="w-8 h-8 text-cyan-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">No Target Signal Selected</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Select a Kepler DR24, Kepler DR25, or TESS TOI signal in the Dataset Explorer to run AI
          classification.
        </p>
        <button
          onClick={() => onNavigate('explorer')}
          className="btn-glow px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm"
        >
          Go to Dataset Explorer
        </button>
      </div>
    );
  }

  const pred = latestPrediction?.uid === activeRecord.uid ? latestPrediction : null;
  const tone = getDispositionTone(activeRecord.nativeDisposition);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            AI Triage &amp; Classification Engine
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Exoplanet Prediction
          </h1>
        </div>
        <button
          onClick={() => onNavigate('explorer')}
          className="btn-glass px-4 py-2 rounded-xl text-xs text-slate-200 whitespace-nowrap"
        >
          Change Target Signal
        </button>
      </div>

      {/* Model Selector & Target Overview */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-5">
          <div>
            <div className="text-xs font-mono text-slate-400">Selected Signal</div>
            <h2 className="text-xl font-bold text-white mt-1">{activeRecord.signalId}</h2>
            <div className="text-xs font-mono text-slate-400 mt-1">
              {activeRecord.datasetRelease}
            </div>
          </div>

          <div className="glass-inset rounded-xl p-4 space-y-1.5">
            <div className="text-xs font-mono text-slate-400">
              Official NASA Source Classification (Separate from AI)
            </div>
            <div className={`text-sm font-mono font-semibold ${tone.text}`}>
              {tone.symbol} {activeRecord.nativeDisposition}
            </div>
            <div className="text-xs text-slate-400">{activeRecord.nativeDispositionLabel}</div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="glass-inset rounded-xl p-3">
              <div className="text-slate-400">Period</div>
              <div className="font-mono font-semibold text-white mt-0.5">
                {fmtNum(activeRecord.periodDays, 3)} d
              </div>
            </div>
            <div className="glass-inset rounded-xl p-3">
              <div className="text-slate-400">Duration</div>
              <div className="font-mono font-semibold text-white mt-0.5">
                {fmtNum(activeRecord.durationHours, 2)} hr
              </div>
            </div>
            <div className="glass-inset rounded-xl p-3">
              <div className="text-slate-400">Depth</div>
              <div className="font-mono font-semibold text-white mt-0.5">
                {fmtNum(activeRecord.depthPpm, 0)} ppm
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-mono text-slate-400 uppercase">Select AI Architecture</div>
            <button
              onClick={() => setModel('gbdt')}
              className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                model === 'gbdt'
                  ? 'backdrop-blur-md bg-cyan-500/15 border-cyan-400/70 text-white shadow-[0_0_24px_-6px_rgba(34,211,238,0.38)]'
                  : 'glass-inset text-slate-300 hover:border-cyan-400/35'
              }`}
            >
              <div className="text-sm font-semibold">Gradient Boosting Baseline (TreeSHAP)</div>
              <div className="text-xs text-slate-400 mt-0.5">
                Tabular classifier trained on Period, Duration &amp; Depth using kepid / TIC group-split
              </div>
            </button>
            <button
              onClick={() => setModel('cnn')}
              className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                model === 'cnn'
                  ? 'backdrop-blur-md bg-cyan-500/15 border-cyan-400/70 text-white shadow-[0_0_24px_-6px_rgba(34,211,238,0.38)]'
                  : 'glass-inset text-slate-300 hover:border-cyan-400/35'
              }`}
            >
              <div className="text-sm font-semibold">
                Two-Branch 1D CNN (Integrated Gradients)
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Deep photometric model over 2,001-bin Global &amp; 201-bin Local MAST light curves
              </div>
            </button>
          </div>

          <button
            onClick={handleRun}
            disabled={running}
            className="btn-glow w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm disabled:opacity-50"
          >
            {running ? (
              <span className="w-4 h-4 rounded-full border-2 border-slate-950/30 border-t-slate-950 orbital-spinner" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {running ? 'Running Inference…' : 'Run AI Classification'}
          </button>

          {error && (
            <div className="backdrop-blur-md bg-rose-950/35 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200 flex gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Prediction Result Panel */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-6">
          {running ? (
            <div className="py-16 flex flex-col items-center justify-center space-y-4">
              <div className="w-10 h-10 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner" />
              <div className="text-sm font-mono text-cyan-300">
                Executing {model === 'gbdt' ? 'GBDT + Exact TreeSHAP' : '2-Branch 1D CNN + Integrated Gradients'}…
              </div>
              <div className="w-64 h-2 rounded-full glass-shimmer" />
            </div>
          ) : pred ? (
            <>
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 pb-4">
                  <div>
                    <div className="text-xs font-mono text-slate-400">PlanetryLens AI Output</div>
                    <h2
                      className={`text-2xl font-bold mt-1 ${
                        pred.predictedClass === 'Planet Candidate'
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {pred.predictedClass}
                    </h2>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-mono text-slate-400">Candidate Probability</div>
                    <div className="text-3xl font-mono font-bold text-white">
                      {(pred.probabilityCandidate * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* Validation Status & Provenance */}
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="glass-inset rounded-xl p-3.5">
                    <div className="text-slate-400">Model Used</div>
                    <div className="text-slate-200 font-medium mt-1">{pred.modelName}</div>
                  </div>
                  <div className="glass-inset rounded-xl p-3.5">
                    <div className="text-slate-400">Dataset Validation Status</div>
                    <div
                      className={`font-mono font-semibold mt-1 ${
                        pred.validationStatus.startsWith('Validated')
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {pred.validationStatus}
                    </div>
                  </div>
                </div>

                {pred.validationWarning && (
                  <div className="backdrop-blur-md bg-amber-950/25 border border-amber-500/40 rounded-xl p-3.5 flex gap-3 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{pred.validationWarning}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-xs font-mono text-slate-400 uppercase">
                    Prediction Rationale
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{pred.explanationSummary}</p>
                </div>

                {/* Mandatory Scientific Rule Disclaimer */}
                <div className="glass-inset rounded-xl p-4 text-xs text-slate-300 leading-relaxed">
                  {pred.scientificDisclaimer}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-700/50 flex flex-wrap items-center gap-3">
                <button
                  onClick={async () => {
                    setSaving(true);
                    await onSaveInvestigation(activeRecord, pred);
                    setSaving(false);
                    setSavedNotice(true);
                  }}
                  disabled={saving}
                  className="btn-glow inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving…' : savedNotice ? 'Saved to Case File' : 'Save Investigation'}
                </button>
                <button
                  onClick={() => onNavigate('casefile')}
                  className="btn-glass inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs text-slate-200"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
                  Open Planetary Case File
                </button>
                <button
                  onClick={() => onNavigate('explainable')}
                  className="btn-glass px-4 py-2 rounded-xl text-xs text-slate-200"
                >
                  Inspect Explainable AI →
                </button>
              </div>
            </>
          ) : (
            <div className="py-16 text-center space-y-3">
              <Sparkles className="w-7 h-7 text-slate-500 mx-auto" />
              <div className="text-base font-semibold text-slate-200">
                Ready for AI Classification
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Choose Gradient Boosting (scalar transit observables) or the Two-Branch 1D CNN
                (MAST phase-folded light curves) and click Run AI Classification.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
