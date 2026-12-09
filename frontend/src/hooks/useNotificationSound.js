import {
  useState,
  useRef,
  useEffect,
  useCallback
} from "react";

import {
  unlockNotificationSound,
  playNotificationSound
} from "../services/notificationSound";

const STORAGE_KEY = "sgisb-notification-sound";

const DEFAULTS = {
  enabled: false,
  critical: true,
  warning: true,
  recovery: false,
  volume: 60
};

function loadSettings() {
  try {
    return {
      ...DEFAULTS,
      ...JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "{}"
      )
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export default function useNotificationSound(
  notifications,
  ready
) {
  const [settings, setSettings] =
    useState(loadSettings);

  const [audioReady, setAudioReady] =
    useState(false);

  const seen = useRef(new Set());
  const initialized = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(settings)
      );
    } catch {
      // Browser storage unavailable.
    }
  }, [settings]);

  useEffect(() => {
    if (!ready) return;

    if (!initialized.current) {
      for (const item of notifications) {
        seen.current.add(item.id);
      }

      initialized.current = true;
      return;
    }

    const incoming = notifications.filter(
      item => !seen.current.has(item.id)
    );

    for (const item of notifications) {
      seen.current.add(item.id);
    }

    if (!settings.enabled || !audioReady) {
      return;
    }

    // Play only the highest-priority new alert
    // received during each dashboard refresh.
    for (const type of [
      "critical",
      "warning",
      "recovery"
    ]) {
      if (
        settings[type] &&
        incoming.some(
          item => item.type === type && !item.read
        )
      ) {
        playNotificationSound(
          type,
          settings.volume
        );

        break;
      }
    }

  }, [notifications, ready, settings, audioReady]);

  const enableSound = useCallback(async () => {
    const success = await unlockNotificationSound();

    setAudioReady(success);

    if (success) {
      setSettings(previous => ({
        ...previous,
        enabled: true
      }));
    }

    return success;
  }, []);

  const updateSettings = useCallback(patch => {
    setSettings(previous => ({
      ...previous,
      ...patch
    }));
  }, []);

  const testSound = useCallback(async (
    type = "critical"
  ) => {
    const success = await unlockNotificationSound();

    setAudioReady(success);

    if (success) {
      playNotificationSound(
        type,
        settings.volume
      );
    }

    return success;

  }, [settings.volume]);

  return {
    settings,
    audioReady,
    enableSound,
    updateSettings,
    testSound
  };
}
