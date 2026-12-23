// Certificate-scoped Checkride Prep: ACS navigation, questions, scenarios and
// the student's own study coverage. Access is decided by the server on every
// load; the route parameter only says which product to ask for.
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { Screen } from '../../../../components/Screen'
import { Card } from '../../../../components/Card'
import { AppText } from '../../../../components/AppText'
import { Button } from '../../../../components/Button'
import { ErrorState, LoadingState, EmptyState } from '../../../../components/StateViews'
import { useBootstrapContext } from '../../../../contexts/BootstrapContext'
import {
  fetchCheckrideContent,
  fetchCheckrideProgress,
  saveCheckrideRating,
  type CertificateKey,
  type CheckrideContent,
  type CheckrideItem,
  type CheckrideProgress,
} from '../../../../lib/api/checkridePrep'
import { ApiError, logDevError } from '../../../../lib/api/errors'
import { acsCodes, acsTree } from '../../../../lib/checkrideTree'
import { computeReadiness, type SelfRating } from '../../../../../portal/supabase/functions/_shared/checkridePrep'
import { colors, spacing } from '../../../../constants/theme'

type Tab = 'study' | 'scenarios' | 'progress'
const TABS: [Tab, string][] = [['study', 'ACS study'], ['scenarios', 'Scenarios'], ['progress', 'Progress']]
const RATINGS: [SelfRating, string][] = [['needs_work', 'Needs work'], ['partial', 'Partly there'], ['confident', 'Confident']]

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const lines = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : [])

function Row({ label, open, onPress }: { label: string; open: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.row}>
      <AppText variant="subtitle" weight="semibold">
        {open ? '▾ ' : '▸ '}
        {label}
      </AppText>
    </Pressable>
  )
}

function Block({ label, value }: { label: string; value: string | string[] }) {
  if (!value.length) return null
  return (
    <View style={styles.block}>
      <AppText variant="label" weight="semibold" color={colors.gold}>
        {label}
      </AppText>
      {(Array.isArray(value) ? value.map((v) => `• ${v}`) : [value]).map((line, i) => (
        <AppText key={i} variant="body">
          {line}
        </AppText>
      ))}
    </View>
  )
}

export default function CheckrideStudyScreen() {
  const certificate = useLocalSearchParams<{ certificate: string }>().certificate as CertificateKey
  // Keyed so one certificate's state can never appear under another.
  return <CertificateStudy key={certificate} certificate={certificate} />
}

function CertificateStudy({ certificate }: { certificate: CertificateKey }) {
  const bootstrap = useBootstrapContext()
  const userId = bootstrap.data?.user.id

  const [content, setContent] = useState<CheckrideContent | null>(null)
  const [progress, setProgress] = useState<CheckrideProgress[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<Tab>('study')
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!userId) return undefined
    let current = true
    Promise.all([fetchCheckrideContent(certificate), fetchCheckrideProgress(userId, certificate)])
      .then(([next, rows]) => {
        if (!current) return
        setContent(next)
        setProgress(rows)
      })
      .catch((err) => {
        logDevError('CheckrideStudyScreen', err)
        if (current) setError(err instanceof ApiError ? err.userMessage : 'We couldn’t load your study material.')
      })
    return () => {
      current = false
    }
  }, [certificate, userId, attempt])

  const retry = () => {
    setError('')
    setAttempt((n) => n + 1)
  }

  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }))

  async function rate(itemKey: string, rating: SelfRating) {
    if (!userId) return
    const previous = progress.find((p) => p.item_key === itemKey)
    const row = { item_key: itemKey, self_rating: rating, times_practiced: (previous?.times_practiced ?? 0) + 1 }
    try {
      await saveCheckrideRating(userId, certificate, row)
      setProgress((list) => [...list.filter((p) => p.item_key !== itemKey), row])
      setNotice('')
    } catch (err) {
      logDevError('saveCheckrideRating', err)
      setNotice('Your rating was not saved. Please try again.')
    }
  }

  if (error) {
    return (
      <Screen scroll={false}>
        <ErrorState message={error} onRetry={retry} />
      </Screen>
    )
  }
  if (!content) {
    return (
      <Screen scroll={false}>
        <LoadingState label="Loading Checkride Prep…" />
      </Screen>
    )
  }

  const of = (collection: string) => content.items.filter((i) => i.collection === collection)
  const questions = of('questions')

  const question = (item: CheckrideItem, where: string) => {
    const id = `${where}:${item.key}`
    const rating = progress.find((p) => p.item_key === item.key)?.self_rating
    return (
      <View key={id} style={styles.indent}>
        <Row label={text(item.body.question)} open={!!open[id]} onPress={() => toggle(id)} />
        {open[id] ? (
          <Card>
            <Block label="Model answer" value={text(item.body.model_answer)} />
            <Block label="Why" value={text(item.body.explanation)} />
            <Block label="Common mistakes" value={lines(item.body.common_mistakes)} />
            <Block label="What is being evaluated" value={text(item.body.dpe_evaluating)} />
            <Block label="On a real flight" value={text(item.body.real_world)} />
            <Block label="Exceptions and limits" value={text(item.body.caveats)} />
            {RATINGS.map(([value, label]) => (
              <Button key={value} label={rating === value ? `✓ ${label}` : label} variant={rating === value ? 'primary' : 'ghost'} onPress={() => rate(item.key, value)} />
            ))}
          </Card>
        ) : null}
      </View>
    )
  }

  const readiness = computeReadiness(
    questions.map((q) => ({ item_key: q.key, acs: acsCodes(q) })),
    progress,
  )

  return (
    <Screen>
      {content.preview ? (
        <AppText variant="caption" color={colors.gold}>
          Admin preview: includes material not yet approved.
        </AppText>
      ) : null}
      <View style={styles.tabs}>
        {TABS.map(([key, label]) => (
          <Button key={key} label={label} variant={tab === key ? 'primary' : 'ghost'} onPress={() => setTab(key)} style={styles.tab} />
        ))}
      </View>
      {notice ? (
        <AppText variant="body" accessibilityLiveRegion="polite">
          {notice}
        </AppText>
      ) : null}
      {!content.items.length ? <EmptyState title="No study material yet" /> : null}

      {tab === 'study'
        ? acsTree(questions, content.acsOutline).map((area) => (
            <View key={area.area}>
              <Row label={`Area ${area.area}${area.title ? `. ${area.title}` : ''}`} open={!!open[area.area]} onPress={() => toggle(area.area)} />
              {open[area.area]
                ? area.tasks.map((task) => {
                    const id = `${area.area}.${task.task}`
                    return (
                      <View key={id} style={styles.indent}>
                        <Row label={`Task ${task.task}${task.title ? `. ${task.title}` : ''} (${task.questions.length})`} open={!!open[id]} onPress={() => toggle(id)} />
                        {open[id] ? task.questions.map((q) => question(q, id)) : null}
                      </View>
                    )
                  })
                : null}
            </View>
          ))
        : null}

      {tab === 'scenarios'
        ? of('scenarios').map((s) => (
            <View key={s.key}>
              <Row label={text(s.body.title)} open={!!open[s.key]} onPress={() => toggle(s.key)} />
              {open[s.key] ? (
                <Card>
                  <Block label="Situation" value={text(s.body.situation)} />
                  {(Array.isArray(s.body.decision_points) ? (s.body.decision_points as Record<string, unknown>[]) : []).map((d, i) => (
                    <View key={i}>
                      <Row label={`Decision ${i + 1}: ${text(d.prompt)}`} open={!!open[`${s.key}:${i}`]} onPress={() => toggle(`${s.key}:${i}`)} />
                      {open[`${s.key}:${i}`] ? (
                        <>
                          <Block label="Strong response" value={text(d.strong_response)} />
                          <Block label="Red flags" value={lines(d.red_flags)} />
                        </>
                      ) : null}
                    </View>
                  ))}
                  <Block label="Debrief" value={text(s.body.debrief)} />
                </Card>
              ) : null}
            </View>
          ))
        : null}

      {tab === 'progress' ? (
        <>
          <AppText variant="body" color={colors.mutedText}>
            Study coverage from your own ratings. It does not predict a checkride result.
          </AppText>
          {readiness.map((r) => (
            <Card key={r.area}>
              <AppText variant="subtitle" weight="semibold">
                Area {r.area}: {r.status.replace(/_/g, ' ')}
              </AppText>
              <AppText variant="body">
                {r.practiced} of {r.total} practiced, {r.confident} confident, {r.needsWork} need work
              </AppText>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: 48, justifyContent: 'center', paddingVertical: spacing.sm },
  indent: { paddingLeft: spacing.md },
  block: { gap: spacing.xs },
  tabs: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  tab: { flexGrow: 1 },
})
