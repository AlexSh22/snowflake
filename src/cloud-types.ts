import type { Pin, Place, Point } from './types';

/** The contract between the app's screens and the shared-trip backend (`src/cloud.ts`). */
export type Provider = 'google' | 'facebook';
/** A `guest` entered with only a name. That login lives on this device and can't be recovered. */
export type User = { id: string; name: string; color: number; guest: boolean };
/** A shared ski trip. `code` is what a friend types to join. */
export type Group = { id: string; name: string; code: string };
export type Member = { id: string; name: string; color: number; me: boolean; last: (Place & { t: number }) | null };
/** Items other members (or this user) shared. Ids are cloud ids, unrelated to local ids. */
export type SharedPin = Omit<Pin, 'id'> & { id: string; by: string; mine: boolean };
export type SharedPhoto = { id: string; by: string; mine: boolean; t: number; url: string; /** A small preview; the full picture when there is none. */ thumb: string; lat: number | null; lng: number | null; alt: number | null };
/** One person's day in a trip. `day` is a local date, YYYY-MM-DD. Speed is left out on purpose. */
export type DayStats = { day: string; km: number; down: number; runs: number; /** Minutes after midnight. */ firstLift?: number | null; /** Minutes. */ rest?: number | null; top?: number | null };
export type SharedDay = DayStats & { by: string; mine: boolean };
export type Shared = { members: Member[]; pins: SharedPin[]; photos: SharedPhoto[]; days: SharedDay[] };

export interface Cloud {
  /** False when the build has no backend settings. Every screen must work without it. */
  configured: boolean;
  /** Calls back at once with the current user (or null), then on every change. Returns an unsubscribe. */
  onUser(f: (u: User | null) => void): () => void;
  /** Outside logins that are switched on in Supabase right now, so turning one on needs no new version. Empty without a network. */
  providers(): Promise<Provider[]>;
  /** Enters with a name only, with no account or password. */
  enter(name: string, color: number): Promise<void>;
  /** Changes this person's own name and avatar colour (0 to 7), also for their friends. */
  setProfile(name: string, color: number): Promise<void>;
  /** Resolves false when the person closes the login page. On the web it redirects the page. */
  signIn(p: Provider): Promise<boolean>;
  signOut(): Promise<void>;
  groups(): Promise<Group[]>;
  createGroup(name: string): Promise<Group>;
  /** Rejects with Error('bad-code') when no trip has this code. */
  joinGroup(code: string): Promise<Group>;
  leaveGroup(id: string): Promise<void>;
  load(group: string): Promise<Shared>;
  /** Calls back when anything in the trip changes. Returns an unsubscribe. */
  watch(group: string, onChange: () => void): () => void;
  sharePin(group: string, p: Omit<Pin, 'id'>): Promise<void>;
  removePin(id: string): Promise<void>;
  sharePhoto(group: string, p: { uri: string; t: number; lat: number | null; lng: number | null; alt: number | null }): Promise<void>;
  removePhoto(id: string): Promise<void>;
  /** Bytes taken by the photos of all trips together. */
  storageUsed(): Promise<number>;
  /** Saves this person's totals for a day, replacing earlier totals for it. */
  shareDay(group: string, d: DayStats): Promise<void>;
  /** Off unless the person turns it on for this trip. `null` erases the stored position. */
  shareLocation(group: string, p: Point | null): Promise<void>;
}
