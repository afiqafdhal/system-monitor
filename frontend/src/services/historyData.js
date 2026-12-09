const METRIC_KEYS = [
  "cpu_percent",
  "ram_percent",
  "disk_percent",
  "temperature_c"
];

export function prepareHistoryData(rows, resolution) {

  const interval = resolution === "hourly"
    ? 3600000
    : 60000;

  const sorted = rows
    .map(row => {

      const point = {
        ...row,
        timestamp: new Date(row.timestamp).getTime()
      };

      for (const key of METRIC_KEYS) {

        if (
          !Number.isFinite(point[key]) ||
          (
            resolution === "raw" &&
            (
              point.metrics_stale === true ||
              point.status !== "online"
            )
          )
        ) {
          point[key] = null;
        }
      }

      return point;

    })
    .filter(row => Number.isFinite(row.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp);

  const chartData = [];

  let gapCount = 0;

  for (const point of sorted) {

    const previous = chartData.at(-1);

    if (
      previous &&
      point.timestamp - previous.timestamp > interval * 1.5
    ) {

      gapCount++;

      chartData.push({
        timestamp: previous.timestamp + interval,
        cpu_percent: null,
        ram_percent: null,
        disk_percent: null,
        temperature_c: null,
        recording_gap: true
      });
    }

    chartData.push(point);
  }

  return {
    records: sorted,
    chartData,
    gapCount,
    firstTimestamp: sorted[0]?.timestamp ?? null,
    lastTimestamp: sorted.at(-1)?.timestamp ?? null
  };
}
