// Types for core.js (AA-UX-002). Keep in step with core.js.
export type EngagementMode = 'off' | 'dry_run' | 'on'
export type EngagementPlatform = 'web' | 'ios' | 'android'
export type EngagementProps = Record<string, string | number | boolean | null | undefined>
export type TrackResult = string

export interface EngagementRow {
  event_name: string
  profile_id: string
  properties: Record<string, unknown>
}

export interface EngagementStorage {
  get(key: string): string | null | Promise<string | null>
  set(key: string, value: string): void | Promise<void>
}

export interface TrackerOptions {
  dictionary: unknown
  platform: EngagementPlatform
  getMode(): string | undefined
  getProfileId(): Promise<string | null> | string | null
  insert(row: EngagementRow): Promise<unknown>
  storage?: EngagementStorage | null
  newId?(): string
  now?(): number
  appVersion?: string | null
  log?(message: string, data?: unknown): void
  queueEnabled?: boolean
}

export interface Tracker {
  track(name: string, props?: EngagementProps): Promise<TrackResult>
  flush(): Promise<number>
  sessionId: string
}

export function resolveMode(value: unknown): EngagementMode
export function validateEvent(
  dictionary: unknown,
  name: string,
  props?: EngagementProps,
): { ok: true; properties: Record<string, unknown> } | { ok: false; reason: string }
export function createTracker(options: TrackerOptions): Tracker
