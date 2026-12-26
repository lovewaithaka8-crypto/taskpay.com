import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { AtmosphereBackground } from './AtmosphereBackground';
import { useAuth } from '../contexts/AuthContext';
import { usePlatform } from '../contexts/PlatformContext';
import { isValidSafeUrl } from '../lib/validators';

const PUBLIC_NAV = [
  { to: '/assignments', label: 'Explore Tasks' },
  { to: '/videos', label: 'Watch Videos' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/about', label: 'About Us' },
  { to: '/contact', label: 'Contact' },
];

export function PublicLayout() {
  const { firebaseUser, isStaff } = useAuth();
  const { settings } = usePlatform();
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHomePage = pathname === '/';
  const hasBg = settings.backgroundUrl && isValidSafeUrl(settings.backgroundUrl);
  const showStudentDashboard = Boolean(firebaseUser && !isStaff);

  return (
    <div className="min-h-screen flex flex-col bg-[#050A12] text-[#F8FAFC] relative overflow-x-clip">
      {isHomePage && <AtmosphereBackground />}
      {hasBg && (
        <div
          className="fixed inset-0 z-0 opacity-[0.08] pointer-events-none bg-cover bg-center"
          style={{ backgroundImage: `url("${settings.backgroundUrl}")` }}
          aria-hidden="true"
        />
      )}

      {/* Clean 3-zone sticky top navigation bar — public & students only */}
      <header className="sticky top-0 z-40 glass-nav h-16">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <Link to="/" className="whitespace-nowrap shrink-0" aria-label="TASKPAY.COM Home">
            <BrandLogo size="md" />
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-[14.5px] font-medium text-[#94A3B8]">
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 transition-colors hover:text-[#F8FAFC] ${
                    isActive ? 'text-[#00D98B]' : ''
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-3 shrink-0">
            {showStudentDashboard ? (
              <Link
                to="/dashboard"
                className="cta-emerald-glow px-4 py-2 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#0be897] transition-colors whitespace-nowrap shrink-0"
              >
                Student Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3.5 py-2 text-sm font-medium text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
                >
                  Student Sign In
                </Link>
                <Link
                  to="/register"
                  className="cta-emerald-glow px-4 py-2 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#0be897] transition-colors whitespace-nowrap shrink-0"
                >
                  Register Student Account
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-lg text-[#CBD5E1] hover:bg-white/5 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile menu — public & students only */}
        {mobileOpen && (
          <div className="lg:hidden bg-[#080F1B]/95 backdrop-blur-xl border-b border-white/[0.08] px-4 py-4 space-y-2">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#CBD5E1] hover:text-[#00D98B]"
            >
              Home
            </Link>
            {PUBLIC_NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-[#CBD5E1] hover:text-[#00D98B]"
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-3 border-t border-white/[0.08] flex flex-col gap-2">
              {showStudentDashboard ? (
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="w-full text-center py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold"
                >
                  Open Student Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="w-full text-center py-2.5 rounded-xl border border-white/10 text-sm font-medium text-[#F8FAFC]"
                  >
                    Student Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="w-full text-center py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold"
                  >
                    Register Student Account
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 relative z-10">
        <Outlet />
      </main>

      <footer
        className={`relative z-10 border-t border-white/[0.08] mt-16 no-print ${
          isHomePage
            ? 'bg-[#080F1B]/55 backdrop-blur-xl'
            : 'bg-[#080F1B]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-3">
            <BrandLogo size="md" />
            <p className="text-sm text-[#94A3B8] mt-4 leading-relaxed">
              {settings.slogan}
            </p>
            <p className="text-xs text-[#64748B] mt-3">
              {settings.supportEmail}
            </p>
          </div>

          <div className="md:col-span-2">
            <h3 className="font-heading text-[15px] font-semibold text-[#F8FAFC] mb-4">Platform</h3>
            <ul className="space-y-2.5 text-sm text-[#94A3B8]">
              <li><Link to="/" className="hover:text-[#F8FAFC] transition-colors">Home</Link></li>
              <li><Link to="/assignments" className="hover:text-[#F8FAFC] transition-colors">Explore Tasks</Link></li>
              <li><Link to="/videos" className="hover:text-[#F8FAFC] transition-colors">Watch Videos</Link></li>
              <li><Link to="/how-it-works" className="hover:text-[#F8FAFC] transition-colors">How It Works</Link></li>
              <li><Link to="/about" className="hover:text-[#F8FAFC] transition-colors">About Us</Link></li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="font-heading text-[15px] font-semibold text-[#F8FAFC] mb-4">Legal & Policies</h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs text-[#94A3B8]">
              <li><Link to="/legal" className="text-[#00D98B] font-medium hover:underline">Legal & Policies Centre</Link></li>
              <li><Link to="/legal/terms-and-conditions" className="hover:text-[#F8FAFC] transition-colors">Terms and Conditions</Link></li>
              <li><Link to="/legal/privacy-policy" className="hover:text-[#F8FAFC] transition-colors">Privacy Policy</Link></li>
              <li><Link to="/legal/cookie-policy" className="hover:text-[#F8FAFC] transition-colors">Cookie Policy</Link></li>
              <li><Link to="/legal/student-guidelines" className="hover:text-[#F8FAFC] transition-colors">Student Guidelines</Link></li>
              <li><Link to="/legal/acceptable-use-policy" className="hover:text-[#F8FAFC] transition-colors">Acceptable Use Policy</Link></li>
              <li><Link to="/legal/assignment-policy" className="hover:text-[#F8FAFC] transition-colors">Assignment Policy</Link></li>
              <li><Link to="/legal/academic-integrity-policy" className="hover:text-[#F8FAFC] transition-colors">Academic Integrity Policy</Link></li>
              <li><Link to="/legal/digital-tasks-participation-policy" className="hover:text-[#F8FAFC] transition-colors">Digital Tasks Policy</Link></li>
              <li><Link to="/legal/video-watching-policy" className="hover:text-[#F8FAFC] transition-colors">Video Watching Policy</Link></li>
              <li><Link to="/legal/video-verification-policy" className="hover:text-[#F8FAFC] transition-colors">Video Verification Policy</Link></li>
              <li><Link to="/legal/payment-policy" className="hover:text-[#F8FAFC] transition-colors">Payment Policy</Link></li>
              <li><Link to="/legal/wallet-management-policy" className="hover:text-[#F8FAFC] transition-colors">Wallet Policy</Link></li>
              <li><Link to="/legal/withdrawal-policy" className="hover:text-[#F8FAFC] transition-colors">Withdrawal Policy</Link></li>
              <li><Link to="/legal/referral-programme-policy" className="hover:text-[#F8FAFC] transition-colors">Referral Policy</Link></li>
              <li><Link to="/legal/password-and-account-security-policy" className="hover:text-[#F8FAFC] transition-colors">Account Security Policy</Link></li>
              <li><Link to="/legal/personal-data-protection-policy" className="hover:text-[#F8FAFC] transition-colors">Data Protection Policy</Link></li>
              <li><Link to="/legal/dispute-resolution-policy" className="hover:text-[#F8FAFC] transition-colors">Dispute Resolution Policy</Link></li>
              <li><Link to="/legal/complaint-handling-policy" className="hover:text-[#F8FAFC] transition-colors">Complaint Handling Policy</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="font-heading text-[15px] font-semibold text-[#F8FAFC] mb-4">Account & Support</h3>
            <ul className="space-y-2.5 text-sm text-[#94A3B8]">
              <li><Link to="/register" className="hover:text-[#F8FAFC] transition-colors">Register Student Account</Link></li>
              <li><Link to="/login" className="hover:text-[#F8FAFC] transition-colors">Sign In</Link></li>
              <li><Link to="/forgot-password" className="hover:text-[#F8FAFC] transition-colors">Reset Password</Link></li>
              <li><Link to="/contact" className="hover:text-[#F8FAFC] transition-colors">Contact Support</Link></li>
              <li><Link to="/report-problem" className="hover:text-[#F8FAFC] transition-colors">Report a Problem</Link></li>
              <li><Link to="/submit-complaint" className="hover:text-[#F8FAFC] transition-colors">Submit a Complaint</Link></li>
              <li><Link to="/appeal" className="hover:text-[#F8FAFC] transition-colors">Appeal a Decision</Link></li>
              <li><Link to="/faq" className="hover:text-[#F8FAFC] transition-colors">Frequently Asked Questions</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/[0.06]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
            <p>© {new Date().getFullYear()} {settings.siteName}. All rights reserved.</p>
            <p>Two earning categories: Approved assignments and verified video campaigns.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
