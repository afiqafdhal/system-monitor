
import {
  Monitor,
  Wifi,
  WifiOff,
  TriangleAlert,
  ShieldCheck,
  CircleAlert
} from "lucide-react";

export default function SummaryCards({ summary }) {
  const cards = [
    {
      label: "Total Devices",
      value: summary?.total,
      description: "Monitored devices",
      icon: Monitor,
      color: "blue"
    },
    {
      label: "Online",
      value: summary?.online,
      description: "Connected devices",
      icon: Wifi,
      color: "green"
    },
    {
      label: "Unstable",
      value: summary?.unstable ?? 0,
      description: "Temporary connection issues",
      icon: TriangleAlert,
      color: "yellow"
    },
    {
      label: "Unreachable",
      value: summary?.unreachable,
      description: "SSH connection failed",
      icon: WifiOff,
      color: "red"
    },
    {
      label: "Healthy",
      value: summary?.healthy,
      description: "No active issues",
      icon: ShieldCheck,
      color: "green"
    },
    {
      label: "Warning",
      value: summary?.warning,
      description: "Requires attention",
      icon: TriangleAlert,
      color: "yellow"
    },
    {
      label: "Critical",
      value: summary?.critical,
      description: "Critical issues detected",
      icon: CircleAlert,
      color: "red"
    }
  ];

  return (
    <div className="summary-grid">
      {cards.map((card) => {
        const Icon = card.icon;

        return (
          <div
            key={card.label}
            className={`summary-card ${card.color}`}
          >
            <div className="summary-card-header">
              <span>{card.label}</span>

              <div className={`summary-icon ${card.color}`}>
                <Icon size={21} />
              </div>
            </div>

            <div className="summary-value">
              {card.value ?? "—"}
            </div>

            <div className="summary-description">
              {card.description}
            </div>
          </div>
        );
      })}
    </div>
  );
}
