import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  BookOpenCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import type { Language } from '../types';

interface AuthGateProps {
  unverifiedUser?: User | null;
  onVerifiedRefresh?: () => Promise<void>;
}

function getFriendlyAuthError(err: any, lang: Language): string {
  const code = String(err?.code || '');
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return lang === 'hi'
        ? 'ईमेल या पासवर्ड गलत है। कृपया पुनः प्रयास करें।'
        : 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return lang === 'hi'
        ? 'इस ईमेल से पहले ही खाता मौजूद है। कृपया साइन इन करें।'
        : 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return lang === 'hi'
        ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
        : 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return lang === 'hi'
        ? 'कृपया एक मान्य ईमेल पता दर्ज करें।'
        : 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return lang === 'hi'
        ? 'Google साइन-इन पॉपअप बंद हो गया था। कृपया पुनः प्रयास करें।'
        : 'Google sign-in popup was closed. Please try again.';
    case 'auth/popup-blocked':
      return lang === 'hi'
        ? 'ब्राउज़र ने पॉपअप ब्लॉक किया है। कृपया पॉपअप की अनुमति दें।'
        : 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
    case 'auth/operation-not-allowed':
      return lang === 'hi'
        ? 'Firebase Console में Email/Password साइन-इन अभी चालू नहीं है। कृपया Firebase Console → Authentication → Sign-in method में इसे Enable करें, या अभी Google से साइन इन करें।'
        : 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method). Enable it there, or use Continue with Google right now.';
    case 'auth/too-many-requests':
      return lang === 'hi'
        ? 'बहुत अधिक प्रयास किए गए। कृपया कुछ देर बाद पुनः प्रयास करें।'
        : 'Too many attempts. Please wait a moment and try again.';
    default:
      return err?.message || (lang === 'hi' ? 'साइन-इन विफल रहा।' : 'Authentication failed. Please try again.');
  }
}

export const AuthGate: React.FC<AuthGateProps> = ({ unverifiedUser, onVerifiedRefresh }) => {
  const [lang, setLang] = useState<Language>('en');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busyGoogle, setBusyGoogle] = useState(false);
  const [busyEmail, setBusyEmail] = useState(false);
  const [busyVerify, setBusyVerify] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusyGoogle(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setErrorMsg(getFriendlyAuthError(err, lang));
    } finally {
      setBusyGoogle(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg(
        lang === 'hi'
          ? 'कृपया ईमेल और पासवर्ड दोनों दर्ज करें।'
          : 'Please enter both your email and password.'
      );
      return;
    }

    setBusyEmail(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 100) });
        }
        await sendEmailVerification(cred.user);
        setInfoMsg(
          lang === 'hi'
            ? 'खाता बन गया! हमने आपके ईमेल पर वेरिफ़िकेशन लिंक भेजा है।'
            : 'Account created! We sent a verification link to your email.'
        );
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err: any) {
      setErrorMsg(getFriendlyAuthError(err, lang));
    } finally {
      setBusyEmail(false);
    }
  };

  const handlePasswordReset = async () => {
    setErrorMsg('');
    setInfoMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg(
        lang === 'hi'
          ? 'पासवर्ड रीसेट करने के लिए पहले अपना ईमेल दर्ज करें।'
          : 'Enter your email address above first to receive a password reset link.'
      );
      return;
    }

    setBusyEmail(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg(
        lang === 'hi'
          ? `${cleanEmail} पर पासवर्ड रीसेट लिंक भेज दिया गया है।`
          : `Password reset link sent to ${cleanEmail}. Check your inbox.`
      );
    } catch (err: any) {
      setErrorMsg(getFriendlyAuthError(err, lang));
    } finally {
      setBusyEmail(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setErrorMsg('');
    setInfoMsg('');
    setBusyVerify(true);
    try {
      await sendEmailVerification(unverifiedUser);
      setInfoMsg(
        lang === 'hi'
          ? 'वेरिफ़िकेशन ईमेल दोबारा भेज दिया गया है। कृपया इनबॉक्स और स्पैम फ़ोल्डर जांचें।'
          : 'Verification email resent. Please check your inbox (and spam folder).'
      );
    } catch (err: any) {
      setErrorMsg(getFriendlyAuthError(err, lang));
    } finally {
      setBusyVerify(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!onVerifiedRefresh) return;
    setErrorMsg('');
    setInfoMsg('');
    setBusyVerify(true);
    try {
      await onVerifiedRefresh();
      if (auth.currentUser && !auth.currentUser.emailVerified) {
        setErrorMsg(
          lang === 'hi'
            ? 'ईमेल अभी तक वेरिफ़ाई नहीं हुआ है। कृपया ईमेल में भेजे गए लिंक पर क्लिक करें।'
            : 'Email is not verified yet. Please click the verification link in your inbox first.'
        );
      }
    } catch (err: any) {
      setErrorMsg(getFriendlyAuthError(err, lang));
    } finally {
      setBusyVerify(false);
    }
  };

  // Screen B: Signed in via Email/Password but awaiting email verification
  if (unverifiedUser) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                  {lang === 'hi' ? 'अपना ईमेल वेरिफ़ाई करें' : 'Verify Your Email'}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  UGC NET Smart Study Planner
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'हिं' : 'EN'}</span>
            </button>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'hi' ? (
              <>
                हमने <span className="font-semibold text-slate-900 dark:text-white">{unverifiedUser.email}</span> पर एक वेरिफ़िकेशन लिंक भेजा है। अपना निजी स्टडी प्लान खोलने के लिए लिंक पर क्लिक करें।
              </>
            ) : (
              <>
                We sent a verification link to{' '}
                <span className="font-semibold text-slate-900 dark:text-white">
                  {unverifiedUser.email}
                </span>
                . Click the link in your inbox to unlock your private cloud study workspace.
              </>
            )}
          </p>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleCheckVerification}
              disabled={busyVerify}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              {busyVerify ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>
                {lang === 'hi' ? 'मैंने वेरिफ़ाई कर लिया — आगे बढ़ें' : "I've Verified — Continue"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleResendVerification}
              disabled={busyVerify}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <Mail className="w-4 h-4" />
              <span>
                {lang === 'hi' ? 'वेरिफ़िकेशन ईमेल दोबारा भेजें' : 'Resend Verification Email'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>{lang === 'hi' ? 'साइन आउट करें / दूसरा खाता चुनें' : 'Sign Out / Switch Account'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Screen A: Google Sign-In & Email/Password Sign-In / Sign-Up
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Top Brand + Language Toggle */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="UGC NET Smart Study Planner"
              className="w-10 h-10 rounded-xl shadow-xs"
            />
            <div>
              <h1 className="text-lg font-bold font-display tracking-tight text-slate-900 dark:text-white leading-tight">
                UGC NET Smart Study Planner
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'hi'
                  ? '100% सिलेबस प्लानर, AI ट्यूटर और मॉक टेस्ट'
                  : '100% Syllabus Planner, AI Tutor & Mock Tests'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{lang === 'en' ? 'हिंदी' : 'English'}</span>
          </button>
        </div>

        {/* Auth Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
              {mode === 'signin'
                ? lang === 'hi'
                  ? 'अपने खाते में साइन इन करें'
                  : 'Sign in to your study plan'
                : lang === 'hi'
                  ? 'नया छात्र खाता बनाएं'
                  : 'Create your study account'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'hi'
                ? 'आपका सिलेबस, दैनिक प्लान, फ़ोकस सत्र और प्रोग्रेस आपके निजी खाते में सुरक्षित रहेंगे।'
                : 'Your syllabus, daily tasks, focus insights, and mock tests stay private and synced to your account.'}
            </p>
          </div>

          {/* Primary Option: Continue with Google */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busyGoogle || busyEmail}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-750 shadow-xs disabled:opacity-60 transition-colors"
          >
            {busyGoogle ? (
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.09A12 12 0 0 0 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l4-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l4 3.09C6.23 6.87 8.88 4.76 12 4.76z"
                />
              </svg>
            )}
            <span>
              {lang === 'hi' ? 'Google के साथ जारी रखें' : 'Continue with Google'}
            </span>
          </button>

          {/* Divider */}
          <div className="relative flex items-center">
            <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
            <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {lang === 'hi' ? 'या ईमेल से' : 'or with email'}
            </span>
            <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
          </div>

          {/* Sign In / Create Account Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'hi' ? 'ईमेल साइन इन' : 'Email Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'hi' ? 'नया खाता बनाएं' : 'Create Account'}
            </button>
          </div>

          {/* Email/Password Form */}
          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'hi' ? 'आपका नाम' : 'Full Name'}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={lang === 'hi' ? 'उदा. मनीष ठाकुर' : 'e.g. Manish Thakur'}
                    maxLength={100}
                    autoComplete="name"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'hi' ? 'ईमेल पता' : 'Email Address'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  autoComplete="email"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'hi' ? 'पासवर्ड' : 'Password'}
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={busyEmail}
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {lang === 'hi' ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={lang === 'hi' ? 'कम से कम 6 अक्षर' : 'At least 6 characters'}
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-11 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busyEmail || busyGoogle}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              {busyEmail && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'signin'
                  ? lang === 'hi'
                    ? 'ईमेल से साइन इन करें'
                    : 'Sign In with Email'
                  : lang === 'hi'
                    ? 'खाता बनाएं और जारी रखें'
                    : 'Create Account'}
              </span>
            </button>
          </form>
        </div>

        {/* Bottom trust note */}
        <div className="flex items-center justify-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {lang === 'hi' ? 'प्रत्येक छात्र का निजी डेटा' : 'Private per-user workspace'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <BookOpenCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            {lang === 'hi' ? 'फ़ोन और लैपटॉप सिंक' : 'Synced across phone & web'}
          </span>
        </div>
      </div>
    </div>
  );
};
