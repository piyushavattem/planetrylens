import React, { useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Activity,
  Sparkles,
  FolderOpen,
  GitCompare,
  Compass,
  AlertCircle,
} from 'lucide-react';
import type {
  DatasetId,
  DatasetStats,
  EvaluationMetrics,
  ExoplanetRecord,
  InvestigationCaseFile,
  WorkspaceScreen,
} from '../../types';
import { datasetLabel, fmtInt, fmtNum, getDispositionTone } from '../../utils/formatters';

interface DashboardProps {
  stats: DatasetStats[];
  statsLoading: boolean;
  onRefreshStats: () => void;
  investigations: InvestigationCaseFile[];
  evaluations: EvaluationMetrics[];
  featuredRecords: ExoplanetRecord[];
  onSelectRecord: (rec: ExoplanetRecord, targetScreen?: WorkspaceScreen) => void;
  onNavigate: (screen: WorkspaceScreen, dataset?: DatasetId) => void;
}

export const DashboardScreen: React.FC<DashboardProps> = ({
  stats,
  statsLoading,
  onRefreshStats,
  investigations,
  evaluations,
  featuredRecords,
  onSelectRecord,
  onNavigate,
}) => {
  const totalRecords = stats.reduce((s, d) => s + d.totalRecords, 0);
  const dr24 = stats.find((s) => s.dataset === 'dr24');
  const dr25 = stats.find((s) => s.dataset === 'dr25');
  const tess = stats.find((s) => s.dataset === 'tess');

  const evaluatedList = evaluations.filter((e) => e.status === 'Evaluated');
  const evaluatedDatasetsCount = new Set(evaluatedList.map((e) => e.dataset)).size;
  const topEval = [...evaluatedList].sort((a, b) => (b.rocAuc ?? 0) - (a.rocAuc ?? 0))[0] ?? null;
  const analyzedSignals = investigations.filter((i) => i.latestPrediction !== null).length;
  const candidatePredictions = investigations.filter(
    (i) => i.latestPrediction?.predictedClass === 'Planet Candidate'
  ).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            Observatory Overview
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Multi-Mission Investigation Dashboard
          </h1>
        </div>
        <button
          onClick={onRefreshStats}
          disabled={statsLoading}
          className="btn-glass inline-flex items-center gap-2 px-4 py-2 rounded-xl text-slate-200 text-xs font-medium disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-cyan-300 ${statsLoading ? 'orbital-spinner' : ''}`} />
          Sync NASA Archive Counts
        </button>
      </div>

      {/* Top Real-Data Metrics */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="glass-panel glass-card-hover rounded-2xl p-5">
          <div className="text-xs font-mono text-slate-400 uppercase">NASA Integrated Records</div>
          <div className="text-3xl font-mono font-bold text-white mt-2">
            {statsLoading && totalRecords === 0 ? (
              <span className="inline-block h-8 w-28 rounded-lg glass-shimmer align-middle" />
            ) : (
              fmtInt(totalRecords)
            )}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            Across Kepler DR24, DR25 &amp; TESS TOI
          </div>
        </div>

        <div className="glass-panel glass-card-hover rounded-2xl p-5">
          <div className="text-xs font-mono text-slate-400 uppercase">Saved Case Files</div>
          <div className="text-3xl font-mono font-bold text-cyan-400 mt-2">
            {fmtInt(investigations.length)}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {analyzedSignals} with AI triage · {candidatePredictions} AI Planet Candidates
          </div>
        </div>

        <div className="glass-panel glass-card-hover rounded-2xl p-5">
          <div className="text-xs font-mono text-slate-400 uppercase">Evaluated ML Benchmarks</div>
          <div className="text-xl font-semibold text-emerald-400 mt-2">
            DR24 · DR25 · TESS TOI
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {evaluatedList.length > 0
              ? `${evaluatedList.length} evaluations across ${evaluatedDatasetsCount}/3 datasets`
              : 'Run evaluation in Model Performance'}
          </div>
        </div>

        <div className="glass-panel glass-card-hover rounded-2xl p-5">
          <div className="text-xs font-mono text-slate-400 uppercase">Top Evaluated ROC-AUC</div>
          <div className="text-3xl font-mono font-bold text-amber-300 mt-2">
            {topEval?.rocAuc !== null && topEval?.rocAuc !== undefined ? fmtNum(topEval.rocAuc, 3) : '—'}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {topEval
              ? `${datasetLabel(topEval.dataset)} · ${topEval.model === 'gbdt' ? 'Gradient Boosting' : '1D CNN'}`
              : 'Native labels preserved across all missions'}
          </div>
        </div>
      </div>

      {/* Mission-Specific Dataset Statistics */}
      <div className="grid lg:grid-cols-3 gap-6">
        {[dr24, dr25, tess].map((ds, idx) => {
          if (!ds) {
            return (
              <div
                key={`ds-skel-${idx}`}
                className="glass-panel rounded-2xl p-6 space-y-4"
              >
                <div className="h-4 w-32 rounded glass-shimmer" />
                <div className="h-6 w-48 rounded glass-shimmer" />
                <div className="h-8 w-28 rounded glass-shimmer" />
                <div className="h-24 w-full rounded-xl glass-shimmer" />
              </div>
            );
          }
          const entries = Object.entries(ds.dispositionCounts).sort((a, b) => b[1] - a[1]);
          return (
            <div
              key={ds.dataset}
              className="glass-panel glass-card-hover rounded-2xl p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                  <span>{ds.mission} Mission</span>
                  <span className="text-cyan-300/90">
                    {ds.sourceStatus === 'live' ? 'Live NASA TAP' : 'Cached TAP'}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-white">{ds.name}</h2>
                <div className="text-2xl font-mono font-bold text-cyan-400">
                  {fmtInt(ds.totalRecords)}{' '}
                  <span className="text-xs text-slate-400 font-normal">records</span>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-700/50">
                  <div className="text-xs font-mono text-slate-400 mb-1">
                    Native NASA Dispositions
                  </div>
                  {entries.map(([disp, count]) => {
                    const tone = getDispositionTone(disp);
                    const pct = ds.totalRecords > 0 ? (count / ds.totalRecords) * 100 : 0;
                    return (
                      <div key={disp} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span className={tone.text}>
                            {tone.symbol} {disp}
                          </span>
                          <span className="text-slate-300">
                            {fmtInt(count)} ({pct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 glass-inset rounded overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-cyan-400/80 to-sky-400/90 rounded transition-all duration-500"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-700/50 flex items-center justify-between gap-2">
                <button
                  onClick={() => onNavigate('explorer', ds.dataset)}
                  className="btn-glass px-3.5 py-2 rounded-xl text-xs font-medium text-white whitespace-nowrap"
                >
                  Explore {datasetLabel(ds.dataset)}
                </button>
                <a
                  href={ds.officialDocUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  NASA Docs <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Featured Benchmarks & Recent Investigations */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">Verified Benchmark Signals</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Real Kepler &amp; TESS signals ready for light curve inspection and AI triage
              </p>
            </div>
            <button
              onClick={() => onNavigate('explorer')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-medium transition-colors"
            >
              Browse All Records →
            </button>
          </div>

          <div className="divide-y divide-slate-800/60">
            {featuredRecords.slice(0, 6).map((rec) => {
              const tone = getDispositionTone(rec.nativeDisposition);
              return (
                <div
                  key={rec.uid}
                  className="py-3 px-2 -mx-2 rounded-xl hover:bg-slate-800/30 transition-colors flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {rec.signalId}{' '}
                      {rec.keplerName && (
                        <span className="text-emerald-400 font-normal">· {rec.keplerName}</span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5">
                      {datasetLabel(rec.dataset)} ·{' '}
                      <span className={tone.text}>
                        {tone.symbol} NASA: {rec.nativeDisposition}
                      </span>{' '}
                      · P = {fmtNum(rec.periodDays, 3)} d · Depth = {fmtNum(rec.depthPpm, 0)} ppm
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onSelectRecord(rec, 'lightcurve')}
                      className="btn-glass px-2.5 py-1.5 rounded-lg text-xs text-slate-200 whitespace-nowrap"
                    >
                      Light Curve
                    </button>
                    <button
                      onClick={() => onSelectRecord(rec, 'casefile')}
                      className="btn-glass px-2.5 py-1.5 rounded-lg border-cyan-400/40 bg-cyan-500/15 text-xs text-cyan-200 font-medium whitespace-nowrap"
                    >
                      Case File
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">Recent Saved Investigations</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Persisted Planetary Case Files across sessions
              </p>
            </div>
          </div>

          {investigations.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-700/70 glass-inset rounded-xl">
              <FolderOpen className="w-6 h-6 text-slate-500 mx-auto" />
              <p className="text-sm text-slate-300">No investigations saved yet</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Select any NASA record in Dataset Explorer, run AI classification, and save to its
                Planetary Case File.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {investigations.slice(0, 5).map((inv) => (
                <div key={inv.uid} className="py-3 px-2 -mx-2 rounded-xl hover:bg-slate-800/30 transition-colors flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{inv.signalId}</div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5">
                      {inv.status} ·{' '}
                      {inv.latestPrediction
                        ? `AI: ${inv.latestPrediction.predictedClass} (${(
                            inv.latestPrediction.probabilityCandidate * 100
                          ).toFixed(1)}%)`
                        : 'Awaiting AI triage'}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const res = await fetch(`/api/records/${encodeURIComponent(inv.uid)}`);
                      if (res.ok) {
                        const json = (await res.json()) as { record: ExoplanetRecord };
                        onSelectRecord(json.record, 'casefile');
                      }
                    }}
                    className="btn-glass px-3 py-1.5 rounded-lg text-xs text-cyan-300 whitespace-nowrap shrink-0"
                  >
                    Open
                  </button>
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
// Screen 2: Dataset Explorer
// ---------------------------------------------------------------------------
interface DatasetExplorerProps {
  dataset: DatasetId;
  onChangeDataset: (ds: DatasetId) => void;
  stats: DatasetStats[];
  activeRecord: ExoplanetRecord | null;
  onSelectRecord: (rec: ExoplanetRecord, targetScreen?: WorkspaceScreen) => void;
}

const DISPOSITION_OPTIONS: Record<DatasetId, string[]> = {
  dr24: ['ALL', 'PC', 'AFP', 'NTP', 'UNK'],
  dr25: ['ALL', 'CONFIRMED', 'CANDIDATE', 'FALSE POSITIVE', 'UNVETTED TCE'],
  tess: ['ALL', 'PC', 'CP', 'KP', 'FP', 'FA', 'APC', 'UNASSIGNED'],
};

export const DatasetExplorerScreen: React.FC<DatasetExplorerProps> = ({
  dataset,
  onChangeDataset,
  stats,
  activeRecord,
  onSelectRecord,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [disposition, setDisposition] = useState('ALL');
  const [sortBy, setSortBy] = useState<
    'targetId' | 'periodDays' | 'durationHours' | 'depthPpm' | 'planetRadiusRe'
  >('targetId');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<ExoplanetRecord[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspected, setInspected] = useState<ExoplanetRecord | null>(activeRecord);

  const pageSize = 15;
  const dsStats = stats.find((s) => s.dataset === dataset);

  useEffect(() => {
    setDisposition('ALL');
    setPage(1);
  }, [dataset]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({
          search: appliedSearch,
          disposition,
          sortBy,
          sortDir,
          page: String(page),
          pageSize: String(pageSize),
        });
        const res = await fetch(`/api/datasets/${dataset}/records?${qs.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load NASA records');
        if (!cancelled) {
          setRecords(json.records);
          setTotalFiltered(json.totalFiltered);
          if (!inspected && json.records.length > 0) {
            setInspected(json.records[0]);
          }
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Query failed');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [dataset, appliedSearch, disposition, sortBy, sortDir, page]);

  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            Official NASA Catalog Browser
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Dataset Explorer
          </h1>
        </div>

        {/* Segmented Dataset Selector */}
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

      {/* Dataset Metadata Strip */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <div className="font-semibold text-white">{dsStats?.name ?? datasetLabel(dataset)}</div>
          <div className="font-mono text-slate-400">
            Source: {dsStats?.sourceTable} · Total Integrated: {fmtInt(dsStats?.totalRecords)} ·
            Filtered Matches: {fmtInt(totalFiltered)}
          </div>
        </div>
        <div className="text-slate-400 max-w-xl">{dsStats?.notes}</div>
      </div>

      {/* Search & Native Disposition Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setAppliedSearch(searchInput.trim());
          }}
          className="flex items-center gap-2 max-w-md w-full"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                dataset === 'tess'
                  ? 'Search TIC ID or TOI (e.g. 307210830, 175)'
                  : 'Search KIC ID, KOI, or Kepler name…'
              }
              className="w-full pl-9 pr-3 py-2 glass-inset focus:border-cyan-400/70 rounded-xl text-sm text-white placeholder:text-slate-500 outline-none transition-colors"
            />
          </div>
          <button
            type="submit"
            className="btn-glow px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-xs font-semibold text-slate-950 whitespace-nowrap"
          >
            Search
          </button>
          {appliedSearch && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setAppliedSearch('');
                setPage(1);
              }}
              className="btn-glass px-3 py-2 rounded-xl text-xs text-slate-300 hover:text-white"
            >
              Clear
            </button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {DISPOSITION_OPTIONS[dataset].map((disp) => (
            <button
              key={disp}
              onClick={() => {
                setDisposition(disp);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all whitespace-nowrap ${
                disposition === disp
                  ? 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 shadow-[0_0_16px_-4px_rgba(34,211,238,0.4)]'
                  : 'glass-inset text-slate-400 hover:text-white hover:border-cyan-400/35'
              }`}
            >
              {disp}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="backdrop-blur-md bg-rose-950/35 border border-rose-500/40 rounded-xl p-4 flex items-center gap-3 text-sm text-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Table + Record Detail Split */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-700/60 bg-[#070B16]/75 text-[11px] font-mono text-slate-400 uppercase">
                  <th className="py-3 px-4">
                    <button onClick={() => toggleSort('targetId')} className="inline-flex items-center gap-1 hover:text-white transition-colors">
                      Signal / Target <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">NASA Disposition</th>
                  <th className="py-3 px-3 text-right">
                    <button onClick={() => toggleSort('periodDays')} className="inline-flex items-center gap-1 hover:text-white transition-colors">
                      Period (d) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button onClick={() => toggleSort('durationHours')} className="inline-flex items-center gap-1 hover:text-white transition-colors">
                      Dur (hr) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button onClick={() => toggleSort('depthPpm')} className="inline-flex items-center gap-1 hover:text-white transition-colors">
                      Depth (ppm) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button onClick={() => toggleSort('planetRadiusRe')} className="inline-flex items-center gap-1 hover:text-white transition-colors">
                      Radius (R⊕) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {loading ? (
                  Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={`skel-${idx}`}>
                      <td colSpan={6} className="px-4 py-2.5">
                        <div className="h-6 rounded-lg glass-shimmer" />
                      </td>
                    </tr>
                  ))
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      No records matched your search and disposition filters.
                    </td>
                  </tr>
                ) : (
                  records.map((rec) => {
                    const tone = getDispositionTone(rec.nativeDisposition);
                    const isSelected = inspected?.uid === rec.uid;
                    return (
                      <tr
                        key={rec.uid}
                        onClick={() => {
                          setInspected(rec);
                          onSelectRecord(rec);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-cyan-500/15 shadow-[inset_3px_0_0_0_#22d3ee]'
                            : 'hover:bg-slate-800/35'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-white">{rec.signalId}</div>
                          {rec.keplerName && (
                            <div className="text-[11px] font-mono text-emerald-400">
                              {rec.keplerName}
                            </div>
                          )}
                        </td>
                        <td className={`py-3 px-3 font-mono ${tone.text}`}>
                          {tone.symbol} {rec.nativeDisposition}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-200">
                          {fmtNum(rec.periodDays, 4)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-200">
                          {fmtNum(rec.durationHours, 2)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-200">
                          {fmtNum(rec.depthPpm, 0)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-200">
                          {fmtNum(rec.planetRadiusRe, 2)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="border-t border-slate-700/60 px-4 py-3 flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono">
              Page {page} of {totalPages} · {fmtInt(totalFiltered)} records
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="btn-glass p-1.5 rounded-lg disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="btn-glass p-1.5 rounded-lg disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Selected Record Inspector & Workflow Launcher */}
        <div className="xl:col-span-4 glass-panel rounded-2xl p-5 space-y-5">
          {inspected ? (
            <>
              <div className="space-y-1 border-b border-slate-700/50 pb-4">
                <div className="text-xs font-mono text-cyan-400">
                  {inspected.mission} · {inspected.datasetRelease}
                </div>
                <h2 className="text-lg font-bold text-white">{inspected.signalId}</h2>
                <div className="text-xs font-mono text-slate-300">
                  NASA Native Disposition:{' '}
                  <span className={getDispositionTone(inspected.nativeDisposition).text}>
                    {inspected.nativeDisposition}
                  </span>
                </div>
                <div className="text-xs text-slate-400">{inspected.nativeDispositionLabel}</div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="glass-inset rounded-xl p-3">
                  <div className="text-slate-400">Orbital Period</div>
                  <div className="font-mono text-sm font-semibold text-white mt-0.5">
                    {fmtNum(inspected.periodDays, 5)} d
                  </div>
                </div>
                <div className="glass-inset rounded-xl p-3">
                  <div className="text-slate-400">Transit Duration</div>
                  <div className="font-mono text-sm font-semibold text-white mt-0.5">
                    {fmtNum(inspected.durationHours, 3)} hr
                  </div>
                </div>
                <div className="glass-inset rounded-xl p-3">
                  <div className="text-slate-400">Transit Depth</div>
                  <div className="font-mono text-sm font-semibold text-white mt-0.5">
                    {fmtNum(inspected.depthPpm, 1)} ppm
                  </div>
                </div>
                <div className="glass-inset rounded-xl p-3">
                  <div className="text-slate-400">Planet Radius</div>
                  <div className="font-mono text-sm font-semibold text-white mt-0.5">
                    {fmtNum(inspected.planetRadiusRe, 2)} R⊕
                  </div>
                </div>
                <div className="glass-inset rounded-xl p-3">
                  <div className="text-slate-400">Stellar Teff</div>
                  <div className="font-mono text-sm font-semibold text-white mt-0.5">
                    {fmtNum(inspected.stellarTeffK, 0)} K
                  </div>
                </div>
                <div className="glass-inset rounded-xl p-3">
                  <div className="text-slate-400">Stellar Radius</div>
                  <div className="font-mono text-sm font-semibold text-white mt-0.5">
                    {fmtNum(inspected.stellarRadiusRs, 3)} R☉
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  onClick={() => onSelectRecord(inspected, 'casefile')}
                  className="btn-glow w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs"
                >
                  <FolderOpen className="w-4 h-4" />
                  Open Planetary Case File
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onSelectRecord(inspected, 'lightcurve')}
                    className="btn-glass inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-200"
                  >
                    <Activity className="w-3.5 h-3.5 text-cyan-400" />
                    Light Curve
                  </button>
                  <button
                    onClick={() => onSelectRecord(inspected, 'prediction')}
                    className="btn-glass inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-200"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    AI Predict
                  </button>
                  {inspected.mission === 'Kepler' && (
                    <button
                      onClick={() => onSelectRecord(inspected, 'evolution')}
                      className="btn-glass inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-200"
                    >
                      <GitCompare className="w-3.5 h-3.5 text-amber-400" />
                      DR24 vs DR25
                    </button>
                  )}
                  <button
                    onClick={() => onSelectRecord(inspected, 'similarity')}
                    className="btn-glass inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-200"
                  >
                    <Compass className="w-3.5 h-3.5 text-emerald-400" />
                    Similarity
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-700/50 flex items-center justify-between text-xs">
                <a
                  href={inspected.nasaArchiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  NASA Archive <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={inspected.mastUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  Exo.MAST <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-slate-400">
              Select a record from the table to inspect parameters and launch analyses.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
