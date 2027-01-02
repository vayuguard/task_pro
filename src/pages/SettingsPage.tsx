import React, { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import { useUI } from '../context/UIContext';
import {
  apiListEmployees,
  apiCreateEmployee,
  apiDeleteEmployee,
  apiSetEmployeeSalary,
  apiSetEmployeePayroll,
  apiListScheduleExceptions,
  apiCreateScheduleException,
  apiDeleteScheduleException,
  apiChangePassword,
  apiCreateHoliday,
  apiDeleteHoliday,
  apiGetOffice,
  apiSaveOffice,
  apiListSites,
  apiCreateSite,
  apiDeleteSite,
  apiListReminders,
  apiCreateReminder,
  apiDeleteReminder,
  apiDismissReminder,
  apiUpdatePreferences,
  apiSetEmployeeTheme,
  type ScheduleExceptionDto,
  type ReminderDto,
  type PayrollProfileDto
} from '../api/client';
import { PageHeader, Panel } from '../components/ui/Panel';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { ThemeLivePreview, ThemePicker } from '../components/theme/ThemePicker';
import {
  WORK_PROFILES,
  defaultThemeForProfile,
  getThemePack,
  getWorkProfile,
  jobTitleForProfile,
  profileFromThemeOrLegacy,
  variantsForProfile,
  type UiThemeId,
  type WorkProfileId
} from '../theme/packs';

function emptyPayroll(src?: Partial<PayrollProfileDto>, monthlySalary?: number): PayrollProfileDto {
  return {
    employeeCode: src?.employeeCode || '',
    designation: src?.designation || '',
    department: src?.department || '',
    dateOfJoining: src?.dateOfJoining || '',
    dateOfBirth: src?.dateOfBirth || '',
    pan: src?.pan || '',
    aadhaar: src?.aadhaar || '',
    uan: src?.uan || '',
    esiNumber: src?.esiNumber || '',
    bankAccount: src?.bankAccount || '',
    ifsc: src?.ifsc || '',
    basic: Number(src?.basic) || Number(monthlySalary) || 0,
    hra: Number(src?.hra) || 0,
    conveyance: Number(src?.conveyance) || 0,
    specialAllowance: Number(src?.specialAllowance) || 0,
    pfApplicable: src?.pfApplicable !== false,
    esiApplicable: src?.esiApplicable !== false,
    tds: Number(src?.tds) || 0,
    advance: Number(src?.advance) || 0,
    bonus: Number(src?.bonus) || 0,
    otherDeductions: Number(src?.otherDeductions) || 0
  };
}

export default function SettingsPage() {
  const { session, applySession } = useAuth();
  const { reload, holidays } = useData();
  const { toast } = useToast();
  const isAdmin = session?.role === 'admin';
  const { mode, resolved, setMode, uiTheme, setUiTheme } = useTheme();
  const { sidebarCollapsed, toggleSidebar } = useUI();
  const [employees, setEmployees] = useState<
    Array<{
      id: string;
      email: string;
      profile: { name: string };
      monthlySalary?: number;
      uiTheme?: string;
      workProfile?: string;
      payroll?: Partial<PayrollProfileDto>;
    }>
  >([]);
  const [newSalary, setNewSalary] = useState('');
  const [salaryDrafts, setSalaryDrafts] = useState<Record<string, string>>({});
  const [payrollOpen, setPayrollOpen] = useState<string | null>(null);
  const [payrollDrafts, setPayrollDrafts] = useState<Record<string, PayrollProfileDto>>({});
  const [exceptions, setExceptions] = useState<ScheduleExceptionDto[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newWorkProfile, setNewWorkProfile] = useState<WorkProfileId>('developer');
  const [newUiTheme, setNewUiTheme] = useState<UiThemeId>('dev-terminal');
  const [exEmail, setExEmail] = useState('');
  const [exStart, setExStart] = useState(9);
  const [exEnd, setExEnd] = useState(19);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');
  const [officeLabel, setOfficeLabel] = useState('Office');
  const [officeLat, setOfficeLat] = useState('');
  const [officeLng, setOfficeLng] = useState('');
  const [officeRadius, setOfficeRadius] = useState('150');
  const [officeSaved, setOfficeSaved] = useState(false);
  const [sites, setSites] = useState<Array<{ id: string; label: string; lat: number; lng: number; radiusM: number }>>([]);
  const [siteLabel, setSiteLabel] = useState('');
  const [siteLat, setSiteLat] = useState('');
  const [siteLng, setSiteLng] = useState('');
  const [siteRadius, setSiteRadius] = useState('200');
  const [reminders, setReminders] = useState<ReminderDto[]>([]);
  const [remTitle, setRemTitle] = useState('');
  const [remBody, setRemBody] = useState('');
  const [remWhen, setRemWhen] = useState('');

  const loadReminders = () => {
    apiListReminders()
      .then((r) => setReminders(r.reminders))
      .catch(() => setReminders([]));
  };

  const load = () => {
    if (!isAdmin) return;
    apiListEmployees().then((r) => setEmployees(r.employees));
    apiListScheduleExceptions().then((r) => setExceptions(r.exceptions)).catch(() => {});
    apiGetOffice()
      .then((r) => {
        if (!r.office) {
          setOfficeSaved(false);
          return;
        }
        setOfficeSaved(true);
        setOfficeLabel(r.office.label);
        setOfficeLat(String(r.office.lat));
        setOfficeLng(String(r.office.lng));
        setOfficeRadius(String(r.office.radiusM));
      })
      .catch(() => {});
    apiListSites()
      .then((r) => setSites(r.sites))
      .catch(() => setSites([]));
  };

  useEffect(() => {
    load();
    loadReminders();
  }, [isAdmin]);

  const createEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiCreateEmployee({
      name,
      email,
      password,
      createdBy: session!.email,
      monthlySalary: Number(newSalary) || 0,
      workProfile: newWorkProfile,
      uiTheme: newUiTheme,
      jobTitle: jobTitleForProfile(newWorkProfile)
    });
    toast('Employee created', 'success');
    setNewSalary('');
    setName('');
    setEmail('');
    setPassword('');
    setNewWorkProfile('developer');
    setNewUiTheme('dev-terminal');
    load();
    reload();
  };

  const lockedProfile = profileFromThemeOrLegacy(session?.workProfile || session?.uiTheme || uiTheme);
  const profileMeta = getWorkProfile(lockedProfile);

  const addException = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiCreateScheduleException({ email: exEmail, startHour: exStart, endHour: exEnd });
    toast('Schedule exception saved', 'success');
    setExEmail('');
    load();
  };

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader title="Settings" subtitle="Account and team" />
      <Panel>
        <h2 className="text-sm font-semibold mb-3">Profile</h2>
        <p className="text-sm text-ink">{session?.profile.name}</p>
        <p className="text-sm text-ink-muted">{session?.email}</p>
        <p className="text-xs text-ink-faint mt-2">MFA is enforced server-side for admin accounts.</p>
        <form
          className="mt-4 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiChangePassword(currentPassword, newPassword);
              toast('Password updated', 'success');
              setCurrentPassword('');
              setNewPassword('');
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Password update failed', 'error');
            }
          }}
        >
          <h3 className="text-xs font-semibold text-ink-muted">Change password</h3>
          <Input
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Input
            label="New password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={6}
          />
          <Button type="submit">Update password</Button>
        </form>
      </Panel>

      <Panel>
        <div id="reminders" />
        <h2 className="text-sm font-semibold mb-2">Reminders</h2>
        <p className="text-xs text-ink-muted mb-4">
          When due, reminders appear in the website notification bell and as a phone notification on the mobile app.
        </p>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const local = new Date(remWhen);
              if (Number.isNaN(local.getTime())) {
                toast('Pick a valid date and time', 'error');
                return;
              }
              await apiCreateReminder({
                title: remTitle.trim(),
                body: remBody.trim(),
                remindAt: local.toISOString()
              });
              toast('Reminder scheduled', 'success');
              setRemTitle('');
              setRemBody('');
              setRemWhen('');
              loadReminders();
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Could not create reminder', 'error');
            }
          }}
        >
          <Input
            label="Title"
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            required
            placeholder="Call client / Standup prep"
          />
          <Input
            label="Notes (optional)"
            value={remBody}
            onChange={(e) => setRemBody(e.target.value)}
            placeholder="Short details"
          />
          <label className="block text-xs font-semibold text-ink-muted">
            Remind at
            <input
              type="datetime-local"
              className="input mt-1.5"
              value={remWhen}
              onChange={(e) => setRemWhen(e.target.value)}
              required
            />
          </label>
          <Button type="submit" icon="notifications_active">
            Create reminder
          </Button>
        </form>

        <ul className="mt-5 space-y-2">
          {reminders.length === 0 ? (
            <li className="text-xs text-ink-faint">No upcoming reminders.</li>
          ) : (
            reminders.map((r) => {
              const due = new Date(r.remindAt).getTime() <= Date.now();
              return (
                <li
                  key={r.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{r.title}</p>
                    {r.body ? <p className="text-xs text-ink-muted truncate">{r.body}</p> : null}
                    <p className="text-[11px] text-ink-faint mt-0.5">
                      {new Date(r.remindAt).toLocaleString()}
                      {due ? ' · due' : ''}
                      {r.notifiedAt ? ' · notified' : ''}
                    </p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {due && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          await apiDismissReminder(r.id);
                          loadReminders();
                        }}
                      >
                        Dismiss
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        await apiDeleteReminder(r.id);
                        toast('Reminder removed', 'success');
                        loadReminders();
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </Panel>

      <Panel>
        <h2 className="text-sm font-semibold mb-4">Preferences</h2>
        <div className="space-y-5">
          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">
              {profileMeta.label} themes
            </p>
            <p className="text-xs text-ink-faint mb-3">
              Your work profile is set by admin ({profileMeta.label}). Pick one of {variantsForProfile(lockedProfile).length} looks —
              current: {getThemePack(uiTheme).label}.
            </p>
            <ThemePicker
              profile={lockedProfile}
              value={uiTheme}
              onChange={async (id) => {
                setUiTheme(id);
                try {
                  const res = await apiUpdatePreferences({ uiTheme: id });
                  applySession(res.session);
                  toast('Theme saved', 'success');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Could not save theme', 'error');
                }
              }}
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">Light / dark</p>
            <div className="flex items-center gap-3 flex-wrap">
              <select
                className="input w-auto py-2 px-3"
                value={mode}
                onChange={async (e) => {
                  const next = e.target.value as typeof mode;
                  setMode(next);
                  try {
                    const res = await apiUpdatePreferences({ themeMode: next });
                    applySession(res.session);
                  } catch {
                    /* local mode still applied */
                  }
                }}
                aria-label="Theme mode"
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
              <span className="text-xs text-ink-faint">Resolved: {resolved}</span>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">Sidebar</p>
            <Button variant="ghost" onClick={toggleSidebar} icon={sidebarCollapsed ? 'chevron_right' : 'chevron_left'}>              {sidebarCollapsed ? 'Expand' : 'Collapse'}
            </Button>
          </div>

          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">Shortcuts</p>
            <ul className="text-xs text-ink-faint space-y-1">
              <li>Ctrl/⌘ K — Command palette</li>
            </ul>
          </div>
        </div>
      </Panel>
      {isAdmin && (
        <>
          <Panel>
            <h2 className="text-sm font-semibold mb-2">Office location</h2>
            <p className="text-xs text-ink-muted mb-4">
              Enter/leave records are written when someone crosses this fence during the day — not only at login or logout.
            </p>
            {officeSaved ? (
              <p className="text-xs text-accent mb-3">Fence is active. Presence is tracked while people are logged in.</p>
            ) : (
              <p className="text-xs text-ink-faint mb-3">No office pin yet. Save coordinates to start tracking arrivals and departures.</p>
            )}
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const lat = Number(officeLat);
                const lng = Number(officeLng);
                const radiusM = Number(officeRadius);
                try {
                  await apiSaveOffice({ lat, lng, radiusM, label: officeLabel });
                  toast('Office location saved', 'success');
                  setOfficeSaved(true);
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Could not save office location', 'error');
                }
              }}
            >
              <Input label="Name" value={officeLabel} onChange={(e) => setOfficeLabel(e.target.value)} required />
              <div className="grid sm:grid-cols-2 gap-3">
                <Input label="Latitude" value={officeLat} onChange={(e) => setOfficeLat(e.target.value)} required />
                <Input label="Longitude" value={officeLng} onChange={(e) => setOfficeLng(e.target.value)} required />
              </div>
              <Input
                label="Radius (meters)"
                type="number"
                min={30}
                max={2000}
                value={officeRadius}
                onChange={(e) => setOfficeRadius(e.target.value)}
                required
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit">Save office fence</Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    if (!navigator.geolocation) {
                      toast('Location is not available in this browser', 'error');
                      return;
                    }
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        setOfficeLat(String(pos.coords.latitude));
                        setOfficeLng(String(pos.coords.longitude));
                        toast('Filled from your current position', 'success');
                      },
                      () => toast('Could not read current position', 'error'),
                      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }
                    );
                  }}
                >
                  Use my current location
                </Button>
              </div>
            </form>
          </Panel>
          <Panel>
            <h2 className="text-sm font-semibold mb-2">Work sites</h2>
            <p className="text-xs text-ink-muted mb-4">
              Add customer or project sites. Arrival is recorded when someone logs in inside a site fence.
              Departure is recorded when a later location ping shows they have left that fence — the same way office leave works.
            </p>
            <form
              className="space-y-3 mb-4"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiCreateSite({
                    label: siteLabel.trim() || 'Site',
                    lat: Number(siteLat),
                    lng: Number(siteLng),
                    radiusM: Number(siteRadius) || 200
                  });
                  toast('Site saved', 'success');
                  setSiteLabel('');
                  setSiteLat('');
                  setSiteLng('');
                  load();
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Could not save site', 'error');
                }
              }}
            >
              <Input label="Site name" value={siteLabel} onChange={(e) => setSiteLabel(e.target.value)} required />
              <div className="grid sm:grid-cols-2 gap-3">
                <Input label="Latitude" value={siteLat} onChange={(e) => setSiteLat(e.target.value)} required />
                <Input label="Longitude" value={siteLng} onChange={(e) => setSiteLng(e.target.value)} required />
              </div>
              <Input
                label="Radius (meters)"
                type="number"
                min={30}
                max={5000}
                value={siteRadius}
                onChange={(e) => setSiteRadius(e.target.value)}
                required
              />
              <Button type="submit">Add site</Button>
            </form>
            {sites.length === 0 ? (
              <p className="text-xs text-ink-faint">No sites yet. Office tracking still works on its own.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {sites.map((site) => (
                  <li key={site.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium">{site.label}</span>
                      <span className="block text-[11px] text-ink-faint">
                        {site.lat.toFixed(5)}, {site.lng.toFixed(5)} · {site.radiusM}m
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-xs"
                      onClick={async () => {
                        try {
                          await apiDeleteSite(site.id);
                          toast('Site removed', 'success');
                          load();
                        } catch (err) {
                          toast(err instanceof Error ? err.message : 'Could not remove site', 'error');
                        }
                      }}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel>
            <h2 className="text-sm font-semibold mb-4">Add employee</h2>
            <form onSubmit={createEmployee} className="space-y-4">
              <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <Input label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
              <Input
                label="Monthly salary (INR)"
                type="number"
                min={0}
                value={newSalary}
                onChange={(e) => setNewSalary(e.target.value)}
              />
              <label className="block text-xs font-semibold text-ink-muted">
                Work profile (locks their theme options)
                <select
                  className="input mt-1.5"
                  value={newWorkProfile}
                  onChange={(e) => {
                    const profile = e.target.value as WorkProfileId;
                    setNewWorkProfile(profile);
                    setNewUiTheme(defaultThemeForProfile(profile));
                  }}
                >
                  {WORK_PROFILES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} — {p.recommendedFor}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <p className="text-xs font-semibold text-ink-muted mb-2">
                  Starting theme ({getWorkProfile(newWorkProfile).label} variants)
                </p>
                <ThemePicker
                  compact
                  profile={newWorkProfile}
                  value={newUiTheme}
                  onChange={setNewUiTheme}
                />
                <div className="mt-3">
                  <ThemeLivePreview themeId={newUiTheme} />
                </div>
              </div>
              <Button type="submit">Create & invite</Button>
            </form>
          </Panel>
          <Panel>
            <h2 className="text-sm font-semibold mb-3">Team ({employees.length})</h2>
            <ul className="divide-y divide-border">
              {employees.map((emp) => (
                <li key={emp.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm border-b border-border last:border-0">
                  <span className="min-w-0 break-all">
                    {emp.profile.name} · {emp.email}
                    <span className="block text-[11px] text-ink-faint">
                      {getWorkProfile(emp.workProfile || emp.uiTheme).label} · {getThemePack(emp.uiTheme).label}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <select
                      className="input !py-1 !px-2 text-xs w-auto"
                      aria-label={`Work profile for ${emp.profile.name}`}
                      value={profileFromThemeOrLegacy(emp.workProfile || emp.uiTheme)}
                      onChange={async (e) => {
                        const nextProfile = e.target.value as WorkProfileId;
                        try {
                          await apiSetEmployeeTheme(emp.id, {
                            workProfile: nextProfile,
                            uiTheme: defaultThemeForProfile(nextProfile)
                          });
                          toast('Work profile updated', 'success');
                          load();
                        } catch (err) {
                          toast(err instanceof Error ? err.message : 'Could not update profile', 'error');
                        }
                      }}
                    >
                      {WORK_PROFILES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortLabel}
                        </option>
                      ))}
                    </select>
                    <select
                      className="input !py-1 !px-2 text-xs w-auto"
                      aria-label={`Theme variant for ${emp.profile.name}`}
                      value={emp.uiTheme || defaultThemeForProfile(profileFromThemeOrLegacy(emp.workProfile))}
                      onChange={async (e) => {
                        const next = e.target.value as UiThemeId;
                        const empProfile = profileFromThemeOrLegacy(emp.workProfile || emp.uiTheme);
                        try {
                          await apiSetEmployeeTheme(emp.id, {
                            uiTheme: next,
                            workProfile: empProfile
                          });
                          toast('Theme updated', 'success');
                          load();
                        } catch (err) {
                          toast(err instanceof Error ? err.message : 'Could not update theme', 'error');
                        }
                      }}
                    >
                      {variantsForProfile(emp.workProfile || emp.uiTheme).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input !py-1 !px-2 w-28 text-xs"
                      type="number"
                      min={0}
                      aria-label={`Monthly salary for ${emp.profile.name}`}
                      placeholder="Salary / month"
                      value={salaryDrafts[emp.id] ?? String(emp.monthlySalary ?? 0)}
                      onChange={(e) => setSalaryDrafts((d) => ({ ...d, [emp.id]: e.target.value }))}
                    />
                    <Button
                      variant="ghost"
                      className="text-xs"
                      onClick={async () => {
                        try {
                          await apiSetEmployeeSalary(emp.id, Number(salaryDrafts[emp.id] ?? emp.monthlySalary ?? 0));
                          toast('Salary saved', 'success');
                          setSalaryDrafts((d) => {
                            const { [emp.id]: _removed, ...rest } = d;
                            void _removed;
                            return rest;
                          });
                          load();
                        } catch (err) {
                          toast(err instanceof Error ? err.message : 'Could not save salary', 'error');
                        }
                      }}
                    >
                      Save
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-xs"
                      onClick={() => {
                        setPayrollOpen((cur) => (cur === emp.id ? null : emp.id));
                        setPayrollDrafts((d) => ({
                          ...d,
                          [emp.id]: d[emp.id] || emptyPayroll(emp.payroll, emp.monthlySalary)
                        }));
                      }}
                    >
                      Payroll
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-danger text-xs"
                      onClick={async () => {
                        await apiDeleteEmployee(emp.id);
                        load();
                        reload();
                      }}
                    >
                      Remove
                    </Button>
                  </span>
                  {payrollOpen === emp.id && payrollDrafts[emp.id] && (
                    <div className="w-full grid sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
                      {(
                        [
                          ['employeeCode', 'Employee code'],
                          ['designation', 'Designation'],
                          ['department', 'Department'],
                          ['dateOfJoining', 'Date of joining', 'date'],
                          ['dateOfBirth', 'Date of birth', 'date'],
                          ['pan', 'PAN'],
                          ['aadhaar', 'Aadhaar'],
                          ['uan', 'UAN'],
                          ['esiNumber', 'ESI number'],
                          ['bankAccount', 'Bank account'],
                          ['ifsc', 'IFSC']
                        ] as Array<[keyof PayrollProfileDto, string, string?]>
                      ).map(([key, label, type]) => (
                        <Input
                          key={key}
                          label={label}
                          type={type || 'text'}
                          value={String(payrollDrafts[emp.id][key] ?? '')}
                          onChange={(e) =>
                            setPayrollDrafts((d) => ({
                              ...d,
                              [emp.id]: { ...d[emp.id], [key]: e.target.value }
                            }))
                          }
                        />
                      ))}
                      {(
                        [
                          ['basic', 'Basic'],
                          ['hra', 'HRA'],
                          ['conveyance', 'Conveyance'],
                          ['specialAllowance', 'Special allowance'],
                          ['tds', 'TDS'],
                          ['advance', 'Advance / loan'],
                          ['bonus', 'Bonus'],
                          ['otherDeductions', 'Other deductions']
                        ] as Array<[keyof PayrollProfileDto, string]>
                      ).map(([key, label]) => (
                        <Input
                          key={key}
                          label={label}
                          type="number"
                          min={0}
                          value={String(payrollDrafts[emp.id][key] ?? 0)}
                          onChange={(e) =>
                            setPayrollDrafts((d) => ({
                              ...d,
                              [emp.id]: { ...d[emp.id], [key]: Number(e.target.value) || 0 }
                            }))
                          }
                        />
                      ))}
                      <label className="flex items-center gap-2 text-xs font-semibold text-ink-muted mt-5">
                        <input
                          type="checkbox"
                          checked={payrollDrafts[emp.id].pfApplicable}
                          onChange={(e) =>
                            setPayrollDrafts((d) => ({
                              ...d,
                              [emp.id]: { ...d[emp.id], pfApplicable: e.target.checked }
                            }))
                          }
                        />
                        PF applicable (12% of Basic)
                      </label>
                      <label className="flex items-center gap-2 text-xs font-semibold text-ink-muted mt-5">
                        <input
                          type="checkbox"
                          checked={payrollDrafts[emp.id].esiApplicable}
                          onChange={(e) =>
                            setPayrollDrafts((d) => ({
                              ...d,
                              [emp.id]: { ...d[emp.id], esiApplicable: e.target.checked }
                            }))
                          }
                        />
                        ESI applicable (0.75% of Basic)
                      </label>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <Button
                          className="text-xs"
                          onClick={async () => {
                            try {
                              await apiSetEmployeePayroll(emp.id, payrollDrafts[emp.id]);
                              toast('Payroll saved', 'success');
                              setPayrollOpen(null);
                              load();
                            } catch (err) {
                              toast(err instanceof Error ? err.message : 'Could not save payroll', 'error');
                            }
                          }}
                        >
                          Save payroll
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel>
            <h2 className="text-sm font-semibold mb-2">Schedule exceptions</h2>
            <p className="text-xs text-ink-muted mb-4">Alternate work windows (Mon–Sat, max 8h/day credited). WFH uses same rules unless exception set.</p>
            <form onSubmit={addException} className="grid sm:grid-cols-3 gap-3 mb-4">
              <Input label="Employee email" value={exEmail} onChange={(e) => setExEmail(e.target.value)} required />
              <Input label="Start hour" type="number" min={0} max={23} value={exStart} onChange={(e) => setExStart(Number(e.target.value))} />
              <Input label="End hour" type="number" min={1} max={24} value={exEnd} onChange={(e) => setExEnd(Number(e.target.value))} />
              <Button type="submit" className="sm:col-span-3">Add exception</Button>
            </form>
            <ul className="text-sm space-y-2">
              {exceptions.map((ex) => (
                <li key={ex.id} className="flex justify-between">
                  <span>{ex.email}: {ex.startHour}:00–{ex.endHour}:00 IST</span>
                  <button type="button" className="text-danger text-xs cursor-pointer" onClick={() => apiDeleteScheduleException(ex.id).then(load)}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel>
            <h2 className="text-sm font-semibold mb-2">Company holidays</h2>
            <p className="text-xs text-ink-muted mb-4">
              Holiday dates credit zero In Progress hours. Sunday is always a weekly off (Mon–Sat). Use YYYY-MM-DD in IST.
            </p>
            <form
              className="grid sm:grid-cols-2 gap-3 mb-4"
              onSubmit={async (e) => {
                e.preventDefault();
                await apiCreateHoliday(holidayDate, holidayName);
                toast('Holiday added', 'success');
                setHolidayDate('');
                setHolidayName('');
                reload();
              }}
            >
              <Input
                label="Date"
                type="date"
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                required
              />
              <Input
                label="Name"
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                placeholder="Independence Day"
                required
              />
              <Button type="submit" className="sm:col-span-2">
                Add holiday
              </Button>
            </form>
            <ul className="text-sm space-y-2">
              {holidays.length === 0 && <li className="text-ink-faint">No holidays yet.</li>}
              {holidays.map((h) => (
                <li key={h.id} className="flex justify-between">
                  <span>
                    {h.date} · {h.name}
                  </span>
                  <button
                    type="button"
                    className="text-danger text-xs cursor-pointer"
                    onClick={async () => {
                      await apiDeleteHoliday(h.id);
                      reload();
                    }}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
}
