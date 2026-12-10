import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Building, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/common/Button.jsx';
import { Tabs } from '../../components/common/Tabs.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { FormField, TextInput } from '../../components/forms/FormField.jsx';
import {
  extractZodFieldErrors,
  loginFormSchema,
  registerFormSchema,
} from '../../validation/auth.js';
import { useAuth } from './useAuth.js';

const AUTH_TABS = [
  { id: 'login', label: 'Sign In' },
  { id: 'register', label: 'Create Account' },
];

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [formValues, setFormValues] = useState({ name: '', email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  function handleFieldChange(field, value) {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    setServerError('');
  }

  function handleModeChange(nextMode) {
    setMode(nextMode);
    setFieldErrors({});
    setServerError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    const schema = mode === 'login' ? loginFormSchema : registerFormSchema;
    const parsed = schema.safeParse(formValues);
    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error));
      return;
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login({ email: parsed.data.email, password: parsed.data.password })
          : await register(parsed.data);

      if (!user.hasCompletedOnboarding) {
        navigate('/onboarding', { replace: true });
      } else if (user.accountStatus === 'PENDING_VERIFICATION') {
        navigate('/pending-verification', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      if (err.fieldErrors) {
        const mapped = {};
        for (const [k, v] of Object.entries(err.fieldErrors)) {
          if (Array.isArray(v) && v.length) mapped[k] = v[0];
        }
        setFieldErrors(mapped);
      }
      setServerError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F7F6] px-4 py-8 sm:px-6">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
        {/* Left Brand Showcase Panel */}
        <div className="flex flex-col justify-between bg-[#11422C] p-8 text-white lg:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/20 ring-1 ring-emerald-300/40">
                <ShieldCheck className="h-6 w-6 text-emerald-200" aria-hidden="true" />
              </div>
              <div>
                <span className="text-xl font-bold tracking-tight">CampusOS</span>
                <p className="text-xs text-emerald-200/80">Smart College Campus Platform</p>
              </div>
            </div>

            <h1 className="mt-8 text-2xl font-semibold tracking-tight text-white">
              One verified workspace for campus life, governance, and opportunities.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-emerald-100/85">
              Connect students, faculty, club coordinators, and administrators through role-aware
              workflows with full auditability.
            </p>

            <ul className="mt-8 space-y-3 text-sm text-emerald-100/90">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>Targeted announcements, events, and server-verified QR attendance</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>Club memberships, lost-and-found claims, and confidential grievances</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>Verified student digital portfolio backed by real campus records</span>
              </li>
            </ul>
          </div>

          <div className="mt-8 rounded-xl border border-white/15 bg-[#0C3120] p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-200">
              <Building className="h-4 w-4" />
              <span>Institutional Security</span>
            </div>
            <p className="mt-1 text-xs text-emerald-100/80">
              New accounts begin in Pending Verification until approved by your department or
              platform administrator.
            </p>
          </div>
        </div>

        {/* Right Auth Form Panel */}
        <div className="p-6 sm:p-10 lg:col-span-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                {mode === 'login' ? 'Sign in to CampusOS' : 'Create your CampusOS account'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {mode === 'login'
                  ? 'Use your institutional credentials to access your role workspace.'
                  : 'Register with your college email and complete onboarding verification.'}
              </p>
            </div>
            <Tabs
              items={AUTH_TABS}
              activeId={mode}
              onChange={handleModeChange}
              ariaLabel="Authentication mode"
            />
          </div>

          {serverError && (
            <Alert variant="error" title="Unable to continue" className="mt-5">
              {serverError}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {mode === 'register' && (
              <FormField id="auth-name" label="Full name" required error={fieldErrors.name}>
                <TextInput
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Aarav Sharma"
                  value={formValues.name}
                  onChange={(e) => handleFieldChange('name', e.target.value)}
                  error={fieldErrors.name}
                />
              </FormField>
            )}

            <FormField id="auth-email" label="College email" required error={fieldErrors.email}>
              <TextInput
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="name@college.edu"
                value={formValues.email}
                onChange={(e) => handleFieldChange('email', e.target.value)}
                error={fieldErrors.email}
              />
            </FormField>

            <FormField
              id="auth-password"
              label="Password"
              required
              hint={mode === 'register' ? 'Minimum 8 characters.' : undefined}
              error={fieldErrors.password}
            >
              <TextInput
                id="auth-password"
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="Enter your password"
                value={formValues.password}
                onChange={(e) => handleFieldChange('password', e.target.value)}
                error={fieldErrors.password}
              />
            </FormField>

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              {mode === 'login' ? 'Sign In' : 'Create Account'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-medium text-slate-400 uppercase">Institutional SSO</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 text-emerald-700" />
                <div>
                  <p className="text-sm font-medium text-slate-800">Google Institutional Sign-In</p>
                  <p className="text-xs text-slate-500">
                    {googleClientId
                      ? 'Verified server-side via Google OAuth 2.0.'
                      : 'Configure VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID to enable Google SSO.'}
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" disabled={!googleClientId}>
                Continue with Google
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
