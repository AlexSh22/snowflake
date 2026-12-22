import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';
import * as store from './store';
import type { Point } from './types';

const TASK = 'snowflake-track';

const toPoint = (l: Location.LocationObject): Point => ({
  t: Math.round(l.timestamp),
  lat: l.coords.latitude,
  lng: l.coords.longitude,
  alt: l.coords.altitude,
  acc: l.coords.accuracy,
});

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error) return console.warn('location task', error.message);
  const trip = store.openTrip();
  if (trip && data?.locations?.length) store.addPoints(trip.id, data.locations.map(toPoint));
});

export type StartResult = 'ok' | 'denied' | 'approximate' | 'gps-off';

async function allowed(): Promise<StartResult> {
  const p = await Location.requestForegroundPermissionsAsync();
  if (!p.granted) return 'denied';
  if (p.android?.accuracy === 'coarse') return 'approximate';
  return (await Location.hasServicesEnabledAsync()) ? 'ok' : 'gps-off';
}

export async function start(): Promise<StartResult> {
  const ok = await allowed();
  if (ok !== 'ok') return ok;
  // Recording works without this; only the "recording" notification would be hidden.
  if (Platform.OS === 'android' && Platform.Version >= 33)
    await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
  store.endTrips();
  store.beginTrip();
  try {
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 3000,
      distanceInterval: 0,
      foregroundService: {
        notificationTitle: 'Snowflake מקליט',
        notificationBody: 'המסלול נשמר גם כשהמסך נעול',
        notificationColor: '#0A56C4',
        killServiceOnDestroy: false,
      },
    });
  } catch (e) {
    store.endTrips();
    throw e;
  }
  return 'ok';
}

export async function stop() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
  store.endTrips();
}

/** True when a recording is open but Android no longer runs it, for example after a restart. */
export async function interrupted() {
  return !!store.openTrip() && !(await Location.hasStartedLocationUpdatesAsync(TASK));
}

/** Where the phone is now, or null. Uses the running recording when it is fresh. */
export async function here(): Promise<Point | null> {
  const trip = store.openTrip();
  const p = trip && store.lastPoint(trip.id);
  if (p && Date.now() - p.t < 10000 && (p.acc ?? 0) <= 30) return p;
  if ((await allowed()) === 'denied') return null;
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), 20000));
  const fix = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest }).then(toPoint, () => null);
  return Promise.race([fix, timeout]);
}

/** Follows the phone's position while the map is open. Returns a function that stops it. */
export async function follow(onPoint: (p: Point) => void): Promise<{ result: StartResult; stop: () => void }> {
  const result = await allowed();
  if (result === 'denied' || result === 'gps-off') return { result, stop: () => {} };
  const sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 3 }, (l) => onPoint(toPoint(l)));
  return { result: 'ok', stop: () => sub.remove() };
}
