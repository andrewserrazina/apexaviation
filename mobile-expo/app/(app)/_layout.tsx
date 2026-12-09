import { Redirect, Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../../contexts/AuthContext'
import { BootstrapProvider } from '../../contexts/BootstrapContext'
import { NotificationsProvider } from '../../contexts/NotificationsContext'
import { LoadingState } from '../../components/StateViews'
import { AppHeader } from '../../components/AppHeader'
import { colors, fonts } from '../../constants/theme'

// Protected-routing guard, app side: a signed-out learner (or one whose
// session is still resolving) never sees any tab's content. Also mounts
// BootstrapProvider here -- one mobile-bootstrap call shared by every
// authenticated screen -- rather than inside Home, so the Practice tab
// can read the same entitlement/loading state without a second bootstrap
// call of its own (Sprint 1A Rev2 section 2/3).
//
// isPasswordRecovery is checked here too, not just in (auth)/_layout.tsx
// -- a recovery session is a real Supabase session (see that file's own
// comment), so without this, any route that somehow lands on /(app)
// while a password-reset link's code has been exchanged but no new
// password set yet (a slow navigation, a manually-typed deep link, a
// future bug in useAuthDeepLinks.ts's own router.replace) would render
// the full authenticated app instead of forcing the new-password step
// first.
export default function AppLayout() {
  const { session, loading, isPasswordRecovery } = useAuth()

  if (loading) return <LoadingState label="Loading Apex Advantage…" />
  if (isPasswordRecovery) return <Redirect href="/(auth)/reset-password" />
  if (!session) return <Redirect href="/(auth)/sign-in" />

  return (
    <BootstrapProvider>
      <NotificationsProvider>
        <AppTabs />
      </NotificationsProvider>
    </BootstrapProvider>
  )
}

function AppTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        header: () => <AppHeader />,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.mutedText,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.bodySemiBold, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color} size={size} /> }} />
      <Tabs.Screen
        name="practice"
        options={{ title: 'Practice', tabBarIcon: ({ color, size }) => <Ionicons name="school" color={color} size={size} /> }}
      />
      <Tabs.Screen name="acs" options={{ title: 'ACS', tabBarIcon: ({ color, size }) => <Ionicons name="compass" color={color} size={size} /> }} />
      <Tabs.Screen name="oral" options={{ title: 'Oral', tabBarIcon: ({ color, size }) => <Ionicons name="mic" color={color} size={size} /> }} />
      <Tabs.Screen
        name="library"
        options={{ title: 'Library', tabBarIcon: ({ color, size }) => <Ionicons name="library" color={color} size={size} /> }}
      />
      <Tabs.Screen name="profile" options={{ href: null }} />
      {/* Review Queue (Phase 2) is reached from the Practice tab's own
          "Review Queue" card, not a dedicated bottom tab -- Expo Router's
          Tabs navigator still requires every nested route to be
          registered here to be reachable, so this mirrors profile's
          href: null hidden-tab pattern rather than adding a 6th visible
          tab. */}
      <Tabs.Screen name="review" options={{ href: null }} />
      {/* Ground School (Phase 3) is reached from the Library tab's own
          card, not a dedicated bottom tab -- same href: null pattern as
          review/profile above. */}
      <Tabs.Screen name="ground-school" options={{ href: null }} />
      {/* Training Report (Phase 5) is reached from Profile's own card,
          not a dedicated bottom tab -- same href: null pattern above. */}
      <Tabs.Screen name="training-report" options={{ href: null }} />
      {/* Delete Account is reached from Profile's own card, not a
          dedicated bottom tab -- same href: null pattern above. */}
      <Tabs.Screen name="delete-account" options={{ href: null }} />
      {/* MOB03A dev-only Systems Lab feasibility prototype
          (app/(app)/dev/systems-lab-prototype.tsx): Expo Router's Tabs
          navigator only matches a nested route if it's registered here,
          same as every other href: null screen above -- without this
          entry the route 404s ("Unmatched Route") regardless of the
          file existing. The screen itself still guards with
          `if (!__DEV__) return null` plus a production redirect; this
          registration alone does not expose it to production users, nor
          does it add a visible tab. Reached from a DEV-only button on
          the Library tab, not a dedicated bottom tab. */}
      <Tabs.Screen name="dev/systems-lab-prototype" options={{ href: null }} />
    </Tabs>
  )
}
