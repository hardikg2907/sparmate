import { useState } from "react";

const KEY = "sparmate-step-sound";

function readOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}

/** The sound switch for the end of a step's time, kept per browser. On unless it was switched off. */
export function useStepSound(): [boolean, () => void] {
  const [on, setOn] = useState(readOn);
  const toggle = () => {
    const next = !on;
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? "1" : "0");
    } catch {
      // The choice then lasts only for this visit.
    }
  };
  return [on, toggle];
}

let context: AudioContext | null = null;

/** Browsers allow sound only after a gesture, so the context is made or woken on one. Returns the cleanup. */
export function armChime(): () => void {
  const wake = () => {
    try {
      context ??= new AudioContext();
      if (context.state === "suspended") void context.resume().catch(() => {});
    } catch {
      // No audio here; the cue on screen still shows.
    }
  };
  window.addEventListener("pointerdown", wake, true);
  window.addEventListener("keydown", wake, true);
  return () => {
    window.removeEventListener("pointerdown", wake, true);
    window.removeEventListener("keydown", wake, true);
  };
}

const NOTES = [660, 880];
const NOTE_S = 0.18;
const PEAK = 0.06;

/** Two short soft tones. Silent when the browser has not allowed audio yet. */
export function playChime(): void {
  try {
    if (!context || context.state !== "running") return;
    for (const [index, frequency] of NOTES.entries()) {
      const start = context.currentTime + index * NOTE_S;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      // Ramps in and out, because a tone that starts or stops at full level clicks.
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(PEAK, start + 0.03);
      gain.gain.linearRampToValueAtTime(0, start + NOTE_S);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + NOTE_S);
    }
  } catch {
    // A sound that cannot play is not worth an error.
  }
}
