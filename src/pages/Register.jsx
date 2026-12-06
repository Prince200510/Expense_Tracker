import React, { useState } from 'react';
import { ref, get, set } from 'firebase/database';
import {
  createUserWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import { Link, useNavigate } from 'react-router-dom';
import { auth, database } from '../services/firebase';
import {
  sanitizeUsername,
  migrateLegacyOwnerDataIfNeeded,
  cacheUserSessionLocally
} from '../utils/userDb';
import {
  LuCrown,
  LuUser,
  LuMail,
  LuPhone,
  LuLock,
  LuEye,
  LuEyeOff,
  LuArrowRight,
  LuAlertCircle,
  LuShieldCheck,
  LuLoader2,
  LuAtSign,
  LuCheckCircle2
} from 'react-icons/lu';

const Register = ({ setIsAuthenticated }) => {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanName = fullName.trim();
    const cleanUsername = sanitizeUsername(username).toLowerCase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (!cleanName || !cleanUsername || !cleanEmail || !cleanPhone || !password) {
      setErrorMessage('Please fill in all required fields.');
      return;
    }

    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setErrorMessage('Username must be 3–24 characters using letters, numbers, or underscores.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    const digitsOnly = cleanPhone.replace(/\D/g, '');
    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      setErrorMessage('Please enter a valid contact number (10–15 digits).');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsLoading(true);

    try {
      // Check if username is already claimed
      const unameSnap = await get(ref(database, `usernames/${cleanUsername}`));
      if (unameSnap.exists()) {
        setErrorMessage('This username is already taken. Please choose another.');
        setIsLoading(false);
        return;
      }

      // Create verified Firebase Authentication account (Email/Password)
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const firebaseUser = cred.user;
      const uid = firebaseUser.uid;

      await updateProfile(firebaseUser, { displayName: cleanName });

      // If registering princemaurya8879@gmail.com, safely migrate all legacy 1001 data first
      const migrationResult = await migrateLegacyOwnerDataIfNeeded(firebaseUser, {
        username: cleanUsername,
        fullName: cleanName,
        phone: cleanPhone
      });

      const userProfileRecord = {
        uid,
        username: cleanUsername,
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        createdAt: new Date().toISOString()
      };

      await set(ref(database, `users_data/${uid}/profile`), userProfileRecord);

      // Initialize default dashboard_settings only if not already migrated from legacy 1001
      if (!migrationResult.migrated) {
        const settingsSnap = await get(ref(database, `users_data/${uid}/dashboard_settings`));
        if (!settingsSnap.exists()) {
          await set(ref(database, `users_data/${uid}/dashboard_settings`), {
            balanceOffset: 0,
            monthlyBudgetCap: 3000
          });
        }
      }

      // Register username -> email lookup (strictly locked to auth.uid in DB rules)
      await set(ref(database, `usernames/${cleanUsername}`), {
        email: cleanEmail,
        uid
      });

      cacheUserSessionLocally(firebaseUser, userProfileRecord);
      setIsAuthenticated(true);
      navigate('/expense/main');
    } catch (err) {
      console.error('Error registering account: ', err);
      if (err?.code === 'auth/email-already-in-use') {
        setErrorMessage('An account with this email already exists. Please sign in instead.');
      } else if (err?.code === 'auth/weak-password') {
        setErrorMessage('Password is too weak. Please use at least 6 characters.');
      } else if (err?.code === 'auth/invalid-email') {
        setErrorMessage('Please enter a valid email address.');
      } else {
        setErrorMessage('Registration failed. Please check your connection and try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#080B12] text-slate-100 relative overflow-hidden selection:bg-amber-400/20 selection:text-amber-300">
      {/* Bespoke Crown Architectural Background Layer */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 60% at 20% 15%, rgba(245, 158, 11, 0.10), transparent 60%), radial-gradient(ellipse 70% 55% at 85% 85%, rgba(30, 58, 138, 0.18), transparent 65%), linear-gradient(160deg, #07090F 0%, #0C1222 50%, #080B12 100%)'
          }}
        />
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

      {/* LEFT BRAND PANEL */}
      <div className="hidden lg:flex lg:w-[48%] relative z-10 p-12 xl:p-16 flex-col justify-between border-r border-white/[0.06]">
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

        <div className="max-w-md space-y-6 my-auto py-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/25 text-amber-300 text-[12px] font-semibold">
            <LuCrown className="w-3.5 h-3.5" />
            <span>Private isolated workspace</span>
          </div>
          <h1 className="text-[38px] font-bold text-white leading-[1.14] tracking-tight">
            Create your own private ledger in seconds.
          </h1>
          <p className="text-[15px] text-slate-300/80 leading-relaxed">
            Every account gets its own completely isolated transactions, budgets, analytics, and notes synced cleanly to Firebase.
          </p>

          <ul className="space-y-3 pt-2 text-[13.5px] text-slate-300">
            <li className="flex items-center gap-2.5">
              <LuCheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Dedicated per-user data vault in Firebase</span>
            </li>
            <li className="flex items-center gap-2.5">
              <LuCheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Track SBI, Indian Bank, IPPB, DOP &amp; Cash Wallet</span>
            </li>
            <li className="flex items-center gap-2.5">
              <LuCheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Sign in anytime with username or email</span>
            </li>
          </ul>
        </div>

        <div className="flex items-center gap-2 text-[12px] text-slate-400 pt-6 border-t border-white/[0.06]">
          <LuShieldCheck className="w-4 h-4 text-amber-400" />
          <span>Passwords hashed before saving · Private account isolation</span>
        </div>
      </div>

      {/* RIGHT REGISTER CARD */}
      <div className="w-full lg:w-[52%] flex-1 flex items-center justify-center p-5 sm:p-10 relative z-10">
        <div className="w-full max-w-[460px] bg-gradient-to-br from-[#192236]/70 via-[#11151E]/60 to-[#0C101A]/75 backdrop-blur-2xl border border-white/[0.14] p-7 sm:p-8 rounded-3xl shadow-[0_28px_80px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.2)]">
          <div className="lg:hidden flex items-center gap-2.5 mb-6">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center">
              <LuCrown className="w-[18px] h-[18px]" />
            </div>
            <span className="text-white font-bold text-[18px] tracking-tight">
              Crown<span className="text-amber-400">Ledger</span>
            </span>
          </div>

          <div className="mb-6">
            <h2 className="text-[23px] font-bold text-white tracking-tight">Create account</h2>
            <p className="text-[13px] text-slate-400 mt-1">
              Set up your CrownLedger profile to start tracking
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="reg-fullname" className="text-[12px] font-semibold text-slate-300 block">
                  Full name
                </label>
                <div className="relative group">
                  <LuUser className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-11 bg-[#090C14] border border-white/[0.1] text-white text-[13.5px] rounded-xl pl-10 pr-3.5 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15 transition-all"
                    placeholder="First & last name"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-username" className="text-[12px] font-semibold text-slate-300 block">
                  Username
                </label>
                <div className="relative group">
                  <LuAtSign className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                  <input
                    id="reg-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full h-11 bg-[#090C14] border border-white/[0.1] text-white text-[13.5px] rounded-xl pl-10 pr-3.5 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15 transition-all"
                    placeholder="crown_10"
                    autoComplete="username"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="text-[12px] font-semibold text-slate-300 block">
                  Email ID
                </label>
                <div className="relative group">
                  <LuMail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 bg-[#090C14] border border-white/[0.1] text-white text-[13.5px] rounded-xl pl-10 pr-3.5 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15 transition-all"
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-phone" className="text-[12px] font-semibold text-slate-300 block">
                  Contact number
                </label>
                <div className="relative group">
                  <LuPhone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full h-11 bg-[#090C14] border border-white/[0.1] text-white text-[13.5px] rounded-xl pl-10 pr-3.5 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15 transition-all"
                    placeholder="+91 9876543210"
                    autoComplete="tel"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="text-[12px] font-semibold text-slate-300 block">
                  Password
                </label>
                <div className="relative group">
                  <LuLock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 bg-[#090C14] border border-white/[0.1] text-white text-[13.5px] rounded-xl pl-10 pr-10 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15 transition-all"
                    placeholder="Min 6 characters"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <LuEyeOff className="w-4 h-4" /> : <LuEye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-confirm" className="text-[12px] font-semibold text-slate-300 block">
                  Confirm password
                </label>
                <div className="relative group">
                  <LuLock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-amber-400 transition-colors pointer-events-none" />
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-11 bg-[#090C14] border border-white/[0.1] text-white text-[13.5px] rounded-xl pl-10 pr-3.5 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15 transition-all"
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                  />
                </div>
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
              className="w-full h-11 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[14px] rounded-xl mt-2 transition-all flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(245,158,11,0.22)] active:scale-[0.98] disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              {isLoading ? (
                <>
                  <LuLoader2 className="w-4 h-4 animate-spin" />
                  <span>Creating account...</span>
                </>
              ) : (
                <>
                  <span>Create account</span>
                  <LuArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/[0.07] text-center text-[13px] text-slate-400">
            Already have an account?{' '}
            <Link
              to="/"
              className="font-semibold text-amber-400 hover:text-amber-300 transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Register;
