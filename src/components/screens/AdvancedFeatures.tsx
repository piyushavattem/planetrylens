import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Compass,
  ExternalLink,
  FolderOpen,
  GitCompare,
  Sparkles,
} from 'lucide-react';
import type {
  CrossMissionComparison,
  DatasetId,
  EvolutionMatchResult,
  ExoplanetRecord,
  LightCurveData,
  ModelType,
  PredictionResult,
  SimilarityNeighbor,
  WorkspaceScreen,
} from '../../types';
import { datasetLabel, fmtNum, getDispositionTone } from '../../utils/formatters';
import { LightCurveChart, ShapAttributionChart } from '../ScientificCharts';

// ---------------------------------------------------------------------------
// Unique Feature 3: Explainable AI (Exact TreeSHAP + Integrated Gradients)
// ---------------------------------------------------------------------------
interface ExplainableAiProps {
  activeRecord: ExoplanetRecord | null;
  latestPrediction: PredictionResult | null;
  lightCurve: LightCurveData | null;
  onPredictionComplete: (pred: PredictionResult) => void;
  onNavigate: (screen: WorkspaceScreen) => void;
}

export const ExplainableAiScreen: React.FC<ExplainableAiProps> = ({
  activeRecord,
  latestPrediction,
  lightCurve,
  onPredictionComplete,
  onNavigate,
}) => {
  const [runningModel, setRunningModel] = useState<ModelType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cnnView, setCnnView] = useState<'local' | 'global'>('local');

  const pred = activeRecord && latestPrediction?.uid === activeRecord.uid ? latestPrediction : null;

  const triggerExplain = async (model: ModelType) => {
    if (!activeRecord || runningModel) return;
    setRunningModel(model);
    setError(null);
    try {
      const res = await fetch('/api/ml/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: activeRecord.uid, model }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Explainability run failed');
      onPredictionComplete(json.prediction as PredictionResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Explainability error');
    } finally {
      setRunningModel(null);
    }
  };

  if (!activeRecord) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center space-y-4">
        <Sparkles className="w-8 h-8 text-cyan-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">No Target Selected for Explainable AI</h2>
        <button
          onClick={() => onNavigate('explorer')}
          className="btn-glow px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm"
        >
          Select Target in Dataset Explorer
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            Individual Prediction Attribution
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Explainable AI — {activeRecord.signalId}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => triggerExplain('gbdt')}
            disabled={runningModel !== null}
            className="btn-glass px-4 py-2 rounded-xl text-xs font-medium text-white disabled:opacity-50 whitespace-nowrap inline-flex items-center gap-2"
          >
            {runningModel === 'gbdt' && (
              <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 orbital-spinner" />
            )}
            {runningModel === 'gbdt' ? 'Computing TreeSHAP…' : 'Compute Exact TreeSHAP (GBDT)'}
          </button>
          <button
            onClick={() => triggerExplain('cnn')}
            disabled={runningModel !== null}
            className="btn-glow px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs disabled:opacity-50 whitespace-nowrap inline-flex items-center gap-2"
          >
            {runningModel === 'cnn' && (
              <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-950/30 border-t-slate-950 orbital-spinner" />
            )}
            {runningModel === 'cnn'
              ? 'Computing Integrated Gradients…'
              : 'Compute Integrated Gradients (CNN)'}
          </button>
        </div>
      </div>

      {error && (
        <div className="backdrop-blur-md bg-rose-950/35 border border-rose-500/40 rounded-xl p-4 flex items-center gap-3 text-sm text-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {runningModel ? (
        <div className="glass-panel rounded-2xl p-12 flex flex-col items-center justify-center space-y-4">
          <div className="w-10 h-10 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner" />
          <div className="text-sm font-mono text-cyan-300">
            Computing {runningModel === 'gbdt' ? 'Exact TreeSHAP attributions' : '16-step Integrated Gradients saliency'}…
          </div>
          <div className="w-64 h-2 rounded-full glass-shimmer" />
        </div>
      ) : !pred ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
          <div className="text-base font-semibold text-white">
            No Explanation Computed Yet for {activeRecord.signalId}
          </div>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Run Exact TreeSHAP (for the Gradient Boosting baseline) or Integrated Gradients (for
            the Two-Branch 1D CNN) above to inspect genuine per-prediction feature or phase-bin
            attributions.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 glass-panel rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 pb-4">
              <div>
                <div className="text-xs font-mono text-slate-400">{pred.modelName}</div>
                <h2 className="text-xl font-bold text-white mt-0.5">
                  {pred.predictedClass} · {(pred.probabilityCandidate * 100).toFixed(1)}%
                </h2>
              </div>
              <div className="text-xs font-mono text-cyan-400">{pred.validationStatus}</div>
            </div>

            {pred.model === 'gbdt' && pred.featureAttributions && pred.baseValue !== undefined ? (
              <ShapAttributionChart
                features={pred.featureAttributions}
                baseValue={pred.baseValue}
                rawScore={pred.rawScore}
              />
            ) : pred.model === 'cnn' &&
              pred.cnnGlobalSaliency &&
              pred.cnnLocalSaliency &&
              lightCurve?.available ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-xs text-slate-300">
                    Amber vertical bands highlight phase bins with highest Integrated Gradients
                    attribution magnitude.
                  </div>
                  <div className="flex items-center gap-1 p-1 glass-inset rounded-xl">
                    <button
                      onClick={() => setCnnView('local')}
                      className={`px-3 py-1 rounded-lg text-xs transition-all ${
                        cnnView === 'local'
                          ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-200'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Local 201-bin
                    </button>
                    <button
                      onClick={() => setCnnView('global')}
                      className={`px-3 py-1 rounded-lg text-xs transition-all ${
                        cnnView === 'global'
                          ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-200'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Global 2,001-bin
                    </button>
                  </div>
                </div>

                <LightCurveChart
                  mode={cnnView}
                  rawSeries={lightCurve.rawSeries}
                  globalView2001={lightCurve.globalView2001}
                  localView201={lightCurve.localView201}
                  saliency={cnnView === 'local' ? pred.cnnLocalSaliency : pred.cnnGlobalSaliency}
                  periodDays={lightCurve.periodDays}
                  durationHours={lightCurve.durationHours}
                />
              </div>
            ) : (
              <div className="p-6 glass-inset rounded-xl text-xs text-slate-400">
                Explanation attribution data unavailable for this model state.
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-5">
            <div className="glass-panel glass-card-hover rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Interpretation Summary</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{pred.explanationSummary}</p>
            </div>

            <div className="glass-panel glass-card-hover rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Model &amp; Explanation Limitations</h3>
              <ul className="space-y-2 text-xs text-slate-400 leading-relaxed">
                {pred.limitations.map((lim, i) => (
                  <li key={i}>• {lim}</li>
                ))}
              </ul>
              <div className="pt-2 border-t border-slate-700/50 text-[11px] text-amber-300/90">
                Reliability Note: Feature attributions explain model behavior on this specific input;
                they do not replace astrophysical vetting or confirm planetary status.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Unique Feature 2: DR24 vs DR25 Evolution Tracker
// ---------------------------------------------------------------------------
interface EvolutionTrackerProps {
  activeRecord: ExoplanetRecord | null;
  onSelectRecord: (rec: ExoplanetRecord, targetScreen?: WorkspaceScreen) => void;
  onNavigate: (screen: WorkspaceScreen) => void;
}

export const EvolutionTrackerScreen: React.FC<EvolutionTrackerProps> = ({
  activeRecord,
  onSelectRecord,
  onNavigate,
}) => {
  const [data, setData] = useState<EvolutionMatchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customKepid, setCustomKepid] = useState('');

  const loadForUid = async (uid: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/evolution/${encodeURIComponent(uid)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Evolution lookup failed');
      setData(json as EvolutionMatchResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to match DR24 and DR25');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeRecord) {
      loadForUid(activeRecord.uid);
    }
  }, [activeRecord?.uid]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            Verified Kepler Identifier &amp; Ephemeris Tracking
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            DR24 vs DR25 Evolution Tracker
          </h1>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cleaned = customKepid.replace(/\D/g, '');
            if (cleaned) loadForUid(`dr24:${cleaned}:1`);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={customKepid}
            onChange={(e) => setCustomKepid(e.target.value)}
            placeholder="Check KIC ID (e.g. 11446443)"
            className="glass-inset focus:border-cyan-400/70 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none w-48 transition-colors"
          />
          <button
            type="submit"
            className="btn-glow px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-xs font-semibold text-slate-950 whitespace-nowrap"
          >
            Track KIC
          </button>
        </form>
      </div>

      {/* Verified Quick Benchmarks */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono text-slate-400">Try verified KIC pairs:</span>
        {[
          { label: 'KIC 11446443 (PC → CONFIRMED)', uid: 'dr24:11446443:1' },
          { label: 'KIC 10811496 (AFP → FALSE POSITIVE)', uid: 'dr24:10811496:1' },
          { label: 'KIC 10874614 (PC → CONFIRMED)', uid: 'dr24:10874614:1' },
        ].map((ex) => (
          <button
            key={ex.uid}
            onClick={() => loadForUid(ex.uid)}
            className="btn-glass px-3 py-1.5 rounded-xl text-slate-300 hover:text-white font-mono"
          >
            {ex.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="glass-panel rounded-2xl p-12 flex flex-col items-center justify-center space-y-4 text-sm font-mono text-slate-300">
          <div className="w-9 h-9 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner" />
          <span>Verifying KIC identifier and orbital period consistency across DR24 &amp; DR25…</span>
          <div className="w-60 h-2 rounded-full glass-shimmer" />
        </div>
      ) : error ? (
        <div className="backdrop-blur-md bg-rose-950/35 border border-rose-500/40 rounded-xl p-4 text-sm text-rose-200">
          {error}
        </div>
      ) : !data ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-400">
          Select a Kepler target in Dataset Explorer or enter a KIC ID above to track DR24 → DR25
          evolution.
        </div>
      ) : !data.verifiedMatch ? (
        <div className="glass-panel border-amber-500/40 rounded-2xl p-8 space-y-3">
          <div className="flex items-center gap-2 text-amber-400 font-semibold">
            <AlertTriangle className="w-5 h-5" />
            <span>Verified DR24–DR25 match unavailable.</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">{data.explanation}</p>
          <div className="text-xs font-mono text-slate-500">Method: {data.matchMethod}</div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Transition Banner */}
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono text-emerald-400">
                ● Verified Match · {data.matchMethod}
              </div>
              <div className="text-xs font-mono text-slate-400">KIC {data.kepid}</div>
            </div>

            <div className="grid md:grid-cols-3 gap-4 items-center">
              <div className="glass-inset glass-card-hover rounded-xl p-4 space-y-1">
                <div className="text-xs font-mono text-slate-400">Kepler DR24 (Autovetter)</div>
                <div className="text-lg font-bold text-white">
                  {data.dr24Record?.nativeDisposition}
                </div>
                <div className="text-xs text-slate-400">
                  {data.dr24Record?.signalId}
                </div>
                {data.dr24Record && (
                  <button
                    onClick={() => onSelectRecord(data.dr24Record!, 'casefile')}
                    className="text-xs text-cyan-400 hover:text-cyan-300 pt-1 inline-block transition-colors"
                  >
                    Open DR24 Case File →
                  </button>
                )}
              </div>

              <div className="text-center space-y-1 py-2">
                <ArrowRight className="w-6 h-6 text-cyan-400 mx-auto" />
                <div className="text-xs font-mono text-cyan-300">
                  {data.classificationTransition}
                </div>
              </div>

              <div className="glass-inset glass-card-hover rounded-xl p-4 space-y-1">
                <div className="text-xs font-mono text-slate-400">Kepler DR25 (Robovetter / KOI)</div>
                <div className="text-lg font-bold text-emerald-400">
                  {data.dr25Record?.nativeDisposition}
                </div>
                <div className="text-xs text-slate-400">
                  {data.dr25Record?.signalId}
                </div>
                {data.dr25Record && (
                  <button
                    onClick={() => onSelectRecord(data.dr25Record!, 'casefile')}
                    className="text-xs text-cyan-400 hover:text-cyan-300 pt-1 inline-block transition-colors"
                  >
                    Open DR25 Case File →
                  </button>
                )}
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed pt-2 border-t border-slate-700/50">
              {data.explanation}
            </p>
          </div>

          {/* Parameter Deltas Table */}
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700/50">
              <h2 className="text-base font-bold text-white">
                Astronomical Parameter Shift (DR24 → DR25)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="bg-[#070B16]/75 border-b border-slate-700/60 text-slate-400">
                    <th className="py-3 px-5 text-left">Parameter</th>
                    <th className="py-3 px-4 text-right">DR24 Value</th>
                    <th className="py-3 px-4 text-right">DR25 Value</th>
                    <th className="py-3 px-4 text-right">Delta (Δ)</th>
                    <th className="py-3 px-5 text-right">% Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {data.parameterDeltas.map((row) => (
                    <tr key={row.parameter} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-5 text-slate-200">
                        {row.parameter} <span className="text-slate-500">({row.unit})</span>
                      </td>
                      <td className="py-3 px-4 text-right text-slate-300">
                        {fmtNum(row.dr24Value, 4)}
                      </td>
                      <td className="py-3 px-4 text-right text-white">
                        {fmtNum(row.dr25Value, 4)}
                      </td>
                      <td className="py-3 px-4 text-right text-cyan-400">
                        {row.delta !== null ? `${row.delta >= 0 ? '+' : ''}${row.delta.toFixed(4)}` : '—'}
                      </td>
                      <td className="py-3 px-5 text-right text-slate-300">
                        {row.percentChange !== null
                          ? `${row.percentChange >= 0 ? '+' : ''}${row.percentChange.toFixed(2)}%`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Unique Feature 4: Cross-Mission Explorer
// ---------------------------------------------------------------------------
interface CrossMissionProps {
  activeRecord: ExoplanetRecord | null;
  featuredRecords: ExoplanetRecord[];
  onSelectRecord: (rec: ExoplanetRecord, targetScreen?: WorkspaceScreen) => void;
}

export const CrossMissionScreen: React.FC<CrossMissionProps> = ({
  activeRecord,
  featuredRecords,
  onSelectRecord,
}) => {
  const keplerDefaults = featuredRecords.filter((r) => r.mission === 'Kepler');
  const tessDefaults = featuredRecords.filter((r) => r.mission === 'TESS');

  const [primaryUid, setPrimaryUid] = useState(
    activeRecord?.uid ?? keplerDefaults[0]?.uid ?? 'dr24:11446443:1'
  );
  const [secondaryUid, setSecondaryUid] = useState(
    activeRecord?.mission === 'TESS'
      ? keplerDefaults[0]?.uid ?? 'dr24:11446443:1'
      : tessDefaults[0]?.uid ?? 'tess:307210830:175.01'
  );
  const [comparison, setComparison] = useState<CrossMissionComparison | null>(null);
  const [loading, setLoading] = useState(false);

  const [keplerPool, setKeplerPool] = useState<ExoplanetRecord[]>(keplerDefaults);
  const [tessPool, setTessPool] = useState<ExoplanetRecord[]>(tessDefaults);

  useEffect(() => {
    Promise.all([
      fetch('/api/datasets/dr25/records?page=1&pageSize=12').then((r) => r.json()),
      fetch('/api/datasets/tess/records?page=1&pageSize=12').then((r) => r.json()),
    ])
      .then(([kJson, tJson]) => {
        if (Array.isArray(kJson.records)) {
          setKeplerPool([...keplerDefaults, ...kJson.records].filter((v, i, a) => a.findIndex((x) => x.uid === v.uid) === i));
        }
        if (Array.isArray(tJson.records)) {
          setTessPool([...tessDefaults, ...tJson.records].filter((v, i, a) => a.findIndex((x) => x.uid === v.uid) === i));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!primaryUid || !secondaryUid) return;
    let cancelled = false;
    setLoading(true);
    fetch(
      `/api/cross-mission/compare?uid1=${encodeURIComponent(primaryUid)}&uid2=${encodeURIComponent(secondaryUid)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled) setComparison(d);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [primaryUid, secondaryUid]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800/70 pb-5">
        <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
          Kepler &amp; TESS Comparative Analysis
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
          Cross-Mission Explorer
        </h1>
      </div>

      {/* Mission Pair Selectors */}
      <div className="grid md:grid-cols-2 gap-5 glass-panel rounded-2xl p-5">
        <div className="space-y-1.5">
          <label className="text-xs font-mono text-slate-400">Primary Record (Kepler / Active)</label>
          <select
            value={primaryUid}
            onChange={(e) => setPrimaryUid(e.target.value)}
            className="w-full glass-inset focus:border-cyan-400/70 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors"
          >
            {activeRecord && !keplerPool.some((k) => k.uid === activeRecord.uid) && (
              <option value={activeRecord.uid} className="bg-slate-900">
                {activeRecord.signalId} ({datasetLabel(activeRecord.dataset)})
              </option>
            )}
            {keplerPool.map((r) => (
              <option key={r.uid} value={r.uid} className="bg-slate-900">
                {r.signalId} · {datasetLabel(r.dataset)} · NASA: {r.nativeDisposition}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-mono text-slate-400">Comparison Record (TESS TOI)</label>
          <select
            value={secondaryUid}
            onChange={(e) => setSecondaryUid(e.target.value)}
            className="w-full glass-inset focus:border-cyan-400/70 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors"
          >
            {tessPool.map((r) => (
              <option key={r.uid} value={r.uid} className="bg-slate-900">
                {r.signalId} · TESS TOI · TFOPWG: {r.nativeDisposition}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="glass-panel rounded-2xl p-10 flex flex-col items-center justify-center space-y-3 text-xs font-mono text-slate-300">
          <div className="w-8 h-8 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner" />
          <span>Comparing astronomical observables and sky separation…</span>
        </div>
      ) : comparison ? (
        <div className="space-y-6">
          <div
            className={`rounded-2xl p-4 border backdrop-blur-md text-xs leading-relaxed flex items-start gap-3 ${
              comparison.verifiedCrossIdentification
                ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                : 'glass-panel border-amber-500/35 text-slate-300'
            }`}
          >
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                comparison.verifiedCrossIdentification ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            <div>
              <div className="font-semibold text-white mb-0.5">
                {comparison.verifiedCrossIdentification
                  ? 'Candidate Cross-Mission Coordinate Alignment'
                  : 'Separate Mission Observations (No Verified Cross-Identification)'}
              </div>
              {comparison.verificationNote}
            </div>
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#070B16]/75 border-b border-slate-700/60 font-mono text-slate-400">
                  <th className="py-3 px-5 text-left">Parameter</th>
                  <th className="py-3 px-4 text-right">{comparison.primary.signalId}</th>
                  <th className="py-3 px-5 text-right">{comparison.secondary.signalId}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                <tr className="hover:bg-slate-800/25 transition-colors">
                  <td className="py-3 px-5 text-slate-400">Mission &amp; Native Disposition</td>
                  <td className="py-3 px-4 text-right font-mono text-cyan-300">
                    {comparison.primary.mission} · {comparison.primary.nativeDisposition}
                  </td>
                  <td className="py-3 px-5 text-right font-mono text-emerald-300">
                    {comparison.secondary.mission} · {comparison.secondary.nativeDisposition}
                  </td>
                </tr>
                {comparison.parameterComparison.map((row) => (
                  <tr key={row.parameter} className="hover:bg-slate-800/25 transition-colors">
                    <td className="py-3 px-5 text-slate-200">
                      {row.parameter} <span className="text-slate-500">({row.unit})</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-white">
                      {row.primaryValue}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-white">
                      {row.secondaryValue}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="p-4 border-t border-slate-700/50 flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => onSelectRecord(comparison.primary, 'casefile')}
                className="btn-glass px-3.5 py-2 rounded-xl text-xs text-cyan-300"
              >
                Open {comparison.primary.signalId} Case File
              </button>
              <button
                onClick={() => onSelectRecord(comparison.secondary, 'casefile')}
                className="btn-glass px-3.5 py-2 rounded-xl text-xs text-cyan-300"
              >
                Open {comparison.secondary.signalId} Case File
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Unique Feature 5: Candidate Similarity Search
// ---------------------------------------------------------------------------
interface SimilaritySearchProps {
  activeRecord: ExoplanetRecord | null;
  onSelectRecord: (rec: ExoplanetRecord, targetScreen?: WorkspaceScreen) => void;
  onNavigate: (screen: WorkspaceScreen) => void;
}

export const SimilaritySearchScreen: React.FC<SimilaritySearchProps> = ({
  activeRecord,
  onSelectRecord,
  onNavigate,
}) => {
  const [neighbors, setNeighbors] = useState<SimilarityNeighbor[]>([]);
  const [algoNote, setAlgoNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeRecord) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/similarity/${encodeURIComponent(activeRecord.uid)}?limit=12`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || 'Similarity search failed');
        return json;
      })
      .then((json) => {
        if (!cancelled) {
          setNeighbors(json.neighbors ?? []);
          setAlgoNote(json.algorithmNote ?? '');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Search failed');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeRecord?.uid]);

  if (!activeRecord) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center space-y-4">
        <Compass className="w-8 h-8 text-cyan-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">No Reference Signal Selected</h2>
        <button
          onClick={() => onNavigate('explorer')}
          className="btn-glow px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm"
        >
          Choose Signal in Dataset Explorer
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            Standardized Multi-Mission Feature Distance
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Candidate Similarity Search — {activeRecord.signalId}
          </h1>
        </div>
        <button
          onClick={() => onNavigate('casefile')}
          className="btn-glass inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs text-slate-200 whitespace-nowrap"
        >
          <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
          Back to Case File
        </button>
      </div>

      {algoNote && (
        <div className="glass-panel rounded-2xl p-4 text-xs text-slate-300 leading-relaxed">
          {algoNote}
        </div>
      )}

      {error && (
        <div className="backdrop-blur-md bg-rose-950/35 border border-rose-500/40 rounded-xl p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass-panel rounded-2xl p-12 flex flex-col items-center justify-center space-y-4 text-xs font-mono text-slate-300">
          <div className="w-9 h-9 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner" />
          <span>Computing z-score distance across DR24, DR25, and TESS TOI catalog records…</span>
          <div className="w-60 h-2 rounded-full glass-shimmer" />
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#070B16]/75 border-b border-slate-700/60 font-mono text-slate-400">
                  <th className="py-3 px-4 text-left">Similar Record</th>
                  <th className="py-3 px-3 text-left">Mission / Dataset</th>
                  <th className="py-3 px-3 text-left">NASA Disposition</th>
                  <th className="py-3 px-3 text-right">Similarity</th>
                  <th className="py-3 px-3 text-right">Period (d)</th>
                  <th className="py-3 px-3 text-right">Dur (hr)</th>
                  <th className="py-3 px-3 text-right">Depth (ppm)</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {neighbors.map((n) => {
                  const tone = getDispositionTone(n.record.nativeDisposition);
                  return (
                    <tr key={n.record.uid} className="hover:bg-slate-800/35 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{n.record.signalId}</div>
                        {n.record.keplerName && (
                          <div className="text-[11px] font-mono text-emerald-400">
                            {n.record.keplerName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-300">
                        {n.record.mission} · {datasetLabel(n.record.dataset)}
                      </td>
                      <td className={`py-3 px-3 font-mono ${tone.text}`}>
                        {tone.symbol} {n.record.nativeDisposition}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-cyan-400">
                        {(n.similarityScore * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-200">
                        {fmtNum(n.record.periodDays, 3)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-200">
                        {fmtNum(n.record.durationHours, 2)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-200">
                        {fmtNum(n.record.depthPpm, 0)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => onSelectRecord(n.record, 'casefile')}
                          className="btn-glass px-2.5 py-1 rounded-lg text-cyan-300 whitespace-nowrap"
                        >
                          Case File
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
