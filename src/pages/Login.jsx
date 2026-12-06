import React, { useState } from 'react';
import { ref, get } from 'firebase/database';
import { Link, useNavigate } from 'react-router-dom';
import { database } from '../services/firebase';
import { hashPassword, sanitizeUsername } from '../utils/userDb';
import {
  LuCrown,
  LuUser,
  LuLock,
  LuEye,
  LuEyeOff,
  LuArrowRight,
  LuAlertCircle,
  LuShieldCheck,
  LuLoader2,
  LuWallet,
  LuPieChart,
  LuArrowLeftRight
} from 'react-icons/lu';

const Login = ({ setIsAuthenticated }) => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage('');

    if (!username.trim() || !password) {
      setErrorMessage('Please enter both your username and password.');
      return;
    }

    setIsLoading(true);
    const rawIdentifier = username.trim();

    try {
      let resolvedUsername = sanitizeUsername(rawIdentifier);
      let userData = null;

      // Try direct username lookup first (supports legacy '1001' as well as new lowercase usernames)
      let snapshot = await get(ref(database, `Login/${resolvedUsername}`));
      if (!snapshot.exists() && resolvedUsername !== resolvedUsername.toLowerCase()) {
        resolvedUsername = resolvedUsername.toLowerCase();
        snapshot = await get(ref(database, `Login/${resolvedUsername}`));
      }

      if (snapshot.exists()) {
        userData = snapshot.val();
      } else if (rawIdentifier.includes('@')) {
        // Fallback: allow signing in with registered email address
        const allUsersSnap = await get(ref(database, 'Login'));
        if (allUsersSnap.exists()) {
          const lowerEmail = rawIdentifier.toLowerCase();
          const match = Object.entries(allUsersSnap.val()).find(
            ([, val]) => val && val.email && String(val.email).toLowerCase() === lowerEmail
          );
          if (match) {
            resolvedUsername = match[0];
            userData = match[1];
          }
        }
      }

      if (userData) {
        const hashedAttempt = hashPassword(password);
        const matchesHash = userData.passwordHash && userData.passwordHash === hashedAttempt;
        const matchesLegacy =
          userData.password !== undefined &&
          String(userData.password).toLowerCase() === String(password).toLowerCase();

        if (matchesHash || matchesLegacy) {
          const token = btoa(JSON.stringify({ user: resolvedUsername, time: Date.now() }));
          localStorage.setItem('vault_auth_token', token);
          localStorage.setItem('vault_user', resolvedUsername);
          localStorage.setItem(
            'vault_user_profile',
            JSON.stringify({
              username: resolvedUsername,
              fullName: userData.fullName || resolvedUsername,
              email: userData.email || '',
              phone: userData.phone || ''
            })
          );

          setIsAuthenticated(true);
          navigate('/expense/main');
        } else {
          setErrorMessage('Incorrect password. Please try again.');
        }
      } else {
        setErrorMessage('Account not found. Please check your username or email.');
      }
    } catch (err) {
      console.error('Error logging in: ', err);
      setErrorMessage('Connection failed. Please check your network and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#080B12] text-slate-100 relative overflow-hidden selection:bg-amber-400/20 selection:text-amber-300">
      {/* Bespoke Crown Architectural Background Layer */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {/* Soft midnight navy radial depth */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 60% at 20% 15%, rgba(245, 158, 11, 0.10), transparent 60%), radial-gradient(ellipse 70% 55% at 85% 85%, rgba(30, 58, 138, 0.18), transparent 65%), linear-gradient(160deg, #07090F 0%, #0C1222 50%, #080B12 100%)'
          }}
        />
        {/* Subtle hairline architectural grid */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 75% 75% at 35% 45%, black 20%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse 75% 75% at 35% 45%, black 20%, transparent 80%)'
          }}
        />
        {/* Subtle oversized geometric Crown watermark */}
        <svg
          viewBox="0 0 240 200"
          fill="none"
          className="hidden lg:block absolute -left-16 bottom-8 w-[440px] h-[360px] text-amber-400/[0.035]"
          aria-hidden="true"
        >
          <path
            d="M24 152L46 62L92 104L120 34L148 104L194 62L216 152H24Z"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <rect x="28" y="166" width="184" height="14" rx="7" stroke="currentColor" strokeWidth="4" />
          <circle cx="120" cy="24" r="6" fill="currentColor" />
          <circle cx="44" cy="52" r="5" fill="currentColor" />
          <circle cx="196" cy="52" r="5" fill="currentColor" />
        </svg>
      </div>

      {/* LEFT BRAND SHOWCASE PANEL */}
      <div className="hidden lg:flex lg:w-[54%] relative z-10 p-12 xl:p-16 flex-col justify-between border-r border-white/[0.06]">
        {/* Brand Crest */}
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-amber-400 flex items-center justify-center shadow-[0_0_28px_rgba(245,158,11,0.16)]">
            <LuCrown className="w-5 h-5" />
          </div>
          <div>
            <span className="text-white font-bold text-[20px] tracking-tight block leading-none">
              Crown<span className="text-amber-400">Ledger</span>
            </span>
            <span className="text-[11.5px] font-medium text-slate-400 tracking-wide mt-1 block">
              Private Personal Finance
            </span>
          </div>
        </div>

        {/* Hero Copy + Minimal Feature Highlights */}
        <div className="max-w-lg space-y-8 my-auto py-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/25 text-amber-300 text-[12px] font-semibold">
              <LuCrown className="w-3.5 h-3.5" />
              <span>Clarity over every rupee</span>
            </div>
            <h1 className="text-[40px] xl:text-[44px] font-bold text-white leading-[1.12] tracking-tight">
              Your accounts, budget, and cash flow in one calm place.
            </h1>
            <p className="text-[15.5px] text-slate-300/80 leading-relaxed">
              Track daily expenses, monitor monthly budget pace, and keep balances synced across your bank accounts and cash wallet.
            </p>
          </div>

          {/* Clean Feature Pillars */}
          <div className="grid grid-cols-3 gap-3.5 pt-2">
            <div className="p-4 rounded-2xl bg-white/[0.04] backdrop-blur-xl border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/25 text-amber-400 flex items-center justify-center mb-3">
                <LuWallet className="w-4 h-4" />
              </div>
              <div className="text-[13px] font-semibold text-white">Multi-account</div>
              <div className="text-[12px] text-slate-400 mt-0.5 leading-snug">
                SBI, Indian Bank, IPPB, DOP &amp; Cash
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.04] backdrop-blur-xl border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/25 text-amber-400 flex items-center justify-center mb-3">
                <LuArrowLeftRight className="w-4 h-4" />
              </div>
              <div className="text-[13px] font-semibold text-white">True transfers</div>
              <div className="text-[12px] text-slate-400 mt-0.5 leading-snug">
                Moves money without inflating spend
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.04] backdrop-blur-xl border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/25 text-amber-400 flex items-center justify-center mb-3">
                <LuPieChart className="w-4 h-4" />
              </div>
              <div className="text-[13px] font-semibold text-white">Budget pace</div>
              <div className="text-[12px] text-slate-400 mt-0.5 leading-snug">
                Daily remaining limit &amp; live analytics
              </div>
            </div>
          </div>
        </div>

        {/* Footer Trust Line */}
        <div className="flex items-center justify-between text-[12px] text-slate-400 pt-6 border-t border-white/[0.06]">
          <div className="flex items-center gap-2">
            <LuShieldCheck className="w-4 h-4 text-amber-400" />
            <span>Private cloud ledger · Firebase Realtime DB</span>
          </div>
          <span className="font-tabular text-slate-500">CrownLedger</span>
        </div>
      </div>

      {/* RIGHT LOGIN CARD PANEL */}
      <div className="w-full lg:w-[46%] flex-1 flex items-center justify-center p-5 sm:p-10 relative z-10">
        <div className="w-full max-w-[420px] bg-gradient-to-br from-[#192236]/70 via-[#11151E]/60 to-[#0C101A]/75 backdrop-blur-2xl border border-white/[0.14] p-7 sm:p-9 rounded-3xl shadow-[0_28px_80px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.2)]">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex items-center gap-2.5 mb-7">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center">
              <LuCrown className="w-[18px] h-[18px]" />
            </div>
            <span className="text-white font-bold text-[18px] tracking-tight">
              Crown<span className="text-amber-400">Ledger</span>
            </span>
          </div>

          <div className="mb-7">
            <h2 className="text-[24px] font-bold text-white tracking-tight">Welcome back</h2>
            <p className="text-[13.5px] text-slate-400 mt-1">
              Sign in to open your personal ledger
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-username"
                className="text-[12px] font-semibold text-slate-300 block"
              >
                Username or email
              </label>
              <div className="relative group">
                <LuUser className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                <input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-11 bg-[#090C14] border border-white/[0.1] text-white text-[14px] rounded-xl pl-10 pr-4 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15 transition-all"
                  placeholder="Enter username or email"
                  autoComplete="username"
                  autoFocus
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="text-[12px] font-semibold text-slate-300 block"
              >
                Password
              </label>
              <div className="relative group">
                <LuLock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 bg-[#090C14] border border-white/[0.1] text-white text-[14px] rounded-xl pl-10 pr-11 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15 transition-all"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-slate-200 transition-colors focus-visible:outline-none focus-visible:text-amber-400 cursor-pointer"
                >
                  {showPassword ? <LuEyeOff className="w-4 h-4" /> : <LuEye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="bg-rose-500/10 border border-rose-500/25 text-rose-300 text-[12.5px] py-2.5 px-3.5 rounded-xl flex items-start gap-2"
              >
                <LuAlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[14px] rounded-xl mt-2 transition-all flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(245,158,11,0.22)] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11151E]"
            >
              {isLoading ? (
                <>
                  <LuLoader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <LuArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-7 pt-5 border-t border-white/[0.07] flex flex-col sm:flex-row items-center justify-between gap-2 text-[12.5px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <LuShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Private cloud vault</span>
            </div>
            <div>
              New here?{' '}
              <Link
                to="/register"
                className="font-semibold text-amber-400 hover:text-amber-300 transition-colors"
              >
                Create account
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
