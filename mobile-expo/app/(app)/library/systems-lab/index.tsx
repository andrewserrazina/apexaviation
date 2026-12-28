import { useEffect } from 'react'
import { router } from 'expo-router'
import { AppText } from '../../../../components/AppText'
import { Button } from '../../../../components/Button'
import { Card } from '../../../../components/Card'
import { Screen } from '../../../../components/Screen'
import { SectionHeader } from '../../../../components/SectionHeader'
import { LoadingState } from '../../../../components/StateViews'
import { colors } from '../../../../constants/theme'
import { useAuth } from '../../../../contexts/AuthContext'
import { useBootstrapContext } from '../../../../contexts/BootstrapContext'
import { useLabProgress } from '../../../../hooks/useLabProgress'
import { track } from '../../../../lib/systemsLab/progress'
import release from '../../../../systems-lab/release.json'

export default function LabHome() {
  const user = useAuth().session?.user.id
  return user ? <Discovery key={user} user={user} /> : null
}

function Discovery({ user }: { user: string }) {
  const access = useBootstrapContext().data?.access
  const { data, warning, refresh } = useLabProgress(user, access?.systems_lab_access !== false)
  useEffect(() => { if (access?.systems_lab_access !== false) void track(user, 'hub_viewed') }, [user, access?.systems_lab_access])
  if (access?.systems_lab_access === false) {
    return (
      <Screen>
        <Button label="‹ Library" variant="ghost" onPress={() => router.dismissTo('/(app)/library')} />
        <SectionHeader title="Systems Lab" subtitle="Included with Apex Advantage All-Access." />
        <Card accent="gold">
          <AppText weight="semibold">Systems Lab is a premium member benefit</AppText>
          <AppText>Join Apex Advantage All-Access for $19.99/month. Existing standalone purchases and saved records are preserved.</AppText>
        </Card>
      </Screen>
    )
  }
  const continuing = data && (data.step > 0 || data.completed)
  return (
    <Screen>
      <Button label="‹ Library" variant="ghost" onPress={() => router.dismissTo('/(app)/library')} />
      <SectionHeader title="Systems Lab" subtitle="Explore the aircraft, follow a guided lesson and check your understanding." />
      <Card accent="gold">
        <AppText variant="label" color={colors.gold}>LAB 01  ·  PA-28-140</AppText>
        <SectionHeader title="Pitot-Static System" icon="speedometer-outline" accent="gold"
          subtitle="Trace the pressure lines. Block a port and watch the airspeed indicator, altimeter and VSI respond." />
        {data ? (
          <>
            <AppText weight="semibold">{data.completed ? 'Guided lesson complete' :
              data.step ? `Continue at step ${data.step + 1} of ${release.steps}` : '8 guided steps'}</AppText>
            <AppText variant="caption">{data.passed ? 'Knowledge check passed' : '6-question self-check'}</AppText>
            <Button label={continuing ? 'Continue Learning' : 'Start Lab'}
              onPress={() => router.push('/(app)/library/systems-lab/pitot-static')} />
          </>
        ) : !warning ? <LoadingState label="Checking progress…" /> : null}
        {warning ? <>
          <AppText accessibilityLiveRegion="polite">{warning}</AppText>
          <Button label="Retry sync" variant="secondary" onPress={refresh} />
        </> : null}
      </Card>
      <AppText variant="caption">For learning only. Self-checks do not count toward checkride readiness.</AppText>
    </Screen>
  )
}
