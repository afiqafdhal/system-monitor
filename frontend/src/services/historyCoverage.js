const RANGE_HOURS = {
  "1h": 1,
  "6h": 6,
  "24h": 24,
  "7d": 168,
  "30d": 720,
  "90d": 2160,
  "1y": 8760
};

export function calculateHistoryCoverage(
  firstTimestamp,
  lastTimestamp,
  range,
  resolution
) {
  const requestedHours = RANGE_HOURS[range];

  if (
    !requestedHours ||
    !Number.isFinite(firstTimestamp) ||
    !Number.isFinite(lastTimestamp) ||
    lastTimestamp < firstTimestamp
  ) {
    return null;
  }

  const intervalHours =
    resolution === "hourly" ? 1 : 1 / 60;

  const recordedHours = Math.max(
    0,
    (lastTimestamp - firstTimestamp) / 3600000
  );

  // Allow normal boundary and collection timing variation.
  const partialHistory =
    recordedHours <
    requestedHours - intervalHours * 2;

  return {
    requestedHours,
    recordedHours,
    partialHistory
  };
}

export function formatHistoryDuration(hours) {
  if (!Number.isFinite(hours)) return "—";

  const minutes = Math.round(hours * 60);

  if (minutes === 0) return "Less than 1 min";

  const days = Math.floor(minutes / 1440);
  const remainingHours =
    Math.floor((minutes % 1440) / 60);

  const remainingMinutes = minutes % 60;

  return [
    days > 0 ? `${days}d` : "",
    remainingHours > 0 ? `${remainingHours}h` : "",
    remainingMinutes > 0 ? `${remainingMinutes}m` : ""
  ].filter(Boolean).join(" ");
}
