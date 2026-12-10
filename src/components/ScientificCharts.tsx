import React, { useMemo, useState } from 'react';
import type { LightCurvePoint, PredictionExplanationFeature } from '../types';

// ---------------------------------------------------------------------------
// Interactive Scientific Light Curve Chart (Raw, Global 2001-bin, Local 201-bin)
// Supports Integrated Gradients Saliency overlay & crosshair telemetry probe
// ---------------------------------------------------------------------------
interface LightCurveChartProps {
  mode: 'raw' | 'global' | 'local';
  rawSeries: LightCurvePoint[];
  globalView2001: number[];
  localView201: number[];
  saliency?: number[];
  durationHours?: number | null;
  periodDays?: number | null;
  height?: number;
}

export const LightCurveChart: React.FC<LightCurveChartProps> = ({
  mode,
  rawSeries,
  globalView2001,
  localView201,
  saliency,
  durationHours,
  periodDays,
  height = 340,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 920;
  const pad = { top: 24, right: 24, bottom: 42, left: 66 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const series = useMemo(() => {
    if (mode === 'global') {
      return globalView2001.map((flux, i) => ({
        x: -0.5 + i / (globalView2001.length - 1 || 1),
        y: flux,
        model: null as number | null,
        sal: saliency && saliency.length === globalView2001.length ? saliency[i] : 0,
      }));
    }
    if (mode === 'local') {
      const durPhase =
        periodDays && durationHours
          ? Math.min(0.25, Math.max(0.015, (durationHours / 24 / periodDays) * 2.5))
          : 0.05;
      return localView201.map((flux, i) => ({
        x: -durPhase + (2 * durPhase * i) / (localView201.length - 1 || 1),
        y: flux,
        model: null as number | null,
        sal: saliency && saliency.length === localView201.length ? saliency[i] : 0,
      }));
    }
    return rawSeries.map((pt) => ({
      x: pt.phase,
      y: pt.flux,
      model: pt.modelFlux ?? null,
      sal: 0,
    }));
  }, [mode, rawSeries, globalView2001, localView201, saliency, durationHours, periodDays]);

  const { xMin, xMax, yMin, yMax } = useMemo(() => {
    if (series.length === 0) return { xMin: -0.5, xMax: 0.5, yMin: -1, yMax: 0.2 };
    let minX = series[0].x;
    let maxX = series[series.length - 1].x;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of series) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (p.model !== null) {
        if (p.model < minY) minY = p.model;
        if (p.model > maxY) maxY = p.model;
      }
    }
    const ySpan = Math.max(1e-6, maxY - minY);
    return {
      xMin: minX,
      xMax: maxX === minX ? minX + 1 : maxX,
      yMin: minY - ySpan * 0.1,
      yMax: maxY + ySpan * 0.12,
    };
  }, [series]);

  const toX = (x: number) => pad.left + ((x - xMin) / (xMax - xMin)) * plotW;
  const toY = (y: number) => pad.top + ((yMax - y) / (yMax - yMin)) * plotH;

  const polylinePath = useMemo(() => {
    if (mode === 'raw' || series.length === 0) return '';
    return series
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`)
      .join(' ');
  }, [series, mode, xMin, xMax, yMin, yMax]);

  const modelPath = useMemo(() => {
    if (mode !== 'raw') return '';
    const withModel = series.filter((p) => p.model !== null);
    if (withModel.length < 2) return '';
    // Subsample model curve to 300 pts for crisp vector rendering
    const step = Math.max(1, Math.floor(withModel.length / 300));
    const sampled = withModel.filter((_, i) => i % step === 0);
    return sampled
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.x).toFixed(1)},${toY(p.model!).toFixed(1)}`)
      .join(' ');
  }, [series, mode, xMin, xMax, yMin, yMax]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + (yMax - yMin) * t);
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => xMin + (xMax - xMin) * t);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (series.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clampedX = Math.max(pad.left, Math.min(width - pad.right, relX));
    const targetPhase = xMin + ((clampedX - pad.left) / plotW) * (xMax - xMin);

    let closest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < series.length; i++) {
      const d = Math.abs(series[i].x - targetPhase);
      if (d < bestDist) {
        bestDist = d;
        closest = i;
      }
    }
    setHoverIdx(closest);
  };

  const hovered = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto cursor-crosshair overflow-visible"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Gridlines */}
        {yTicks.map((yt, i) => {
          const py = toY(yt);
          return (
            <g key={`yt-${i}`}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={py}
                y2={py}
                stroke="#1E293B"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={py + 4}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {yt.toFixed(mode === 'raw' ? 4 : 2)}
              </text>
            </g>
          );
        })}

        {xTicks.map((xt, i) => {
          const px = toX(xt);
          return (
            <g key={`xt-${i}`}>
              <line
                x1={px}
                x2={px}
                y1={pad.top}
                y2={height - pad.bottom}
                stroke="#1E293B"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={px}
                y={height - pad.bottom + 16}
                textAnchor="middle"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {xt.toFixed(3)}
              </text>
            </g>
          );
        })}

        {/* Transit center guide at phase 0.0 */}
        {xMin <= 0 && xMax >= 0 && (
          <line
            x1={toX(0)}
            x2={toX(0)}
            y1={pad.top}
            y2={height - pad.bottom}
            stroke="#06B6D4"
            strokeOpacity={0.35}
            strokeDasharray="4 4"
            strokeWidth="1"
          />
        )}

        {/* Integrated Gradients Saliency Heatmap strips when provided */}
        {saliency &&
          mode !== 'raw' &&
          series.map((p, i) => {
            if (p.sal < 0.08) return null;
            const barW = Math.max(1.5, plotW / series.length);
            return (
              <rect
                key={`sal-${i}`}
                x={toX(p.x) - barW / 2}
                y={pad.top}
                width={barW}
                height={plotH}
                fill="#F59E0B"
                fillOpacity={Math.min(0.45, p.sal * 0.48)}
              />
            );
          })}

        {/* Plot Frame */}
        <rect
          x={pad.left}
          y={pad.top}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="#334155"
          strokeWidth="1"
        />

        {/* Raw Scatter Points */}
        {mode === 'raw' &&
          series.map((p, i) => (
            <circle
              key={i}
              cx={toX(p.x)}
              cy={toY(p.y)}
              r={1.6}
              fill="#38BDF8"
              fillOpacity={0.62}
            />
          ))}

        {/* Binned Curve Line (Global 2001 / Local 201) */}
        {mode !== 'raw' && polylinePath && (
          <path d={polylinePath} fill="none" stroke="#22D3EE" strokeWidth="1.75" />
        )}

        {/* MAST Transit Model Overlay */}
        {mode === 'raw' && modelPath && (
          <path d={modelPath} fill="none" stroke="#F59E0B" strokeWidth="1.8" strokeDasharray="5 3" />
        )}

        {/* Axis Titles */}
        <text
          x={pad.left + plotW / 2}
          y={height - 6}
          textAnchor="middle"
          className="fill-slate-400 text-[11px] font-mono"
        >
          Orbital Phase (φ = 0 at Transit Midpoint)
        </text>
        <text
          x={14}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          className="fill-slate-400 text-[11px] font-mono"
        >
          {mode === 'raw' ? 'Detrended Rel. Flux' : 'Normalized Flux (Transit = -1)'}
        </text>

        {/* Crosshair HUD */}
        {hovered && (
          <g>
            <line
              x1={toX(hovered.x)}
              x2={toX(hovered.x)}
              y1={pad.top}
              y2={height - pad.bottom}
              stroke="#E2E8F0"
              strokeOpacity={0.4}
              strokeWidth="1"
            />
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={toY(hovered.y)}
              y2={toY(hovered.y)}
              stroke="#E2E8F0"
              strokeOpacity={0.25}
              strokeWidth="1"
            />
            <circle cx={toX(hovered.x)} cy={toY(hovered.y)} r={4} fill="#22D3EE" stroke="#07090E" strokeWidth={1.5} />
          </g>
        )}
      </svg>

      {hovered && (
        <div className="pointer-events-none absolute top-3 right-8 backdrop-blur-md bg-[#070B16]/85 border border-cyan-400/35 shadow-[0_8px_24px_-6px_rgba(34,211,238,0.28)] px-3 py-1.5 rounded-lg text-[11px] font-mono text-slate-200 flex items-center gap-3">
          <span>φ: {hovered.x.toFixed(5)}</span>
          <span className="text-cyan-400">Flux: {hovered.y.toFixed(5)}</span>
          {hovered.model !== null && <span className="text-amber-400">Model: {hovered.model.toFixed(5)}</span>}
          {saliency && mode !== 'raw' && <span className="text-amber-400">IG Saliency: {hovered.sal.toFixed(3)}</span>}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Interactive ROC Curve SVG
// ---------------------------------------------------------------------------
export const RocCurveChart: React.FC<{
  points: Array<{ fpr: number; tpr: number; threshold: number }>;
  auc: number;
}> = ({ points, auc }) => {
  const [hoverPt, setHoverPt] = useState<{ fpr: number; tpr: number; threshold: number } | null>(null);
  const w = 380;
  const h = 280;
  const pad = { top: 20, right: 20, bottom: 38, left: 46 };
  const pw = w - pad.left - pad.right;
  const ph = h - pad.top - pad.bottom;

  const toX = (v: number) => pad.left + v * pw;
  const toY = (v: number) => pad.top + (1 - v) * ph;

  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.fpr).toFixed(1)},${toY(p.tpr).toFixed(1)}`)
    .join(' ');
  const area = `${path} L${toX(1).toFixed(1)},${toY(0).toFixed(1)} L${toX(0).toFixed(1)},${toY(0).toFixed(1)} Z`;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={w - pad.right} y1={toY(t)} y2={toY(t)} stroke="#1E293B" strokeDasharray="3 3" />
            <line x1={toX(t)} x2={toX(t)} y1={pad.top} y2={h - pad.bottom} stroke="#1E293B" strokeDasharray="3 3" />
            <text x={pad.left - 8} y={toY(t) + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
              {t.toFixed(2)}
            </text>
            <text x={toX(t)} y={h - pad.bottom + 14} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
              {t.toFixed(2)}
            </text>
          </g>
        ))}

        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(1)}
          y2={toY(1)}
          stroke="#475569"
          strokeDasharray="4 4"
          strokeWidth="1.2"
        />
        <path d={area} fill="#06B6D4" fillOpacity={0.12} />
        <path d={path} fill="none" stroke="#22D3EE" strokeWidth="2.2" />

        {points.map((p, i) => (
          <circle
            key={i}
            cx={toX(p.fpr)}
            cy={toY(p.tpr)}
            r={3.5}
            fill="transparent"
            className="cursor-pointer hover:fill-cyan-300"
            onMouseEnter={() => setHoverPt(p)}
            onMouseLeave={() => setHoverPt(null)}
          />
        ))}

        <rect x={pad.left} y={pad.top} width={pw} height={ph} fill="none" stroke="#334155" />
        <text x={pad.left + pw / 2} y={h - 4} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
          False Positive Rate (1 − Specificity)
        </text>
        <text
          x={13}
          y={pad.top + ph / 2}
          textAnchor="middle"
          transform={`rotate(-90 13 ${pad.top + ph / 2})`}
          className="fill-slate-400 text-[10px] font-mono"
        >
          True Positive Rate (Recall)
        </text>
        <text x={w - pad.right - 8} y={h - pad.bottom - 10} textAnchor="end" className="fill-cyan-300 text-[11px] font-mono font-semibold">
          AUC = {auc.toFixed(4)}
        </text>
      </svg>

      {hoverPt && (
        <div className="mt-1 text-[11px] font-mono text-slate-300">
          Threshold {hoverPt.threshold.toFixed(2)} · TPR {(hoverPt.tpr * 100).toFixed(1)}% · FPR {(hoverPt.fpr * 100).toFixed(1)}%
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Exact TreeSHAP Attribution Chart
// ---------------------------------------------------------------------------
export const ShapAttributionChart: React.FC<{
  features: PredictionExplanationFeature[];
  baseValue: number;
  rawScore: number;
}> = ({ features, baseValue, rawScore }) => {
  const maxAbs = Math.max(0.2, ...features.map((f) => Math.abs(f.contribution)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400 border-b border-slate-700/50 pb-2">
        <span>Base Log-Odds E[f(x)]: {baseValue.toFixed(4)}</span>
        <span>Final Log-Odds f(x): {rawScore.toFixed(4)}</span>
      </div>

      <div className="space-y-3">
        {features.map((f) => {
          const pct = Math.min(100, (Math.abs(f.contribution) / maxAbs) * 100);
          const isPos = f.contribution >= 0;
          return (
            <div key={f.feature} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">
                  {f.label}{' '}
                  <span className="font-mono text-slate-400 ml-1">
                    = {f.value} {f.unit}
                  </span>
                </span>
                <span className={`font-mono font-semibold ${isPos ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {isPos ? '+' : ''}
                  {f.contribution.toFixed(4)} log-odds
                </span>
              </div>
              <div className="grid grid-cols-2 gap-0.5 glass-inset rounded-md h-5 p-0.5">
                <div className="flex justify-end items-center">
                  {!isPos && (
                    <div
                      className="h-full bg-rose-500/80 rounded-l-sm transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  )}
                </div>
                <div className="flex justify-start items-center">
                  {isPos && (
                    <div
                      className="h-full bg-emerald-500/75 rounded-r-sm transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{f.interpretation}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
