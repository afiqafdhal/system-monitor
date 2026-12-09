export default function HealthRing({
  total,
  healthy,
  warning,
  critical,
  available
}) {
  const valid =
    available &&
    Number.isFinite(total) &&
    total > 0 &&
    [healthy, warning, critical].every(
      n => Number.isFinite(n) && n >= 0
    ) &&
    healthy + warning + critical === total;

  const circumference = 2 * Math.PI * 53;

  const segments = [
    {
      label: "Healthy",
      value: healthy,
      color: "var(--green)"
    },
    {
      label: "Warning",
      value: warning,
      color: "var(--yellow)"
    },
    {
      label: "Critical",
      value: critical,
      color: "var(--red)"
    }
  ];

  return (
    <svg
      viewBox="0 0 140 140"
      className="executive-ring"
      role="img"
      aria-label={
        valid
          ? `${healthy} healthy, ${warning} warning, ${critical} critical`
          : "Device health data unavailable"
      }
    >
      <circle
        cx="70"
        cy="70"
        r="53"
        fill="none"
        stroke="var(--border)"
        strokeWidth="10"
      />

      {valid && segments.map((item, index) => {
        const offset = segments
          .slice(0, index)
          .reduce((sum, segment) =>
            sum + segment.value, 0);

        if (!item.value) return null;

        const length =
          item.value / total * circumference;

        const gap =
          item.value === total
            ? 0
            : Math.min(3, length * 0.15);

        return (
          <circle
            key={item.label}
            cx="70"
            cy="70"
            r="53"
            fill="none"
            stroke={item.color}
            strokeWidth="10"
            strokeDasharray={
              `${length - gap} ${circumference}`
            }
            strokeDashoffset={
              -offset / total * circumference
            }
            transform="rotate(-90 70 70)"
          />
        );
      })}

      <text
        x="70"
        y="69"
        textAnchor="middle"
        className="executive-ring-value"
      >
        {valid
          ? `${(healthy / total * 100).toFixed(1)}%`
          : "—"}
      </text>

      <text
        x="70"
        y="88"
        textAnchor="middle"
        className="executive-ring-label"
      >
        Healthy devices
      </text>
    </svg>
  );
}
