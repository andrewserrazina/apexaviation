import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { NotifProvider } from './context/NotificationContext'
import { SelectedStudentProvider } from './context/SelectedStudentContext'
import ProtectedRoute from './components/ProtectedRoute'
import LoadingState from './components/ui/LoadingState'

const Login = lazy(() => import('./pages/Login'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Students = lazy(() => import('./pages/Students'))
const Instructors = lazy(() => import('./pages/Instructors'))
const Syllabi = lazy(() => import('./pages/Syllabi'))
const Schedule = lazy(() => import('./pages/Schedule'))
const OperationsCalendar = lazy(() => import('./pages/OperationsCalendar'))
const Logbook = lazy(() => import('./pages/Logbook'))
const TrainingRecords = lazy(() => import('./pages/TrainingRecords'))
const Billing = lazy(() => import('./pages/Billing'))
const Invoicing = lazy(() => import('./pages/Invoicing'))
const GroundSchedule = lazy(() => import('./pages/GroundSchedule'))
const Documents = lazy(() => import('./pages/Documents'))
const Aircraft = lazy(() => import('./pages/Aircraft'))
const DispatchCenter = lazy(() => import('./pages/DispatchCenter'))
const Analytics = lazy(() => import('./pages/Analytics'))
const MarketingFunnel = lazy(() => import('./pages/MarketingFunnel'))
const Profile = lazy(() => import('./pages/Profile'))
const Attend = lazy(() => import('./pages/Attend'))
const CRM = lazy(() => import('./pages/CRM'))
const Endorsements = lazy(() => import('./pages/Endorsements'))
const Messages = lazy(() => import('./pages/Messages'))
const Announcements = lazy(() => import('./pages/Announcements'))
const Broadcast = lazy(() => import('./pages/Broadcast'))
const Nonbuyers = lazy(() => import('./pages/Nonbuyers'))
const DpeContent = lazy(() => import('./pages/DpeContent'))
const CheckrideContentReview = lazy(() => import('./pages/CheckrideContentReview'))
const CheckridePrep = lazy(() => import('./pages/CheckridePrep'))
// APEX-ACS-002 integrated ACS learning. Admin preview only until owner acceptance.
const AcsWorkspace = lazy(() => import('./components/acs/AcsWorkspace'))
const AcsHome = lazy(() => import('./pages/acs/AcsHome'))
const AcsExplorer = lazy(() => import('./pages/acs/AcsExplorer'))
const AcsElement = lazy(() => import('./pages/acs/AcsElement'))
const AcsPractice = lazy(() => import('./pages/acs/AcsPractice'))
const AcsDeficiencies = lazy(() => import('./pages/acs/AcsDeficiencies'))
const AcsProgress = lazy(() => import('./pages/acs/AcsProgress'))
const AcsResource = lazy(() => import('./pages/acs/AcsResource'))
const AcsCoverage = lazy(() => import('./pages/acs/AcsCoverage'))
const Reports = lazy(() => import('./pages/Reports'))
const Payroll = lazy(() => import('./pages/Payroll'))
const FinancialDashboard = lazy(() => import('./pages/FinancialDashboard'))
const MockOralRequests = lazy(() => import('./pages/MockOralRequests'))
const MockOralDashboard = lazy(() => import('./pages/MockOralDashboard'))
const MockOralAvailability = lazy(() => import('./pages/MockOralAvailability'))
const MockOralAssessment = lazy(() => import('./pages/MockOralAssessment'))
const PrivateInstructionDashboard = lazy(() => import('./pages/PrivateInstructionDashboard'))
const PrivateInstructionAvailability = lazy(() => import('./pages/PrivateInstructionAvailability'))
const InstructorHub = lazy(() => import('./pages/InstructorHub'))
const OperationsSettings = lazy(() => import('./pages/operations/OperationsSettings'))
const PortalSelector = lazy(() => import('./pages/PortalSelector'))
const FlightStudentDashboard = lazy(() => import('./pages/FlightStudentDashboard'))
const AdminGroundSchoolSchedule = lazy(() => import('./pages/AdminGroundSchoolSchedule'))
const GroundSchoolBidding = lazy(() => import('./pages/GroundSchoolBidding'))
const XpLedger = lazy(() => import('./pages/XpLedger'))
const Missions = lazy(() => import('./pages/Missions'))
const PilotJourney = lazy(() => import('./pages/PilotJourney'))
// APEX-MEM-001: both pages redirect to /dashboard unless the release flag is on.
const Membership = lazy(() => import('./pages/Membership'))
const MemberAccount = lazy(() => import('./pages/MemberAccount'))

export default function App() {
  return (
    <AuthProvider>
      <NotifProvider>
        <SelectedStudentProvider>
          <BrowserRouter>
            <Suspense fallback={<LoadingState fullScreen label="Loading page…" />}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/portal-select" element={<ProtectedRoute><PortalSelector /></ProtectedRoute>} />
                <Route path="/dashboard"   element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/flight-dashboard" element={<ProtectedRoute roles={['student']}><FlightStudentDashboard /></ProtectedRoute>} />
                {/* OperationsDashboard/Schedule/Simulator retired -- all
                    three were placeholders over empty/dead data
                    (operations_events has 0 rows; the simulator offering
                    itself was retracted from the business). The unified
                    Scheduling calendar replaces them; old links redirect
                    there instead of 404ing. */}
                <Route path="/operations" element={<Navigate to="/scheduling" replace />} />
                <Route path="/operations/dashboard" element={<Navigate to="/scheduling" replace />} />
                <Route path="/operations/schedule" element={<Navigate to="/scheduling" replace />} />
                <Route path="/operations/simulator" element={<Navigate to="/scheduling" replace />} />
                <Route path="/operations/settings" element={<ProtectedRoute adminOnly><OperationsSettings /></ProtectedRoute>} />
                <Route path="/admin/ground-school-schedule" element={<ProtectedRoute roles={['admin', 'office_manager']}><AdminGroundSchoolSchedule /></ProtectedRoute>} />
                <Route path="/ground-school-bidding" element={<ProtectedRoute roles={['admin', 'instructor']}><GroundSchoolBidding /></ProtectedRoute>} />
                <Route path="/students"    element={<ProtectedRoute roles={['admin', 'office_manager']}><Students /></ProtectedRoute>} />
                <Route path="/instructors" element={<ProtectedRoute><Instructors /></ProtectedRoute>} />
                <Route path="/aircraft"    element={<ProtectedRoute><Aircraft /></ProtectedRoute>} />
                <Route path="/dispatch-center" element={<ProtectedRoute roles={['admin', 'instructor']}><DispatchCenter /></ProtectedRoute>} />
                <Route path="/analytics"   element={<ProtectedRoute adminOnly><Analytics /></ProtectedRoute>} />
                <Route path="/marketing-funnel" element={<ProtectedRoute adminOnly><MarketingFunnel /></ProtectedRoute>} />
                <Route path="/profile"     element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                <Route path="/syllabi"     element={<ProtectedRoute><Syllabi /></ProtectedRoute>} />
                <Route path="/schedule"    element={<ProtectedRoute><Schedule /></ProtectedRoute>} />
                <Route path="/scheduling"  element={<ProtectedRoute roles={['admin', 'instructor', 'office_manager']}><OperationsCalendar /></ProtectedRoute>} />
                <Route path="/logbook"     element={<ProtectedRoute><Logbook /></ProtectedRoute>} />
                <Route path="/training-records" element={<ProtectedRoute roles={['admin', 'instructor']}><TrainingRecords /></ProtectedRoute>} />
                <Route path="/billing"     element={<ProtectedRoute><Billing /></ProtectedRoute>} />
                <Route path="/invoicing"   element={<ProtectedRoute roles={['admin', 'office_manager']}><Invoicing /></ProtectedRoute>} />
                <Route path="/ground-schedule" element={<ProtectedRoute><GroundSchedule /></ProtectedRoute>} />
                <Route path="/attend/:type/:token" element={<Attend />} />
                <Route path="/documents"       element={<ProtectedRoute><Documents /></ProtectedRoute>} />
                <Route path="/crm"             element={<ProtectedRoute><CRM /></ProtectedRoute>} />
                <Route path="/endorsements"    element={<ProtectedRoute><Endorsements /></ProtectedRoute>} />
                <Route path="/messages"        element={<ProtectedRoute><Messages /></ProtectedRoute>} />
                <Route path="/announcements"   element={<ProtectedRoute><Announcements /></ProtectedRoute>} />
                <Route path="/broadcast"       element={<ProtectedRoute adminOnly><Broadcast /></ProtectedRoute>} />
                <Route path="/nonbuyers"       element={<ProtectedRoute adminOnly><Nonbuyers /></ProtectedRoute>} />
                <Route path="/dpe-content"     element={<ProtectedRoute adminOnly><DpeContent /></ProtectedRoute>} />
                <Route path="/checkride-content" element={<ProtectedRoute adminOnly><CheckrideContentReview /></ProtectedRoute>} />
                {/* Admin-only until the products are approved for release. */}
                <Route path="/checkride-prep"  element={<ProtectedRoute adminOnly><CheckridePrep /></ProtectedRoute>} />
                <Route path="/acs"             element={<ProtectedRoute adminOnly><AcsHome /></ProtectedRoute>} />
                <Route path="/acs/:programKey" element={<ProtectedRoute adminOnly><AcsWorkspace /></ProtectedRoute>}>
                  <Route index element={<AcsExplorer />} />
                  <Route path="element/:code" element={<AcsElement />} />
                  <Route path="practice" element={<AcsPractice />} />
                  <Route path="deficiencies" element={<AcsDeficiencies />} />
                  <Route path="progress" element={<AcsProgress />} />
                  <Route path="resource/:resourceId" element={<AcsResource />} />
                  {/* Stays admin-only even after the student routes are released. */}
                  <Route path="coverage" element={<ProtectedRoute adminOnly><AcsCoverage /></ProtectedRoute>} />
                </Route>
                <Route path="/reports"         element={<ProtectedRoute adminOnly><Reports /></ProtectedRoute>} />
                <Route path="/payroll"         element={<ProtectedRoute adminOnly><Payroll /></ProtectedRoute>} />
                <Route path="/financial-dashboard" element={<ProtectedRoute adminOnly><FinancialDashboard /></ProtectedRoute>} />
                <Route path="/mock-oral-requests" element={<ProtectedRoute roles={['admin', 'instructor']}><MockOralRequests /></ProtectedRoute>} />
                <Route path="/mock-orals" element={<ProtectedRoute roles={['admin', 'instructor']}><MockOralDashboard /></ProtectedRoute>} />
                <Route path="/mock-oral-availability" element={<ProtectedRoute roles={['admin', 'instructor']}><MockOralAvailability /></ProtectedRoute>} />
                <Route path="/mock-orals/:bookingId" element={<ProtectedRoute roles={['admin', 'instructor']}><MockOralAssessment /></ProtectedRoute>} />
                <Route path="/private-instruction" element={<ProtectedRoute roles={['admin', 'instructor']}><PrivateInstructionDashboard /></ProtectedRoute>} />
                <Route path="/private-instruction-availability" element={<ProtectedRoute roles={['admin', 'instructor']}><PrivateInstructionAvailability /></ProtectedRoute>} />
                <Route path="/instructor-hub"  element={<ProtectedRoute><InstructorHub /></ProtectedRoute>} />
                <Route path="/xp-ledger"       element={<ProtectedRoute adminOnly><XpLedger /></ProtectedRoute>} />
                <Route path="/missions"        element={<ProtectedRoute adminOnly><Missions /></ProtectedRoute>} />
                <Route path="/pilot-journey"   element={<ProtectedRoute roles={['admin', 'instructor']}><PilotJourney /></ProtectedRoute>} />
                <Route path="/membership" element={<Membership />} />
                <Route path="/membership/account" element={<ProtectedRoute roles={['student', 'admin']}><MemberAccount /></ProtectedRoute>} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </SelectedStudentProvider>
      </NotifProvider>
    </AuthProvider>
  )
}
