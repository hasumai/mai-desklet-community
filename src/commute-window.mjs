const HOUR = 3600000;
export const commuteLengths = Object.freeze([30, 60, 90, 120]);
export function commuteMinutes(value) {
  return commuteLengths.includes(value) ? value : 60;
}

// Each observation describes the hour ending at its timestamp. Include exactly
// the hourly forecasts that intersect the half-open commute interval.
export function commuteRisk(hours, start, minutes) {
  if (!Array.isArray(hours) || !Number.isSafeInteger(start)) return null;
  const end = start + commuteMinutes(minutes) * 60000;
  let probability = 0, precipitation = 0;
  for (let t = Math.floor(start / HOUR) * HOUR + HOUR; t < end + HOUR; t += HOUR) {
    const row = hours.find(h => h.time === t);
    if (!row || !Number.isFinite(row.precipitation) || row.precipitation < 0 || row.precipitation > 2000) return null;
    if (row.probability === null) probability = null;
    else if (!Number.isFinite(row.probability) || row.probability < 0 || row.probability > 100) return null;
    else if (probability !== null) probability = Math.max(probability, row.probability);
    precipitation += row.precipitation;
  }
  return {probability, precipitation, rain: probability >= 50 || precipitation >= 0.1};
}
