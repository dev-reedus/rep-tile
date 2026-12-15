export type Sound = { play(): void };

/** A short 880 Hz beep via Web Audio (no audio file); silent without it. */
export function createSound(AudioCtor: typeof AudioContext | undefined): Sound {
  let ctx: AudioContext | null = null;
  return {
    play() {
      if (AudioCtor === undefined) return;
      try {
        ctx ??= new AudioCtor();
        if (ctx.state === "suspended") void ctx.resume();
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.25);
      } catch {
        // No sound is better than a broken screen.
      }
    },
  };
}
