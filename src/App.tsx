import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { PlatformProvider } from './contexts/PlatformContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { PublicLayout } from './components/PublicLayout';
import { DashboardLayout } from './components/DashboardLayout';
import { StaffLayout } from './components/StaffLayout';
import { ProtectedRoute } from './components/ProtectedRoute';

// Public pages
import { HomePage } from './pages/public/HomePage';
import { ExploreTasksPage } from './pages/public/ExploreTasksPage';
import { PublicVideosPage } from './pages/public/PublicVideosPage';
import { HowItWorksPage } from './pages/public/HowItWorksPage';
import { AboutPage } from './pages/public/AboutPage';
import { ContactPage } from './pages/public/ContactPage';
import { FaqPage } from './pages/public/FaqPage';
import { LegalDirectoryPage } from './pages/public/LegalDirectoryPage';
import { PolicyDetailPage } from './pages/public/PolicyDetailPage';

// Auth & Staff Onboarding pages
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { AuthActionPage } from './pages/auth/AuthActionPage';
import { AcceptInvitationPage } from './pages/auth/AcceptInvitationPage';
import { OnboardingPage } from './pages/onboarding/OnboardingPage';
import { StaffLoginPage } from './pages/staff/StaffLoginPage';
import { StaffInvitationPage } from './pages/staff/StaffInvitationPage';
import { StaffPortalHome } from './pages/staff/StaffPortalHome';
import { StaffAccountSettings } from './pages/staff/StaffAccountSettings';
import { AssignmentManagerDashboard } from './pages/staff/AssignmentManagerDashboard';
import { VideoCampaignManagerDashboard } from './pages/staff/VideoCampaignManagerDashboard';
import { VerificationOfficerDashboard } from './pages/staff/VerificationOfficerDashboard';
import { ComplianceOfficerDashboard } from './pages/staff/ComplianceOfficerDashboard';
import { FinanceOfficerDashboard } from './pages/staff/FinanceOfficerDashboard';

// Student pages
import { StudentOverview } from './pages/student/StudentOverview';
import { StudentAssignments } from './pages/student/StudentAssignments';
import { AssignmentDetailPage } from './pages/student/AssignmentDetailPage';
import { StudentSubmissions } from './pages/student/StudentSubmissions';
import { StudentVideos } from './pages/student/StudentVideos';
import { StudentVideoHistory } from './pages/student/StudentVideoHistory';
import { StudentWallet } from './pages/student/StudentWallet';
import { StudentWithdrawals } from './pages/student/StudentWithdrawals';
import { StudentReferrals } from './pages/student/StudentReferrals';
import { StudentNotifications } from './pages/student/StudentNotifications';
import { StudentSupport } from './pages/student/StudentSupport';
import { StudentProfile } from './pages/student/StudentProfile';
import { StudentSettings } from './pages/student/StudentSettings';
import { StudentComplaints } from './pages/student/StudentComplaints';
import { ClientVideoTasks } from './pages/student/ClientVideoTasks';
import { ActivateWorkplacePage } from './pages/student/ActivateWorkplacePage';
import { PaymentSuccessPage } from './pages/student/PaymentSuccessPage';
import { ClientSecurityPage } from './pages/student/ClientSecurityPage';
import { ClientPremiumPage } from './pages/student/ClientPremiumPage';
import { ClientReviewsPage } from './pages/student/ClientReviewsPage';
import { ClientDocumentsPage } from './pages/student/ClientDocumentsPage';
import { ClientActivityPage } from './pages/student/ClientActivityPage';
import { ClientBrowseTasksPage } from './pages/student/ClientBrowseTasksPage';
import { ClientWorkplaceProgressPage } from './pages/student/ClientWorkplaceProgressPage';

// Admin pages
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminStudents } from './pages/admin/AdminStudents';
import { ClientManagementCentre } from './pages/admin/ClientManagementCentre';
import { AdminAssignments } from './pages/admin/AdminAssignments';
import { AdminSubmissions } from './pages/admin/AdminSubmissions';
import { AdminVideos } from './pages/admin/AdminVideos';
import { AdminVideoReviews } from './pages/admin/AdminVideoReviews';
import { AdminVideoAssessments } from './pages/admin/AdminVideoAssessments';
import { AdminReviews } from './pages/admin/AdminReviews';
import { AdminComplaints } from './pages/admin/AdminComplaints';
import { AdminFinance } from './pages/admin/AdminFinance';
import { AdminWallets } from './pages/admin/AdminWallets';
import { AdminWithdrawals } from './pages/admin/AdminWithdrawals';
import { AdminReferrals } from './pages/admin/AdminReferrals';
import { AdminStaff } from './pages/admin/AdminStaff';
import { AdminNotifications } from './pages/admin/AdminNotifications';
import { AdminSupport } from './pages/admin/AdminSupport';
import { AdminReports } from './pages/admin/AdminReports';
import { AdminPolicies } from './pages/admin/AdminPolicies';
import { AdminSettings } from './pages/admin/AdminSettings';
import { AdminAuditLogs } from './pages/admin/AdminAuditLogs';
import { AdminGmail } from './pages/admin/AdminGmail';
import { AdminEmailNotifications } from './pages/admin/AdminEmailNotifications';
import { AdminPaystack } from './pages/admin/AdminPaystack';
import { AdminCommercialControl } from './pages/admin/AdminCommercialControl';
import { AdminMarketplace } from './pages/admin/AdminMarketplace';
import { AdminPortalSettings } from './pages/admin/AdminPortalSettings';
import { AdminOnboardingCompliance } from './pages/admin/AdminOnboardingCompliance';
import { ClientPortal } from './pages/client/ClientPortal';
import { WorkerPortal } from './pages/worker/WorkerPortal';
import { AgentPortal } from './pages/agent/AgentPortal';
import { TaskpayConnectPage } from './pages/shared/TaskpayConnectPage';

function RoleAwareConnectLayout() {
  const { effectiveRole } = useAuth();
  const mode =
    effectiveRole === 'worker'
      ? 'worker'
      : effectiveRole === 'client'
      ? 'client'
      : effectiveRole === 'agent'
      ? 'agent'
      : effectiveRole === 'admin' || effectiveRole === 'super_admin'
      ? 'admin'
      : 'student';
  return <DashboardLayout mode={mode} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <PlatformProvider>
        <AuthProvider>
          <BrowserRouter>
            <ToastContainer />
            <Routes>
              {/* Public website — visitors & students only */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/assignments" element={<ExploreTasksPage />} />
                <Route path="/videos" element={<PublicVideosPage />} />
                <Route path="/contact" element={<ContactPage preset="general" />} />
                <Route path="/report-problem" element={<ContactPage preset="problem" />} />
                <Route path="/submit-complaint" element={<ContactPage preset="complaint" />} />
                <Route path="/appeal" element={<ContactPage preset="appeal" />} />
                <Route path="/faq" element={<FaqPage />} />

                {/* Legal & Policies Centre (80 individual policies + directory) */}
                <Route path="/legal" element={<LegalDirectoryPage />} />
                <Route path="/legal/:slug" element={<PolicyDetailPage />} />
                <Route path="/policies" element={<LegalDirectoryPage />} />
                <Route path="/terms" element={<Navigate to="/legal/terms-and-conditions" replace />} />
                <Route path="/privacy" element={<Navigate to="/legal/privacy-policy" replace />} />
                <Route path="/policies/guidelines" element={<Navigate to="/legal/student-guidelines" replace />} />
                <Route path="/community-guidelines" element={<Navigate to="/legal/student-guidelines" replace />} />
                <Route path="/policies/assignments" element={<Navigate to="/legal/assignment-policy" replace />} />
                <Route path="/policies/videos" element={<Navigate to="/legal/video-watching-policy" replace />} />
                <Route path="/policies/payments" element={<Navigate to="/legal/payment-policy" replace />} />
                <Route path="/policies/referrals" element={<Navigate to="/legal/referral-programme-policy" replace />} />

                {/* Student Authentication */}
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route path="/auth/action" element={<AuthActionPage />} />
                <Route path="/reset-password" element={<AuthActionPage />} />
                <Route path="/invite/accept" element={<AcceptInvitationPage />} />
              </Route>

              {/* Standalone Staff Portal Entry & Invitation Onboarding (no public nav/footer) */}
              <Route path="/staff/login" element={<StaffLoginPage />} />
              <Route path="/staff-invitation/:token" element={<StaffInvitationPage />} />

              {/* Mandatory 4-Step Client Onboarding & Verification */}
              <Route
                path="/onboarding"
                element={
                  <ProtectedRoute>
                    <OnboardingPage />
                  </ProtectedRoute>
                }
              />

              {/* Workplace Activation & Server-Verified Paystack Callback */}
              <Route
                path="/activate-workplace"
                element={
                  <ProtectedRoute requireOnboarding>
                    <ActivateWorkplacePage />
                  </ProtectedRoute>
                }
              />
              <Route path="/payment-success" element={<PaymentSuccessPage />} />

              {/* Dedicated Staff Workplace Portal */}
              <Route
                path="/staff"
                element={
                  <ProtectedRoute requireStaff loginPath="/staff/login">
                    <StaffLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<StaffPortalHome />} />
                <Route
                  path="assignment-manager"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_assignments">
                      <AssignmentManagerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="assignments"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="review_submissions">
                      <AdminSubmissions />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="manage-assignments"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_assignments">
                      <AdminAssignments />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="video-manager"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_videos">
                      <VideoCampaignManagerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="videos"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="review_videos">
                      <AdminVideoReviews />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="manage-videos"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_videos">
                      <AdminVideos />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="verification"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="verify_students">
                      <VerificationOfficerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="compliance"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_audit_logs">
                      <ComplianceOfficerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="finance"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_finance">
                      <FinanceOfficerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="finance/ledger"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_finance">
                      <AdminFinance />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="paystack"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_finance">
                      <AdminPaystack />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="commercial-control"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_finance">
                      <AdminCommercialControl />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="wallets"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_wallets">
                      <AdminWallets />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="withdrawals"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_withdrawals">
                      <AdminWithdrawals />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referrals"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_referrals">
                      <AdminReferrals />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="support"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <AdminSupport />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="complaints"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <AdminComplaints />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="reviews"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <AdminReviews />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="video-assessments"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="review_videos">
                      <AdminVideoAssessments />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="gmail"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <AdminGmail />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="email-notifications"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="send_notifications">
                      <AdminEmailNotifications />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="clients"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_students">
                      <ClientManagementCentre basePath="/staff/clients" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="clients/:clientId"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_students">
                      <ClientManagementCentre basePath="/staff/clients" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="onboarding"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="verify_students">
                      <AdminOnboardingCompliance />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="students"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_students">
                      <AdminStudents />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="notifications"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="send_notifications">
                      <AdminNotifications />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="reports"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="export_reports">
                      <AdminReports />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="policies"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_policies">
                      <AdminPolicies />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="marketplace"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_assignments">
                      <AdminMarketplace />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="connect"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <TaskpayConnectPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="settings" element={<StaffAccountSettings />} />
              </Route>

              {/* Student Portal */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute requireOnboarding requireActivated>
                    <DashboardLayout mode="student" />
                  </ProtectedRoute>
                }
              >
                <Route index element={<StudentOverview />} />
                <Route path="assignments" element={<StudentAssignments />} />
                <Route path="assignments/:id" element={<AssignmentDetailPage />} />
                <Route path="submissions" element={<StudentSubmissions />} />
                <Route path="videos" element={<StudentVideos />} />
                <Route path="video-tasks" element={<ClientVideoTasks />} />
                <Route path="video-history" element={<StudentVideoHistory />} />
                <Route path="wallet" element={<StudentWallet />} />
                <Route path="withdrawals" element={<StudentWithdrawals />} />
                <Route path="referrals" element={<StudentReferrals />} />
                <Route path="notifications" element={<StudentNotifications />} />
                <Route path="complaints" element={<StudentComplaints />} />
                <Route path="support" element={<StudentSupport />} />
                <Route path="profile" element={<StudentProfile />} />
                <Route path="security" element={<ClientSecurityPage />} />
                <Route path="browse-tasks" element={<ClientBrowseTasksPage />} />
                <Route path="workplace" element={<ClientWorkplaceProgressPage />} />
                <Route path="premium" element={<ClientPremiumPage />} />
                <Route path="reviews" element={<ClientReviewsPage />} />
                <Route path="documents" element={<ClientDocumentsPage />} />
                <Route path="activity" element={<ClientActivityPage />} />
                <Route path="settings" element={<StudentSettings />} />
              </Route>

              {/* Client Portal */}
              <Route
                path="/client"
                element={
                  <ProtectedRoute requireOnboarding requireActivated>
                    <DashboardLayout mode="client" />
                  </ProtectedRoute>
                }
              >
                <Route index element={<ClientPortal />} />
                <Route path="post-task" element={<ClientPortal />} />
                <Route path="tasks" element={<ClientPortal />} />
                <Route path="proposals" element={<ClientPortal />} />
                <Route path="workers" element={<ClientPortal />} />
                <Route path="active" element={<ClientPortal />} />
                <Route path="work" element={<ClientPortal />} />
                <Route path="corrections" element={<ClientPortal />} />
                <Route path="approved" element={<ClientPortal />} />
                <Route path="payments" element={<ClientPortal />} />
                <Route path="reviews" element={<ClientPortal />} />
                <Route path="disputes" element={<ClientPortal />} />
                <Route path="settings" element={<ClientPortal />} />
              </Route>

              {/* Worker & Service Provider Portal */}
              <Route
                path="/worker"
                element={
                  <ProtectedRoute requireOnboarding requireActivated>
                    <DashboardLayout mode="worker" />
                  </ProtectedRoute>
                }
              >
                <Route index element={<WorkerPortal />} />
                <Route path="browse" element={<WorkerPortal />} />
                <Route path="proposals" element={<WorkerPortal />} />
                <Route path="accepted" element={<WorkerPortal />} />
                <Route path="to-start" element={<WorkerPortal />} />
                <Route path="active" element={<WorkerPortal />} />
                <Route path="submit" element={<WorkerPortal />} />
                <Route path="corrections" element={<WorkerPortal />} />
                <Route path="completed" element={<WorkerPortal />} />
                <Route path="earnings" element={<WorkerPortal />} />
                <Route path="wallet" element={<WorkerPortal />} />
                <Route path="withdrawals" element={<WorkerPortal />} />
              </Route>

              {/* Agent Portal */}
              <Route
                path="/agent"
                element={
                  <ProtectedRoute requireOnboarding>
                    <DashboardLayout mode="agent" />
                  </ProtectedRoute>
                }
              >
                <Route index element={<AgentPortal />} />
              </Route>

              {/* Shared TASKPAY CONNECT Real-Time Messaging */}
              <Route
                path="/connect"
                element={
                  <ProtectedRoute requireOnboarding>
                    <RoleAwareConnectLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<TaskpayConnectPage />} />
              </Route>

              {/* Super Admin & Staff Control Centre */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requireStaff loginPath="/staff/login">
                    <DashboardLayout mode="admin" />
                  </ProtectedRoute>
                }
              >
                <Route
                  index
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_overview">
                      <AdminOverview />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="clients"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_students">
                      <ClientManagementCentre basePath="/admin/clients" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="clients/:clientId"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_students">
                      <ClientManagementCentre basePath="/admin/clients" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="onboarding"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_students">
                      <AdminOnboardingCompliance />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="students"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_students">
                      <AdminStudents />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="assignments"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_assignments">
                      <AdminAssignments />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="submissions"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="review_submissions">
                      <AdminSubmissions />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="videos"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_videos">
                      <AdminVideos />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="video-reviews"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="review_videos">
                      <AdminVideoReviews />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="finance"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_finance">
                      <AdminFinance />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="paystack"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_finance">
                      <AdminPaystack />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="commercial-control"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_settings">
                      <AdminCommercialControl />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="wallets"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_wallets">
                      <AdminWallets />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="withdrawals"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_withdrawals">
                      <AdminWithdrawals />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referrals"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_referrals">
                      <AdminReferrals />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="staff"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_staff">
                      <AdminStaff />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="notifications"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="send_notifications">
                      <AdminNotifications />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="support"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <AdminSupport />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="complaints"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <AdminComplaints />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="reviews"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_settings">
                      <AdminReviews />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="video-assessments"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_videos">
                      <AdminVideoAssessments />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="gmail"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <AdminGmail />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="email-notifications"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="send_notifications">
                      <AdminEmailNotifications />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="reports"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="export_reports">
                      <AdminReports />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="policies"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_policies">
                      <AdminPolicies />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="settings"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_settings">
                      <AdminSettings />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="marketplace"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_assignments">
                      <AdminMarketplace />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="connect"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_support">
                      <TaskpayConnectPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="portal-settings"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="manage_settings">
                      <AdminPortalSettings />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="audit-logs"
                  element={
                    <ProtectedRoute requireStaff loginPath="/staff/login" requiredPermission="view_audit_logs">
                      <AdminAuditLogs />
                    </ProtectedRoute>
                  }
                />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </PlatformProvider>
    </ErrorBoundary>
  );
}
