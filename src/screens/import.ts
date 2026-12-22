import * as ImagePicker from 'expo-image-picker';
import { cameraTime, nameTime, readExif } from '../exif';
import * as files from '../files';
import { freeTime, placeAtTime } from '../match';
import { bytesOf, forget, shrink } from '../shrink';
import * as store from '../store';

export type Imported = { ids: number[]; placed: number; again: number; failed: number };
const LIMIT = 100;

/** Picks photos from the phone's gallery. Null when nothing was chosen. */
export async function pick() {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: LIMIT, orderedSelection: false, exif: true, quality: 1 });
  return r.canceled || !r.assets.length ? null : r.assets;
}

/**
 * Copies the chosen photos into the app, smaller, with the time and place they were taken.
 * The place comes from the photo itself, or else from what this phone was recording at that moment.
 */
export async function bringIn(assets: ImagePicker.ImagePickerAsset[], onStep: (done: number, all: number) => void): Promise<Imported> {
  const out: Imported = { ids: [], placed: 0, again: 0, failed: 0 };
  const seen = new Set(store.setting<string[]>('imported', []));
  const used = new Set(store.photos().map((p) => p.t));
  const trips = store.trips();
  for (const [i, a] of assets.entries()) {
    onStep(i, assets.length);
    let small = '';
    try {
      const bytes = new Uint8Array(await bytesOf(a.uri));
      const own = readExif(bytes.subarray(0, 262144));
      const x = a.exif ?? {};
      // Formats other than JPEG are read by the phone itself.
      const taken = own.t ?? cameraTime(x.DateTimeOriginal ?? x.DateTime, x.OffsetTimeOriginal ?? x.OffsetTime) ?? nameTime(a.fileName) ?? a.file?.lastModified ?? null;
      const key = `${taken ?? a.fileName ?? ''}|${bytes.length}|${a.width}x${a.height}`;
      if (seen.has(key)) { out.again++; continue; }
      const t = freeTime(taken ?? Date.now(), used);
      small = await shrink(a.uri, 2048, 0.82);
      const id = store.addPhoto(t, await files.keepPhoto(small, t));
      let place = own.place;
      if (!place && taken != null) {
        const trip = trips.find((r) => taken >= r.start - 180000 && taken <= (r.stop ?? Date.now()) + 180000);
        place = trip ? placeAtTime(store.points(trip.id), taken) : null;
      }
      if (place) { store.placePhoto(id, place); out.placed++; }
      out.ids.push(id);
      seen.add(key);
    } catch (e) {
      console.warn('import:', e);
      out.failed++;
    } finally {
      if (small) forget(small);
    }
  }
  store.saveSetting('imported', [...seen].slice(-5000));
  onStep(assets.length, assets.length);
  return out;
}
