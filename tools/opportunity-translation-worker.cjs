'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { parentPort, workerData } = require('node:worker_threads');
const entry = workerData.entry;

// Provide the Web Worker APIs expected by the upstream Bergamot worker.
globalThis.self = {
  location: pathToFileURL(entry),
  set Module(value) { globalThis.Module = value; },
  addEventListener(event, fn) { parentPort.on(event, data => fn({ data })); },
  postMessage(message) { parentPort.postMessage(message); },
  async fetch(url) {
    const binary = await fs.promises.readFile(url);
    return new Response(binary, { headers: { 'Content-Type': 'application/wasm' } });
  },
  importScripts(script) {
    const filename = path.join(path.dirname(entry), script);
    vm.runInThisContext(fs.readFileSync(filename, 'utf8'), { filename });
  },
};

vm.runInThisContext(fs.readFileSync(entry, 'utf8'), { filename: entry });
