import { useState } from "react";

import {
  Volume2,
  VolumeX,
  CircleAlert,
  TriangleAlert,
  CircleCheck,
  X,
  Play
} from "lucide-react";

import "../styles/notification-sound.css";

export default function NotificationSoundControls({
  sound
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  const {
    settings,
    audioReady,
    enableSound,
    updateSettings,
    testSound
  } = sound;

  const active = settings.enabled && audioReady;

  async function toggleSound() {
    setError("");

    try {
      if (active) {
        updateSettings({ enabled: false });
      } else {
        const success = await enableSound();

        if (!success) {
          setError("Browser audio could not be enabled.");
        }
      }
    } catch {
      setError("Unable to enable browser audio.");
    }
  }

  async function handleTest(type) {
    setError("");

    try {
      const success = await testSound(type);

      if (!success) {
        setError("Audio playback unavailable.");
      }
    } catch {
      setError("Unable to play test sound.");
    }
  }

  const options = [
    {
      key: "critical",
      label: "Critical alerts",
      description: "Three urgent beeps",
      icon: CircleAlert,
      color: "red"
    },
    {
      key: "warning",
      label: "Warning alerts",
      description: "Two short beeps",
      icon: TriangleAlert,
      color: "yellow"
    },
    {
      key: "recovery",
      label: "Recovery alerts",
      description: "Recovery chime",
      icon: CircleCheck,
      color: "green"
    }
  ];

  return (
    <div className="sound-control">

      <button
        type="button"
        className={`icon-button ${
          active ? "sound-active" : ""
        }`}
        title="Notification sound settings"
        aria-label="Notification sound settings"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        {active
          ? <Volume2 size={21} />
          : <VolumeX size={21} />}
      </button>

      {open && (
        <section className="sound-settings-panel">

          <div className="sound-settings-header">
            <div>
              <h3>Notification Sound</h3>
              <p>Dashboard audio alerts</p>
            </div>

            <button
              type="button"
              className="icon-button"
              aria-label="Close sound settings"
              onClick={() => setOpen(false)}
            >
              <X size={18} />
            </button>
          </div>

          <button
            type="button"
            className="sound-enable-button"
            onClick={toggleSound}
          >
            {active
              ? <VolumeX size={18} />
              : <Volume2 size={18} />}

            {active ? "Mute Sound" : "Enable Sound"}
          </button>

          <p className="sound-state">
            {active
              ? "Sound alerts are active"
              : "Sound alerts are inactive"}
          </p>

          {options.map(option => {
            const Icon = option.icon;

            return (
              <div
                className="sound-option"
                key={option.key}
              >
                <Icon
                  size={21}
                  style={{
                    color: `var(--${option.color})`
                  }}
                />

                <label className="sound-option-label">
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>

                  <input
                    type="checkbox"
                    checked={settings[option.key]}
                    onChange={e =>
                      updateSettings({
                        [option.key]: e.target.checked
                      })
                    }
                  />
                </label>

                <button
                  type="button"
                  className="sound-test-button"
                  title={`Test ${option.label}`}
                  aria-label={`Test ${option.label}`}
                  onClick={() => handleTest(option.key)}
                >
                  <Play size={15} />
                </button>
              </div>
            );
          })}

          <div className="sound-volume">
            <label htmlFor="notification-volume">
              Volume
            </label>

            <strong>{settings.volume}%</strong>
          </div>

          <input
            id="notification-volume"
            className="sound-volume-slider"
            type="range"
            min="0"
            max="100"
            step="5"
            value={settings.volume}
            onChange={e =>
              updateSettings({
                volume: Number(e.target.value)
              })
            }
          />

          {error && (
            <div className="error-banner">{error}</div>
          )}

          <small className="sound-help">
            Keep this dashboard open to receive
            audible alerts.
          </small>

        </section>
      )}

    </div>
  );
}
