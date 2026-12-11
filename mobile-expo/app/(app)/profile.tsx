import { Stack, router } from 'expo-router'
import { useState } from 'react'
import { Linking, View, StyleSheet } from 'react-native'
import { useAuth } from '../../contexts/AuthContext'
import { Screen } from '../../components/Screen'
import { AppText } from '../../components/AppText'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { NotificationsSection } from '../../components/notifications/NotificationsSection'
import { DevNotificationTest } from '../../components/notifications/DevNotificationTest'
import { colors, spacing } from '../../constants/theme'
import { BUSINESS_EMAIL, BUSINESS_EMAIL_MAILTO, BUSINESS_PHONE_DISPLAY, BUSINESS_PHONE_TEL } from '../../lib/businessContact'

const PRIVACY_POLICY_URL = 'https://apexaviationtx.com/privacy.html'

export default function ProfileScreen() {
  const { user, signOut } = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
      router.replace('/(auth)/sign-in')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Profile', presentation: 'modal' }} />
      <Screen>
        <View style={styles.wrap}>
          <Card>
            <AppText variant="label" weight="semibold" color={colors.mutedText}>
              SIGNED IN AS
            </AppText>
            <AppText variant="body" weight="semibold">
              {user?.email ?? 'Unknown'}
            </AppText>
          </Card>

          <Card>
            <AppText variant="subtitle" weight="semibold">
              Training Report
            </AppText>
            <AppText variant="caption" color={colors.mutedText}>
              A record of your training evidence, ready to share with your instructor.
            </AppText>
            <Button label="Open Training Report" onPress={() => router.push('/(app)/training-report')} />
          </Card>

          <Card>
            <AppText variant="subtitle" weight="semibold">
              Contact Support
            </AppText>
            <AppText variant="caption" color={colors.mutedText}>
              Questions about your training or account? Reach Apex Aviation at {BUSINESS_EMAIL} or {BUSINESS_PHONE_DISPLAY}.
            </AppText>
            <Button label={`Email ${BUSINESS_EMAIL}`} onPress={() => Linking.openURL(BUSINESS_EMAIL_MAILTO)} variant="ghost" />
            <Button label={`Call ${BUSINESS_PHONE_DISPLAY}`} onPress={() => Linking.openURL(BUSINESS_PHONE_TEL)} variant="ghost" />
          </Card>

          <NotificationsSection />

          <DevNotificationTest />

          <Button label="Sign Out" onPress={handleSignOut} loading={signingOut} variant="danger" />

          <Button label="Privacy Policy" onPress={() => Linking.openURL(PRIVACY_POLICY_URL)} variant="ghost" />

          {/* Required for App Store submission (Guideline 5.1.1(v)) --
              see app/(app)/delete-account/index.tsx's own header comment. */}
          <Button label="Delete Account" onPress={() => router.push('/(app)/delete-account')} variant="ghost" />
        </View>
      </Screen>
    </>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
})
