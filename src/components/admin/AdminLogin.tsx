import React, { useState } from 'react';
import { ShieldCheck, Lock, Store, AlertCircle, KeyRound, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface AdminLoginProps {
  onOpenStorefront: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onOpenStorefront }) => {
  const { signInWithGoogle, logout, firebaseUser, loading, authError } = useAuth();
  const [showRecoveryInfo, setShowRecoveryInfo] = useState(false);

  return (
    <div className="min-h-screen nikita-soft-gradient flex flex-col lg:flex-row">
      {/* Left Couture Visual Panel */}
      <div className="relative lg:w-[54%] min-h-[300px] lg:min-h-screen overflow-hidden bg-[#26092D]">
        <img
          src="/src/assets/images/nikita_couture_banner_1796098091235.jpg"
          alt="NIKITA Haute Couture Atelier"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, rgba(42, 10, 49, 0.88) 0%, rgba(109, 20, 83, 0.72) 55%, rgba(157, 23, 77, 0.62) 100%)',
          }}
        />
        <div className="relative z-10 h-full flex flex-col justify-between p-8 lg:p-14 text-white">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg border border-[#C9A24D]/60 bg-white/10 backdrop-blur-sm flex items-center justify-center">
                  <span className="font-display text-2xl font-bold text-[#E6C775] tracking-wider">N</span>
                </div>
                <div>
                  <span className="font-display text-2xl font-semibold tracking-[0.22em] block leading-none">
                    NIKITA
                  </span>
                  <span className="text-[11px] uppercase tracking-[0.26em] text-[#E6C775]/90">
                    Atelier & Commerce
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenStorefront}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/12 hover:bg-white/20 border border-white/25 text-xs font-medium tracking-wide transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Store className="w-3.5 h-3.5 text-[#E6C775]" />
              Visit Storefront
            </button>
          </div>

          <div className="my-10 lg:my-0 max-w-xl">
            <p className="text-xs uppercase tracking-[0.28em] text-[#E6C775] font-medium mb-3">
              Executive Operations Portal
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.08] tracking-tight mb-5">
              Command Every Collection, Order & Client Relationship.
            </h1>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-lg">
              Centralized luxury fashion operations for NIKITA—real-time catalog publishing,
              size-and-color inventory control, transactional order fulfillment, payment
              reconciliation, and role-based governance.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15 max-w-lg text-xs">
            <div>
              <p className="font-display text-2xl font-semibold text-[#E6C775]">6 Roles</p>
              <p className="text-white/70 mt-0.5">Granular RBAC Matrix</p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold text-[#E6C775]">Real-Time</p>
              <p className="text-white/70 mt-0.5">Live Storefront Sync</p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold text-[#E6C775]">Audited</p>
              <p className="text-white/70 mt-0.5">Full Activity Trail</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E8DCF2] shadow-[0_20px_50px_-24px_rgba(59,13,68,0.18)] p-8 sm:p-10">
          <div className="mb-7">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#9D174D] mb-2">
              <ShieldCheck className="w-4 h-4 text-[#C9A24D]" />
              Protected Admin Access
            </div>
            <h2 className="font-display text-3xl font-semibold text-[#26112C]">
              Sign in to NIKITA Admin
            </h2>
            <p className="text-sm text-[#6B5475] mt-1.5 leading-relaxed">
              Authenticate with your authorized Google workspace account to access the NIKITA
              management dashboard.
            </p>
          </div>

          {authError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200/80 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-800 leading-relaxed">
                <p className="font-semibold mb-0.5">Authentication Notice</p>
                <p>{authError}</p>
                {firebaseUser && (
                  <button
                    type="button"
                    onClick={logout}
                    className="mt-2 underline font-semibold text-rose-900 cursor-pointer"
                  >
                    Sign out {firebaseUser.email} and switch account
                  </button>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={signInWithGoogle}
            className="w-full py-3.5 px-5 rounded-xl nikita-royal-gradient hover:opacity-95 text-white font-semibold text-sm flex items-center justify-center gap-3 shadow-sm transition disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.18 14.68 3.25 12.17 3.25c-4.97 0-9 4.03-9 9s4.03 9 9 9c5.19 0 8.64-3.65 8.64-8.79 0-.59-.06-1.04-.14-1.36z"
              />
            </svg>
            {loading ? 'Verifying Admin Session...' : 'Continue with Google Admin Account'}
          </button>

          <div className="mt-5 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setShowRecoveryInfo((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[#7A5E87] hover:text-[#9D174D] font-medium transition cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Forgot Password / Access Help?
            </button>
            <span className="text-[#9B85A6] flex items-center gap-1">
              <Lock className="w-3 h-3" />
              RBAC Enforced
            </span>
          </div>

          {showRecoveryInfo && (
            <div className="mt-4 p-4 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] text-xs text-[#594364] space-y-2 leading-relaxed">
              <p className="font-semibold text-[#26112C]">Account & Password Recovery</p>
              <p>
                NIKITA Admin uses federated Google Sign-In with Firebase Authentication. To reset
                your Google password, use Google Account Recovery.
              </p>
              <p>
                Need team access? Ask a <strong>Super Admin</strong> to invite your email inside{' '}
                <em>Admin Users</em> and assign your role (Product Manager, Order Manager,
                Inventory Manager, Customer Support Manager, or Accountant).
              </p>
            </div>
          )}

          <div className="my-7 h-px nikita-gold-line" />

          <div className="space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-[#6B5475]">
              <CheckCircle2 className="w-4 h-4 text-[#C9A24D] shrink-0 mt-0.5" />
              <span>
                Every sign-in, failed attempt, order change, and inventory adjustment is recorded in
                the Security & Activity Audit Log.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenStorefront}
              className="w-full py-2.5 px-4 rounded-xl border border-[#E8DCF2] bg-[#FAF7FC] hover:bg-[#F3E9FA] text-[#3B0D44] text-xs font-semibold flex items-center justify-between transition cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[#9D174D]" />
                Open Live NIKITA Customer Storefront
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#9D174D]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
