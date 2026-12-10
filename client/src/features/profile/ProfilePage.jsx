import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Camera, Mail, Save, Shield, UserCheck } from 'lucide-react';
import { fetchMyProfile } from '../../api/auth.js';
import { updateMyProfile, uploadMyAvatar } from '../../api/users.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { CardSkeleton } from '../../components/feedback/Skeleton.jsx';
import { FormField, TextArea, TextInput } from '../../components/forms/FormField.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { ROLE_LABELS } from '../../lib/navigation.js';
import { useAuth } from '../auth/useAuth.js';

export function ProfilePage() {
  const { setUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [editForm, setEditForm] = useState({
    name: '',
    bio: '',
    interestsText: '',
    skillsText: '',
    officeLocation: '',
  });

  function syncFormFromProfile(userRecord) {
    setEditForm({
      name: userRecord.name || '',
      bio: userRecord.studentProfile?.bio || userRecord.facultyProfile?.bio || '',
      interestsText: (userRecord.studentProfile?.interests || []).join(', '),
      skillsText: (userRecord.studentProfile?.skills || []).join(', '),
      officeLocation: userRecord.facultyProfile?.officeLocation || '',
    });
  }

  useEffect(() => {
    let active = true;
    fetchMyProfile()
      .then((data) => {
        if (!active) return;
        setProfile(data.user);
        syncFormFromProfile(data.user);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load your profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveProfile(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);

    try {
      const payload = {
        name: editForm.name.trim(),
        bio: editForm.bio.trim() || null,
      };

      if (profile?.studentProfile) {
        payload.interests = editForm.interestsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        payload.skills = editForm.skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }

      if (profile?.facultyProfile) {
        payload.officeLocation = editForm.officeLocation.trim() || null;
      }

      const data = await updateMyProfile(payload);
      setProfile(data.user);
      setUser(data.user);
      syncFormFromProfile(data.user);
      setSuccessMsg('Profile details saved successfully.');
    } catch (err) {
      setError(err.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setSuccessMsg('');
    setUploadingAvatar(true);

    try {
      const data = await uploadMyAvatar(file);
      setProfile(data.user);
      setUser(data.user);
      setSuccessMsg('Profile photo updated.');
    } catch (err) {
      setError(err.message || 'Failed to upload profile photo.');
    } finally {
      setUploadingAvatar(false);
      event.target.value = '';
    }
  }

  const dept = profile?.studentProfile?.department || profile?.facultyProfile?.department || null;

  return (
    <AppShell
      title="My Profile"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'My Profile' }]}
    >
      <div className="space-y-6">
        {error && (
          <Alert variant="error" title="Could not update profile">
            {error}
          </Alert>
        )}
        {successMsg && (
          <Alert variant="success" title="Saved">
            {successMsg}
          </Alert>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : (
          profile && (
            <>
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        {profile.avatarUrl ? (
                          <img
                            src={profile.avatarUrl}
                            alt={`${profile.name} avatar`}
                            className="h-14 w-14 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-lg font-semibold text-emerald-800">
                            {profile.name?.charAt(0)?.toUpperCase() || 'U'}
                          </div>
                        )}
                        <div>
                          <CardTitle>{profile.name}</CardTitle>
                          <CardDescription>{profile.email}</CardDescription>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                          <Camera className="h-3.5 w-3.5" />
                          {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleAvatarChange}
                            disabled={uploadingAvatar}
                            className="sr-only"
                          />
                        </label>
                        <Badge tone={profile.accountStatus === 'ACTIVE' ? 'success' : 'warning'}>
                          {profile.accountStatus}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-6">
                    {/* Protected Institutional Identifiers (Read-Only) */}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3.5">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          <Building2 className="h-3.5 w-3.5" />
                          Department (Read-Only)
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {dept ? `${dept.name} (${dept.code})` : 'Not assigned yet'}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3.5">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          <UserCheck className="h-3.5 w-3.5" />
                          Institutional ID (Read-Only)
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {profile.studentProfile?.studentIdentifier ||
                            profile.facultyProfile?.employeeIdentifier ||
                            'Pending onboarding'}
                        </p>
                      </div>
                    </div>

                    {/* Editable Self Fields */}
                    <form
                      onSubmit={handleSaveProfile}
                      className="space-y-4 border-t border-slate-100 pt-5"
                    >
                      <FormField id="profile-name" label="Display Name" required>
                        <TextInput
                          id="profile-name"
                          value={editForm.name}
                          onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                          required
                        />
                      </FormField>

                      {profile.studentProfile && (
                        <div className="grid gap-4 sm:grid-cols-2">
                          <FormField
                            id="profile-interests"
                            label="Interests"
                            hint="Comma-separated"
                          >
                            <TextInput
                              id="profile-interests"
                              value={editForm.interestsText}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, interestsText: e.target.value }))
                              }
                            />
                          </FormField>
                          <FormField id="profile-skills" label="Skills" hint="Comma-separated">
                            <TextInput
                              id="profile-skills"
                              value={editForm.skillsText}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, skillsText: e.target.value }))
                              }
                            />
                          </FormField>
                        </div>
                      )}

                      {profile.facultyProfile && (
                        <FormField id="profile-office" label="Office Location">
                          <TextInput
                            id="profile-office"
                            value={editForm.officeLocation}
                            onChange={(e) =>
                              setEditForm((p) => ({ ...p, officeLocation: e.target.value }))
                            }
                          />
                        </FormField>
                      )}

                      <FormField id="profile-bio" label="Bio">
                        <TextArea
                          id="profile-bio"
                          value={editForm.bio}
                          onChange={(e) => setEditForm((p) => ({ ...p, bio: e.target.value }))}
                        />
                      </FormField>

                      <div className="flex justify-end">
                        <Button type="submit" loading={saving}>
                          <Save className="h-4 w-4" />
                          Save Permitted Changes
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Account Security</CardTitle>
                    <CardDescription>Verified login and onboarding summary</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-slate-600">
                        <Mail className="h-4 w-4 text-slate-400" />
                        Email Verified
                      </span>
                      <Badge tone={profile.emailVerified ? 'success' : 'neutral'}>
                        {profile.emailVerified ? 'Yes' : 'No'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-slate-600">
                        <Shield className="h-4 w-4 text-slate-400" />
                        Permissions
                      </span>
                      <span className="font-semibold text-slate-900">
                        {profile.permissions?.length || 0} granted
                      </span>
                    </div>
                    {!profile.hasCompletedOnboarding && (
                      <Link
                        to="/onboarding"
                        className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-lg bg-[#15803D] px-3 text-xs font-medium text-white hover:bg-[#166534]"
                      >
                        Complete Onboarding
                      </Link>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">Assigned Roles & Scopes</h3>
                <DataTable
                  rowKey={(row) =>
                    `${row.roleName}-${row.departmentId || 'global'}-${row.clubId || 'none'}`
                  }
                  rows={profile.roleAssignments || []}
                  columns={[
                    {
                      key: 'roleName',
                      header: 'Role',
                      render: (row) => (
                        <span className="font-medium text-slate-900">
                          {ROLE_LABELS[row.roleName] || row.roleName}
                        </span>
                      ),
                    },
                    {
                      key: 'departmentId',
                      header: 'Department Scope',
                      render: (row) => row.departmentId || 'Unscoped / Global',
                    },
                    {
                      key: 'clubId',
                      header: 'Club Scope',
                      render: (row) => row.clubId || '—',
                    },
                  ]}
                  emptyTitle="No role assignments"
                  emptyDescription="Contact an administrator to assign your campus role."
                />
              </div>
            </>
          )
        )}
      </div>
    </AppShell>
  );
}
