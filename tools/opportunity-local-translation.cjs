'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const bergamotDir = path.join(__dirname, '..', 'runtime', 'bergamot-models');
const models = {
  enzh: { model: 'model.enzh.intgemm.alphas.bin', lex: 'lex.50.50.enzh.s2t.bin', srcvocab: 'srcvocab.enzh.spm', trgvocab: 'trgvocab.enzh.spm' },
  jaen: { model: 'model.jaen.intgemm.alphas.bin', lex: 'lex.50.50.jaen.s2t.bin', vocab: 'vocab.jaen.spm' },
};
const hasModel = pair => Object.values(models[pair]).every(file => fs.existsSync(path.join(bergamotDir, file)));
function ready(language) {
  return hasModel('enzh') && (!language || language === 'en' || (language === 'ja' && hasModel('jaen')));
}

let bergamotLoading;
async function translateBergamot(text, language) {
  bergamotLoading ??= import('@browsermt/bergamot-translator').then(({ BatchTranslator, TranslatorBacking }) => {
    class LocalBacking extends TranslatorBacking {
      async loadModelRegistery() {
        return Object.entries(models).filter(([pair]) => hasModel(pair)).map(([pair, files]) => ({
          from: pair.slice(0, 2), to: pair.slice(2),
          files: Object.fromEntries(Object.entries(files).map(([part, name]) => [part, { name }])),
        }));
      }
      async fetch(name) {
        const bytes = await fs.promises.readFile(path.join(bergamotDir, name));
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      }
      async loadWorker() {
        const entry = path.join(path.dirname(require.resolve('@browsermt/bergamot-translator')), 'worker', 'translator-worker.js');
        const worker = new Worker(path.join(__dirname, 'opportunity-translation-worker.cjs'), { workerData: { entry } });
        const pending = new Map();
        let next = 0;
        let failure;
        const fail = error => {
          failure = error;
          for (const job of pending.values()) job.reject(error);
          pending.clear();
        };
        worker.on('error', fail);
        worker.on('exit', code => fail(new Error(`翻译进程已退出（${code}）`)));
        worker.on('message', ({ id, result, error }) => {
          const job = pending.get(id);
          if (!job) return;
          pending.delete(id);
          if (error) job.reject(new Error(error.message));
          else job.resolve(result);
        });
        const call = (name, ...args) => new Promise((resolve, reject) => {
          if (failure) return reject(failure);
          const id = ++next;
          const timer = setTimeout(() => {
            fail(new Error('本地翻译超时，稍后重试'));
            void worker.terminate();
          }, 120_000);
          pending.set(id, {
            resolve(value) { clearTimeout(timer); resolve(value); },
            reject(error) { clearTimeout(timer); reject(error); },
          });
          worker.postMessage({ id, name, args });
        });
        try { await call('initialize', this.options); }
        catch (error) { await worker.terminate(); throw error; }
        return { worker, exports: new Proxy({}, {
          get: (_, name) => name === 'then' ? undefined : (...args) => call(name, ...args),
        }) };
      }
    }
    return new BatchTranslator({ workers: 1 }, new LocalBacking());
  }).catch(error => { bergamotLoading = undefined; throw error; });


  const translator=await bergamotLoading;
  const run = async value => {
    try { return (await translator.translate({ from: language, to: 'zh', text: value })).target.text.trim(); }
    catch (error) {
      bergamotLoading = undefined;
      await translator.delete();
      throw error;
    }
  };
  const value=await run(text);
  const numbers=value=>(value.match(/\d+(?:[.,]\d+)*/g)||[]).map(x=>x.replace(/,(?=\d{3}(?:\D|$))/g,'')).sort();
  const preservesNumbers = output => {
    const remaining = numbers(output);
    return numbers(text).every(number => {
      const index = remaining.indexOf(number);
      if (index < 0) return false;
      remaining.splice(index, 1);
      return true;
    });
  };
  // Translating spelled-out months or quantities may legitimately add a number.
  if (preservesNumbers(value)) return value;
  // Some older MT models rewrite decimal numbers. Keep these values outside MT.
  const parts=text.split(/(\d+(?:[.,]\d+)*(?:\s*[%％])?)/g);
  const output = [];
  for (let index = 0; index < parts.length; index++) {
    output.push(index % 2 || !parts[index].trim() ? parts[index] : await run(parts[index].trim()));
  }
  const safe=output.join(' ');
  if (!preservesNumbers(safe)) throw new Error('译文数值核对失败，暂不保存');
  return safe;
}
module.exports={ready,translate:translateBergamot};
