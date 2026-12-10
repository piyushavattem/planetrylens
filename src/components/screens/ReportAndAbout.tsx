import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, ExternalLink, FileSpreadsheet, FileText, FolderOpen } from 'lucide-react';
import type {
  CrossMissionComparison,
  EvolutionMatchResult,
  ExoplanetRecord,
  InvestigationCaseFile,
  LightCurveData,
  PredictionResult,
  SimilarityNeighbor,
  WorkspaceScreen,
} from '../../types';
import { fmtNum } from '../../utils/formatters';
import { LightCurveChart } from '../ScientificCharts';

// ---------------------------------------------------------------------------
// Unique Feature 6: Scientific Investigation Report (18 Sections + PDF + CSV)
// ---------------------------------------------------------------------------
interface ScientificReportProps {
  activeRecord: ExoplanetRecord | null;
  lightCurve: LightCurveData | null;
  latestPrediction: PredictionResult | null;
  existingCaseFile: InvestigationCaseFile | null;
  onNavigate: (screen: WorkspaceScreen) => void;
}

export const ScientificReportScreen: React.FC<ScientificReportProps> = ({
  activeRecord,
  lightCurve,
  latestPrediction,
  existingCaseFile,
  onNavigate,
}) => {
  const [evolution, setEvolution] = useState<EvolutionMatchResult | null>(null);
  const [cross, setCross] = useState<CrossMissionComparison | null>(null);
  const [neighbors, setNeighbors] = useState<SimilarityNeighbor[]>([]);
  const [loadingContext, setLoadingContext] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (!activeRecord) return;
    let cancelled = false;
    setLoadingContext(true);

    const opposite =
      activeRecord.mission === 'Kepler' ? 'tess:307210830:175.01' : 'dr24:11446443:1';

    Promise.all([
      activeRecord.mission === 'Kepler'
        ? fetch(`/api/evolution/${encodeURIComponent(activeRecord.uid)}`).then((r) =>
            r.ok ? r.json() : null
          )
        : Promise.resolve(null),
      fetch(
        `/api/cross-mission/compare?uid1=${encodeURIComponent(activeRecord.uid)}&uid2=${encodeURIComponent(opposite)}`
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/similarity/${encodeURIComponent(activeRecord.uid)}?limit=5`).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([ev, cr, sim]) => {
        if (!cancelled) {
          setEvolution(ev);
          setCross(cr);
          setNeighbors(sim?.neighbors ?? []);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingContext(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeRecord?.uid]);

  if (!activeRecord) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center space-y-4">
        <FileText className="w-8 h-8 text-cyan-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">No Case File Selected for Reporting</h2>
        <button
          onClick={() => onNavigate('explorer')}
          className="btn-glow px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm"
        >
          Select Target in Dataset Explorer
        </button>
      </div>
    );
  }

  const pred =
    latestPrediction?.uid === activeRecord.uid
      ? latestPrediction
      : existingCaseFile?.latestPrediction ?? null;
  const investigationId =
    existingCaseFile?.caseId ?? `PL-${activeRecord.uid.replace(/[^a-zA-Z0-9]/g, '-').toUpperCase()}`;

  const handleDownloadPdf = () => {
    setExportingPdf(true);
    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      let y = 46;

      const addLine = (
        text: string,
        size = 10,
        bold = false,
        color: [number, number, number] = [30, 41, 59]
      ) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(size);
        doc.setTextColor(...color);
        const lines = doc.splitTextToSize(text, pageW - 88);
        for (const l of lines) {
          if (y > 775) {
            doc.addPage();
            y = 46;
          }
          doc.text(l, 44, y);
          y += size + 5;
        }
      };

      const addHeading = (num: string, title: string) => {
        y += 6;
        if (y > 755) {
          doc.addPage();
          y = 46;
        }
        addLine(`${num}. ${title}`, 12, true, [14, 116, 144]);
      };

      addLine('PlanetryLens Scientific Investigation Report', 17, true, [15, 23, 42]);
      addLine('Discovering Hidden Worlds Through Artificial Intelligence', 10, false, [100, 116, 139]);
      y += 6;

      addHeading('1-2', 'Investigation & Target Identifiers');
      addLine(`Investigation ID: ${investigationId}`);
      addLine(`Target ID: ${activeRecord.targetId} | Signal ID: ${activeRecord.signalId}`);
      addLine(`Generated: ${new Date().toISOString()}`);

      addHeading('3-6', 'NASA Source Provenance & Official Classification');
      addLine(`Source Mission: ${activeRecord.mission}`);
      addLine(`Dataset & Release: ${activeRecord.datasetRelease} (${activeRecord.sourceTable})`);
      addLine(
        `Official NASA Classification: ${activeRecord.nativeDisposition} - ${activeRecord.nativeDispositionLabel}`
      );

      addHeading('7', 'Astronomical Parameters');
      addLine(
        `Orbital Period: ${fmtNum(activeRecord.periodDays, 5)} days | Transit Duration: ${fmtNum(
          activeRecord.durationHours,
          3
        )} hrs | Transit Depth: ${fmtNum(activeRecord.depthPpm, 1)} ppm`
      );
      addLine(
        `Planet Radius: ${fmtNum(activeRecord.planetRadiusRe, 2)} R_earth | Stellar Teff: ${fmtNum(
          activeRecord.stellarTeffK,
          0
        )} K | Stellar Radius: ${fmtNum(activeRecord.stellarRadiusRs, 3)} R_sun`
      );

      addHeading('8', 'MAST Light Curve Photometry');
      if (lightCurve?.available && lightCurve.localView201.length > 0) {
        addLine(
          `Source: ${lightCurve.mastDvFile} (${lightCurve.rawPointCount} cadences, 201-bin local transit preview rendered below)`
        );
        if (y > 650) {
          doc.addPage();
          y = 46;
        }
        const boxX = 44;
        const boxY = y + 4;
        const boxW = pageW - 88;
        const boxH = 88;
        doc.setDrawColor(203, 213, 225);
        doc.rect(boxX, boxY, boxW, boxH);
        const vals = lightCurve.localView201;
        const minV = Math.min(...vals);
        const maxV = Math.max(...vals);
        const span = Math.max(1e-5, maxV - minV);
        doc.setDrawColor(8, 145, 178);
        doc.setLineWidth(1.1);
        for (let i = 1; i < vals.length; i++) {
          const x1 = boxX + ((i - 1) / (vals.length - 1)) * boxW;
          const y1 = boxY + boxH - 8 - ((vals[i - 1] - minV) / span) * (boxH - 16);
          const x2 = boxX + (i / (vals.length - 1)) * boxW;
          const y2 = boxY + boxH - 8 - ((vals[i] - minV) / span) * (boxH - 16);
          doc.line(x1, y1, x2, y2);
        }
        y = boxY + boxH + 16;
      } else {
        addLine(lightCurve?.unavailableReason ?? 'MAST DV light curve unavailable for this signal.');
      }

      addHeading('9-11', 'PlanetryLens AI Prediction & Validation Status');
      if (pred) {
        addLine(
          `AI Predicted Class: ${pred.predictedClass} (Probability: ${(
            pred.probabilityCandidate * 100
          ).toFixed(1)}%)`
        );
        addLine(`Model Architecture: ${pred.modelName}`);
        addLine(`Validation Status: ${pred.validationStatus}`);
        if (pred.validationWarning) addLine(`Validation Warning: ${pred.validationWarning}`);
      } else {
        addLine('No AI prediction executed yet for this signal.');
      }

      addHeading('12', 'Explainable AI Findings');
      addLine(pred ? pred.explanationSummary : 'Not computed.');

      addHeading('13', 'DR24 vs DR25 Evolution Tracker');
      addLine(
        evolution?.verifiedMatch
          ? `${evolution.classificationTransition} - ${evolution.explanation}`
          : evolution?.explanation ?? 'Not applicable or verified DR24-DR25 match unavailable.'
      );

      addHeading('14', 'Cross-Mission Comparison');
      addLine(cross ? cross.verificationNote : 'Not evaluated.');

      addHeading('15', 'Candidate Similarity Search Findings');
      if (neighbors.length > 0) {
        for (const n of neighbors.slice(0, 4)) {
          addLine(
            `- ${n.record.signalId} (${n.record.mission}, NASA: ${n.record.nativeDisposition}) - Similarity ${(
              n.similarityScore * 100
            ).toFixed(1)}%`
          );
        }
      } else {
        addLine('No similarity neighbors computed.');
      }

      addHeading('16', 'Investigator Notes');
      addLine(existingCaseFile?.notes?.trim() ? existingCaseFile.notes : 'No investigator notes recorded.');

      addHeading('17', 'Official NASA Source Links');
      addLine(`NASA Exoplanet Archive: ${activeRecord.nasaArchiveUrl}`);
      addLine(`MAST Exo.MAST: ${activeRecord.mastUrl}`);

      addHeading('18', 'Limitations & Scientific Disclaimer');
      addLine(
        'An AI-generated Planet Candidate classification is a statistical triage signal, not a confirmed astronomical discovery. Official NASA catalog classifications are distinct from PlanetryLens AI outputs.'
      );

      doc.save(`PlanetryLens_Report_${activeRecord.targetId}.pdf`);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportCsv = () => {
    const rows: string[][] = [
      ['Field', 'Value'],
      ['Investigation ID', investigationId],
      ['Target ID', activeRecord.targetId],
      ['Signal ID', activeRecord.signalId],
      ['Mission', activeRecord.mission],
      ['Dataset Release', activeRecord.datasetRelease],
      ['NASA Native Disposition', activeRecord.nativeDisposition],
      ['NASA Disposition Meaning', activeRecord.nativeDispositionLabel],
      ['Orbital Period (days)', fmtNum(activeRecord.periodDays, 6, '')],
      ['Transit Duration (hours)', fmtNum(activeRecord.durationHours, 4, '')],
      ['Transit Depth (ppm)', fmtNum(activeRecord.depthPpm, 2, '')],
      ['Planet Radius (R_earth)', fmtNum(activeRecord.planetRadiusRe, 3, '')],
      ['Stellar Teff (K)', fmtNum(activeRecord.stellarTeffK, 1, '')],
      ['AI Model', pred?.modelName ?? 'Not Run'],
      ['AI Predicted Class', pred?.predictedClass ?? 'Not Run'],
      ['AI Candidate Probability', pred ? pred.probabilityCandidate.toFixed(4) : ''],
      ['Model Validation Status', pred?.validationStatus ?? 'Not Run'],
      ['Evolution Match', evolution?.verifiedMatch ? evolution.classificationTransition ?? '' : 'Unavailable'],
      ['Investigator Notes', (existingCaseFile?.notes ?? '').replace(/\n/g, ' ')],
      ['NASA Archive URL', activeRecord.nasaArchiveUrl],
      ['MAST URL', activeRecord.mastUrl],
    ];
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PlanetryLens_${activeRecord.targetId}_Report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
        <div>
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            Reproducible Investigation Dossier
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
            Scientific Investigation Report
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadPdf}
            disabled={loadingContext || exportingPdf}
            className="btn-glow inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs disabled:opacity-50 whitespace-nowrap"
          >
            {exportingPdf ? (
              <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-950/30 border-t-slate-950 orbital-spinner" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {exportingPdf ? 'Building PDF…' : 'Download PDF'}
          </button>
          <button
            onClick={handleExportCsv}
            disabled={loadingContext}
            className="btn-glass inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs text-slate-200 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            Export CSV
          </button>
          <button
            onClick={() => onNavigate('casefile')}
            className="btn-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs text-slate-300 hover:text-white whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
            Case File
          </button>
        </div>
      </div>

      {loadingContext && (
        <div className="glass-panel rounded-2xl p-4 flex items-center gap-3 text-xs font-mono text-cyan-300">
          <span className="w-4 h-4 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 orbital-spinner shrink-0" />
          <span>Compiling cross-module findings for {activeRecord.signalId}…</span>
          <span className="ml-auto w-24 h-2 rounded-full glass-shimmer" />
        </div>
      )}

      {/* Structured 18-Section Scientific Document Preview */}
      <article className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6 text-sm text-slate-300">
        <header className="border-b border-slate-700/50 pb-5 space-y-1">
          <div className="text-xs font-mono text-cyan-400">1–2. Investigation Identifier: {investigationId}</div>
          <h2 className="text-2xl font-bold text-white">
            Exoplanet Signal Investigation: {activeRecord.signalId}
          </h2>
          <div className="text-xs font-mono text-slate-400">
            Generated {new Date().toLocaleString()} · PlanetryLens Multi-Mission Platform
          </div>
        </header>

        <section className="grid md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase text-slate-400">3–6. NASA Mission &amp; Source Classification</h3>
            <p><strong className="text-white">Target / Signal:</strong> {activeRecord.targetId} / {activeRecord.signalId}</p>
            <p><strong className="text-white">Source Mission:</strong> {activeRecord.mission}</p>
            <p><strong className="text-white">Dataset &amp; Release:</strong> {activeRecord.datasetRelease}</p>
            <p><strong className="text-white">Official NASA Disposition:</strong> {activeRecord.nativeDisposition} ({activeRecord.nativeDispositionLabel})</p>
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase text-slate-400">7. Astronomical Parameters</h3>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div>Period: {fmtNum(activeRecord.periodDays, 5)} d</div>
              <div>Duration: {fmtNum(activeRecord.durationHours, 3)} hr</div>
              <div>Depth: {fmtNum(activeRecord.depthPpm, 1)} ppm</div>
              <div>Radius: {fmtNum(activeRecord.planetRadiusRe, 2)} R⊕</div>
              <div>Stellar Teff: {fmtNum(activeRecord.stellarTeffK, 0)} K</div>
              <div>Stellar R★: {fmtNum(activeRecord.stellarRadiusRs, 3)} R☉</div>
            </div>
          </div>
        </section>

        <section className="space-y-3 border-t border-slate-700/50 pt-5">
          <h3 className="text-xs font-mono uppercase text-slate-400">8. MAST Light Curve Visualization</h3>
          {lightCurve?.available ? (
            <LightCurveChart
              mode="local"
              rawSeries={lightCurve.rawSeries}
              globalView2001={lightCurve.globalView2001}
              localView201={lightCurve.localView201}
              periodDays={lightCurve.periodDays}
              durationHours={lightCurve.durationHours}
              height={230}
            />
          ) : (
            <p className="text-xs text-slate-400">{lightCurve?.unavailableReason ?? 'Light curve unavailable.'}</p>
          )}
        </section>

        <section className="grid md:grid-cols-2 gap-6 border-t border-slate-700/50 pt-5">
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase text-slate-400">9–11. AI Prediction &amp; Validation</h3>
            {pred ? (
              <>
                <p><strong className="text-white">AI Classification:</strong> {pred.predictedClass} ({(pred.probabilityCandidate * 100).toFixed(1)}%)</p>
                <p><strong className="text-white">Model:</strong> {pred.modelName}</p>
                <p><strong className="text-white">Validation Status:</strong> {pred.validationStatus}</p>
              </>
            ) : (
              <p className="text-xs text-slate-400">No AI prediction run on this record yet.</p>
            )}
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase text-slate-400">12. Explainable AI Findings</h3>
            <p className="text-xs leading-relaxed">
              {pred ? pred.explanationSummary : 'Run Gradient Boosting or 2-Branch CNN to populate XAI findings.'}
            </p>
          </div>
        </section>

        <section className="grid md:grid-cols-2 gap-6 border-t border-slate-700/50 pt-5">
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase text-slate-400">13. DR24 vs DR25 Evolution Tracker</h3>
            <p className="text-xs leading-relaxed">
              {evolution?.verifiedMatch
                ? `${evolution.classificationTransition} — ${evolution.explanation}`
                : evolution?.explanation ?? 'Not applicable for non-Kepler records.'}
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase text-slate-400">14. Cross-Mission Comparison</h3>
            <p className="text-xs leading-relaxed">{cross?.verificationNote ?? 'Unavailable.'}</p>
          </div>
        </section>

        <section className="space-y-2 border-t border-slate-700/50 pt-5">
          <h3 className="text-xs font-mono uppercase text-slate-400">15. Candidate Similarity Search</h3>
          {neighbors.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs font-mono">
              {neighbors.map((n) => (
                <div key={n.record.uid} className="glass-inset rounded-xl p-2.5">
                  <div className="text-white">{n.record.signalId}</div>
                  <div className="text-slate-400">
                    NASA: {n.record.nativeDisposition} · Sim {(n.similarityScore * 100).toFixed(1)}%
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No similarity results available.</p>
          )}
        </section>

        <section className="space-y-2 border-t border-slate-700/50 pt-5">
          <h3 className="text-xs font-mono uppercase text-slate-400">16. Investigation Notes</h3>
          <p className="text-xs text-slate-200 whitespace-pre-wrap">
            {existingCaseFile?.notes?.trim() || 'No investigator notes saved in Planetary Case File.'}
          </p>
        </section>

        <footer className="space-y-3 border-t border-slate-700/50 pt-5 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-mono text-slate-400">17. Official Source Links:</span>
            <a href={activeRecord.nasaArchiveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-cyan-400 hover:underline">
              NASA Exoplanet Archive <ExternalLink className="w-3 h-3" />
            </a>
            <a href={activeRecord.mastUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-cyan-400 hover:underline">
              STScI Exo.MAST <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="glass-inset rounded-xl p-3.5 text-slate-400">
            <strong className="text-slate-200">18. Limitations &amp; Scientific Disclaimer:</strong>{' '}
            Official NASA mission dispositions are strictly separated from PlanetryLens AI outputs.
            An AI-predicted Planet Candidate is not a confirmed exoplanet discovery and requires
            independent astronomical follow-up.
          </div>
        </footer>
      </article>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Screen 6: About / Project Information
// ---------------------------------------------------------------------------
export const AboutScreen: React.FC = () => {
  return (
    <div className="space-y-8 max-w-5xl">
      <div className="border-b border-slate-800/70 pb-5">
        <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
          Scientific Architecture &amp; Documentation
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
          About PlanetryLens
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          An AI-Powered Exoplanet Detection and Classification System — Discovering Hidden Worlds Through Artificial Intelligence.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="glass-panel glass-card-hover rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-white">Problem Statement &amp; Objectives</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Space-based transit surveys such as NASA Kepler and TESS generate tens of thousands of
            Threshold Crossing Events (TCEs), the majority of which are eclipsing binaries, blended
            background stars, or instrumental artifacts. PlanetryLens provides an integrated,
            interpretable scientific workbench to inspect MAST light curves, run leak-free AI
            classification, track DR24–DR25 catalog evolution, and export reproducible reports.
          </p>
        </div>

        <div className="glass-panel glass-card-hover rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-white">Transit Photometry Background</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            When a planet crosses its host star&apos;s disk, observed stellar flux drops by δ ≈
            (Rₚ / R★)². Planetary transits typically exhibit flat-bottomed U-shaped profiles,
            consistent odd/even depths, and negligible secondary eclipses, whereas grazing or
            diluted eclipsing binaries frequently produce V-shaped profiles or phase-curve modulations.
          </p>
        </div>

        <div className="glass-panel glass-card-hover rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-white">6-Step Preprocessing Methodology</h2>
          <ol className="space-y-1.5 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
            <li>Clean invalid NaN cadences and clip positive &gt;5σ flare/cosmic-ray outliers.</li>
            <li>Mask in-transit orbital phase prior to baseline estimation to preserve transit depth.</li>
            <li>Flatten out-of-transit stellar variability via median baseline subtraction.</li>
            <li>Phase-fold the light curve strictly at the NASA catalog orbital period.</li>
            <li>Bin into a 2,001-point Global View across [-0.5, +0.5] phase.</li>
            <li>Bin into a 201-point Local View centered on the transit window and normalize depth to [-1, 0].</li>
          </ol>
        </div>

        <div className="glass-panel glass-card-hover rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-white">ML Architecture &amp; Leakage Prevention</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            <strong className="text-white">Gradient Boosting Baseline:</strong> Trained on Period,
            Duration, and Depth with Exact TreeSHAP log-odds explanations.{' '}
            <strong className="text-white">Two-Branch 1D CNN:</strong> Evaluates 2,001-bin Global
            and 201-bin Local light curve tensors with Integrated Gradients saliency. All splits are
            grouped strictly by <code className="font-mono text-cyan-300">kepid</code> /{' '}
            <code className="font-mono text-cyan-300">TIC</code> so multi-planet stars never leak
            between train and test splits.
          </p>
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-6 space-y-3">
        <h2 className="text-lg font-bold text-white">Technology Stack &amp; Implementation</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Reference ML &amp; astrophysical workflow grounded in Python, Pandas, NumPy, Lightkurve,
          PyTorch, scikit-learn, Matplotlib, and Streamlit research pipelines; implemented in this
          live full-stack web observatory using React, TypeScript, Tailwind CSS, Express.js, live
          NASA Exoplanet Archive TAP queries, STScI Exo.MAST DV light curve APIs, pure-TypeScript
          GBDT + TreeSHAP &amp; Two-Branch 1D CNN + Integrated Gradients engines, jsPDF reporting,
          and server-side Google Gemini integration for Orbit Assistant.
        </p>
      </div>

      <div className="glass-panel border-amber-500/35 rounded-2xl p-6 space-y-2">
        <h2 className="text-base font-bold text-amber-300">
          Limitations, Future Scope &amp; Scientific Disclaimer
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          Models are trained and evaluated independently per mission using target-ID (
          <code className="font-mono text-cyan-300">kepid</code> /{' '}
          <code className="font-mono text-cyan-300">TIC</code>) group-aware splits on Kepler
          Q1–Q17 DR24 Autovetter labels, Kepler DR25 KOI Robovetter labels, and TESS TOI TFOPWG
          dispositions. Future scope includes pixel-level centroid difference imaging and Gaia DR3
          astrometric blend scoring. An AI Planet Candidate prediction never constitutes a confirmed
          exoplanet discovery.
        </p>
      </div>
    </div>
  );
};
