import { useEffect } from 'react'
import { View, StyleSheet } from 'react-native'
import type { DrillStatus, MobileAcsTaskRef } from '../../shared/mobile-dto'
import { colors, spacing } from '../constants/theme'
import { AppText } from './AppText'
import { Button } from './Button'
import { Card } from './Card'
import { trackEngagement } from '../lib/engagement'
import { SectionHeader } from './SectionHeader'

interface TodaysDrillCardProps {
  status: DrillStatus
  estimatedMinutes: number
  targetAcsTasks: MobileAcsTaskRef[]
  onPress: () => void
  // AA-UX-003: when given, an unfinished drill records one daily_drill_shown
  // impression per drill per device (inert while the kill switch is off).
  drillId?: string
  surface?: 'native_home' | 'native_practice'
}

// Physical-device fix: "View Summary" promised a completion summary the
// current bootstrap/start contract can't actually show -- revisiting a
// completed drill only ever re-renders the same "this drill is already
// complete" acknowledgment, never real historical detail (score, which
// questions, etc.). Rather than promise a summary Sprint 1A can't
// deliver, the completed state is now an honest, non-interactive
// "Completed" label -- a real historical-summary screen is Sprint 1B+,
// not a backend endpoint added just to backfill this copy.
const STATUS_COPY: Record<DrillStatus, { title: string; cta: string }> = {
  pending: { title: "Today's Drill", cta: 'Start Drill' },
  in_progress: { title: "Today's Drill", cta: 'Continue Drill' },
  completed: { title: "Today's Drill — Done", cta: 'Completed' },
}

export function TodaysDrillCard({ status, estimatedMinutes, targetAcsTasks, onPress, drillId, surface }: TodaysDrillCardProps) {
  const copy = STATUS_COPY[status]
  const isCompleted = status === 'completed'

  useEffect(() => {
    if (drillId && surface && status !== 'completed') {
      void trackEngagement('daily_drill_shown', { drill_id: drillId, surface, status })
    }
  }, [drillId, surface, status])

  return (
    <Card accent="navy">
      <SectionHeader
        title={copy.title}
        subtitle={`${estimatedMinutes} min • ${targetAcsTasks.length} focus areas`}
        icon="today-outline"
        accent="navy"
      />

      {targetAcsTasks.length > 0 ? (
        <View style={styles.chipRow}>
          {targetAcsTasks.slice(0, 3).map((task) => (
            <View key={task.acs_task_id} style={styles.chip}>
              <AppText variant="caption" weight="semibold" color={colors.textPrimary}>
                {task.area_code}.{task.task_code}
                {task.task_title ? ` ${task.task_title}` : ''}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      <Button
        label={copy.cta}
        onPress={onPress}
        variant={isCompleted ? 'ghost' : 'primary'}
        disabled={isCompleted}
        accessibilityHint={isCompleted ? undefined : 'Begin today’s practice drill'}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  chip: {
    backgroundColor: colors.navySoft,
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
})
