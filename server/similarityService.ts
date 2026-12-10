import type { ExoplanetRecord, SimilarityNeighbor } from '../src/types.ts';
import { getMultiMissionPool, getRecordByUid } from './nasaService.ts';

function extractFeatureVector(rec: ExoplanetRecord): Array<number | null> {
  return [
    rec.periodDays && rec.periodDays > 0 ? Math.log10(rec.periodDays) : null,
    rec.depthPpm && rec.depthPpm > 0 ? Math.log10(rec.depthPpm) : null,
    rec.durationHours && rec.durationHours > 0 ? rec.durationHours : null,
    rec.stellarTeffK && rec.stellarTeffK > 0 ? rec.stellarTeffK / 1000 : null,
    rec.stellarRadiusRs && rec.stellarRadiusRs > 0 ? Math.log10(rec.stellarRadiusRs) : null,
  ];
}

export async function findSimilarCandidates(
  uid: string,
  limit = 10
): Promise<{
  queryRecord: ExoplanetRecord;
  neighbors: SimilarityNeighbor[];
  algorithmNote: string;
}> {
  const queryRecord = await getRecordByUid(uid);
  if (!queryRecord) {
    throw new Error(`Query record ${uid} not found.`);
  }

  const qVec = extractFeatureVector(queryRecord);
  if (qVec[0] === null || qVec[1] === null || qVec[2] === null) {
    throw new Error(
      `Record ${queryRecord.signalId} is missing core transit parameters (period, depth, or duration) required for scientific similarity search.`
    );
  }

  const pool = await getMultiMissionPool();
  const candidates = pool.filter((r) => r.uid !== queryRecord.uid);

  // Compute feature means and standard deviations over the real multi-mission pool
  const numDims = 5;
  const means = new Array(numDims).fill(0);
  const stds = new Array(numDims).fill(1);

  for (let d = 0; d < numDims; d++) {
    const vals: number[] = [];
    for (const r of candidates) {
      const v = extractFeatureVector(r)[d];
      if (v !== null && Number.isFinite(v)) vals.push(v);
    }
    if (vals.length > 1) {
      const m = vals.reduce((a, b) => a + b, 0) / vals.length;
      const variance = vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length;
      means[d] = m;
      stds[d] = Math.max(1e-4, Math.sqrt(variance));
    }
  }

  const scored: SimilarityNeighbor[] = [];
  for (const cand of candidates) {
    const cVec = extractFeatureVector(cand);
    if (cVec[0] === null || cVec[1] === null || cVec[2] === null) continue;

    let sqDist = 0;
    let dimsUsed = 0;
    for (let d = 0; d < numDims; d++) {
      if (qVec[d] !== null && cVec[d] !== null) {
        const zq = (qVec[d]! - means[d]) / stds[d];
        const zc = (cVec[d]! - means[d]) / stds[d];
        sqDist += (zq - zc) ** 2;
        dimsUsed++;
      }
    }

    if (dimsUsed < 3) continue;
    const rmsDist = Math.sqrt(sqDist / dimsUsed);
    const similarityScore = Math.exp(-rmsDist);

    scored.push({
      record: cand,
      similarityScore: Number(similarityScore.toFixed(4)),
      distance: Number(rmsDist.toFixed(4)),
      featureDeltas: {
        periodRatio:
          queryRecord.periodDays && cand.periodDays
            ? Number((cand.periodDays / queryRecord.periodDays).toFixed(3))
            : null,
        depthRatio:
          queryRecord.depthPpm && cand.depthPpm
            ? Number((cand.depthPpm / queryRecord.depthPpm).toFixed(3))
            : null,
        durationDiffHours:
          queryRecord.durationHours && cand.durationHours
            ? Number((cand.durationHours - queryRecord.durationHours).toFixed(2))
            : null,
      },
    });
  }

  scored.sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    queryRecord,
    neighbors: scored.slice(0, limit),
    algorithmNote:
      'Ranked by RBF-normalized z-score Euclidean distance across [log₁₀(Period), log₁₀(Depth), Duration, Stellar Teff, log₁₀(Stellar Radius)] over real NASA Kepler DR24, DR25, and TESS TOI records. Similarity reflects morphological parameter proximity, NOT proof of physical planetary identity.',
  };
}
