let audio: AudioContext | undefined;

export const soundOn = () => localStorage.getItem('sound') !== '0';

/** Beep sintetis (tanpa file audio) dan getar singkat. */
export function beep(ok = true) {
  navigator.vibrate?.(ok ? 60 : [80, 60, 80]);
  if (!soundOn()) return;
  audio ??= new AudioContext();
  void audio.resume();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = ok ? 1200 : 320;
  gain.gain.value = 0.15;
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + (ok ? 0.09 : 0.25));
}
