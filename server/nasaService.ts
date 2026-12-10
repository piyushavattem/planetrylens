import type {
  CrossMissionComparison,
  DatasetId,
  DatasetStats,
  EvolutionMatchResult,
  ExoplanetRecord,
} from '../src/types.ts';
import { readCache, writeCache } from './storage.ts';

const TAP_ENDPOINT = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync';
const STATS_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const CORPUS_CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

async function runTapQuery<T>(sql: string, timeoutMs = 15000): Promise<T[]> {
  const url = new URL(TAP_ENDPOINT);
  url.searchParams.set('query', sql);
  url.searchParams.set('format', 'json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PlanetryLens/1.0 (exoplanet-observatory)',
      },
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`NASA TAP HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    const json = (await res.json()) as T[];
    return Array.isArray(json) ? json : [];
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeSearch(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._\-\s]/g, '').trim().slice(0, 48);
}

const DR24_LABELS: Record<string, string> = {
  PC: 'Planet Candidate (Autovetter Training Set)',
  AFP: 'Astrophysical False Positive',
  NTP: 'Non-Transiting Phenomenon',
  UNK: 'Unknown / Unlabeled in DR24 Training Set',
};

const DR25_LABELS: Record<string, string> = {
  CONFIRMED: 'Confirmed Exoplanet (DR25 KOI Catalog)',
  CANDIDATE: 'Planetary Candidate (DR25 Robovetter)',
  'FALSE POSITIVE': 'False Positive (DR25 Robovetter)',
  'UNVETTED TCE': 'Unvetted DR25 TCE (No KOI Match)',
};

const TESS_LABELS: Record<string, string> = {
  PC: 'Planet Candidate (TFOPWG)',
  CP: 'Confirmed Planet (TFOPWG)',
  KP: 'Known Planet (TFOPWG)',
  FP: 'False Positive (TFOPWG)',
  FA: 'False Alarm (TFOPWG)',
  APC: 'Ambiguous Planetary Candidate (TFOPWG)',
  UNASSIGNED: 'Unassigned TFOPWG Disposition',
};

function mapDr24Row(r: Record<string, unknown>): ExoplanetRecord {
  const kepid = String(r.kepid);
  const tceNum = Number(r.tce_plnt_num ?? 1);
  const disp = String(r.av_training_set ?? 'UNK').toUpperCase();
  const paddedKepid = kepid.padStart(9, '0');
  return {
    uid: `dr24:${kepid}:${tceNum}`,
    dataset: 'dr24',
    mission: 'Kepler',
    datasetRelease: 'Kepler Q1–Q17 DR24 TCE',
    targetId: kepid,
    signalId: `KIC ${kepid} TCE-${tceNum}`,
    tcePlntNum: tceNum,
    kepoiName: null,
    keplerName: null,
    toiName: null,
    nativeDisposition: disp,
    nativeDispositionLabel: DR24_LABELS[disp] ?? disp,
    sourceTable: 'q1_q17_dr24_tce',
    periodDays: numOrNull(r.tce_period),
    durationHours: numOrNull(r.tce_duration),
    depthPpm: numOrNull(r.tce_depth),
    epochBjd: numOrNull(r.tce_time0bk),
    planetRadiusRe: numOrNull(r.tce_prad),
    modelSnr: numOrNull(r.tce_model_snr),
    impactParam: numOrNull(r.tce_impact),
    equilibriumTempK: numOrNull(r.tce_eqt),
    insolationFlux: numOrNull(r.tce_insol),
    stellarTeffK: numOrNull(r.tce_steff),
    stellarRadiusRs: numOrNull(r.tce_sradius),
    stellarLogg: numOrNull(r.tce_slogg),
    raDeg: numOrNull(r.ra),
    decDeg: numOrNull(r.dec),
    tmagOrKepmag: null,
    sectorsOrQuarters: r.tce_quarters ? String(r.tce_quarters) : null,
    dvReportPath: r.tce_datalink_dvr ? String(r.tce_datalink_dvr) : null,
    dvSummaryPath: r.tce_datalink_dvs ? String(r.tce_datalink_dvs) : null,
    nasaArchiveUrl: `https://exoplanetarchive.ipac.caltech.edu/cgi-bin/DisplayOverview/nph-DisplayOverview?objname=KIC+${kepid}&type=KEPLER_TCE_HOST`,
    mastUrl: `https://exo.mast.stsci.edu/exomast_planet.html?planet=KIC${paddedKepid}TCE${tceNum}`,
    avPredClass: r.av_pred_class ? String(r.av_pred_class) : null,
    avVfPc: numOrNull(r.av_vf_pc),
    avVfAfp: numOrNull(r.av_vf_afp),
    avVfNtp: numOrNull(r.av_vf_ntp),
  };
}

function mapDr25Row(r: Record<string, unknown>): ExoplanetRecord {
  const kepid = String(r.kepid);
  const tceNum = Number(r.tce_plnt_num ?? 1);
  const rawDisp = r.koi_disposition ? String(r.koi_disposition).toUpperCase() : 'UNVETTED TCE';
  const paddedKepid = kepid.padStart(9, '0');
  const kepoi = r.kepoi_name ? String(r.kepoi_name) : null;
  const keplerName = r.kepler_name ? String(r.kepler_name) : null;
  return {
    uid: `dr25:${kepid}:${tceNum}`,
    dataset: 'dr25',
    mission: 'Kepler',
    datasetRelease: 'Kepler Q1–Q17 DR25 TCE + KOI',
    targetId: kepid,
    signalId: kepoi ? `${kepoi} (KIC ${kepid} TCE-${tceNum})` : `KIC ${kepid} TCE-${tceNum}`,
    tcePlntNum: tceNum,
    kepoiName: kepoi,
    keplerName,
    toiName: null,
    nativeDisposition: rawDisp,
    nativeDispositionLabel: DR25_LABELS[rawDisp] ?? rawDisp,
    sourceTable: 'q1_q17_dr25_tce + q1_q17_dr25_koi',
    periodDays: numOrNull(r.tce_period),
    durationHours: numOrNull(r.tce_duration),
    depthPpm: numOrNull(r.tce_depth),
    epochBjd: numOrNull(r.tce_time0bk),
    planetRadiusRe: numOrNull(r.tce_prad),
    modelSnr: numOrNull(r.tce_model_snr),
    impactParam: numOrNull(r.tce_impact),
    equilibriumTempK: numOrNull(r.tce_eqt),
    insolationFlux: numOrNull(r.tce_insol),
    stellarTeffK: numOrNull(r.tce_steff),
    stellarRadiusRs: numOrNull(r.tce_sradius),
    stellarLogg: numOrNull(r.tce_slogg),
    raDeg: numOrNull(r.ra),
    decDeg: numOrNull(r.dec),
    tmagOrKepmag: null,
    sectorsOrQuarters: r.tce_quarters ? String(r.tce_quarters) : null,
    dvReportPath: r.tce_datalink_dvr ? String(r.tce_datalink_dvr) : null,
    dvSummaryPath: r.tce_datalink_dvs ? String(r.tce_datalink_dvs) : null,
    nasaArchiveUrl: kepoi
      ? `https://exoplanetarchive.ipac.caltech.edu/overview/${encodeURIComponent(kepoi)}`
      : `https://exoplanetarchive.ipac.caltech.edu/cgi-bin/DisplayOverview/nph-DisplayOverview?objname=KIC+${kepid}&type=KEPLER_TCE_HOST`,
    mastUrl: `https://exo.mast.stsci.edu/exomast_planet.html?planet=KIC${paddedKepid}TCE${tceNum}`,
  };
}

function mapTessRow(r: Record<string, unknown>): ExoplanetRecord {
  const tid = String(r.tid);
  const toi = String(r.toi);
  const toidisplay = r.toidisplay ? String(r.toidisplay) : `TOI-${toi}`;
  const disp = r.tfopwg_disp ? String(r.tfopwg_disp).toUpperCase() : 'UNASSIGNED';
  return {
    uid: `tess:${tid}:${toi}`,
    dataset: 'tess',
    mission: 'TESS',
    datasetRelease: 'TESS Objects of Interest (TOI) Catalog',
    targetId: tid,
    signalId: `${toidisplay} (TIC ${tid})`,
    tcePlntNum: Number(r.pl_pnum ?? 1),
    kepoiName: null,
    keplerName: null,
    toiName: toidisplay,
    nativeDisposition: disp,
    nativeDispositionLabel: TESS_LABELS[disp] ?? disp,
    sourceTable: 'toi',
    periodDays: numOrNull(r.pl_orbper),
    durationHours: numOrNull(r.pl_trandurh),
    depthPpm: numOrNull(r.pl_trandep),
    epochBjd: numOrNull(r.pl_tranmid),
    planetRadiusRe: numOrNull(r.pl_rade),
    modelSnr: null,
    impactParam: null,
    equilibriumTempK: numOrNull(r.pl_eqt),
    insolationFlux: numOrNull(r.pl_insol),
    stellarTeffK: numOrNull(r.st_teff),
    stellarRadiusRs: numOrNull(r.st_rad),
    stellarLogg: numOrNull(r.st_logg),
    raDeg: numOrNull(r.ra),
    decDeg: numOrNull(r.dec),
    tmagOrKepmag: numOrNull(r.st_tmag),
    sectorsOrQuarters: r.sectors ? String(r.sectors) : null,
    dvReportPath: null,
    dvSummaryPath: null,
    nasaArchiveUrl: `https://exoplanetarchive.ipac.caltech.edu/overview/TIC%20${tid}`,
    mastUrl: `https://exo.mast.stsci.edu/exomast_planet.html?planet=TIC%20${tid}`,
  };
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function getDatasetStats(forceRefresh = false): Promise<DatasetStats[]> {
  if (!forceRefresh) {
    const cached = readCache<DatasetStats[]>('dataset_stats', STATS_CACHE_TTL_MS);
    if (cached && cached.length === 3) {
      return cached.map((item) => ({ ...item, sourceStatus: 'cached' }));
    }
  }

  try {
    const [dr24Counts, dr25TotalRows, dr25KoiCounts, tessCounts] = await Promise.all([
      runTapQuery<{ cnt: number; av_training_set: string | null }>(
        'SELECT count(*) AS cnt, av_training_set FROM q1_q17_dr24_tce GROUP BY av_training_set'
      ),
      runTapQuery<{ cnt: number }>('SELECT count(*) AS cnt FROM q1_q17_dr25_tce'),
      runTapQuery<{ cnt: number; koi_disposition: string | null }>(
        'SELECT count(*) AS cnt, k.koi_disposition FROM q1_q17_dr25_tce t INNER JOIN q1_q17_dr25_koi k ON t.kepid = k.kepid AND t.tce_plnt_num = k.koi_tce_plnt_num GROUP BY k.koi_disposition'
      ),
      runTapQuery<{ cnt: number; tfopwg_disp: string | null }>(
        'SELECT count(*) AS cnt, tfopwg_disp FROM toi GROUP BY tfopwg_disp'
      ),
    ]);

    const now = new Date().toISOString();

    const dr24Map: Record<string, number> = {};
    let dr24Total = 0;
    for (const row of dr24Counts) {
      const k = row.av_training_set ? row.av_training_set.toUpperCase() : 'UNK';
      dr24Map[k] = (dr24Map[k] ?? 0) + Number(row.cnt);
      dr24Total += Number(row.cnt);
    }

    const dr25Total = Number(dr25TotalRows[0]?.cnt ?? 0);
    const dr25Map: Record<string, number> = {};
    let dr25Matched = 0;
    for (const row of dr25KoiCounts) {
      const k = row.koi_disposition ? row.koi_disposition.toUpperCase() : 'UNVETTED TCE';
      dr25Map[k] = (dr25Map[k] ?? 0) + Number(row.cnt);
      dr25Matched += Number(row.cnt);
    }
    if (dr25Total > dr25Matched) {
      dr25Map['UNVETTED TCE'] = dr25Total - dr25Matched;
    }

    const tessMap: Record<string, number> = {};
    let tessTotal = 0;
    for (const row of tessCounts) {
      const k = row.tfopwg_disp ? row.tfopwg_disp.toUpperCase() : 'UNASSIGNED';
      tessMap[k] = (tessMap[k] ?? 0) + Number(row.cnt);
      tessTotal += Number(row.cnt);
    }

    const stats: DatasetStats[] = [
      {
        dataset: 'dr24',
        name: 'Kepler Q1–Q17 DR24 TCE Dataset',
        mission: 'Kepler',
        sourceTable: 'q1_q17_dr24_tce',
        totalRecords: dr24Total,
        dispositionCounts: dr24Map,
        sourceStatus: 'live',
        lastSyncedAt: now,
        officialDocUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_TCE_docs.html',
        columnsDocUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/API_tce_columns.html',
        notes: `${(dr24Map.PC ?? 0) + (dr24Map.AFP ?? 0) + (dr24Map.NTP ?? 0)} labeled Autovetter training records (PC, AFP, NTP) plus ${dr24Map.UNK ?? 0} UNK TCEs.`,
      },
      {
        dataset: 'dr25',
        name: 'Kepler Q1–Q17 DR25 TCE / Robovetter Dataset',
        mission: 'Kepler',
        sourceTable: 'q1_q17_dr25_tce + q1_q17_dr25_koi',
        totalRecords: dr25Total,
        dispositionCounts: dr25Map,
        sourceStatus: 'live',
        lastSyncedAt: now,
        officialDocUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_Data_Products_Overview.html',
        columnsDocUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/API_tce_columns.html',
        notes: `Joined on kepid + tce_plnt_num = koi_tce_plnt_num (${dr25Matched} vetted KOI matches; ${dr25Map['UNVETTED TCE'] ?? 0} unvetted TCEs).`,
      },
      {
        dataset: 'tess',
        name: 'TESS Objects of Interest (TOI) Catalog',
        mission: 'TESS',
        sourceTable: 'toi',
        totalRecords: tessTotal,
        dispositionCounts: tessMap,
        sourceStatus: 'live',
        lastSyncedAt: now,
        officialDocUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/API_TOI_columns.html',
        columnsDocUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/API_TOI_columns.html',
        notes: 'Preserves native TFOPWG dispositions (PC, CP, KP, FP, FA, APC) without cross-mission relabeling.',
      },
    ];

    writeCache('dataset_stats', stats);
    return stats;
  } catch (err) {
    const stale = readCache<DatasetStats[]>('dataset_stats');
    if (stale) {
      return stale.map((item) => ({ ...item, sourceStatus: 'cached' }));
    }
    throw err;
  }
}

export interface QueryRecordsParams {
  dataset: DatasetId;
  search?: string;
  disposition?: string;
  sortBy?: 'targetId' | 'periodDays' | 'durationHours' | 'depthPpm' | 'planetRadiusRe' | 'modelSnr';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export async function queryRecords(params: QueryRecordsParams): Promise<{
  records: ExoplanetRecord[];
  totalFiltered: number;
  page: number;
  pageSize: number;
  sourceStatus: 'live' | 'cached';
}> {
  const dataset = params.dataset;
  const search = sanitizeSearch(params.search ?? '');
  const disposition = (params.disposition ?? '').trim().toUpperCase();
  const page = Math.max(1, Math.min(200, Number(params.page ?? 1)));
  const pageSize = Math.max(5, Math.min(50, Number(params.pageSize ?? 20)));
  const sortDir = params.sortDir === 'desc' ? 'DESC' : 'ASC';

  const cacheKey = `query_${dataset}_${search}_${disposition}_${params.sortBy ?? 'targetId'}_${sortDir}_${page}_${pageSize}`;
  const cached = readCache<{ records: ExoplanetRecord[]; totalFiltered: number }>(
    cacheKey,
    1000 * 60 * 15
  );
  if (cached) {
    return {
      records: cached.records,
      totalFiltered: cached.totalFiltered,
      page,
      pageSize,
      sourceStatus: 'cached',
    };
  }

  const endRow = page * pageSize;
  const startRow = endRow - pageSize;

  if (dataset === 'dr24') {
    const where: string[] = [];
    if (disposition && disposition !== 'ALL') {
      where.push(`av_training_set = '${disposition.replace(/'/g, '')}'`);
    }
    if (search) {
      const numeric = /^\d+$/.test(search);
      if (numeric) {
        where.push(`CAST(kepid AS VARCHAR(20)) LIKE '%${search}%'`);
      } else {
        where.push(`(CAST(kepid AS VARCHAR(20)) LIKE '%${search}%' OR UPPER(av_training_set) LIKE '%${search.toUpperCase()}%')`);
      }
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const sortMap: Record<string, string> = {
      targetId: 'kepid',
      periodDays: 'tce_period',
      durationHours: 'tce_duration',
      depthPpm: 'tce_depth',
      planetRadiusRe: 'tce_prad',
      modelSnr: 'tce_model_snr',
    };
    const sortCol = sortMap[params.sortBy ?? 'targetId'] ?? 'kepid';
    const orderClause = `${sortCol} ${sortDir} NULLS LAST, kepid ASC, tce_plnt_num ASC`;

    const countSql = `SELECT count(*) AS cnt FROM q1_q17_dr24_tce ${whereClause}`;
    const dataSql = `SELECT TOP ${endRow} kepid, tce_plnt_num, tce_period, tce_duration, tce_depth, tce_time0bk, tce_prad, tce_model_snr, tce_impact, tce_eqt, tce_insol, tce_steff, tce_sradius, tce_slogg, ra, dec, tce_quarters, tce_datalink_dvr, tce_datalink_dvs, av_training_set, av_pred_class, av_vf_pc, av_vf_afp, av_vf_ntp FROM q1_q17_dr24_tce ${whereClause} ORDER BY ${orderClause}`;

    const [countRows, dataRows] = await Promise.all([
      runTapQuery<{ cnt: number }>(countSql),
      runTapQuery<Record<string, unknown>>(dataSql),
    ]);

    const sliced = deduplicateRecords(dataRows.slice(startRow, endRow).map(mapDr24Row));
    const totalFiltered = Number(countRows[0]?.cnt ?? sliced.length);
    writeCache(cacheKey, { records: sliced, totalFiltered });
    return { records: sliced, totalFiltered, page, pageSize, sourceStatus: 'live' };
  }

  if (dataset === 'dr25') {
    const where: string[] = [];
    if (disposition && disposition !== 'ALL') {
      if (disposition === 'UNVETTED TCE') {
        where.push('k.koi_disposition IS NULL');
      } else {
        where.push(`k.koi_disposition = '${disposition.replace(/'/g, '')}'`);
      }
    }
    if (search) {
      const upper = search.toUpperCase();
      where.push(
        `(CAST(t.kepid AS VARCHAR(20)) LIKE '%${search}%' OR UPPER(k.kepoi_name) LIKE '%${upper}%' OR UPPER(k.kepler_name) LIKE '%${upper}%')`
      );
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const sortMap: Record<string, string> = {
      targetId: 't.kepid',
      periodDays: 't.tce_period',
      durationHours: 't.tce_duration',
      depthPpm: 't.tce_depth',
      planetRadiusRe: 't.tce_prad',
      modelSnr: 't.tce_model_snr',
    };
    const sortCol = sortMap[params.sortBy ?? 'targetId'] ?? 't.kepid';
    const orderClause = `${sortCol} ${sortDir} NULLS LAST, t.kepid ASC, t.tce_plnt_num ASC`;

    const joinFrom =
      'q1_q17_dr25_tce t LEFT JOIN q1_q17_dr25_koi k ON t.kepid = k.kepid AND t.tce_plnt_num = k.koi_tce_plnt_num';
    const countSql = `SELECT count(*) AS cnt FROM ${joinFrom} ${whereClause}`;
    const dataSql = `SELECT TOP ${endRow} t.kepid, t.tce_plnt_num, t.tce_period, t.tce_duration, t.tce_depth, t.tce_time0bk, t.tce_prad, t.tce_model_snr, t.tce_impact, t.tce_eqt, t.tce_insol, t.tce_steff, t.tce_sradius, t.tce_slogg, t.ra, t.dec, t.tce_quarters, t.tce_datalink_dvr, t.tce_datalink_dvs, k.kepoi_name, k.kepler_name, k.koi_disposition FROM ${joinFrom} ${whereClause} ORDER BY ${orderClause}`;

    const [countRows, dataRows] = await Promise.all([
      runTapQuery<{ cnt: number }>(countSql),
      runTapQuery<Record<string, unknown>>(dataSql),
    ]);

    const sliced = deduplicateRecords(dataRows.slice(startRow, endRow).map(mapDr25Row));
    const totalFiltered = Number(countRows[0]?.cnt ?? sliced.length);
    writeCache(cacheKey, { records: sliced, totalFiltered });
    return { records: sliced, totalFiltered, page, pageSize, sourceStatus: 'live' };
  }

  // TESS TOI
  const where: string[] = [];
  if (disposition && disposition !== 'ALL') {
    if (disposition === 'UNASSIGNED') {
      where.push('tfopwg_disp IS NULL');
    } else {
      where.push(`tfopwg_disp = '${disposition.replace(/'/g, '')}'`);
    }
  }
  if (search) {
    const upper = search.toUpperCase();
    where.push(
      `(CAST(tid AS VARCHAR(20)) LIKE '%${search}%' OR UPPER(toidisplay) LIKE '%${upper}%' OR toi LIKE '%${search}%')`
    );
  }
  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const sortMap: Record<string, string> = {
    targetId: 'tid',
    periodDays: 'pl_orbper',
    durationHours: 'pl_trandurh',
    depthPpm: 'pl_trandep',
    planetRadiusRe: 'pl_rade',
    modelSnr: 'st_tmag',
  };
  const sortCol = sortMap[params.sortBy ?? 'targetId'] ?? 'tid';
  const orderClause = `${sortCol} ${sortDir} NULLS LAST, tid ASC, toi ASC`;

  const countSql = `SELECT count(*) AS cnt FROM toi ${whereClause}`;
  const dataSql = `SELECT TOP ${endRow} tid, toi, toidisplay, pl_pnum, tfopwg_disp, st_tmag, ra, dec, pl_tranmid, pl_orbper, pl_trandurh, pl_trandep, pl_rade, pl_insol, pl_eqt, st_teff, st_logg, st_rad, sectors FROM toi ${whereClause} ORDER BY ${orderClause}`;

  const [countRows, dataRows] = await Promise.all([
    runTapQuery<{ cnt: number }>(countSql),
    runTapQuery<Record<string, unknown>>(dataSql),
  ]);

  const sliced = deduplicateRecords(dataRows.slice(startRow, endRow).map(mapTessRow));
  const totalFiltered = Number(countRows[0]?.cnt ?? sliced.length);
  writeCache(cacheKey, { records: sliced, totalFiltered });
  return { records: sliced, totalFiltered, page, pageSize, sourceStatus: 'live' };
}

function deduplicateRecords(list: ExoplanetRecord[]): ExoplanetRecord[] {
  const seen = new Set<string>();
  const out: ExoplanetRecord[] = [];
  for (const r of list) {
    if (!seen.has(r.uid)) {
      seen.add(r.uid);
      out.push(r);
    }
  }
  return out;
}

export async function getRecordByUid(uid: string): Promise<ExoplanetRecord | null> {
  const cached = readCache<ExoplanetRecord>(`rec_${uid}`, 1000 * 60 * 60 * 12);
  if (cached) return cached;

  const parts = uid.split(':');
  if (parts.length < 3) return null;
  const [dataset, targetId, subId] = parts;

  if (dataset === 'dr24' && /^\d+$/.test(targetId) && /^\d+$/.test(subId)) {
    const rows = await runTapQuery<Record<string, unknown>>(
      `SELECT TOP 1 kepid, tce_plnt_num, tce_period, tce_duration, tce_depth, tce_time0bk, tce_prad, tce_model_snr, tce_impact, tce_eqt, tce_insol, tce_steff, tce_sradius, tce_slogg, ra, dec, tce_quarters, tce_datalink_dvr, tce_datalink_dvs, av_training_set, av_pred_class, av_vf_pc, av_vf_afp, av_vf_ntp FROM q1_q17_dr24_tce WHERE kepid = ${targetId} AND tce_plnt_num = ${subId}`
    );
    if (rows[0]) {
      const rec = mapDr24Row(rows[0]);
      writeCache(`rec_${uid}`, rec);
      return rec;
    }
  }

  if (dataset === 'dr25' && /^\d+$/.test(targetId) && /^\d+$/.test(subId)) {
    const rows = await runTapQuery<Record<string, unknown>>(
      `SELECT TOP 1 t.kepid, t.tce_plnt_num, t.tce_period, t.tce_duration, t.tce_depth, t.tce_time0bk, t.tce_prad, t.tce_model_snr, t.tce_impact, t.tce_eqt, t.tce_insol, t.tce_steff, t.tce_sradius, t.tce_slogg, t.ra, t.dec, t.tce_quarters, t.tce_datalink_dvr, t.tce_datalink_dvs, k.kepoi_name, k.kepler_name, k.koi_disposition FROM q1_q17_dr25_tce t LEFT JOIN q1_q17_dr25_koi k ON t.kepid = k.kepid AND t.tce_plnt_num = k.koi_tce_plnt_num WHERE t.kepid = ${targetId} AND t.tce_plnt_num = ${subId}`
    );
    if (rows[0]) {
      const rec = mapDr25Row(rows[0]);
      writeCache(`rec_${uid}`, rec);
      return rec;
    }
  }

  if (dataset === 'tess' && /^\d+$/.test(targetId) && /^[0-9.]+$/.test(subId)) {
    const rows = await runTapQuery<Record<string, unknown>>(
      `SELECT TOP 1 tid, toi, toidisplay, pl_pnum, tfopwg_disp, st_tmag, ra, dec, pl_tranmid, pl_orbper, pl_trandurh, pl_trandep, pl_rade, pl_insol, pl_eqt, st_teff, st_logg, st_rad, sectors FROM toi WHERE tid = ${targetId} AND toi = '${subId}'`
    );
    if (rows[0]) {
      const rec = mapTessRow(rows[0]);
      writeCache(`rec_${uid}`, rec);
      return rec;
    }
  }

  return null;
}

export async function getDr24MlCorpus(): Promise<ExoplanetRecord[]> {
  const cached = readCache<ExoplanetRecord[]>('dr24_ml_corpus_v1', CORPUS_CACHE_TTL_MS);
  if (cached && cached.length >= 900) return cached;

  const cols =
    'kepid, tce_plnt_num, tce_period, tce_duration, tce_depth, tce_time0bk, tce_prad, tce_model_snr, tce_impact, tce_eqt, tce_insol, tce_steff, tce_sradius, tce_slogg, ra, dec, tce_quarters, tce_datalink_dvr, tce_datalink_dvs, av_training_set, av_pred_class, av_vf_pc, av_vf_afp, av_vf_ntp';

  const pcRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 400 ${cols} FROM q1_q17_dr24_tce WHERE av_training_set = 'PC' ORDER BY kepid ASC`
  );
  const afpRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 400 ${cols} FROM q1_q17_dr24_tce WHERE av_training_set = 'AFP' ORDER BY kepid ASC`
  );
  const ntpRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 400 ${cols} FROM q1_q17_dr24_tce WHERE av_training_set = 'NTP' ORDER BY kepid ASC`
  );

  const combined = deduplicateRecords([
    ...pcRows.map(mapDr24Row),
    ...afpRows.map(mapDr24Row),
    ...ntpRows.map(mapDr24Row),
  ]).filter((r) => r.periodDays !== null && r.durationHours !== null && r.depthPpm !== null);

  writeCache('dr24_ml_corpus_v1', combined);
  return combined;
}

export async function getDr25MlCorpus(): Promise<ExoplanetRecord[]> {
  const cached = readCache<ExoplanetRecord[]>('dr25_ml_corpus_v1', CORPUS_CACHE_TTL_MS);
  if (cached && cached.length >= 900) return cached;

  const cols =
    't.kepid, t.tce_plnt_num, t.tce_period, t.tce_duration, t.tce_depth, t.tce_time0bk, t.tce_prad, t.tce_model_snr, t.tce_impact, t.tce_eqt, t.tce_insol, t.tce_steff, t.tce_sradius, t.tce_slogg, t.ra, t.dec, t.tce_quarters, t.tce_datalink_dvr, t.tce_datalink_dvs, k.kepoi_name, k.kepler_name, k.koi_disposition';
  const joinFrom =
    'q1_q17_dr25_tce t INNER JOIN q1_q17_dr25_koi k ON t.kepid = k.kepid AND t.tce_plnt_num = k.koi_tce_plnt_num';

  const confirmedRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 400 ${cols} FROM ${joinFrom} WHERE k.koi_disposition = 'CONFIRMED' ORDER BY t.kepid ASC`
  );
  const candidateRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 400 ${cols} FROM ${joinFrom} WHERE k.koi_disposition = 'CANDIDATE' ORDER BY t.kepid ASC`
  );
  const fpRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 500 ${cols} FROM ${joinFrom} WHERE k.koi_disposition = 'FALSE POSITIVE' ORDER BY t.kepid ASC`
  );

  const combined = deduplicateRecords([
    ...confirmedRows.map(mapDr25Row),
    ...candidateRows.map(mapDr25Row),
    ...fpRows.map(mapDr25Row),
  ]).filter(
    (r) =>
      r.periodDays !== null &&
      r.periodDays > 0 &&
      r.durationHours !== null &&
      r.durationHours > 0 &&
      r.depthPpm !== null &&
      r.depthPpm > 0
  );

  writeCache('dr25_ml_corpus_v1', combined);
  return combined;
}

export async function getTessMlCorpus(): Promise<ExoplanetRecord[]> {
  const cached = readCache<ExoplanetRecord[]>('tess_ml_corpus_v1', CORPUS_CACHE_TTL_MS);
  if (cached && cached.length >= 700) return cached;

  const cols =
    'tid, toi, toidisplay, pl_pnum, tfopwg_disp, st_tmag, ra, dec, pl_tranmid, pl_orbper, pl_trandurh, pl_trandep, pl_rade, pl_insol, pl_eqt, st_teff, st_logg, st_rad, sectors';

  const cpRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 300 ${cols} FROM toi WHERE tfopwg_disp = 'CP' ORDER BY tid ASC`
  );
  const kpRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 200 ${cols} FROM toi WHERE tfopwg_disp = 'KP' ORDER BY tid ASC`
  );
  const pcRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 400 ${cols} FROM toi WHERE tfopwg_disp = 'PC' ORDER BY tid ASC`
  );
  const fpRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 500 ${cols} FROM toi WHERE tfopwg_disp = 'FP' ORDER BY tid ASC`
  );

  const combined = deduplicateRecords([
    ...cpRows.map(mapTessRow),
    ...kpRows.map(mapTessRow),
    ...pcRows.map(mapTessRow),
    ...fpRows.map(mapTessRow),
  ]).filter(
    (r) =>
      r.periodDays !== null &&
      r.periodDays > 0 &&
      r.durationHours !== null &&
      r.durationHours > 0 &&
      r.depthPpm !== null &&
      r.depthPpm > 0
  );

  writeCache('tess_ml_corpus_v1', combined);
  return combined;
}

export async function getMultiMissionPool(): Promise<ExoplanetRecord[]> {
  const cached = readCache<ExoplanetRecord[]>('multi_mission_pool_v1', CORPUS_CACHE_TTL_MS);
  if (cached && cached.length >= 300) return cached;

  const dr24Corpus = await getDr24MlCorpus();
  const dr25Rows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 200 t.kepid, t.tce_plnt_num, t.tce_period, t.tce_duration, t.tce_depth, t.tce_time0bk, t.tce_prad, t.tce_model_snr, t.tce_impact, t.tce_eqt, t.tce_insol, t.tce_steff, t.tce_sradius, t.tce_slogg, t.ra, t.dec, k.kepoi_name, k.kepler_name, k.koi_disposition FROM q1_q17_dr25_tce t INNER JOIN q1_q17_dr25_koi k ON t.kepid = k.kepid AND t.tce_plnt_num = k.koi_tce_plnt_num ORDER BY t.kepid ASC`
  );
  const tessRows = await runTapQuery<Record<string, unknown>>(
    `SELECT TOP 250 tid, toi, toidisplay, pl_pnum, tfopwg_disp, st_tmag, ra, dec, pl_tranmid, pl_orbper, pl_trandurh, pl_trandep, pl_rade, pl_insol, pl_eqt, st_teff, st_logg, st_rad, sectors FROM toi ORDER BY tid ASC`
  );

  const pool = deduplicateRecords([
    ...dr24Corpus.slice(0, 350),
    ...dr25Rows.map(mapDr25Row),
    ...tessRows.map(mapTessRow),
  ]).filter((r) => r.periodDays !== null && r.durationHours !== null && r.depthPpm !== null);

  writeCache('multi_mission_pool_v1', pool);
  return pool;
}

export async function getEvolutionComparison(uid: string): Promise<EvolutionMatchResult> {
  const rec = await getRecordByUid(uid);
  if (!rec || rec.mission !== 'Kepler') {
    return {
      queryUid: uid,
      kepid: rec?.targetId ?? 'Unknown',
      tcePlntNum: rec?.tcePlntNum ?? 1,
      verifiedMatch: false,
      matchMethod: 'Kepler KIC + TCE identifier matching unavailable for non-Kepler records.',
      dr24Record: null,
      dr25Record: null,
      classificationTransition: null,
      parameterDeltas: [],
      explanation: 'Verified DR24–DR25 match unavailable.',
      sourceReferences: [
        'https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_TCE_docs.html',
        'https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_Data_Products_Overview.html',
      ],
    };
  }

  const kepid = rec.targetId;
  const [dr24Candidates, dr25Candidates] = await Promise.all([
    runTapQuery<Record<string, unknown>>(
      `SELECT kepid, tce_plnt_num, tce_period, tce_duration, tce_depth, tce_time0bk, tce_prad, tce_model_snr, tce_impact, tce_eqt, tce_insol, tce_steff, tce_sradius, tce_slogg, ra, dec, tce_quarters, tce_datalink_dvr, tce_datalink_dvs, av_training_set, av_pred_class, av_vf_pc, av_vf_afp, av_vf_ntp FROM q1_q17_dr24_tce WHERE kepid = ${kepid}`
    ),
    runTapQuery<Record<string, unknown>>(
      `SELECT t.kepid, t.tce_plnt_num, t.tce_period, t.tce_duration, t.tce_depth, t.tce_time0bk, t.tce_prad, t.tce_model_snr, t.tce_impact, t.tce_eqt, t.tce_insol, t.tce_steff, t.tce_sradius, t.tce_slogg, t.ra, t.dec, t.tce_quarters, t.tce_datalink_dvr, t.tce_datalink_dvs, k.kepoi_name, k.kepler_name, k.koi_disposition FROM q1_q17_dr25_tce t LEFT JOIN q1_q17_dr25_koi k ON t.kepid = k.kepid AND t.tce_plnt_num = k.koi_tce_plnt_num WHERE t.kepid = ${kepid}`
    ),
  ]);

  const dr24List = dr24Candidates.map(mapDr24Row);
  const dr25List = dr25Candidates.map(mapDr25Row);

  let dr24Record: ExoplanetRecord | null =
    rec.dataset === 'dr24'
      ? rec
      : dr24List.find((r) => r.tcePlntNum === rec.tcePlntNum) ?? null;
  let dr25Record: ExoplanetRecord | null =
    rec.dataset === 'dr25'
      ? rec
      : dr25List.find((r) => r.tcePlntNum === rec.tcePlntNum) ?? null;

  // Verify period consistency (< 2% ephemeris drift) if both exist; if TCE numbers shifted on same KIC, require < 0.5% period match
  const isPeriodConsistent = (a: ExoplanetRecord | null, b: ExoplanetRecord | null, tol: number) => {
    if (!a?.periodDays || !b?.periodDays) return false;
    return Math.abs(a.periodDays - b.periodDays) / Math.max(a.periodDays, 1e-6) < tol;
  };

  if (rec.dataset === 'dr24' && dr24Record) {
    if (!isPeriodConsistent(dr24Record, dr25Record, 0.02)) {
      dr25Record = dr25List.find((r) => isPeriodConsistent(dr24Record, r, 0.005)) ?? null;
    }
  } else if (rec.dataset === 'dr25' && dr25Record) {
    if (!isPeriodConsistent(dr24Record, dr25Record, 0.02)) {
      dr24Record = dr24List.find((r) => isPeriodConsistent(r, dr25Record, 0.005)) ?? null;
    }
  }

  const verifiedMatch = Boolean(
    dr24Record &&
      dr25Record &&
      dr24Record.targetId === dr25Record.targetId &&
      isPeriodConsistent(dr24Record, dr25Record, 0.02)
  );

  if (!verifiedMatch || !dr24Record || !dr25Record) {
    return {
      queryUid: uid,
      kepid,
      tcePlntNum: rec.tcePlntNum,
      verifiedMatch: false,
      matchMethod: 'Strict KIC ID + TCE ephemeris verification (<2% orbital period tolerance)',
      dr24Record,
      dr25Record,
      classificationTransition: null,
      parameterDeltas: [],
      explanation:
        'Verified DR24–DR25 match unavailable. Either the signal was not detected in the other data release or its TCE ephemeris could not be matched within strict verification tolerances.',
      sourceReferences: [
        'https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_TCE_docs.html',
        'https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_Data_Products_Overview.html',
      ],
    };
  }

  const buildDelta = (
    parameter: string,
    unit: string,
    v24: number | null,
    v25: number | null
  ) => {
    if (v24 === null || v25 === null) {
      return { parameter, unit, dr24Value: v24, dr25Value: v25, delta: null, percentChange: null };
    }
    const delta = v25 - v24;
    const percentChange = v24 !== 0 ? (delta / Math.abs(v24)) * 100 : null;
    return { parameter, unit, dr24Value: v24, dr25Value: v25, delta, percentChange };
  };

  const parameterDeltas = [
    buildDelta('Orbital Period', 'days', dr24Record.periodDays, dr25Record.periodDays),
    buildDelta('Transit Duration', 'hours', dr24Record.durationHours, dr25Record.durationHours),
    buildDelta('Transit Depth', 'ppm', dr24Record.depthPpm, dr25Record.depthPpm),
    buildDelta('Model SNR', 'σ', dr24Record.modelSnr, dr25Record.modelSnr),
    buildDelta('Planet Radius', 'R⊕', dr24Record.planetRadiusRe, dr25Record.planetRadiusRe),
    buildDelta('Impact Parameter', 'b', dr24Record.impactParam, dr25Record.impactParam),
    buildDelta('Stellar Teff', 'K', dr24Record.stellarTeffK, dr25Record.stellarTeffK),
  ];

  const transition = `${dr24Record.nativeDisposition} (DR24) → ${dr25Record.nativeDisposition} (DR25)`;

  let explanation = `Matched KIC ${kepid} across DR24 (TCE-${dr24Record.tcePlntNum}) and DR25 (TCE-${dr25Record.tcePlntNum}) via exact Kepler ID and verified orbital period consistency.`;
  if (dr24Record.nativeDisposition === 'PC' && dr25Record.nativeDisposition === 'CONFIRMED') {
    explanation +=
      ' This DR24 Autovetter Planet Candidate progressed to Confirmed Exoplanet status in the DR25 Robovetter KOI catalog after follow-up vetting.';
  } else if (dr24Record.nativeDisposition === 'PC' && dr25Record.nativeDisposition === 'FALSE POSITIVE') {
    explanation +=
      ' Re-processed DR25 Robovetter diagnostics (centroid offsets, secondary eclipses, or revised stellar/transit fits) reclassified this DR24 candidate as a False Positive.';
  } else if (dr24Record.nativeDisposition !== 'PC' && dr25Record.nativeDisposition === 'CANDIDATE') {
    explanation +=
      ' Improved DR25 SOC 9.3 detrending and Robovetter metrics elevated this signal to Planetary Candidate status.';
  } else {
    explanation +=
      ' DR25 incorporates updated stellar parameters (Mathur et al. 2017) and full Q1–Q17 pipeline reprocessing, which accounts for small shifts in radius, depth, and SNR.';
  }

  return {
    queryUid: uid,
    kepid,
    tcePlntNum: rec.tcePlntNum,
    verifiedMatch: true,
    matchMethod:
      dr24Record.tcePlntNum === dr25Record.tcePlntNum
        ? 'Exact KIC + identical TCE number + orbital period (<2%) verification'
        : 'Exact KIC + re-indexed TCE orbital period (<0.5%) verification',
    dr24Record,
    dr25Record,
    classificationTransition: transition,
    parameterDeltas,
    explanation,
    sourceReferences: [
      dr24Record.nasaArchiveUrl,
      dr25Record.nasaArchiveUrl,
      'https://exoplanetarchive.ipac.caltech.edu/docs/Kepler_TCE_docs.html',
    ],
  };
}

function angularSeparationArcsec(
  ra1: number | null,
  dec1: number | null,
  ra2: number | null,
  dec2: number | null
): number | null {
  if (ra1 === null || dec1 === null || ra2 === null || dec2 === null) return null;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r1 = toRad(ra1);
  const d1 = toRad(dec1);
  const r2 = toRad(ra2);
  const d2 = toRad(dec2);
  const sinHalfDDec = Math.sin((d2 - d1) / 2);
  const sinHalfDRa = Math.sin((r2 - r1) / 2);
  const a = sinHalfDDec * sinHalfDDec + Math.cos(d1) * Math.cos(d2) * sinHalfDRa * sinHalfDRa;
  const rad = 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  return (rad * 180 * 3600) / Math.PI;
}

export async function compareCrossMissionRecords(
  uid1: string,
  uid2: string
): Promise<CrossMissionComparison | null> {
  const [primary, secondary] = await Promise.all([getRecordByUid(uid1), getRecordByUid(uid2)]);
  if (!primary || !secondary) return null;

  const sep = angularSeparationArcsec(primary.raDeg, primary.decDeg, secondary.raDeg, secondary.decDeg);
  const samePeriod =
    primary.periodDays && secondary.periodDays
      ? Math.abs(primary.periodDays - secondary.periodDays) / Math.max(primary.periodDays, 1e-6) < 0.02
      : false;
  const verifiedCrossIdentification =
    primary.mission !== secondary.mission && sep !== null && sep < 2.5 && samePeriod;

  const verificationNote = verifiedCrossIdentification
    ? `Sky coordinates align within ${sep?.toFixed(2)}″ with consistent orbital periods (${primary.periodDays?.toFixed(4)} d vs ${secondary.periodDays?.toFixed(4)} d). Candidate cross-mission observation of the same system; confirm with TIC/KIC cross-match catalogs.`
    : `No verified cross-identification exists between ${primary.signalId} (${primary.mission}) and ${secondary.signalId} (${secondary.mission})${
        sep !== null ? ` (angular separation ${sep.toFixed(1)}″)` : ''
      }. Presented strictly as a comparative analysis of separate astronomical observations.`;

  const fmt = (v: number | null, dec = 4) => (v !== null ? v.toFixed(dec) : 'Unavailable');

  return {
    primary,
    secondary,
    angularSeparationArcsec: sep,
    verifiedCrossIdentification,
    verificationNote,
    parameterComparison: [
      {
        parameter: 'Orbital Period',
        unit: 'days',
        primaryValue: fmt(primary.periodDays, 5),
        secondaryValue: fmt(secondary.periodDays, 5),
      },
      {
        parameter: 'Transit Duration',
        unit: 'hours',
        primaryValue: fmt(primary.durationHours, 3),
        secondaryValue: fmt(secondary.durationHours, 3),
      },
      {
        parameter: 'Transit Depth',
        unit: 'ppm',
        primaryValue: fmt(primary.depthPpm, 1),
        secondaryValue: fmt(secondary.depthPpm, 1),
      },
      {
        parameter: 'Planet Radius',
        unit: 'R⊕',
        primaryValue: fmt(primary.planetRadiusRe, 2),
        secondaryValue: fmt(secondary.planetRadiusRe, 2),
      },
      {
        parameter: 'Stellar Teff',
        unit: 'K',
        primaryValue: fmt(primary.stellarTeffK, 0),
        secondaryValue: fmt(secondary.stellarTeffK, 0),
      },
      {
        parameter: 'Stellar Radius',
        unit: 'R☉',
        primaryValue: fmt(primary.stellarRadiusRs, 3),
        secondaryValue: fmt(secondary.stellarRadiusRs, 3),
      },
      {
        parameter: 'Equilibrium Temp',
        unit: 'K',
        primaryValue: fmt(primary.equilibriumTempK, 0),
        secondaryValue: fmt(secondary.equilibriumTempK, 0),
      },
    ],
  };
}

export async function getFeaturedSamples(): Promise<ExoplanetRecord[]> {
  const cached = readCache<ExoplanetRecord[]>('featured_samples_v1', CORPUS_CACHE_TTL_MS);
  if (cached && cached.length >= 6) return cached;

  const samples: Array<{ uid: string }> = [
    { uid: 'dr24:11446443:1' }, // TrES-2b (Kepler-1b)
    { uid: 'dr24:10874614:1' }, // Kepler-6b
    { uid: 'dr24:6541920:1' }, // Kepler-11b
    { uid: 'dr24:10811496:1' }, // K00753.01 (AFP / FP)
    { uid: 'dr25:10854555:1' }, // Kepler-664 b (CONFIRMED)
    { uid: 'dr25:10811496:1' }, // K00753.01 (FALSE POSITIVE)
    { uid: 'tess:307210830:175.01' }, // L 98-59 b (CP)
    { uid: 'tess:182943944:1017.01' }, // TOI-1017.01 (FP)
  ];

  const resolved = await Promise.all(samples.map((s) => getRecordByUid(s.uid).catch(() => null)));
  const valid = resolved.filter((r): r is ExoplanetRecord => r !== null);
  if (valid.length > 0) writeCache('featured_samples_v1', valid);
  return valid;
}
