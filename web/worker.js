// Runs the real Python code (engine.py, bridge.py, logic.py) inside the browser.
import { loadPyodide } from "../vendor/pyodide/pyodide.mjs";

let bridge;
let printed = [];
let printedCount = 0;

const ready = (async () => {
  const python = await loadPyodide({ indexURL: new URL("../vendor/pyodide/", import.meta.url).href });
  const keep = (line) => { if (printedCount++ < 300) printed.push(line); };
  python.setStdout({ batched: keep });
  python.setStderr({ batched: keep });
  for (const name of ["engine.py", "bridge.py"]) {
    const reply = await fetch(new URL("../" + name, import.meta.url), { cache: "no-cache" });
    if (!reply.ok) throw new Error(`Couldn't load ${name}`);
    python.FS.writeFile(name, await reply.text());
  }
  python.runPython("import sys; sys.path.insert(0, '.')");
  bridge = python.pyimport("bridge");
})();

self.onmessage = async ({ data: { id, call, args } }) => {
  try {
    await ready;
    if (call === "new_game") printedCount = 0;
    const result = call === "ready" ? {} : JSON.parse(bridge[call](...args));
    self.postMessage({ id, result, printed });
  } catch (error) {
    self.postMessage({ id, result: { error: String(error.message || error), line: null }, printed });
  }
  printed = [];
};
