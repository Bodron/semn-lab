import { cp, readdir, readFile, writeFile } from 'node:fs/promises';

const target = new URL('../public/vision/wasm/', import.meta.url);
await cp(
  new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url),
  target,
  { recursive: true },
);

// Emscripten sends TensorFlow's CPU startup notice to stderr. Use its actual severity
// so Next.js does not surface the notice as a runtime issue in development.
for (const name of await readdir(target)) {
  if (!name.endsWith('.js')) continue;
  const file = new URL(name, target);
  const source = await readFile(file, 'utf8');
  const updated = source.replace('var err = console.error.bind(console);', `var err = function (message, ...args) {
    if (typeof message === "string" && message.trim() === "INFO: Created TensorFlow Lite XNNPACK delegate for CPU.") {
      console.info(message, ...args);
      return;
    }
    console.error(message, ...args);
  };`);
  if (updated !== source) await writeFile(file, updated);
}
