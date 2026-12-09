let audioContext = null;
let nextAvailableTime = 0;

export async function unlockNotificationSound() {
  const AudioContextClass =
    window.AudioContext ||
    window.webkitAudioContext;

  if (!AudioContextClass) {
    throw new Error("Browser audio is unavailable");
  }

  if (!audioContext) {
    audioContext = new AudioContextClass();
  }

  if (audioContext.state !== "running") {
    await audioContext.resume();
  }

  return audioContext.state === "running";
}

const PATTERNS = {
  critical: [
    [880, 0, 0.20],
    [660, 0.26, 0.20],
    [880, 0.52, 0.20]
  ],

  warning: [
    [660, 0, 0.18],
    [880, 0.22, 0.20]
  ],

  recovery: [
    [523, 0, 0.16],
    [659, 0.18, 0.16],
    [784, 0.36, 0.25]
  ]
};

export function playNotificationSound(
  type = "warning",
  volume = 60
) {
  if (
    !audioContext ||
    audioContext.state !== "running"
  ) {
    return false;
  }

  const level =
    Math.max(0, Math.min(100, volume)) / 100;

  if (level === 0) return false;

  const pattern =
    PATTERNS[type] || PATTERNS.warning;

  const start = Math.max(
    audioContext.currentTime + 0.03,
    nextAvailableTime
  );

  for (const [frequency, delay, duration] of pattern) {
    const oscillator =
      audioContext.createOscillator();

    const gain = audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = frequency;

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    const time = start + delay;

    gain.gain.setValueAtTime(0.001, time);

    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, level * 0.18),
      time + 0.025
    );

    gain.gain.exponentialRampToValueAtTime(
      0.001,
      time + duration
    );

    oscillator.start(time);
    oscillator.stop(time + duration + 0.01);
  }

  nextAvailableTime = start + 1;

  return true;
}
