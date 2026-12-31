// Small sounds made from scratch, so there are no sound files to load.
let audio, on = localStorage.getItem("sound") !== "off";
export const soundOn = () => on;
export function setSound(value) { on = value; localStorage.setItem("sound", on ? "on" : "off"); }
export function wake() { try { audio ??= new AudioContext(); if (audio.state === "suspended") audio.resume(); } catch { /* no sound here */ } }
function note(freq, start, length, volume, type = "triangle") {
  const at = audio.currentTime + start, tone = audio.createOscillator(), gain = audio.createGain();
  tone.type = type; tone.frequency.value = freq;
  gain.gain.setValueAtTime(volume, at); gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  tone.connect(gain).connect(audio.destination); tone.start(at); tone.stop(at + length);
}
const SOUNDS = {
  ant: () => note(880, 0, .07, .035, "sine"), car: () => note(520, 0, .09, .05),
  arrow: () => note(300, 0, .05, .08, "square"), go: () => note(784, 0, .35, .14),
  block: () => { note(170, 0, .3, .16, "sawtooth"); note(130, .2, .4, .16, "sawtooth"); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .12, .3, .12)), lose: () => [392, 330, 262].forEach((f, i) => note(f, i * .17, .35, .12)),
};
export function play(name) { if (on && audio?.state === "running") SOUNDS[name](); }
