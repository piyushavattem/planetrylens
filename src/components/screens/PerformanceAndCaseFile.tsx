import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Compass,
  ExternalLink,
  FileText,
  FolderOpen,
  GitCompare,
  Play,
  Save,
  Sparkles,
} from 'lucide-react';
import type {
  CrossMissionComparison,
  DatasetId,
  EvaluationMetrics,
  EvolutionMatchResult,
  ExoplanetRecord,
  InvestigationCaseFile,
  LightCurveData,
  ModelType,
  PredictionResult,
  SimilarityNeighbor,
  WorkspaceScreen,
} from '../../types';
import { datasetLabel, fmtInt, fmtNum, fmtPct, getDispositionTone } from '../../utils/formatters';
import { LightCurveChart, RocCurveChart } from '../ScientificCharts';

// ---------------------------------------------------------------------------
// Screen 5: Model Performance
// ---------------------------------------------------------------------------
interface ModelPerformanceProps {
  evaluations: EvaluationMetrics[];
  onEvaluationComplete: (m: EvaluationMetrics) => void;
}

export const ModelPerformanceScreen: React.FC<ModelPerformanceProps> = ({
  evaluations,
  onEvaluationComplete,
}) => {
  const [evalDataset, setEvalDataset] = useState<DatasetId>('dr24');
  const [evalModel, setEvalModel] = useState<ModelType>('gbdt');
  const [running, setRunning] = useState(false);
  const [runningAll, setRunningAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validEvaluations = evaluations.filter((e) => e.status === 'Evaluated');

  const activeMetric =
    validEvaluations.find((e) => e.dataset === evalDataset && e.model === evalModel) ?? null;

  const latestGbdtForDataset = validEvaluations.find(
    (e) => e.dataset === evalDataset && e.model === 'gbdt'
  );
  const latestCnnForDataset = validEvaluations.find(
    (e) => e.dataset === evalDataset && e.model === 'cnn'
  );

  const starNoun = evalDataset === 'tess' ? 'TIC' : 'kepid';
  const signalNoun = evalDataset === 'tess' ? 'TOIs' : 'TCEs';

  const runSingleEvaluation = async (ds: DatasetId, mdl: ModelType) => {
    const res = await fetch('/api/ml/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataset: ds, model: mdl }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || `Evaluation failed for ${datasetLabel(ds)}`);
    onEvaluationComplete(json.metrics as EvaluationMetrics);
  };

  const handleRunEvaluation = async () => {
    if (running || runningAll) return;
    setRunning(true);
    setError(null);
    try {
      await runSingleEvaluation(evalDataset, evalModel);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation request failed');
    } finally {
      setRunning(false);
    }
  };

  const handleRunAllBenchmarks = async () => {
    if (running || runningAll) return;
    setRunningAll(true);
    setError(null);
    try {
      const pairs: Array<[DatasetId, ModelType]> = [
        ['dr24', 'gbdt'],
        ['dr25', 'gbdt'],
        ['tess', 'gbdt'],
        ['dr24', 'cnn'],
        ['dr25', 'cnn'],
        ['tess', 'cnn'],
      ];
      for (const [ds, mdl] of pairs) {
        const exists = validEvaluations.some((e) => e.dataset === ds && e.model === mdl);
        if (!exists) {
          await runSingleEvaluation(ds, mdl);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cross-mission evaluation failed');
    } finally {
      setRunningAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            Group-Aware Benchmark &amp; Validation
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Model Performance
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleRunAllBenchmarks}
            disabled={running || runningAll}
            className="btn-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-slate-200 disabled:opacity-50 whitespace-nowrap"
          >
            {runningAll ? (
              <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner" />
            ) : (
              <BarChart3 className="w-3.5 h-3.5 text-cyan-300" />
            )}
            {runningAll ? 'Evaluating All Missions…' : 'Evaluate Missing Datasets'}
          </button>

          <button
            onClick={handleRunEvaluation}
            disabled={running || runningAll}
            className="btn-glow inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs disabled:opacity-50 whitespace-nowrap"
          >
            {running ? (
              <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-950/30 border-t-slate-950 orbital-spinner" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {running ? 'Running Group-Split Evaluation…' : 'Run Evaluation'}
          </button>
        </div>
      </div>

      {/* Dataset & Model Selection Controls */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-slate-400 mr-1">Dataset:</span>
          {(['dr24', 'dr25', 'tess'] as DatasetId[]).map((ds) => (
            <button
              key={ds}
              onClick={() => setEvalDataset(ds)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                evalDataset === ds
                  ? 'bg-cyan-400 text-slate-950 font-semibold shadow-[0_2px_12px_rgba(34,211,238,0.38)]'
                  : 'glass-inset text-slate-300 hover:text-white hover:border-cyan-400/35'
              }`}
            >
              {datasetLabel(ds)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-slate-400 mr-1">Model:</span>
          {[
            { id: 'gbdt' as ModelType, label: 'Gradient Boosting' },
            { id: 'cnn' as ModelType, label: 'Two-Branch 1D CNN' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setEvalModel(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                evalModel === m.id
                  ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-semibold shadow-[0_0_14px_-4px_rgba(34,211,238,0.4)]'
                  : 'glass-inset text-slate-300 hover:text-white hover:border-cyan-400/35'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {(running || runningAll) && (
        <div className="glass-panel rounded-2xl p-4 flex items-center gap-3 text-xs font-mono text-cyan-300">
          <span className="w-4 h-4 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner shrink-0" />
          <span>
            {runningAll
              ? 'Running live group-split evaluations across Kepler DR24, DR25, and TESS TOI…'
              : `Evaluating held-out ${starNoun} star groups across ${datasetLabel(evalDataset)} benchmark split…`}
          </span>
          <span className="ml-auto w-28 h-2 rounded-full glass-shimmer" />
        </div>
      )}

      {error && (
        <div className="backdrop-blur-md bg-rose-950/35 border border-rose-500/40 rounded-xl p-4 flex items-center gap-3 text-sm text-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Evaluation Display */}
      {!activeMetric ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-4">
          <BarChart3 className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-lg font-bold text-white">Not Evaluated Yet</div>
          <p className="text-sm text-slate-400 max-w-lg mx-auto">
            No recorded evaluation yet for{' '}
            <strong className="text-slate-200">
              {evalModel === 'gbdt' ? 'Gradient Boosting' : 'Two-Branch 1D CNN'}
            </strong>{' '}
            on <strong className="text-slate-200">{datasetLabel(evalDataset)}</strong>. Run live
            target-ID ({starNoun}) group-split scoring on verified NASA records now.
          </p>
          <button
            onClick={handleRunEvaluation}
            disabled={running || runningAll}
            className="btn-glow inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            Evaluate {datasetLabel(evalDataset)} ({evalModel === 'gbdt' ? 'GBDT' : '1D CNN'})
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-4 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span>{activeMetric.statusNote}</span>
            <span className="font-mono text-slate-400">{activeMetric.splitStrategy}</span>
          </div>

          {/* 5 Primary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              { label: 'Accuracy', value: fmtPct(activeMetric.accuracy, 2) },
              { label: 'Precision (PC)', value: fmtPct(activeMetric.precision, 2) },
              { label: 'Recall (PC)', value: fmtPct(activeMetric.recall, 2) },
              { label: 'F1-Score', value: fmtPct(activeMetric.f1Score, 2) },
              { label: 'ROC-AUC', value: fmtNum(activeMetric.rocAuc, 4) },
            ].map((item) => (
              <div key={item.label} className="glass-panel glass-card-hover rounded-2xl p-4">
                <div className="text-xs font-mono text-slate-400">{item.label}</div>
                <div className="text-2xl font-mono font-bold text-cyan-400 mt-1">{item.value}</div>
              </div>
            ))}
          </div>

          {/* Confusion Matrix + ROC Curve + Class-Wise Table */}
          <div className="grid lg:grid-cols-12 gap-6">
            {activeMetric.confusionMatrix && (
              <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white">Confusion Matrix (Held-Out Test)</h2>
                  <p className="text-xs text-slate-400">
                    {activeMetric.testSamples} {signalNoun} across {activeMetric.testGroups} distinct {starNoun} stars
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
                  <div />
                  <div className="text-slate-400 py-1">Pred: PC</div>
                  <div className="text-slate-400 py-1">Pred: Non-PC</div>

                  <div className="text-slate-400 flex items-center justify-end pr-2">True: PC</div>
                  <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-lg p-3">
                    <div className="text-lg font-bold text-emerald-300">
                      {activeMetric.confusionMatrix.tp}
                    </div>
                    <div className="text-[10px] text-emerald-400">True Positive</div>
                  </div>
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                    <div className="text-lg font-bold text-amber-300">
                      {activeMetric.confusionMatrix.fn}
                    </div>
                    <div className="text-[10px] text-amber-400">False Negative</div>
                  </div>

                  <div className="text-slate-400 flex items-center justify-end pr-2">True: Non-PC</div>
                  <div className="bg-rose-500/15 border border-rose-500/40 rounded-lg p-3">
                    <div className="text-lg font-bold text-rose-300">
                      {activeMetric.confusionMatrix.fp}
                    </div>
                    <div className="text-[10px] text-rose-400">False Positive</div>
                  </div>
                  <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-lg p-3">
                    <div className="text-lg font-bold text-cyan-300">
                      {activeMetric.confusionMatrix.tn}
                    </div>
                    <div className="text-[10px] text-cyan-400">True Negative</div>
                  </div>
                </div>

                {activeMetric.classWise && (
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <div className="text-xs font-mono text-slate-400 uppercase">Class-Wise Breakdown</div>
                    <table className="w-full text-xs font-mono">
                      <thead>
                        <tr className="text-slate-400 border-b border-slate-800">
                          <th className="py-1.5 text-left">Class</th>
                          <th className="py-1.5 text-right">N</th>
                          <th className="py-1.5 text-right">Prec</th>
                          <th className="py-1.5 text-right">Rec</th>
                          <th className="py-1.5 text-right">F1</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {activeMetric.classWise.map((cw) => (
                          <tr key={cw.label}>
                            <td className="py-1.5 text-slate-200">{cw.label}</td>
                            <td className="py-1.5 text-right text-slate-400">{cw.support}</td>
                            <td className="py-1.5 text-right text-white">{fmtPct(cw.precision, 1)}</td>
                            <td className="py-1.5 text-right text-white">{fmtPct(cw.recall, 1)}</td>
                            <td className="py-1.5 text-right text-cyan-400">{fmtPct(cw.f1, 1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeMetric.rocCurve && activeMetric.rocAuc !== null && (
              <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-3">
                <div>
                  <h2 className="text-base font-bold text-white">Receiver Operating Characteristic (ROC)</h2>
                  <p className="text-xs text-slate-400">
                    Hover along the curve to inspect threshold trade-offs between recall and false alarm rate
                  </p>
                </div>
                <RocCurveChart points={activeMetric.rocCurve} auc={activeMetric.rocAuc} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cross-Mission Benchmark Overview (DR24, DR25, TESS TOI) */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">
              Cross-Mission Model Performance Summary (DR24 · DR25 · TESS TOI)
            </h2>
            <p className="text-xs text-slate-400">
              Complete held-out group-split metrics across Accuracy, Precision, Recall, F1-Score, and ROC-AUC. Click any row to inspect its Confusion Matrix &amp; ROC Curve.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700/60">
                <th className="py-2 pr-3 text-left">Dataset</th>
                <th className="py-2 px-3 text-left">Architecture</th>
                <th className="py-2 px-3 text-right">Test N</th>
                <th className="py-2 px-3 text-right">Accuracy</th>
                <th className="py-2 px-3 text-right">Precision</th>
                <th className="py-2 px-3 text-right">Recall</th>
                <th className="py-2 px-3 text-right">F1-Score</th>
                <th className="py-2 pl-3 text-right">ROC-AUC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(['dr24', 'dr25', 'tess'] as DatasetId[]).flatMap((ds) =>
                (['gbdt', 'cnn'] as ModelType[]).map((mdl) => {
                  const m = validEvaluations.find((e) => e.dataset === ds && e.model === mdl);
                  const isFocused = evalDataset === ds && evalModel === mdl;
                  return (
                    <tr
                      key={`${ds}-${mdl}`}
                      onClick={() => {
                        setEvalDataset(ds);
                        setEvalModel(mdl);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isFocused
                          ? 'bg-cyan-500/15 shadow-[inset_3px_0_0_0_#22d3ee]'
                          : 'hover:bg-slate-800/35'
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-semibold text-white whitespace-nowrap">
                        {datasetLabel(ds)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                        {mdl === 'gbdt' ? 'Gradient Boosting' : 'Two-Branch 1D CNN'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400">
                        {m ? fmtInt(m.testSamples) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-100">
                        {m ? fmtPct(m.accuracy, 2) : 'Not Run'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">
                        {m ? fmtPct(m.precision, 2) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">
                        {m ? fmtPct(m.recall, 2) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">
                        {m ? fmtPct(m.f1Score, 2) : '—'}
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-semibold ${
                          mdl === 'gbdt' ? 'text-cyan-300' : 'text-emerald-300'
                        }`}
                      >
                        {m ? fmtNum(m.rocAuc, 4) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Model Comparison & Evaluation History */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-white">
            Model Comparison ({datasetLabel(evalDataset)})
          </h2>
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700/60">
                <th className="py-2 text-left">Metric</th>
                <th className="py-2 text-right">Gradient Boosting</th>
                <th className="py-2 text-right">Two-Branch 1D CNN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {[
                {
                  label: 'Test Set Size',
                  g: latestGbdtForDataset ? `${latestGbdtForDataset.testSamples} ${signalNoun}` : 'Not Evaluated',
                  c: latestCnnForDataset ? `${latestCnnForDataset.testSamples} MAST Curves` : 'Not Evaluated',
                },
                {
                  label: 'Accuracy',
                  g: latestGbdtForDataset ? fmtPct(latestGbdtForDataset.accuracy, 1) : '—',
                  c: latestCnnForDataset ? fmtPct(latestCnnForDataset.accuracy, 1) : '—',
                },
                {
                  label: 'Precision',
                  g: latestGbdtForDataset ? fmtPct(latestGbdtForDataset.precision, 1) : '—',
                  c: latestCnnForDataset ? fmtPct(latestCnnForDataset.precision, 1) : '—',
                },
                {
                  label: 'Recall',
                  g: latestGbdtForDataset ? fmtPct(latestGbdtForDataset.recall, 1) : '—',
                  c: latestCnnForDataset ? fmtPct(latestCnnForDataset.recall, 1) : '—',
                },
                {
                  label: 'F1-Score',
                  g: latestGbdtForDataset ? fmtPct(latestGbdtForDataset.f1Score, 1) : '—',
                  c: latestCnnForDataset ? fmtPct(latestCnnForDataset.f1Score, 1) : '—',
                },
                {
                  label: 'ROC-AUC',
                  g: latestGbdtForDataset ? fmtNum(latestGbdtForDataset.rocAuc, 4) : '—',
                  c: latestCnnForDataset ? fmtNum(latestCnnForDataset.rocAuc, 4) : '—',
                },
              ].map((row) => (
                <tr key={row.label}>
                  <td className="py-2 text-slate-300">{row.label}</td>
                  <td className="py-2 text-right text-white">{row.g}</td>
                  <td className="py-2 text-right text-cyan-300">{row.c}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Scientific Metric Glossary */}
          <div className="pt-3 border-t border-slate-700/50 space-y-2 text-xs text-slate-400 leading-relaxed">
            <div><strong className="text-slate-200">Precision:</strong> Fraction of AI-predicted Planet Candidates that are genuine NASA PCs (reduces wasted telescope follow-up time).</div>
            <div><strong className="text-slate-200">Recall:</strong> Fraction of actual NASA Planet Candidates successfully recovered by the model (reduces missed worlds).</div>
            <div><strong className="text-slate-200">False Positive / False Negative:</strong> A False Positive flags an eclipsing binary or noise artifact as a planet candidate; a False Negative misses a real planetary candidate.</div>
            <div><strong className="text-slate-200">ROC-AUC:</strong> Threshold-independent probability that a randomly chosen Planet Candidate ranks higher than a Non-Candidate.</div>
          </div>
        </div>

        <div className="lg:col-span-6 glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-white">Evaluation Run History</h2>
          {validEvaluations.length === 0 ? (
            <p className="text-xs text-slate-400">No evaluation runs recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/60 max-h-[340px] overflow-y-auto">
              {validEvaluations.map((ev) => (
                <div key={ev.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-white">
                      {datasetLabel(ev.dataset)} · {ev.model === 'gbdt' ? 'Gradient Boosting' : '2-Branch 1D CNN'}
                    </div>
                    <div className="font-mono text-slate-400 mt-0.5">
                      {new Date(ev.evaluatedAt).toLocaleString()} · {ev.status}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-cyan-400">
                      AUC {fmtNum(ev.rocAuc, 3)} · Acc {fmtPct(ev.accuracy, 1)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Unique Feature 1: Planetary Case File
// ---------------------------------------------------------------------------
interface CaseFileScreenProps {
  activeRecord: ExoplanetRecord | null;
  lightCurve: LightCurveData | null;
  lightCurveLoading: boolean;
  latestPrediction: PredictionResult | null;
  existingCaseFile: InvestigationCaseFile | null;
  onSaveCaseFile: (
    rec: ExoplanetRecord,
    pred: PredictionResult | null,
    notes: string,
    status: InvestigationCaseFile['status']
  ) => Promise<void>;
  onSelectRecord: (rec: ExoplanetRecord, targetScreen?: WorkspaceScreen) => void;
  onNavigate: (screen: WorkspaceScreen) => void;
}

export const CaseFileScreen: React.FC<CaseFileScreenProps> = ({
  activeRecord,
  lightCurve,
  lightCurveLoading,
  latestPrediction,
  existingCaseFile,
  onSaveCaseFile,
  onSelectRecord,
  onNavigate,
}) => {
  const [notes, setNotes] = useState(existingCaseFile?.notes ?? '');
  const [status, setStatus] = useState<InvestigationCaseFile['status']>(
    existingCaseFile?.status ?? 'Open Investigation'
  );
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [evolution, setEvolution] = useState<EvolutionMatchResult | null>(null);
  const [neighbors, setNeighbors] = useState<SimilarityNeighbor[]>([]);
  const [crossSample, setCrossSample] = useState<CrossMissionComparison | null>(null);

  useEffect(() => {
    setNotes(existingCaseFile?.notes ?? '');
    setStatus(existingCaseFile?.status ?? 'Open Investigation');
    setSavedFlag(false);
  }, [activeRecord?.uid, existingCaseFile?.updatedAt]);

  useEffect(() => {
    if (!activeRecord) return;
    let cancelled = false;
    // Load linked Evolution Tracker, Similarity Search, and Cross-Mission summary
    if (activeRecord.mission === 'Kepler') {
      fetch(`/api/evolution/${encodeURIComponent(activeRecord.uid)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d) setEvolution(d);
        })
        .catch(() => {});
    } else {
      setEvolution(null);
    }

    fetch(`/api/similarity/${encodeURIComponent(activeRecord.uid)}?limit=4`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.neighbors) setNeighbors(d.neighbors);
      })
      .catch(() => {});

    const oppositeSample =
      activeRecord.mission === 'Kepler' ? 'tess:307210830:175.01' : 'dr24:11446443:1';
    fetch(
      `/api/cross-mission/compare?uid1=${encodeURIComponent(activeRecord.uid)}&uid2=${encodeURIComponent(oppositeSample)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d) setCrossSample(d);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeRecord?.uid]);

  if (!activeRecord) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center space-y-4">
        <FolderOpen className="w-8 h-8 text-cyan-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">No Planetary Case File Open</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Select an astronomical signal from Dataset Explorer to open its unified Planetary Case File.
        </p>
        <button
          onClick={() => onNavigate('explorer')}
          className="btn-glow px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm"
        >
          Open Dataset Explorer
        </button>
      </div>
    );
  }

  const pred =
    latestPrediction?.uid === activeRecord.uid
      ? latestPrediction
      : existingCaseFile?.latestPrediction ?? null;
  const tone = getDispositionTone(activeRecord.nativeDisposition);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            Unified Planetary Case File · {existingCaseFile?.caseId ?? `PL-${activeRecord.uid.toUpperCase()}`}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            {activeRecord.signalId}
            {activeRecord.keplerName && (
              <span className="text-emerald-400 font-normal text-xl ml-2">
                ({activeRecord.keplerName})
              </span>
            )}
          </h1>
          <div className="text-xs font-mono text-slate-400 mt-1">
            {activeRecord.mission} Mission · {activeRecord.datasetRelease} · Target ID {activeRecord.targetId}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate('report')}
            className="btn-glow inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Generate Scientific Report
          </button>
        </div>
      </div>

      {/* Quick Module Navigation Links preserving active record context */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { screen: 'lightcurve' as WorkspaceScreen, label: 'Light Curve Analyzer', icon: Activity },
          { screen: 'prediction' as WorkspaceScreen, label: 'Exoplanet Prediction', icon: Sparkles },
          { screen: 'explainable' as WorkspaceScreen, label: 'Explainable AI', icon: BarChart3 },
          { screen: 'evolution' as WorkspaceScreen, label: 'Evolution Tracker', icon: GitCompare },
          { screen: 'crossmission' as WorkspaceScreen, label: 'Cross-Mission Explorer', icon: ExternalLink },
          { screen: 'similarity' as WorkspaceScreen, label: 'Similarity Search', icon: Compass },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.screen}
              onClick={() => onNavigate(item.screen)}
              className="btn-glass inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-slate-200 whitespace-nowrap"
            >
              <Icon className="w-3.5 h-3.5 text-cyan-400" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Primary Classification & Telemetry Grid */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-5">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div>
              <div className="text-xs font-mono text-slate-400">NASA Source Disposition</div>
              <div className={`text-lg font-mono font-bold mt-1 ${tone.text}`}>
                {tone.symbol} {activeRecord.nativeDisposition}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {activeRecord.nativeDispositionLabel}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-700/50">
              <div className="text-xs font-mono text-slate-400">PlanetryLens AI Prediction</div>
              {pred ? (
                <div className="mt-1 space-y-1">
                  <div
                    className={`text-lg font-bold ${
                      pred.predictedClass === 'Planet Candidate'
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {pred.predictedClass} ({(pred.probabilityCandidate * 100).toFixed(1)}%)
                  </div>
                  <div className="text-xs text-slate-300">{pred.modelName}</div>
                  <div className="text-[11px] font-mono text-amber-300">{pred.validationStatus}</div>
                </div>
              ) : (
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-xs text-slate-400">No AI triage executed yet</span>
                  <button
                    onClick={() => onNavigate('prediction')}
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-medium transition-colors"
                  >
                    Run Prediction →
                  </button>
                </div>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-700/50 text-xs">
              <div>
                <dt className="text-slate-400">Period</dt>
                <dd className="font-mono text-white mt-0.5">{fmtNum(activeRecord.periodDays, 5)} d</dd>
              </div>
              <div>
                <dt className="text-slate-400">Duration</dt>
                <dd className="font-mono text-white mt-0.5">{fmtNum(activeRecord.durationHours, 3)} hr</dd>
              </div>
              <div>
                <dt className="text-slate-400">Depth</dt>
                <dd className="font-mono text-white mt-0.5">{fmtNum(activeRecord.depthPpm, 1)} ppm</dd>
              </div>
              <div>
                <dt className="text-slate-400">Radius</dt>
                <dd className="font-mono text-white mt-0.5">{fmtNum(activeRecord.planetRadiusRe, 2)} R⊕</dd>
              </div>
              <div>
                <dt className="text-slate-400">Host Teff</dt>
                <dd className="font-mono text-white mt-0.5">{fmtNum(activeRecord.stellarTeffK, 0)} K</dd>
              </div>
              <div>
                <dt className="text-slate-400">Eq. Temp</dt>
                <dd className="font-mono text-white mt-0.5">{fmtNum(activeRecord.equilibriumTempK, 0)} K</dd>
              </div>
            </dl>

            <div className="pt-3 border-t border-slate-700/50 flex items-center justify-between text-xs">
              <a
                href={activeRecord.nasaArchiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                NASA Archive <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={activeRecord.mastUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                MAST DV <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Investigator Notes & Status Persistence */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="text-xs font-mono text-slate-400 uppercase">
              Investigation Notes &amp; Status
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as InvestigationCaseFile['status'])}
              className="w-full glass-inset focus:border-cyan-400/70 rounded-xl px-3 py-2 text-xs text-white outline-none transition-colors"
            >
              <option value="Open Investigation" className="bg-slate-900">Open Investigation</option>
              <option value="Awaiting Follow-up" className="bg-slate-900">Awaiting Follow-up</option>
              <option value="Archived" className="bg-slate-900">Archived</option>
            </select>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record scientific observations, odd/even depth checks, centroid notes, or follow-up priorities…"
              className="w-full glass-inset focus:border-cyan-400/70 rounded-xl p-3 text-xs text-slate-200 outline-none resize-y transition-colors"
            />
            <button
              onClick={async () => {
                setSaving(true);
                await onSaveCaseFile(activeRecord, pred, notes, status);
                setSaving(false);
                setSavedFlag(true);
              }}
              disabled={saving}
              className="btn-glass w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-white"
            >
              <Save className="w-3.5 h-3.5 text-cyan-400" />
              {saving ? 'Saving Case File…' : savedFlag ? 'Case File Saved' : 'Save Notes & Status'}
            </button>
          </div>
        </div>

        {/* Light Curve + Cross-Module Intelligence */}
        <div className="lg:col-span-8 space-y-6">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">MAST Light Curve Photometry</h2>
              <button
                onClick={() => onNavigate('lightcurve')}
                className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                Full Analyzer →
              </button>
            </div>
            {lightCurveLoading ? (
              <div className="h-[260px] glass-inset rounded-xl flex flex-col items-center justify-center gap-3 text-xs font-mono text-slate-300">
                <span className="w-8 h-8 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner" />
                <span>Loading MAST light curve…</span>
              </div>
            ) : lightCurve?.available ? (
              <LightCurveChart
                mode="raw"
                rawSeries={lightCurve.rawSeries}
                globalView2001={lightCurve.globalView2001}
                localView201={lightCurve.localView201}
                height={260}
              />
            ) : (
              <div className="h-[220px] flex items-center justify-center text-center p-4 glass-inset rounded-xl text-xs text-slate-400">
                {lightCurve?.unavailableReason ?? 'Light curve product unavailable for this record.'}
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Evolution Tracker Summary */}
            <div className="glass-panel glass-card-hover rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">DR24 vs DR25 Evolution</h3>
                <button
                  onClick={() => onNavigate('evolution')}
                  className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  Open Tracker →
                </button>
              </div>
              {evolution ? (
                evolution.verifiedMatch ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="font-mono text-emerald-400">
                      {evolution.classificationTransition}
                    </div>
                    <p className="text-slate-300 leading-relaxed">{evolution.explanation}</p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">{evolution.explanation}</p>
                )
              ) : (
                <p className="text-xs text-slate-400">
                  DR24–DR25 release comparison applies to Kepler KIC targets.
                </p>
              )}
            </div>

            {/* Cross-Mission Context */}
            <div className="glass-panel glass-card-hover rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Cross-Mission Comparison</h3>
                <button
                  onClick={() => onNavigate('crossmission')}
                  className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  Explore Missions →
                </button>
              </div>
              {crossSample ? (
                <div className="space-y-1.5 text-xs">
                  <div className="font-mono text-slate-300">
                    Compared against {crossSample.secondary.signalId} ({crossSample.secondary.mission})
                  </div>
                  <p className="text-slate-400 leading-relaxed">{crossSample.verificationNote}</p>
                </div>
              ) : (
                <div className="h-10 rounded-lg glass-shimmer" />
              )}
            </div>
          </div>

          {/* Similar Candidate Signals */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Nearest Morphological Neighbors</h3>
              <button
                onClick={() => onNavigate('similarity')}
                className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                Full Similarity Search →
              </button>
            </div>
            {neighbors.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-3">
                {neighbors.map((n) => (
                  <div
                    key={n.record.uid}
                    className="glass-inset glass-card-hover rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{n.record.signalId}</div>
                      <div className="font-mono text-slate-400">
                        {datasetLabel(n.record.dataset)} · NASA: {n.record.nativeDisposition} · Sim{' '}
                        {(n.similarityScore * 100).toFixed(1)}%
                      </div>
                    </div>
                    <button
                      onClick={() => onSelectRecord(n.record, 'casefile')}
                      className="btn-glass px-2.5 py-1 rounded-lg text-cyan-300 shrink-0"
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Computing z-score parameter neighbors across DR24, DR25, and TESS…
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
