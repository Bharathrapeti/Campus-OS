import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { fetchDepartments, submitOnboardingProfile } from '../../api/auth.js';
import { Button } from '../../components/common/Button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { Tabs } from '../../components/common/Tabs.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { Skeleton } from '../../components/feedback/Skeleton.jsx';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/forms/FormField.jsx';
import { useAuth } from './useAuth.js';

const PROFILE_TABS = [
  { id: 'STUDENT', label: 'Student Profile' },
  { id: 'FACULTY', label: 'Faculty Profile' },
];

export function OnboardingPage() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();

  const [profileType, setProfileType] = useState('STUDENT');
  const [departments, setDepartments] = useState([]);
  const [loadingDepts, setLoadingDepts] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    departmentId: '',
    studentIdentifier: '',
    academicYear: '1',
    programme: '',
    employeeIdentifier: '',
    designation: '',
    officeLocation: '',
    interestsText: '',
    skillsText: '',
    bio: '',
  });

  useEffect(() => {
    let active = true;
    fetchDepartments()
      .then((data) => {
        if (!active) return;
        const items = data.items || [];
        setDepartments(items);
        if (items.length > 0) {
          setForm((prev) => ({ ...prev, departmentId: prev.departmentId || items[0].id }));
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load departments.');
      })
      .finally(() => {
        if (active) setLoadingDepts(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const payload =
      profileType === 'STUDENT'
        ? {
            profileType: 'STUDENT',
            departmentId: form.departmentId,
            studentIdentifier: form.studentIdentifier.trim(),
            academicYear: Number(form.academicYear),
            programme: form.programme.trim(),
            bio: form.bio.trim() || undefined,
            interests: form.interestsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            skills: form.skillsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {
            profileType: 'FACULTY',
            departmentId: form.departmentId,
            employeeIdentifier: form.employeeIdentifier.trim(),
            designation: form.designation.trim(),
            officeLocation: form.officeLocation.trim() || undefined,
            bio: form.bio.trim() || undefined,
          };

    setSubmitting(true);
    try {
      const data = await submitOnboardingProfile(payload);
      setUser(data.user);
      if (data.user.accountStatus === 'ACTIVE') {
        navigate('/dashboard', { replace: true });
      } else {
        navigate('/pending-verification', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Could not save onboarding details.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F7F6] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#11422C] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">CampusOS Onboarding</p>
              <p className="text-xs text-slate-500">Signed in as {user?.email}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={logout}>
            Sign Out
          </Button>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Complete your campus profile</CardTitle>
                <CardDescription>
                  Provide your institutional identifier and department for administrator
                  verification.
                </CardDescription>
              </div>
              <Tabs
                items={PROFILE_TABS}
                activeId={profileType}
                onChange={setProfileType}
                ariaLabel="Profile category"
              />
            </div>
          </CardHeader>

          <CardContent>
            {error && (
              <Alert variant="error" title="Validation error" className="mb-5">
                {error}
              </Alert>
            )}

            {loadingDepts ? (
              <div className="space-y-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <FormField id="onboard-dept" label="Department" required>
                  <SelectInput
                    id="onboard-dept"
                    value={form.departmentId}
                    onChange={(e) => updateField('departmentId', e.target.value)}
                    required
                  >
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name} ({dept.code})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                {profileType === 'STUDENT' ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField id="student-id" label="College Roll / Student ID" required>
                        <TextInput
                          id="student-id"
                          placeholder="2024CSE042"
                          value={form.studentIdentifier}
                          onChange={(e) => updateField('studentIdentifier', e.target.value)}
                          required
                        />
                      </FormField>

                      <FormField id="academic-year" label="Academic Year" required>
                        <SelectInput
                          id="academic-year"
                          value={form.academicYear}
                          onChange={(e) => updateField('academicYear', e.target.value)}
                        >
                          {[1, 2, 3, 4, 5, 6].map((yr) => (
                            <option key={yr} value={yr}>
                              Year {yr}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>
                    </div>

                    <FormField id="programme" label="Programme / Degree" required>
                      <TextInput
                        id="programme"
                        placeholder="B.Tech Computer Science"
                        value={form.programme}
                        onChange={(e) => updateField('programme', e.target.value)}
                        required
                      />
                    </FormField>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField
                        id="interests"
                        label="Interests"
                        hint="Comma-separated (used for campus feed & opportunities)"
                      >
                        <TextInput
                          id="interests"
                          placeholder="AI, Robotics, Design"
                          value={form.interestsText}
                          onChange={(e) => updateField('interestsText', e.target.value)}
                        />
                      </FormField>

                      <FormField id="skills" label="Skills" hint="Comma-separated">
                        <TextInput
                          id="skills"
                          placeholder="React, Python, SQL"
                          value={form.skillsText}
                          onChange={(e) => updateField('skillsText', e.target.value)}
                        />
                      </FormField>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField id="employee-id" label="Employee Identifier" required>
                        <TextInput
                          id="employee-id"
                          placeholder="FAC-CSE-108"
                          value={form.employeeIdentifier}
                          onChange={(e) => updateField('employeeIdentifier', e.target.value)}
                          required
                        />
                      </FormField>

                      <FormField id="designation" label="Designation" required>
                        <TextInput
                          id="designation"
                          placeholder="Assistant Professor"
                          value={form.designation}
                          onChange={(e) => updateField('designation', e.target.value)}
                          required
                        />
                      </FormField>
                    </div>

                    <FormField id="office-location" label="Office / Cabin Location">
                      <TextInput
                        id="office-location"
                        placeholder="Academic Block B, Room 304"
                        value={form.officeLocation}
                        onChange={(e) => updateField('officeLocation', e.target.value)}
                      />
                    </FormField>
                  </>
                )}

                <FormField id="bio" label="Short Bio">
                  <TextArea
                    id="bio"
                    placeholder="Optional academic or club summary"
                    value={form.bio}
                    onChange={(e) => updateField('bio', e.target.value)}
                  />
                </FormField>

                <div className="flex justify-end pt-2">
                  <Button type="submit" loading={submitting}>
                    <CheckCircle2 className="h-4 w-4" />
                    Submit Profile for Verification
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
