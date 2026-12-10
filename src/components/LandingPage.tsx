import React from 'react';
import { ArrowRight, ExternalLink, Telescope, ShieldCheck, Layers, Sparkles } from 'lucide-react';
import type { DatasetStats } from '../types';
import { fmtInt } from '../utils/formatters';

interface LandingPageProps {
  stats: DatasetStats[];
  statsLoading: boolean;
  onEnterObservatory: (initialScreen?: 'dashboard' | 'explorer') => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  stats,
  statsLoading,
  onEnterObservatory,
}) => {
  const dr24 = stats.find((s) => s.dataset === 'dr24');
  const dr25 = stats.find((s) => s.dataset === 'dr25');
  const tess = stats.find((s) => s.dataset === 'tess');
  const totalIntegrated = stats.reduce((sum, s) => sum + s.totalRecords, 0);

  return (
    <div className="min-h-screen cosmic-canvas text-slate-100 relative">
      {/* Frosted Glass 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-400/15 bg-[#060914]/70 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 font-display hover:text-cyan-300 transition-colors"
          >
            PlanetryLens
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#science" className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              Detection Science
            </a>
            <a href="#datasets" className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              NASA Datasets
            </a>
            <a href="#capabilities" className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#provenance" className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              Provenance
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              onClick={() => onEnterObservatory('dashboard')}
              className="btn-glow px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0"
            >
              Launch Observatory
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Saturn Prominently Displayed Behind the Headline */}
      <section id="top" className="relative overflow-hidden border-b border-slate-400/15">
        <div className="relative min-h-[600px] lg:min-h-[680px] flex items-center justify-center">
          {/* Full-Bleed Crisp Saturn & Rings Backdrop */}
          <img
            src="/src/assets/images/saturn_hero_rings_1796889084341.jpg"
            alt="Realistic deep-space view of Saturn and its concentric icy ring system"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center select-none"
          />
          {/* Top/Bottom Edge Vignette & Soft Center Radial Readability Scrim (Zero Blur Over Saturn) */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#05070E]/70 via-transparent to-[#05070E]/95 pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_56%_48%_at_50%_47%,rgba(5,7,14,0.62)_0%,rgba(5,7,14,0.28)_62%,rgba(5,7,14,0.5)_100%)] pointer-events-none" />

          <div className="relative z-10 max-w-4xl mx-auto px-6 py-20 lg:py-28 w-full text-center flex flex-col items-center space-y-6">
            <p className="text-xs font-mono text-cyan-300 tracking-[0.2em] uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              Multi-Mission Exoplanet Investigation Platform
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.75rem] font-bold text-white leading-[1.08] tracking-tight text-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]">
              Discovering Hidden Worlds Through Artificial Intelligence.
            </h1>
            <p className="text-base sm:text-lg text-slate-100 leading-relaxed max-w-2xl drop-shadow-[0_2px_16px_rgba(0,0,0,0.95)]">
              PlanetryLens integrates official NASA Kepler DR24, Kepler DR25, and TESS Objects of
              Interest catalogs with MAST light curve photometry, explainable neural &amp; tree-based
              models, and reproducible scientific case files.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-3">
              <button
                onClick={() => onEnterObservatory('dashboard')}
                className="btn-glow inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm whitespace-nowrap"
              >
                Enter Investigation Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#datasets"
                className="btn-glass px-5 py-3 rounded-xl text-slate-100 hover:text-white text-sm font-medium whitespace-nowrap"
              >
                Inspect NASA Datasets
              </a>
            </div>
          </div>
        </div>

        {/* Full-Width Glass NASA Telemetry Strip */}
        <div className="border-t border-slate-400/15 bg-[#080C1A]/65 backdrop-blur-xl">
          <div className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="glass-inset rounded-xl p-4">
              <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                Integrated NASA Signals
              </div>
              {statsLoading ? (
                <div className="h-8 w-28 rounded glass-shimmer mt-2" />
              ) : (
                <div className="text-2xl sm:text-3xl font-mono font-bold text-white mt-1">
                  {fmtInt(totalIntegrated)}
                </div>
              )}
              <div className="text-xs text-slate-400 mt-1">Verified TAP catalog records</div>
            </div>
            <div className="glass-inset rounded-xl p-4">
              <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                Kepler DR24 TCE
              </div>
              {statsLoading ? (
                <div className="h-8 w-24 rounded glass-shimmer mt-2" />
              ) : (
                <div className="text-2xl sm:text-3xl font-mono font-bold text-cyan-300 mt-1">
                  {fmtInt(dr24?.totalRecords)}
                </div>
              )}
              <div className="text-xs text-slate-400 mt-1">
                {dr24
                  ? `${fmtInt(dr24.dispositionCounts.PC)} PC · ${fmtInt(dr24.dispositionCounts.AFP)} AFP · ${fmtInt(dr24.dispositionCounts.NTP)} NTP`
                  : 'Autovetter corpus'}
              </div>
            </div>
            <div className="glass-inset rounded-xl p-4">
              <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                Kepler DR25 TCE + KOI
              </div>
              {statsLoading ? (
                <div className="h-8 w-24 rounded glass-shimmer mt-2" />
              ) : (
                <div className="text-2xl sm:text-3xl font-mono font-bold text-amber-300 mt-1">
                  {fmtInt(dr25?.totalRecords)}
                </div>
              )}
              <div className="text-xs text-slate-400 mt-1">
                {dr25
                  ? `${fmtInt(dr25.dispositionCounts.CONFIRMED)} Confirmed · ${fmtInt(dr25.dispositionCounts.CANDIDATE)} Candidate`
                  : 'Robovetter joined'}
              </div>
            </div>
            <div className="glass-inset rounded-xl p-4">
              <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                TESS TOI Catalog
              </div>
              {statsLoading ? (
                <div className="h-8 w-24 rounded glass-shimmer mt-2" />
              ) : (
                <div className="text-2xl sm:text-3xl font-mono font-bold text-emerald-300 mt-1">
                  {fmtInt(tess?.totalRecords)}
                </div>
              )}
              <div className="text-xs text-slate-400 mt-1">
                {tess
                  ? `${fmtInt(tess.dispositionCounts.PC)} PC · ${fmtInt(tess.dispositionCounts.CP)} CP · ${fmtInt(tess.dispositionCounts.FP)} FP`
                  : 'TFOPWG native catalog'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Scientific Purpose & AI Transit Detection */}
      <section id="science" className="max-w-7xl mx-auto px-6 py-16 lg:py-20 border-b border-slate-400/15">
        <div className="grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 rounded-2xl overflow-hidden glass-panel glass-card-hover min-h-[280px] group">
            <img
              src="/src/assets/images/space_photometer_mission_1796889084960.jpg"
              alt="Space-based orbital photometer telescope surveying starfields"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
          </div>
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <p className="text-xs font-mono text-cyan-300 uppercase tracking-wider">
              Scientific Objective &amp; AI Methodology
            </p>
            <h2 className="text-3xl font-bold text-white tracking-tight text-balance">
              Separating True Planetary Transits from Astrophysical False Positives
            </h2>
            <p className="text-slate-300 leading-relaxed">
              Space photometers like Kepler and TESS continuously monitor hundreds of thousands of
              stars for periodic brightness dips caused by orbiting planets. However, eclipsing
              binaries, background stellar blends, and instrumental artifacts create Threshold
              Crossing Events (TCEs) that vastly outnumber real planets.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              <div className="glass-panel rounded-xl p-4">
                <h3 className="text-sm font-semibold text-white mb-1.5">
                  Two-Branch 1D CNN Photometry
                </h3>
                <p className="text-sm text-slate-300/90 leading-relaxed">
                  Processes phase-folded MAST light curves into a 2,001-bin Global View and 201-bin
                  Local Transit View, inspected via Integrated Gradients.
                </p>
              </div>
              <div className="glass-panel rounded-xl p-4">
                <h3 className="text-sm font-semibold text-white mb-1.5">
                  Gradient Boosting &amp; Exact TreeSHAP
                </h3>
                <p className="text-sm text-slate-300/90 leading-relaxed">
                  Evaluates orbital period, transit duration, and transit depth using group-aware
                  kepid splitting to eliminate target-level leakage.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* NASA Dataset Transparency Section */}
      <section id="datasets" className="max-w-7xl mx-auto px-6 py-16 lg:py-20 border-b border-slate-400/15">
        <div className="max-w-3xl mb-10">
          <p className="text-xs font-mono text-cyan-300 uppercase tracking-wider mb-2">
            NASA Dataset Transparency
          </p>
          <h2 className="text-3xl font-bold text-white tracking-tight mb-3">
            Three Official NASA Missions, Preserved Without Distortion
          </h2>
          <p className="text-slate-300 leading-relaxed">
            Every catalog record in PlanetryLens is queried directly from the NASA Exoplanet Archive
            TAP API with mission-native classifications intact. Official NASA dispositions are always
            displayed separately from PlanetryLens AI predictions.
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Card 1: Kepler DR24 */}
          <div className="glass-panel glass-card-hover rounded-2xl p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-mono text-slate-400">
                Kepler Mission · Table q1_q17_dr24_tce ·{' '}
                {dr24 ? (dr24.sourceStatus === 'live' ? 'Live TAP Synced' : 'Verified Cache') : 'Integrating'}
              </div>
              <h3 className="text-xl font-bold text-white">
                Kepler Q1–Q17 DR24 TCE Dataset
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Threshold Crossing Events from Kepler Data Release 24 with Autovetter training-set
                dispositions (PC, AFP, NTP, and UNK). Serves as a primary Kepler training and
                evaluation benchmark alongside DR25 and TESS TOI.
              </p>
              <div className="pt-3 border-t border-slate-400/15 text-xs font-mono text-slate-300 space-y-1">
                <div>Total Records: {dr24 ? fmtInt(dr24.totalRecords) : '—'}</div>
                <div>
                  PC: {dr24 ? fmtInt(dr24.dispositionCounts.PC) : '—'} · AFP:{' '}
                  {dr24 ? fmtInt(dr24.dispositionCounts.AFP) : '—'} · NTP:{' '}
                  {dr24 ? fmtInt(dr24.dispositionCounts.NTP) : '—'}
                </div>
              </div>
            </div>
            <div className="space-y-2 pt-3 border-t border-slate-400/15 text-xs">
              <a
                href="https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_TCE_docs.html"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-cyan-300 hover:text-cyan-200 transition-colors py-1"
              >
                <span>Kepler TCE Documentation</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://exoplanetarchive.ipac.caltech.edu/docs/API_tce_columns.html"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-cyan-300 hover:text-cyan-200 transition-colors py-1"
              >
                <span>Kepler TCE Column Definitions</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Card 2: Kepler DR25 */}
          <div className="glass-panel glass-card-hover rounded-2xl p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-mono text-slate-400">
                Kepler Mission · q1_q17_dr25_tce + dr25_koi ·{' '}
                {dr25 ? (dr25.sourceStatus === 'live' ? 'Live TAP Joined' : 'Verified Cache') : 'Integrating'}
              </div>
              <h3 className="text-xl font-bold text-white">
                Kepler DR25 TCE / Robovetter Dataset
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Final uniform Kepler Q1–Q17 reprocessing joined via exact KIC + TCE number to the
                DR25 KOI Robovetter catalog (CONFIRMED, CANDIDATE, FALSE POSITIVE, plus UNVETTED TCEs).
              </p>
              <div className="pt-3 border-t border-slate-400/15 text-xs font-mono text-slate-300 space-y-1">
                <div>Total Records: {dr25 ? fmtInt(dr25.totalRecords) : '—'}</div>
                <div>
                  Confirmed: {dr25 ? fmtInt(dr25.dispositionCounts.CONFIRMED) : '—'} · Candidate:{' '}
                  {dr25 ? fmtInt(dr25.dispositionCounts.CANDIDATE) : '—'} · FP:{' '}
                  {dr25 ? fmtInt(dr25.dispositionCounts['FALSE POSITIVE']) : '—'}
                </div>
              </div>
            </div>
            <div className="space-y-2 pt-3 border-t border-slate-400/15 text-xs">
              <a
                href="https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_Data_Products_Overview.html"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-cyan-300 hover:text-cyan-200 transition-colors py-1"
              >
                <span>Kepler Data Products Overview</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://exoplanetarchive.ipac.caltech.edu/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-cyan-300 hover:text-cyan-200 transition-colors py-1"
              >
                <span>NASA Exoplanet Archive</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Card 3: TESS TOI */}
          <div className="glass-panel glass-card-hover rounded-2xl p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-mono text-slate-400">
                TESS Mission · Table toi ·{' '}
                {tess ? (tess.sourceStatus === 'live' ? 'Live TAP Synced' : 'Verified Cache') : 'Integrating'}
              </div>
              <h3 className="text-xl font-bold text-white">
                TESS Objects of Interest (TOI) Catalog
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                All-sky Transiting Exoplanet Survey Satellite detections preserving native TFOPWG
                dispositions: PC, CP, KP, FP, FA, and APC without cross-mission label coercion.
              </p>
              <div className="pt-3 border-t border-slate-400/15 text-xs font-mono text-slate-300 space-y-1">
                <div>Total Records: {tess ? fmtInt(tess.totalRecords) : '—'}</div>
                <div>
                  PC: {tess ? fmtInt(tess.dispositionCounts.PC) : '—'} · CP:{' '}
                  {tess ? fmtInt(tess.dispositionCounts.CP) : '—'} · FP:{' '}
                  {tess ? fmtInt(tess.dispositionCounts.FP) : '—'} · KP:{' '}
                  {tess ? fmtInt(tess.dispositionCounts.KP) : '—'}
                </div>
              </div>
            </div>
            <div className="space-y-2 pt-3 border-t border-slate-400/15 text-xs">
              <a
                href="https://exoplanetarchive.ipac.caltech.edu/docs/API_TOI_columns.html"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-cyan-300 hover:text-cyan-200 transition-colors py-1"
              >
                <span>TESS TOI Column Definitions</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://mast.stsci.edu/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-cyan-300 hover:text-cyan-200 transition-colors py-1"
              >
                <span>MAST Archive (Light Curves)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Capabilities */}
      <section id="capabilities" className="max-w-7xl mx-auto px-6 py-16 lg:py-20 border-b border-slate-400/15">
        <div className="max-w-3xl mb-10">
          <p className="text-xs font-mono text-cyan-300 uppercase tracking-wider mb-2">
            Integrated Investigation Workflow
          </p>
          <h2 className="text-3xl font-bold text-white tracking-tight">
            From Raw Photometry to Reproducible Scientific Case Files
          </h2>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: Telescope,
              title: 'MAST Light Curve Pipeline',
              desc: 'Transit-masked flattening, period folding, 2,001-bin Global & 201-bin Local views from real MAST DV products.',
            },
            {
              icon: Sparkles,
              title: 'Explainable AI & XAI',
              desc: 'Exact TreeSHAP log-odds attributions for Gradient Boosting and Integrated Gradients saliency across 1D CNN phase bins.',
            },
            {
              icon: Layers,
              title: 'DR24–DR25 & Cross-Mission',
              desc: 'Verified identifier matching across Kepler releases, cross-mission Kepler/TESS comparisons, and z-score feature similarity search.',
            },
            {
              icon: ShieldCheck,
              title: 'Case Files & PDF Reports',
              desc: 'Unified Planetary Case Files connected to Orbit Assistant and 18-section downloadable PDF & CSV scientific reports.',
            },
          ].map((cap) => {
            const Icon = cap.icon;
            return (
              <div key={cap.title} className="glass-panel glass-card-hover rounded-2xl p-5 space-y-2.5">
                <Icon className="w-5 h-5 text-cyan-300" />
                <h3 className="text-base font-semibold text-white">{cap.title}</h3>
                <p className="text-sm text-slate-300/90 leading-relaxed">{cap.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Provenance & Footer */}
      <footer id="provenance" className="bg-[#04060D]/80 backdrop-blur-md py-12 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-sm font-semibold text-white">
              PlanetryLens · Scientific Provenance Statement
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Catalog records and DV light curves originate from the NASA Exoplanet Archive (Caltech/IPAC)
              and Mikulski Archive for Space Telescopes (STScI/MAST). PlanetryLens AI predictions represent
              statistical triage outputs, not confirmed exoplanet discoveries.
            </p>
          </div>
          <button
            onClick={() => onEnterObservatory('explorer')}
            className="btn-glow px-5 py-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0"
          >
            Explore NASA Records
          </button>
        </div>
      </footer>
    </div>
  );
};
