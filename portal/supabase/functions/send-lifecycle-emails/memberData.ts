// Everything the per-member campaigns need to read, loaded once per run.
//
// The job used to ask the database several questions about each member
// (about 3,900 requests for 315 members) and was killed by the platform's
// CPU limit before it reached all of them. Each table is now read once
// and the per-member questions are answered from memory.

const PAGE_SIZE = 1000

// Reads every matching row. Continues until an empty page, so a server
// row limit lower than PAGE_SIZE cannot silently cut the result short.
// Throws on error: a partly loaded send history would re-send email.
export async function fetchAll(
  supabase: any,
  table: string,
  columns: string,
  orderBy: string[],
  filter?: { column: string; values: string[] },
): Promise<any[]> {
  const rows: any[] = []
  for (;;) {
    let query = supabase.from(table).select(columns)
    if (filter) query = query.in(filter.column, filter.values)
    for (const column of orderBy) query = query.order(column)
    const { data, error } = await query.range(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) throw new Error(`loading ${table} failed: ${error.message}`)
    if (!data?.length) return rows
    rows.push(...data)
  }
}

function byProfile(rows: any[]): (profileId: string) => any[] {
  const map = new Map<string, any[]>()
  for (const row of rows) {
    const list = map.get(row.profile_id)
    if (list) list.push(row)
    else map.set(row.profile_id, [row])
  }
  return (profileId) => map.get(profileId) ?? []
}

export async function loadMemberData(supabase: any, types: { events: string[]; emails: string[] }) {
  const [events, emails, questions, scenarios, attempts, sessions, activity, checkrideDates] = await Promise.all([
    fetchAll(supabase, 'portal_events', 'profile_id,event_type', ['id'], { column: 'event_type', values: types.events }),
    fetchAll(supabase, 'portal_email_log', 'profile_id,email_type,sent_at', ['id'], { column: 'email_type', values: types.emails }),
    fetchAll(supabase, 'portal_question_progress', 'profile_id,question_id,answered_count,completed,updated_at', ['profile_id', 'question_id']),
    fetchAll(supabase, 'portal_scenario_progress', 'profile_id,scenario_id,completed,updated_at', ['profile_id', 'scenario_id']),
    fetchAll(supabase, 'portal_practice_attempts', 'profile_id,mode,started_at,completed_at', ['id']),
    fetchAll(supabase, 'ai_dpe_sessions', 'profile_id,started_at', ['id']),
    fetchAll(supabase, 'portal_study_activity', 'profile_id,activity_date,seconds', ['profile_id', 'activity_date']),
    fetchAll(supabase, 'portal_checkride_date', 'profile_id,checkride_date', ['profile_id']),
  ])

  const eventTypes = new Set(types.events)
  const emailTypes = new Set(types.emails)
  // Asking about a type that was not loaded would read as "never sent".
  const assertLoaded = (loaded: Set<string>, type: string) => {
    if (!loaded.has(type)) throw new Error(`history for "${type}" was not loaded`)
  }

  const fired = new Set<string>()
  const lastEmail = new Map<string, number>()
  const addEvent = (profileId: string, type: string) => { fired.add(`${profileId} ${type}`) }
  const addEmail = (profileId: string, type: string, sentAt: number = Date.now()) => {
    const key = `${profileId} ${type}`
    if (!(lastEmail.get(key)! >= sentAt)) lastEmail.set(key, sentAt)
  }
  for (const row of events) addEvent(row.profile_id, row.event_type)
  for (const row of emails) addEmail(row.profile_id, row.email_type, new Date(row.sent_at).getTime())

  const checkrideDate = new Map<string, string>(checkrideDates.map((r: any) => [r.profile_id, r.checkride_date]))

  return {
    addEvent,
    addEmail,
    hasEvent(profileId: string, type: string): boolean {
      assertLoaded(eventTypes, type)
      return fired.has(`${profileId} ${type}`)
    },
    daysSinceEmail(profileId: string, type: string): number {
      assertLoaded(emailTypes, type)
      const sentAt = lastEmail.get(`${profileId} ${type}`)
      return sentAt === undefined ? Infinity : (Date.now() - sentAt) / 86400000
    },
    questionProgress: byProfile(questions),
    scenarioProgress: byProfile(scenarios),
    practiceAttempts: byProfile(attempts),
    aiDpeSessions: byProfile(sessions),
    studyActivity: byProfile(activity),
    checkrideDate: (profileId: string): string | undefined => checkrideDate.get(profileId),
  }
}

export type MemberData = Awaited<ReturnType<typeof loadMemberData>>
