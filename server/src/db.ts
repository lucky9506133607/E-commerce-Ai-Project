import fs from 'fs';
import path from 'path';

interface DB {
  users: any[];
  sessions: any[];
  session_checks: any[];
  bugs: any[];
  test_results: any[];
  settings: any[];
  reset_tokens: any[];
}

const dbPath = path.join(__dirname, '..', 'data.json');

function load(): DB {
  if (fs.existsSync(dbPath)) {
    const d = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
    // Backward-compat: add test_results if missing from older data files
    if (!d.test_results) d.test_results = [];
    if (!d.reset_tokens) d.reset_tokens = [];
    return d;
  }
  return { users: [], sessions: [], session_checks: [], bugs: [], test_results: [], settings: [], reset_tokens: [] };
}

function save(data: DB): void {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
}

const db = {
  findUserByEmail(email: string) { return load().users.find(u => u.email === email) || null; },
  findUserById(id: string) { return load().users.find(u => u.id === id) || null; },
  createUser(user: any) { const d = load(); user.created_at = new Date().toISOString(); d.users.push(user); save(d); return user; },

  createSession(session: any) { const d = load(); session.created_at = new Date().toISOString(); d.sessions.push(session); save(d); return session; },
  getSessionsByUser(userId: string) { return load().sessions.filter(s => s.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
  getSessionById(id: string, userId: string) { return load().sessions.find(s => s.id === id && s.user_id === userId) || null; },
  updateSession(id: string, updates: any) { const d = load(); const i = d.sessions.findIndex(s => s.id === id); if (i !== -1) { Object.assign(d.sessions[i], updates); save(d); } return d.sessions[i] || null; },

  createChecks(checks: any[]) { const d = load(); d.session_checks.push(...checks); save(d); },
  getChecksBySession(sessionId: string) { return load().session_checks.filter(c => c.session_id === sessionId); },
  updateCheck(checkId: string, updates: any) { const d = load(); const i = d.session_checks.findIndex(c => c.id === checkId); if (i !== -1) { Object.assign(d.session_checks[i], updates); save(d); return d.session_checks[i]; } return null; },
  updateCheckBySessionAndCategory(sessionId: string, category: string, updates: any) {
    const d = load();
    const i = d.session_checks.findIndex(c => c.session_id === sessionId && c.category === category);
    if (i !== -1) { Object.assign(d.session_checks[i], updates); save(d); return d.session_checks[i]; }
    return null;
  },

  deleteSession(id: string, userId: string) {
    const d = load();
    d.sessions = d.sessions.filter(s => !(s.id === id && s.user_id === userId));
    d.session_checks = d.session_checks.filter(c => c.session_id !== id);
    d.bugs = d.bugs.filter(b => b.session_id !== id);
    d.test_results = d.test_results.filter((r: any) => r.session_id !== id);
    save(d);
  },

  createTestResult(result: any) { const d = load(); if (!result.created_at) result.created_at = new Date().toISOString(); d.test_results.push(result); save(d); return result; },
  getTestResultsBySession(sessionId: string) { return load().test_results.filter((r: any) => r.session_id === sessionId); },

  createBug(bug: any) { const d = load(); if (!bug.created_at) bug.created_at = new Date().toISOString(); d.bugs.push(bug); save(d); return bug; },
  getBugsByUser(userId: string) { return load().bugs.filter(b => b.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
  getBugsBySession(sessionId: string) { return load().bugs.filter(b => b.session_id === sessionId); },
  getBugById(id: string, userId: string) { return load().bugs.find(b => b.id === id && b.user_id === userId) || null; },
  deleteBug(id: string, userId: string) { const d = load(); d.bugs = d.bugs.filter(b => !(b.id === id && b.user_id === userId)); save(d); },

  getReports(userId: string, sessionId?: string) {
    const d = load();
    const userSessions = d.sessions.filter(s => s.user_id === userId);

    const buildBreakdowns = (bugs: any[]) => {
      const bySeverity = { Critical: 0, High: 0, Medium: 0, Low: 0 };
      const byCategory: Record<string, number> = {};
      const byPage: Record<string, number> = {};
      bugs.forEach(b => {
        if (b.severity && bySeverity.hasOwnProperty(b.severity)) (bySeverity as any)[b.severity]++;
        byCategory[b.category || 'Other'] = (byCategory[b.category || 'Other'] || 0) + 1;
        byPage[b.page_name || 'Unknown'] = (byPage[b.page_name || 'Unknown'] || 0) + 1;
      });
      return { bySeverity, byCategory, byPage };
    };

    if (sessionId) {
      const session = userSessions.find(s => s.id === sessionId);
      if (!session) return { totalTests: 0, totalBugs: 0, bySeverity: { Critical: 0, High: 0, Medium: 0, Low: 0 }, byCategory: {}, byPage: {}, passRate: 0, duration: 0 };
      const bugs = d.bugs.filter(b => b.session_id === sessionId);
      return { totalTests: session.total_tests || 0, totalBugs: bugs.length, ...buildBreakdowns(bugs), passRate: session.pass_rate || 0, duration: session.duration || 0 };
    }

    const bugs = d.bugs.filter(b => b.user_id === userId);
    const totalTests = userSessions.reduce((sum, s) => sum + (s.total_tests || 0), 0);
    const latestSession = userSessions[0];
    return { totalTests, totalBugs: bugs.length, ...buildBreakdowns(bugs), passRate: latestSession?.pass_rate || 0, duration: latestSession?.duration || 0 };
  },

  createResetToken(token: any) { const d = load(); d.reset_tokens.push(token); save(d); return token; },
  findResetToken(token: string) { return load().reset_tokens.find((t: any) => t.token === token) || null; },
  deleteResetToken(token: string) { const d = load(); d.reset_tokens = d.reset_tokens.filter((t: any) => t.token !== token); save(d); },
  updateUserPassword(userId: string, hashedPassword: string) { const d = load(); const i = d.users.findIndex(u => u.id === userId); if (i !== -1) { d.users[i].password = hashedPassword; save(d); } },

  getSettings(userId: string) {
    const d = load();
    let s = d.settings.find(s => s.user_id === userId);
    if (!s) { s = { id: userId, user_id: userId, email_notification: 1, slack_alerts: 0, bug_assigned_alerts: 0, report_ready_alerts: 0, default_browser: 'chromium', max_pages: 20 }; d.settings.push(s); save(d); }
    return s;
  },
  updateSettings(userId: string, updates: any) {
    const d = load();
    let i = d.settings.findIndex(s => s.user_id === userId);
    if (i === -1) { d.settings.push({ id: userId, user_id: userId, email_notification: 1, slack_alerts: 0, bug_assigned_alerts: 0, report_ready_alerts: 0, default_browser: 'chromium', max_pages: 20 }); i = d.settings.length - 1; }
    Object.assign(d.settings[i], updates); save(d); return d.settings[i];
  },
};

export default db;
