// Downloads the maps of the major resorts once, so the app doesn't depend on a busy public server.
// Usage: npm run fetch-maps [-- gudauri bansko]. Maps with details of places (`v` 2) are kept; delete one to refresh it.
// MINUTES stops the run in time, and the next one continues.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { heightAt } from './heights.ts';
import { download } from '../src/osm.ts';
import { RESORTS, slug } from '../src/resorts.ts';
import type { SkiMap } from '../src/types.ts';

const only = process.argv.slice(2);
const pause = (s: number) => new Promise((ok) => setTimeout(ok, s * 1000));
async function retry<T>(f: () => Promise<T>, wait: number): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await f(); } catch (e) {
      if (i === (only.length ? 8 : 3)) throw e;
      console.log(`  try ${i} failed: ${e}`);
      await pause(wait * i);
    }
  }
}

/** Runs must go down and lifts up. Turns around lines that were drawn the other way. */
async function fixDirections(m: SkiMap) {
  const ways = m.ways.filter((w) => !w.area);
  const heights: number[] = [];
  for (const w of ways) for (const [lat, lng] of [w.line[0], w.line[w.line.length - 1]]) heights.push(await heightAt(lat, lng));
  const turned: string[] = [];
  ways.forEach((w, i) => {
    const climb = heights[2 * i + 1] - heights[2 * i];
    // The height data is coarse, so only clear cases are changed.
    if (w.level === 'lift' ? climb < -20 : climb > 30) { w.line.reverse(); turned.push(`${w.level} ${w.name || '?'} (${climb} m)`); }
  });
  return turned;
}

/** On GitHub each map is committed at once, so a run that is cut short keeps what it has. */
function commit(file: string, id: string) {
  if (process.env.COMMIT_MAPS !== '1') return;
  const git = (...args: string[]) => execFileSync('git', args, { stdio: 'inherit' });
  git('add', file);
  git('commit', '-qm', `Update the ${id} map`);
  git('pull', '-q', '--rebase');
  git('push', '-q');
}

mkdirSync('public/maps', { recursive: true });
const stopAt = Date.now() + Number(process.env.MINUTES || 600) * 60000;
// Three rounds: a server that was busy may answer later.
for (const r of [...RESORTS, ...RESORTS, ...RESORTS]) {
  const id = slug(r.en), file = `public/maps/${id}.json`;
  if (only.length && !only.includes(id)) continue;
  const old = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as SkiMap) : null;
  if (old?.v === 2) continue;
  if (Date.now() > stopAt) { console.log('out of time, the rest is left for the next run'); break; }
  try {
    const m = await retry(async () => {
      const x = await download(r.name, r);
      // The small answer of a busy server has no places. It is better than nothing, but not than what we have.
      if (old && x.v !== 2) throw new Error('only runs and lifts came back; the old map stays');
      return x;
    }, only.length ? 90 : 30);
    const lifts = m.ways.filter((w) => w.level === 'lift').length;
    if (!lifts || lifts === m.ways.length) throw new Error(`only ${m.ways.length} ways, ${lifts} lifts`);
    let turned = 'directions not checked';
    try { turned = `turned: ${(await fixDirections(m)).join(', ') || 'none'}`; } catch (e) { console.log(`  heights: ${e}`); }
    writeFileSync(file, JSON.stringify(m));
    commit(file, id);
    console.log(`${id}: ${m.ways.length} ways, ${lifts} lifts, ${m.spots.length} places; ${turned}`);
  } catch (e) {
    console.log(`${id}: FAILED ${e}`);
  }
  await pause(8);
}
