import type { ExoplanetRecord, LightCurveData, LightCurvePoint } from '../src/types.ts';
import { getRecordByUid } from './nasaService.ts';
import { readCache, writeCache } from './storage.ts';

const MAST_BASE = 'https://exo.mast.stsci.edu/api/v0.1/dvdata';
const LC_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

interface MastTableResponse {
  fields?: Array<{ colname: string; datatype: string; description?: string }>;
  data?: Array<Record<string, number | null>>;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 20000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`MAST HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function stdDev(values: number[], center: number): number {
  if (values.length < 2) return 0;
  let sumSq = 0;
  for (const v of values) {
    const d = v - center;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / (values.length - 1));
}

function binPhaseSeries(
  points: LightCurvePoint[],
  minPhase: number,
  maxPhase: number,
  numBins: number
): number[] {
  const buckets: number[][] = Array.from({ length: numBins }, () => []);
  const span = maxPhase - minPhase;
  for (const p of points) {
    if (p.phase < minPhase || p.phase > maxPhase) continue;
    const rawIdx = Math.floor(((p.phase - minPhase) / span) * numBins);
    const idx = Math.max(0, Math.min(numBins - 1, rawIdx));
    buckets[idx].push(p.flux);
  }

  const binned = buckets.map((b) => (b.length > 0 ? median(b) : Number.NaN));

  // Linearly interpolate any sparse gaps between populated phase bins
  let lastValid = -1;
  for (let i = 0; i < numBins; i++) {
    if (!Number.isNaN(binned[i])) {
      if (lastValid === -1 && i > 0) {
        for (let k = 0; k < i; k++) binned[k] = binned[i];
      } else if (lastValid >= 0 && i - lastValid > 1) {
        const startVal = binned[lastValid];
        const endVal = binned[i];
        const gap = i - lastValid;
        for (let k = lastValid + 1; k < i; k++) {
          binned[k] = startVal + ((endVal - startVal) * (k - lastValid)) / gap;
        }
      }
      lastValid = i;
    }
  }
  if (lastValid >= 0 && lastValid < numBins - 1) {
    for (let k = lastValid + 1; k < numBins; k++) binned[k] = binned[lastValid];
  }
  for (let i = 0; i < numBins; i++) {
    if (Number.isNaN(binned[i])) binned[i] = 0;
  }

  // Normalize relative to out-of-transit median (0) and transit depth minimum (-1)
  const med = median(binned);
  const shifted = binned.map((v) => v - med);
  const minVal = Math.min(...shifted);
  const scale = minVal < -1e-7 ? Math.abs(minVal) : 1;
  return shifted.map((v) => Number((v / scale).toFixed(5)));
}

function preprocessLightCurve(
  rawRows: Array<Record<string, number | null>>,
  periodDays: number,
  durationHours: number
): {
  rawSeries: LightCurvePoint[];
  globalView2001: number[];
  localView201: number[];
  clippedOutliers: number;
} {
  // 1. Extract valid phase + detrended flux points
  const valid: LightCurvePoint[] = [];
  for (const row of rawRows) {
    const phaseRaw = row.PHASE ?? row['PHASE              '];
    const fluxRaw = row.LC_DETREND ?? row['LC_DETREND         '];
    const modelRaw = row.MODEL_INIT ?? row['MODEL_INIT         '];
    if (
      typeof phaseRaw === 'number' &&
      Number.isFinite(phaseRaw) &&
      typeof fluxRaw === 'number' &&
      Number.isFinite(fluxRaw)
    ) {
      // Fold phase into [-0.5, 0.5] centered on transit at 0.0
      let phaseNorm = phaseRaw / periodDays;
      phaseNorm = ((phaseNorm + 0.5) % 1 + 1) % 1 - 0.5;
      valid.push({
        phase: phaseNorm,
        flux: fluxRaw,
        modelFlux: typeof modelRaw === 'number' && Number.isFinite(modelRaw) ? modelRaw : null,
      });
    }
  }

  // 2. Mask transit region before estimating out-of-transit baseline & sigma clipping
  const durationPhase = Math.min(0.2, Math.max(0.005, durationHours / 24 / periodDays));
  const outOfTransitFlux = valid
    .filter((p) => Math.abs(p.phase) > durationPhase * 0.75)
    .map((p) => p.flux);

  const baselineMedian = median(outOfTransitFlux.length > 10 ? outOfTransitFlux : valid.map((p) => p.flux));
  const sigma = stdDev(
    outOfTransitFlux.length > 10 ? outOfTransitFlux : valid.map((p) => p.flux),
    baselineMedian
  );

  // 3. Remove extreme positive cosmic-ray / flare outliers (> +5 sigma) and flatten baseline to 0
  const cleaned: LightCurvePoint[] = [];
  let clippedOutliers = 0;
  for (const p of valid) {
    if (sigma > 0 && p.flux - baselineMedian > 5 * sigma) {
      clippedOutliers++;
      continue;
    }
    cleaned.push({
      phase: p.phase,
      flux: p.flux - baselineMedian,
      modelFlux: p.modelFlux !== null && p.modelFlux !== undefined ? p.modelFlux - baselineMedian : null,
    });
  }

  cleaned.sort((a, b) => a.phase - b.phase);

  // 4. Create Global View (2,001 bins across full folded phase [-0.5, +0.5])
  const globalView2001 = binPhaseSeries(cleaned, -0.5, 0.5, 2001);

  // 5. Create Local View (201 bins around transit [-2.5 * durationPhase, +2.5 * durationPhase])
  const localHalfWidth = Math.min(0.25, Math.max(0.015, durationPhase * 2.5));
  const localView201 = binPhaseSeries(cleaned, -localHalfWidth, localHalfWidth, 201);

  // Downsample rawSeries to at most 1,400 points preserving transit window density for UI responsiveness
  let displayPoints = cleaned;
  if (cleaned.length > 1400) {
    const inTransit = cleaned.filter((p) => Math.abs(p.phase) <= localHalfWidth);
    const outTransit = cleaned.filter((p) => Math.abs(p.phase) > localHalfWidth);
    const step = Math.max(1, Math.floor(outTransit.length / Math.max(400, 1400 - inTransit.length)));
    const sampledOut = outTransit.filter((_, i) => i % step === 0);
    displayPoints = [...inTransit.slice(0, 900), ...sampledOut].sort((a, b) => a.phase - b.phase);
  }

  return {
    rawSeries: displayPoints.map((p) => ({
      phase: Number(p.phase.toFixed(6)),
      flux: Number(p.flux.toFixed(6)),
      modelFlux: p.modelFlux !== null && p.modelFlux !== undefined ? Number(p.modelFlux.toFixed(6)) : null,
    })),
    globalView2001,
    localView201,
    clippedOutliers,
  };
}

export async function getLightCurveForRecord(
  uid: string,
  preloadedRecord?: ExoplanetRecord
): Promise<LightCurveData> {
  const cached = readCache<LightCurveData>(`lc_v1_${uid}`, LC_CACHE_TTL_MS);
  if (cached) return cached;

  let rec: ExoplanetRecord | null = preloadedRecord ?? null;
  if (!rec) {
    try {
      rec = await getRecordByUid(uid);
    } catch {
      rec = null;
    }
  }
  if (!rec) {
    return {
      uid,
      dataset: 'dr24',
      targetId: '',
      tcePlntNum: 1,
      available: false,
      unavailableReason: 'Target record could not be found in NASA Exoplanet Archive.',
      source: 'Unavailable',
      mastUrl: 'https://mast.stsci.edu/',
      rawPointCount: 0,
      clippedOutliers: 0,
      periodDays: null,
      durationHours: null,
      depthPpm: null,
      rawSeries: [],
      globalView2001: [],
      localView201: [],
      preprocessingSteps: [],
    };
  }

  const periodDays = rec.periodDays ?? 1;
  const durationHours = rec.durationHours ?? 2;

  try {
    let tableData: MastTableResponse | null = null;
    let dvSourceLabel = '';

    if (rec.mission === 'Kepler') {
      const paddedKepid = rec.targetId.padStart(9, '0');
      const tableName = `TCE_${rec.tcePlntNum}`;
      const url = `${MAST_BASE}/kepler/${paddedKepid}/table/?tce=${rec.tcePlntNum}&table_name=${tableName}`;
      tableData = await fetchJsonWithTimeout<MastTableResponse>(url, 20000);
      dvSourceLabel = `kplr${paddedKepid}-TCE_${rec.tcePlntNum}_dvt`;
    } else {
      // TESS: query available DV TCE products first
      const tcesInfo = await fetchJsonWithTimeout<{ TCE?: string[] }>(
        `${MAST_BASE}/tess/${rec.targetId}/tces/`,
        15000
      );
      const tceEntries = tcesInfo.TCE ?? [];
      if (tceEntries.length === 0) {
        const unavailable: LightCurveData = {
          uid,
          dataset: rec.dataset,
          targetId: rec.targetId,
          tcePlntNum: rec.tcePlntNum,
          available: false,
          unavailableReason: `MAST has no Data Validation (DV) timeseries product archived for TIC ${rec.targetId} (${rec.signalId}). Many community/QLP TOIs do not have SPOC DV timeseries files.`,
          source: 'Unavailable',
          mastUrl: rec.mastUrl,
          rawPointCount: 0,
          clippedOutliers: 0,
          periodDays: rec.periodDays,
          durationHours: rec.durationHours,
          depthPpm: rec.depthPpm,
          rawSeries: [],
          globalView2001: [],
          localView201: [],
          preprocessingSteps: [],
        };
        writeCache(`lc_v1_${uid}`, unavailable);
        return unavailable;
      }

      // Pick matching TCE number or first multi-sector DV product
      const preferred =
        tceEntries.find((entry) => entry.endsWith(`TCE_${rec.tcePlntNum}`)) ?? tceEntries[0];
      const [sector, tceTag] = preferred.split(':');
      const tceNumber = tceTag?.replace('TCE_', '') ?? '1';
      const url = `${MAST_BASE}/tess/${rec.targetId}/table/?tce=${tceNumber}&sector=${encodeURIComponent(sector)}`;
      tableData = await fetchJsonWithTimeout<MastTableResponse>(url, 20000);
      dvSourceLabel = `tess_tic${rec.targetId}_${sector}_TCE_${tceNumber}`;
    }

    const rows = tableData?.data ?? [];
    if (rows.length < 30) {
      const unavailable: LightCurveData = {
        uid,
        dataset: rec.dataset,
        targetId: rec.targetId,
        tcePlntNum: rec.tcePlntNum,
        available: false,
        unavailableReason: `MAST returned insufficient photometric points (${rows.length}) for ${rec.signalId}.`,
        source: 'Unavailable',
        mastUrl: rec.mastUrl,
        rawPointCount: rows.length,
        clippedOutliers: 0,
        periodDays: rec.periodDays,
        durationHours: rec.durationHours,
        depthPpm: rec.depthPpm,
        rawSeries: [],
        globalView2001: [],
        localView201: [],
        preprocessingSteps: [],
      };
      return unavailable;
    }

    const processed = preprocessLightCurve(rows, periodDays, durationHours);
    const result: LightCurveData = {
      uid,
      dataset: rec.dataset,
      targetId: rec.targetId,
      tcePlntNum: rec.tcePlntNum,
      available: true,
      source: 'MAST DV Product',
      mastDvFile: dvSourceLabel,
      mastUrl: rec.mastUrl,
      rawPointCount: rows.length,
      clippedOutliers: processed.clippedOutliers,
      periodDays: rec.periodDays,
      durationHours: rec.durationHours,
      depthPpm: rec.depthPpm,
      rawSeries: processed.rawSeries,
      globalView2001: processed.globalView2001,
      localView201: processed.localView201,
      preprocessingSteps: [
        `1. Cleaned ${rows.length.toLocaleString()} raw MAST DV cadences and removed ${processed.clippedOutliers} positive (>5σ) flare/cosmic-ray outliers.`,
        `2. Masked in-transit phase window (|φ| ≤ ${(Math.min(0.2, Math.max(0.005, durationHours / 24 / periodDays)) * 0.75).toFixed(4)}) prior to baseline estimation.`,
        '3. Subtracted out-of-transit median baseline for zero-centered normalized relative flux.',
        `4. Phase-folded time series at orbital period P = ${periodDays.toFixed(5)} days across [-0.5, +0.5].`,
        '5. Generated Global View (2,001 uniform phase bins) preserving secondary eclipse & full-orbit context.',
        '6. Generated Local View (201 phase bins centered on transit) and scaled transit depth to [-1, 0].',
      ],
    };

    writeCache(`lc_v1_${uid}`, result);
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'MAST service unavailable';
    return {
      uid,
      dataset: rec.dataset,
      targetId: rec.targetId,
      tcePlntNum: rec.tcePlntNum,
      available: false,
      unavailableReason: `Unable to retrieve MAST DV light curve for ${rec.signalId}: ${msg}`,
      source: 'Unavailable',
      mastUrl: rec.mastUrl,
      rawPointCount: 0,
      clippedOutliers: 0,
      periodDays: rec.periodDays,
      durationHours: rec.durationHours,
      depthPpm: rec.depthPpm,
      rawSeries: [],
      globalView2001: [],
      localView201: [],
      preprocessingSteps: [],
    };
  }
}
