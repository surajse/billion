#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { scanUrl } from '../src/core/scanner.mjs';

const inputPath = process.argv[2];
const CONCURRENCY = 2;

async function loadUrls() {
  if (!inputPath) {
    return ['https://example.com', 'https://www.iana.org'];
  }
  const raw = await readFile(inputPath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Input JSON must be an array of URLs.');
  return parsed.filter((u) => typeof u === 'string' && u.trim());
}

async function runPool(urls) {
  const results = [];
  let idx = 0;

  async function worker() {
    while (idx < urls.length) {
      const current = urls[idx++];
      try {
        const r = await scanUrl(current, { allowPrivate: false });
        results.push({
          site: r.hostname,
          score: r.score,
          grade: r.grade,
          llms: r.llmsTxt.found ? 'Yes' : 'No',
          schema: r.meta.schemaTypes.length > 0 ? 'Yes' : 'No'
        });
      } catch (err) {
        results.push({ site: current, score: 0, grade: 'ERR', llms: '-', schema: '-', error: err.message });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker));
  return results.sort((a, b) => b.score - a.score);
}

const urls = await loadUrls();
const rows = await runPool(urls);

console.log('| Rank | Site | Gravity Score | Grade | llms.txt | JSON-LD |');
console.log('| :---: | :--- | :---: | :---: | :---: | :---: |');
rows.forEach((r, i) => {
  console.log(`| ${i + 1} | ${r.site} | ${r.score}/100 | ${r.grade} | ${r.llms} | ${r.schema} |`);
});
