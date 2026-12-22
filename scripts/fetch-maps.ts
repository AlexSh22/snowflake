// Downloads the maps of the major resorts once, so the app doesn't depend on a busy public server.
// Usage: npm run fetch-maps [-- gudauri bansko]. Existing files are kept; delete one to refresh it.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { download } from '../src/osm.ts';
import { RESORTS, slug } from '../src/resorts.ts';
import type { SkiMap } from '../src/types.ts';

const pause = (s: number) => new Promise((ok) => setTimeout(ok, s * 1000));
async function retry<T>(f: () => Promise<T>, wait: number): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await f(); } catch (e) {
      if (i === 3) throw e;
      console.log(`  try ${i} failed: ${e}`);
      await pause(wait * i);
    }
  }
}

/** Runs must go down and lifts up. Turns around lines that were drawn the other way. */
async function fixDirections(m: SkiMap) {
  const ways = m.ways.filter((w) => !w.area);
  const ends = ways.flatMap((w) => [w.line[0], w.line[w.line.length - 1]]);
  const heights: number[] = [];
  for (let i = 0; i < ends.length; i += 100) {
    const part = ends.slice(i, i + 100);
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${part.map((p) => p[0])}&longitude=${part.map((p) => p[1])}`;
    // One try only: the free height server limits requests, and waiting for it once cost a whole run.
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    heights.push(...((await r.json()) as { elevation: number[] }).elevation);
    await pause(3);
  }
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
  git('commit', '-qm', `Add the ${id} map`);
  git('push', '-q');
}

const only = process.argv.slice(2);
mkdirSync('public/maps', { recursive: true });
for (const r of RESORTS) {
  const id = slug(r.en), file = `public/maps/${id}.json`;
  if ((only.length && !only.includes(id)) || existsSync(file)) continue;
  try {
    const m = await retry(() => download(r.name, r), 30);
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
