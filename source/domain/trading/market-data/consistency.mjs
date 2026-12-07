/* Version: 1.0.0 */
/* Updated: 2026-12-07 */

/**
 * Compare two already-normalized candle timestamp grids.
 * Funding/event streams must not be passed here: they do not share a fixed grid.
 */
export function compareTimestampGrids(reference, candidate, { sampleLimit = 20 } = {}) {
  if (!Array.isArray(reference) || !Array.isArray(candidate)) {
    throw new TypeError("Timestamp grids must be arrays");
  }
  if (!Number.isSafeInteger(sampleLimit) || sampleLimit < 0) {
    throw new TypeError("sampleLimit must be a non-negative safe integer");
  }
  const validate = values => values.every(value => Number.isSafeInteger(value) && value >= 0);
  if (!validate(reference) || !validate(candidate)) {
    throw new TypeError("Timestamp grids must contain non-negative safe integers");
  }
  const strictlyIncreasing = values => values.every((value, index) => index === 0 || value > values[index - 1]);
  const referenceOrdered = strictlyIncreasing(reference);
  const candidateOrdered = strictlyIncreasing(candidate);
  const mismatches = [];
  const length = Math.max(reference.length, candidate.length);
  for (let index = 0; index < length; index += 1) {
    if (reference[index] !== candidate[index] && mismatches.length < sampleLimit) {
      mismatches.push({
        index,
        reference_ms: reference[index] ?? null,
        candidate_ms: candidate[index] ?? null
      });
    }
  }
  return {
    aligned: referenceOrdered && candidateOrdered && reference.length === candidate.length
      && mismatches.length === 0,
    reference_count: reference.length,
    candidate_count: candidate.length,
    reference_strictly_increasing: referenceOrdered,
    candidate_strictly_increasing: candidateOrdered,
    mismatch_count: (() => {
      let count = 0;
      for (let index = 0; index < length; index += 1) {
        if (reference[index] !== candidate[index]) count += 1;
      }
      return count;
    })(),
    mismatch_samples: mismatches
  };
}

/**
 * Audit several candle datasets against the same timestamp grid.
 * Entries must carry data_type and timestamps_ms; event streams are rejected.
 */
export function auditCandleDatasetAlignment(datasets, { referenceDataType, sampleLimit = 20 } = {}) {
  if (!Array.isArray(datasets) || datasets.length < 2) {
    throw new TypeError("At least two candle datasets are required");
  }
  if (typeof referenceDataType !== "string" || !referenceDataType) {
    throw new TypeError("referenceDataType is required");
  }
  const seen = new Set();
  for (const dataset of datasets) {
    if (!dataset || typeof dataset.data_type !== "string" || !Array.isArray(dataset.timestamps_ms)) {
      throw new TypeError("Each candle dataset requires data_type and timestamps_ms");
    }
    if (dataset.interval === null || dataset.interval === "funding") {
      throw new TypeError("Event streams cannot be compared as candle grids");
    }
    if (seen.has(dataset.data_type)) throw new TypeError("Duplicate candle data_type: " + dataset.data_type);
    seen.add(dataset.data_type);
  }
  const reference = datasets.find(dataset => dataset.data_type === referenceDataType);
  if (!reference) throw new TypeError("Reference candle dataset is missing: " + referenceDataType);
  const comparisons = datasets
    .filter(dataset => dataset !== reference)
    .map(dataset => ({
      data_type: dataset.data_type,
      ...compareTimestampGrids(reference.timestamps_ms, dataset.timestamps_ms, { sampleLimit })
    }));
  return {
    reference_data_type: referenceDataType,
    aligned: comparisons.every(comparison => comparison.aligned),
    comparisons
  };
}
