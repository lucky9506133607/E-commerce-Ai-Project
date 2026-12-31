import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';

interface SettingsData {
  email_notification: number;
  slack_alerts: number;
  bug_assigned_alerts: number;
  report_ready_alerts: number;
  default_browser: string;
  max_pages: number;
}

export default function Settings() {
  const [settings, setSettings] = useState<SettingsData>({
    email_notification: 1, slack_alerts: 0, bug_assigned_alerts: 0, report_ready_alerts: 0,
    default_browser: 'chromium', max_pages: 20,
  });
  const { token, user } = useAuth();

  useEffect(() => {
    const fetchSettings = async () => {
      const res = await fetch('/api/settings', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setSettings(await res.json());
    };
    fetchSettings();
  }, []);

  const toggle = async (key: keyof SettingsData) => {
    const newVal = settings[key] ? 0 : 1;
    const updated = { ...settings, [key]: newVal };
    setSettings(updated);
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ [key]: newVal }),
    });
  };

  const updateSetting = async (key: string, value: string | number) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ [key]: value }),
    });
  };

  const notificationToggles = [
    { key: 'email_notification' as const, label: 'Email Notification', desc: 'Get emailed when a test session completes' },
    { key: 'slack_alerts' as const, label: 'Slack/Teams Alerts', desc: 'Post summaries to Slack or MS Teams' },
    { key: 'bug_assigned_alerts' as const, label: 'Bug Assigned Alerts', desc: 'Get notified when a bug is assigned to you' },
    { key: 'report_ready_alerts' as const, label: 'Report Ready Alerts', desc: 'Get notified when a report is generated' },
  ];

  return (
    <div className="page">
      <Navbar />
      <div className="page-content">
        <div className="settings-page-layout">
          <h1 className="page-title">Settings</h1>

          {/* Account Section */}
          <div className="settings-section">
            <div className="settings-section-header">
              <div className="settings-title">Account</div>
              <div className="settings-subtitle">Your profile information</div>
            </div>
            <div className="settings-card">
              <div className="settings-row">
                <div>
                  <span className="settings-label">Name</span>
                  <span className="settings-value">{user?.first_name} {user?.last_name}</span>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <span className="settings-label">Email</span>
                  <span className="settings-value">{user?.email}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Notification Section */}
          <div className="settings-section">
            <div className="settings-section-header">
              <div className="settings-title">Notifications</div>
              <div className="settings-subtitle">Choose how you want to be notified</div>
            </div>
            <div className="settings-card">
              {notificationToggles.map(item => (
                <div key={item.key} className="settings-row">
                  <div>
                    <span className="settings-label">{item.label}</span>
                    <span className="settings-desc">{item.desc}</span>
                  </div>
                  <label className="toggle-switch">
                    <input type="checkbox" checked={!!settings[item.key]} onChange={() => toggle(item.key)} />
                    <span className="toggle-slider"></span>
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* Testing Defaults */}
          <div className="settings-section">
            <div className="settings-section-header">
              <div className="settings-title">Testing Defaults</div>
              <div className="settings-subtitle">Configuration for test execution</div>
            </div>
            <div className="settings-card">
              <div className="settings-row">
                <div>
                  <span className="settings-label">Default Browser</span>
                  <span className="settings-desc">Browser used for test execution</span>
                </div>
                <select
                  className="settings-select"
                  value={settings.default_browser || 'chromium'}
                  onChange={(e) => updateSetting('default_browser', e.target.value)}
                >
                  <option value="chromium">Chromium (Chrome)</option>
                  <option value="firefox">Firefox</option>
                  <option value="webkit">WebKit (Safari)</option>
                </select>
              </div>
              <div className="settings-row">
                <div>
                  <span className="settings-label">Max Pages to Crawl</span>
                  <span className="settings-desc">Maximum number of pages per session (5-50)</span>
                </div>
                <select
                  className="settings-select"
                  value={settings.max_pages || 20}
                  onChange={(e) => updateSetting('max_pages', parseInt(e.target.value))}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={20}>20</option>
                  <option value={30}>30</option>
                  <option value={40}>40</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="settings-row">
                <div>
                  <span className="settings-label">Headless Mode</span>
                  <span className="settings-desc">Run browser without visible window</span>
                </div>
                <span className="settings-value-right">Enabled</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
