# 04 · Authentication and Progress Synchronisation

## 1. Principle: the WebView never holds credentials

The app already has a Supabase session, encrypted at rest through `largeSecureStore`. The lab needs that session for exactly one purpose: saving progress and attempts. Instead of moving the session into the web context, **move the writes into native code.**

| Approach | Tokens exposed to web context | Separate sign-in | Verdict |
|---|---|---|---|
| Token in URL (`#access_token=`) | Yes, and it also leaks into history, logs and referrers | No | **Forbidden** by the directive |
| Inject session (`injectedJavaScriptBeforeContentLoaded` → `supabase.auth.setSession`) | Yes. Access and refresh tokens become readable by every script on the page | No | Rejected. It doubles the refresh-token surface, and the two clients would race on refresh rotation. |
| Separate sign-in inside the WebView | Yes | **Yes** | Rejected (poor UX, which the directive also rules out) |
| Short-lived one-time code exchanged by the lab | Short-lived token in web context | No | Workable, but unnecessary |
| **Native persistence bridge** | **None** | **No** | **Recommended** |

## 2. How it works

```
 WebView (lab, embed mode)                         Native (RN)                              Supabase
 ─────────────────────────                         ───────────                              ────────
 progress.saveLessonPosition(...)  ──postMessage──► bridge validates schema + origin
                                                    attaches nothing from web; uses its own
                                                    authenticated client  ──────────────────► RLS insert/upsert
                                   ◄──postMessage── {id, ok|error}                           (member-own-row policies,
 loadResume(lab, lesson)           ──postMessage──► reads own rows ─────────────────────────►  v168/v172)
```

- **Messages** are typed JSON envelopes `{v:1, id, type, payload}`:
  - Allowed types: `lesson_position`, `attempt`, `resume_request`, `track`, `webgl_unavailable` and `ready`.
  - Every other type is dropped.
  - Payloads are validated in native code with the same constraints the database enforces: the `item_id` regex, `step_index` from 0 to 999, `content_version` length, and the allowed `attempt_type` values.
- **Origin check.** Native accepts a message only when `event.nativeEvent.url` starts with `https://apexaviationtx.com/systems-lab/`.
- **profile_id comes from the native session**, never from the payload. RLS enforces the same thing independently: `auth.uid() = profile_id`.
- **Writes use the existing tables:**
  - `portal_lesson_progress`, with the v172 columns `step_index` and `content_version`.
  - `systems_lab_attempts` (v168, extended by v172).
  - No new table is needed. **v172 must be applied first** (owner-gated, PR #362's preflight).

## 3. Session lifecycle

| Event | Behaviour |
|---|---|
| Token refresh | Handled only by the native Supabase client, as today. The WebView is unaffected. |
| Logout | Native unmounts the lab route (the auth guard redirects), clears the queued writes for that profile, and sends `dispose`. The WebView holds no auth state to clear. Call `WebView.clearCache` on logout to drop cached lab pages. |
| Session expiry | A bridge write fails with 401. Native keeps the item queued, AuthContext's existing refresh-or-sign-out path runs, and the queue flushes after re-auth **only if the same profile id signs back in.** |
| Account deletion | `delete-account` already hard-deletes or anonymises member rows. The native queue is cleared, and the lab's localStorage in the WebView is cleared through `injectJavaScript('localStorage.clear()')` before unmount (it holds non-sensitive positions only). |
| Different user signs in on the same device | The queue is keyed by profile id. Items for another profile are discarded and never re-attributed. |

## 4. Versioned progress, cross-device resume and conflicts

- **Resume key:** `(profile_id, lesson_id = 'lab-<lab>/<lesson>')`, storing `step_index` and `content_version`. This is the v172 design.
  - If the lesson version on the device differs from `content_version`, resume resets to step 0. This is already the v172 rule.
- **Conflict rule: furthest step wins**, with `updated_at` as the tiebreak.
  - The server upsert uses `step_index = greatest(existing, new)` when the content versions match, and the new value when they differ.
  - This can be done inside the client's upsert call or, more safely, in a small RPC (`save_lab_lesson_position`). That RPC is a later migration, not part of v172.
  - A student who opens the lab on the phone after reaching step 6 on the laptop resumes at step 6. Going back on purpose is a local action that does not overwrite.
- **Attempts are append-only.** `client_attempt_id` (UUID generated in the lab) has a unique index per profile, so a retried bridge write after a timeout cannot duplicate. The lab treats `23505` as success, as designed in v172.
- **Offline queue:** native persists queued bridge writes in AsyncStorage, capped at 200 items with oldest dropped first, and flushes them on NetInfo reconnect and on app foreground.

## 5. Readiness isolation

Lab writes remain **self-checks**:
- The bridge writes only to the two lab tables. It never writes `task_evidence`.
- `compute_readiness_snapshot()` does not read lab tables. The existing guard test stays in place, and a new native test asserts that the bridge type allowlist contains no evidence-writing type.

## 6. What never appears in URLs, logs or analytics

- Access tokens, refresh tokens, `apikey`, profile email.
- Native `logDevError` already redacts in production. Bridge payloads logged in development builds must have `payload` truncated and omitted in release builds.
- Analytics forwarded from the lab use the existing allowlist, with lab id, mode, step and score band only, and no identifiers beyond what the app's analytics already attaches.
