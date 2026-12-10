import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Compass,
  Database,
  FileText,
  FolderOpen,
  GitCompare,
  Home,
  Info,
  Layers,
  Menu,
  Sparkles,
  BrainCircuit,
  X,
  ArrowLeft,
} from 'lucide-react';
import { CandidateCelebration } from './components/CandidateCelebration';
import { LandingPage } from './components/LandingPage';
import { OrbitAssistant } from './components/OrbitAssistant';
import {
  ExplainableAiScreen,
  EvolutionTrackerScreen,
  CrossMissionScreen,
  SimilaritySearchScreen,
} from './components/screens/AdvancedFeatures';
import { DashboardScreen, DatasetExplorerScreen } from './components/screens/DashboardAndExplorer';
import {
  LightCurveAnalyzerScreen,
  PredictionScreen,
} from './components/screens/LightCurveAndPrediction';
import {
  CaseFileScreen,
  ModelPerformanceScreen,
} from './components/screens/PerformanceAndCaseFile';
import { AboutScreen, ScientificReportScreen } from './components/screens/ReportAndAbout';
import type {
  DatasetId,
  DatasetStats,
  EvaluationMetrics,
  ExoplanetRecord,
  InvestigationCaseFile,
  LightCurveData,
  PredictionResult,
  WorkspaceScreen,
} from './types';
import { datasetLabel } from './utils/formatters';

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: WorkspaceScreen; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    title: 'Core Observatory',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: Home },
      { id: 'explorer', label: 'Dataset Explorer', icon: Database },
      { id: 'lightcurve', label: 'Light Curve Analyzer', icon: Activity },
      { id: 'prediction', label: 'Exoplanet Prediction', icon: Sparkles },
      { id: 'performance', label: 'Model Performance', icon: BarChart3 },
    ],
  },
  {
    title: 'Scientific Modules',
    items: [
      { id: 'casefile', label: 'Planetary Case File', icon: FolderOpen },
      { id: 'explainable', label: 'Explainable AI', icon: BrainCircuit },
      { id: 'evolution', label: 'DR24 vs DR25 Tracker', icon: GitCompare },
      { id: 'crossmission', label: 'Cross-Mission Explorer', icon: Layers },
      { id: 'similarity', label: 'Similarity Search', icon: Compass },
      { id: 'report', label: 'Investigation Report', icon: FileText },
    ],
  },
  {
    title: 'Documentation',
    items: [{ id: 'about', label: 'About & Methodology', icon: Info }],
  },
];

export default function App() {
  const [mode, setMode] = useState<'landing' | 'workspace'>('landing');
  const [screen, setScreen] = useState<WorkspaceScreen>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [stats, setStats] = useState<DatasetStats[]>([]);
  const [statsLoading, setStatsLoading] = useState(true);
  const [featuredRecords, setFeaturedRecords] = useState<ExoplanetRecord[]>([]);
  const [investigations, setInvestigations] = useState<InvestigationCaseFile[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationMetrics[]>([]);

  // Shared investigation context across all internal modules
  const [activeDataset, setActiveDataset] = useState<DatasetId>('dr24');
  const [activeRecord, setActiveRecord] = useState<ExoplanetRecord | null>(null);
  const [lightCurve, setLightCurve] = useState<LightCurveData | null>(null);
  const [lightCurveLoading, setLightCurveLoading] = useState(false);
  const [lightCurveError, setLightCurveError] = useState<string | null>(null);
  const [latestPrediction, setLatestPrediction] = useState<PredictionResult | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);

  const loadStats = async (refresh = false) => {
    setStatsLoading(true);
    try {
      const res = await fetch(`/api/datasets/stats${refresh ? '?refresh=true' : ''}`);
      if (res.ok) {
        const json = await res.json();
        setStats(json.stats ?? []);
      }
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => {
    loadStats(false);
    fetch('/api/records/featured')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.records?.length) {
          setFeaturedRecords(d.records);
          setActiveRecord((prev) => prev ?? d.records[0]);
        }
      })
      .catch(() => {});

    fetch('/api/investigations')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.investigations) setInvestigations(d.investigations);
      })
      .catch(() => {});

    fetch('/api/ml/evaluations')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.history) setEvaluations(d.history);
      })
      .catch(() => {});
  }, []);

  // Automatically synchronize MAST light curve whenever activeRecord changes
  useEffect(() => {
    if (!activeRecord) {
      setLightCurve(null);
      return;
    }
    let cancelled = false;
    setLightCurveLoading(true);
    setLightCurveError(null);

    fetch(`/api/lightcurve/${encodeURIComponent(activeRecord.uid)}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || 'Failed to load light curve');
        return json as LightCurveData;
      })
      .then((data) => {
        if (!cancelled) setLightCurve(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setLightCurveError(err instanceof Error ? err.message : 'Light curve fetch error');
          setLightCurve(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLightCurveLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeRecord?.uid]);

  const handleSelectRecord = (rec: ExoplanetRecord, targetScreen?: WorkspaceScreen) => {
    setActiveRecord(rec);
    setActiveDataset(rec.dataset);
    if (targetScreen) {
      setScreen(targetScreen);
      setMobileNavOpen(false);
    }
  };

  const handleNavigate = (targetScreen: WorkspaceScreen, ds?: DatasetId) => {
    if (ds) setActiveDataset(ds);
    setScreen(targetScreen);
    setMobileNavOpen(false);
  };

  const handlePredictionComplete = (pred: PredictionResult) => {
    setLatestPrediction(pred);
    if (pred.predictedClass === 'Planet Candidate') {
      setShowCelebration(true);
    } else {
      setShowCelebration(false);
    }
  };

  const saveCaseFile = async (
    rec: ExoplanetRecord,
    pred: PredictionResult | null,
    notes: string,
    status: InvestigationCaseFile['status'] = 'Open Investigation'
  ) => {
    const res = await fetch('/api/investigations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: rec.uid,
        dataset: rec.dataset,
        signalId: rec.signalId,
        targetId: rec.targetId,
        status,
        notes,
        latestPrediction: pred,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.investigations) setInvestigations(json.investigations);
    }
  };

  const existingCaseFile = activeRecord
    ? investigations.find((inv) => inv.uid === activeRecord.uid) ?? null
    : null;

  if (mode === 'landing') {
    return (
      <LandingPage
        stats={stats}
        statsLoading={statsLoading}
        onEnterObservatory={(initial) => {
          setScreen(initial ?? 'dashboard');
          setMode('workspace');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen cosmic-canvas text-slate-100 flex">
      {/* Desktop Frosted Glass Sidebar Navigation */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-400/15 bg-[#070B16]/70 backdrop-blur-2xl sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-slate-400/15 flex items-center justify-between">
          <button
            onClick={() => setMode('landing')}
            className="text-lg font-bold tracking-tight text-white font-display hover:text-cyan-300 transition-colors"
          >
            PlanetryLens
          </button>
          <button
            onClick={() => setMode('landing')}
            title="Back to Public Landing Page"
            className="text-xs text-slate-400 hover:text-cyan-300 inline-flex items-center gap-1 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Home
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3 text-[11px] font-mono text-slate-400/80 uppercase tracking-wider">
                {group.title}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200 text-left ${
                      active
                        ? 'bg-cyan-400/15 text-cyan-200 border border-cyan-400/40 shadow-[0_0_20px_-6px_rgba(34,211,238,0.45)]'
                        : 'text-slate-300 hover:text-white hover:bg-slate-400/10 hover:translate-x-0.5 border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Active Investigation Context Footer */}
        <div className="p-4 border-t border-slate-400/15 bg-[#050812]/65 text-xs space-y-1.5">
          <div className="font-mono text-[10px] text-slate-400 uppercase">Active Investigation</div>
          {activeRecord ? (
            <>
              <div className="font-semibold text-white truncate">{activeRecord.signalId}</div>
              <div className="font-mono text-[11px] text-cyan-300 truncate">
                {datasetLabel(activeRecord.dataset)} · NASA: {activeRecord.nativeDisposition}
              </div>
            </>
          ) : (
            <div className="text-slate-400">No signal selected</div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-[#080D1B]/90 backdrop-blur-2xl border-r border-slate-400/20 h-full flex flex-col z-10">
            <div className="px-5 py-4 border-b border-slate-400/15 flex items-center justify-between">
              <span className="text-lg font-bold text-white font-display">PlanetryLens</span>
              <button
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.title} className="space-y-1">
                  <div className="px-3 text-[11px] font-mono text-slate-400 uppercase">
                    {group.title}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = screen === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium text-left transition-all ${
                          active
                            ? 'bg-cyan-400/15 text-cyan-200 border border-cyan-400/40'
                            : 'text-slate-300 hover:text-white hover:bg-slate-400/10'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-400/15">
              <button
                onClick={() => {
                  setMobileNavOpen(false);
                  setMode('landing');
                }}
                className="btn-glass w-full py-2 rounded-lg text-xs text-slate-200"
              >
                ← Back to Public Landing Page
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Frosted Observatory Context Ribbon */}
        <header className="sticky top-0 z-20 border-b border-slate-400/15 bg-[#060914]/65 backdrop-blur-xl px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden btn-glass p-2 rounded-lg text-slate-300 hover:text-white"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs font-mono text-slate-400 truncate">
              <span className="text-slate-500">Dataset:</span>{' '}
              <span className="text-slate-200">{datasetLabel(activeDataset)}</span>
              {activeRecord && (
                <>
                  <span className="mx-2 text-slate-600">/</span>
                  <span className="text-cyan-300">{activeRecord.signalId}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeRecord && (
              <button
                onClick={() => handleNavigate('casefile')}
                className="btn-glass px-3.5 py-1.5 rounded-lg text-xs text-slate-100 whitespace-nowrap"
              >
                Case File
              </button>
            )}
          </div>
        </header>

        <main key={screen} className="screen-enter flex-1 p-5 sm:p-8 max-w-[1400px] w-full mx-auto pb-24">
          {screen === 'dashboard' && (
            <DashboardScreen
              stats={stats}
              statsLoading={statsLoading}
              onRefreshStats={() => loadStats(true)}
              investigations={investigations}
              evaluations={evaluations}
              featuredRecords={featuredRecords}
              onSelectRecord={handleSelectRecord}
              onNavigate={handleNavigate}
            />
          )}

          {screen === 'explorer' && (
            <DatasetExplorerScreen
              dataset={activeDataset}
              onChangeDataset={setActiveDataset}
              stats={stats}
              activeRecord={activeRecord}
              onSelectRecord={handleSelectRecord}
            />
          )}

          {screen === 'lightcurve' && (
            <LightCurveAnalyzerScreen
              dataset={activeDataset}
              onChangeDataset={setActiveDataset}
              activeRecord={activeRecord}
              featuredRecords={featuredRecords}
              onSelectRecord={handleSelectRecord}
              lightCurve={lightCurve}
              lightCurveLoading={lightCurveLoading}
              lightCurveError={lightCurveError}
            />
          )}

          {screen === 'prediction' && (
            <PredictionScreen
              activeRecord={activeRecord}
              latestPrediction={latestPrediction}
              onPredictionComplete={handlePredictionComplete}
              onSaveInvestigation={(rec, pred) =>
                saveCaseFile(rec, pred, existingCaseFile?.notes ?? '')
              }
              onNavigate={handleNavigate}
            />
          )}

          {screen === 'performance' && (
            <ModelPerformanceScreen
              evaluations={evaluations}
              onEvaluationComplete={(m) => setEvaluations((prev) => [m, ...prev])}
            />
          )}

          {screen === 'casefile' && (
            <CaseFileScreen
              activeRecord={activeRecord}
              lightCurve={lightCurve}
              lightCurveLoading={lightCurveLoading}
              latestPrediction={latestPrediction}
              existingCaseFile={existingCaseFile}
              onSaveCaseFile={saveCaseFile}
              onSelectRecord={handleSelectRecord}
              onNavigate={handleNavigate}
            />
          )}

          {screen === 'explainable' && (
            <ExplainableAiScreen
              activeRecord={activeRecord}
              latestPrediction={latestPrediction}
              lightCurve={lightCurve}
              onPredictionComplete={handlePredictionComplete}
              onNavigate={handleNavigate}
            />
          )}

          {screen === 'evolution' && (
            <EvolutionTrackerScreen
              activeRecord={activeRecord}
              onSelectRecord={handleSelectRecord}
              onNavigate={handleNavigate}
            />
          )}

          {screen === 'crossmission' && (
            <CrossMissionScreen
              activeRecord={activeRecord}
              featuredRecords={featuredRecords}
              onSelectRecord={handleSelectRecord}
            />
          )}

          {screen === 'similarity' && (
            <SimilaritySearchScreen
              activeRecord={activeRecord}
              onSelectRecord={handleSelectRecord}
              onNavigate={handleNavigate}
            />
          )}

          {screen === 'report' && (
            <ScientificReportScreen
              activeRecord={activeRecord}
              lightCurve={lightCurve}
              latestPrediction={latestPrediction}
              existingCaseFile={existingCaseFile}
              onNavigate={handleNavigate}
            />
          )}

          {screen === 'about' && <AboutScreen />}
        </main>
      </div>

      {/* Floating Orbit Assistant across all internal screens */}
      <OrbitAssistant
        currentScreen={screen}
        activeDataset={activeDataset}
        activeRecord={activeRecord}
        latestPrediction={latestPrediction}
        caseNotes={existingCaseFile?.notes ?? ''}
      />

      {/* Celebratory Animation ONLY on AI Planet Candidate prediction */}
      <CandidateCelebration
        visible={showCelebration}
        signalId={activeRecord?.signalId ?? 'Target Signal'}
        probability={latestPrediction?.probabilityCandidate ?? 0.5}
        onClose={() => setShowCelebration(false)}
        onOpenCaseFile={() => {
          setShowCelebration(false);
          handleNavigate('casefile');
        }}
      />
    </div>
  );
}
