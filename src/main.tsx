import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/inter';
import '@fontsource-variable/fraunces';
import {Keys,Overview,mount,illustrations} from './Portal';
import './index.css';
import './design.css';
import '@fontsource-variable/fraunces/wght-italic.css';
import './studio.css';
import './report.css';
import './shell.css';
import './exam.css';
import {motionOff,setupChapters} from './shell';
import {headerEffects, keyEffects, subjectIcon} from './interaction';
import {report} from './report';
import {horizon} from './horizon';
import {motif} from './motif';

// ==========================================
// CONFIG
// ==========================================
const API = (import.meta as any).env.VITE_API_URL || 'https://prepgate-backend.vercel.app';

// ==========================================
// STATE
// ==========================================
let currentUser: any = null;
let currentToken: string | null = localStorage.getItem('pg_token');
let currentTest: any = null;
let activeSubjectFilter: string = 'All';
let questions: any[] = [];
let currentQuestionIndex = 0;
let userAnswers: Record<string, string> = {};
let examTimer: any = null;
let remainingTime = 3000;
let runId:string|undefined;
let examStartedAt: string | null = null;
let lastResult: any = null;
let lastRankingTestId: string | null = null;
let allTests: any[] = [];
let adminTests: any[] = [];
let authMode: 'login' | 'register' = 'login';
let countdownTimer: any = null;

// ==========================================
// UTILITIES
// ==========================================
const $ = <T extends HTMLElement = HTMLElement>(id: string): T | null =>
  document.getElementById(id) as T | null;

const $$ = <T extends HTMLElement = HTMLElement>(sel: string): T[] =>
  Array.from(document.querySelectorAll<T>(sel));

function escapeHtml(s: any): string {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (!s && m>0 && m<60) return m+" min";
  if (!m) return s+' sec';
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return mm ? `${h}h ${mm}m` : h+" hr";
}

function formatDate(d: string | Date | null | undefined): string {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateTime(d: string | Date | null | undefined): string {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function formatCountdown(target: string | Date | null | undefined): string {
  if (!target) return 'Date TBA';
  const dt = new Date(target);
  if (isNaN(dt.getTime())) return 'Date TBA';
  const diff = dt.getTime() - Date.now();
  if (diff <= 0) return 'Starting soon';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function getToken(): string | null {
  if (currentToken) return currentToken;
  currentToken = localStorage.getItem('pg_token');
  return currentToken;
}

function setToken(t: string | null) {
  currentToken = t;
  if (t) localStorage.setItem('pg_token', t);
  else localStorage.removeItem('pg_token');
}

function setUser(u: any) {
  currentUser = u;
  if (!u) {
    const search = $<HTMLInputElement>('user-query');
    if (search) { search.value = ''; search.oninput = null; }
    for (const id of ['admin-users-tbody','admin-users-cards','user-count']) $(id)?.replaceChildren();
  }
  if (u) localStorage.setItem('pg_user', JSON.stringify(u));
  else localStorage.removeItem('pg_user');
}

function getStoredUser(): any {
  try { return JSON.parse(localStorage.getItem('pg_user') || 'null'); }
  catch { return null; }
}

async function api(path: string, opts: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers as Record<string, string> || {})
  };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...opts, headers });

  // ── 401 handler: token expired / invalid ──
  // If the backend rejects our JWT, the session is dead. Clear stored
  // credentials and redirect to the login screen with a friendly message
  // instead of letting every caller crash with "Invalid token".
  if (res.status === 401) {
    // Only force-logout if we actually sent a token (public endpoints
    // that return 401 for other reasons shouldn't trigger this).
    if (token) {
      setToken(null);
      setUser(null);
      showView('view-0');
      // Show a toast-like alert so the user knows what happened
      const errEl = $('auth-error');
      if (errEl) {
        errEl.textContent = 'Your session has expired. Please log in again.';
        errEl.classList.remove('hidden');
      }
    }
    const err: any = new Error('Session expired — please log in again.');
    err.status = 401;
    throw err;
  }

  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      // Preserve extra fields (e.g. `hidden: true` on the ranking
      // endpoint) so callers can branch on them.
      const err: any = new Error(data.message || `HTTP ${res.status}`);
      Object.assign(err, data);
      err.status = res.status;
      throw err;
    }
    return data;
  }
  if (ct.includes('text/csv')) {
    return await res.text();
  }
  const text = await res.text();
  if (!res.ok) throw new Error(text || `HTTP ${res.status}`);
  return text;
}

// ==========================================
// VIEW ROUTER
// ==========================================
let pending:any=null;
let direct=new URLSearchParams(location.search).get('test');
function showView(id: string) {
  if (id !== 'view-4' && examActive) {
    examActive = false;
    clearInterval(examTimer);
    clearInterval(autoSaveTimer);
    decision().close();
    if (history.state?.exam) history.back();
  }
  $('site-header')!.hidden=['view-0','view-4','view-9'].includes(id);
  const section=({'view-2':'tests','view-3':'tests','view-5':'tests','view-6':'tests','view-8':'announcements','view-10':'developers','view-11':'contact'} as Record<string,string>)[id];
  $$('.site-links a').forEach(link=>{
    if(link.dataset.nav===section)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  document.body.classList.toggle('visitor', !currentUser || !!currentUser.guest);
  document.body.classList.toggle('academy', !!currentUser?.isModerator);
  if(id!=='view-9'){mount('keys',null);mount('overview',null)}
  $$('.view').forEach(v => {
    v.classList.remove('visible', 'active-flex', 'active-grid');
  });
  const el = $(id);
  if (el) {
    el.classList.add('visible');
    if (id === 'view-0') el.classList.add('active-flex');
  }
  window.scrollTo(0, 0);
}

function navigateTo(target: string) {
  if(target==='login'||(!currentUser && ['profile','dashboard'].includes(target))){
    pending=$('view-3')?.classList.contains('visible')?currentTest:null;
    setAuthMode('login');showView('view-0');return;
  }
  if(target==='tests'&&$('view-2')?.classList.contains('visible')){
    $('library')?.scrollIntoView({behavior:motionOff?'auto':'smooth'});return;
  }
  switch (target) {
    case 'dashboard':
      if (currentUser?.isAdmin || currentUser?.isModerator) { showView('view-9'); switchAdminTab('dashboard'); return; }
      showView('view-1'); loadDashboard();
      break;
    case 'tests':
      showView('view-2'); loadTestsList();
      break;
    case 'announcements':
      showView('view-8'); loadAnnouncements();
      break;
    case 'profile':
      showView('view-7'); loadProfile();
      break;
    case 'developers':
      showView('view-10');
      break;
    case 'contact':
      showView('view-11'); resetContactForm();
      break;
    case 'logout':
      setToken(null); setUser(null); pending=null;
      location.replace(location.pathname);
      break;
  }
}

// ==========================================
// 3-DOTS NAV MENU (dropdown open/close + outside-click dismiss)
// ==========================================
function closeAllNavMenus() {
  $$('.nav-menu.open').forEach(m => {
    m.classList.remove('open');
    const btn = m.querySelector('.nav-menu-btn') as HTMLButtonElement | null;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  });
}

function toggleNavMenu(menu: HTMLElement) {
  const isOpen = menu.classList.contains('open');
  closeAllNavMenus();
  if (!isOpen) {
    menu.classList.add('open');
    const btn = menu.querySelector('.nav-menu-btn') as HTMLButtonElement | null;
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }
}

// ==========================================
// AUTH
// ==========================================
function setAuthMode(mode: 'login' | 'register') {
  authMode = mode;
  $('auth-tab-login')?.classList.toggle('active', mode === 'login');
  $('auth-tab-register')?.classList.toggle('active', mode === 'register');
  $('register-name-group')?.classList.toggle('hidden', mode === 'login');
  ($('auth-submit') as HTMLButtonElement)!.textContent = mode === 'login' ? 'Login' : 'Register';
  $('auth-error')?.classList.add('hidden');
}

async function handleAuthSubmit(e: Event) {
  e.preventDefault();
  const email = ($('auth-email') as HTMLInputElement)?.value?.trim();
  const password = ($('auth-password') as HTMLInputElement)?.value;
  const name = ($('auth-name') as HTMLInputElement)?.value?.trim();
  const errEl = $('auth-error');
  if (errEl) errEl.classList.add('hidden');

  if (!email || !password) {
    if (errEl) { errEl.textContent = 'Email and password are required.'; errEl.classList.remove('hidden'); }
    return;
  }

  try {
    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const body: any = { email, password };
    if (authMode === 'register') {
      if (!name) throw new Error('Name is required');
      body.name = name;
    }
    const data = await api(endpoint, {
      method: 'POST',
      body: JSON.stringify(body)
    });
    setToken(data.token);
    setUser(data.user);
    ($('auth-form') as HTMLFormElement).reset();
    if(pending&&!data.user.isModerator&&!data.user.isAdmin){
      currentTest=pending;pending=null;showView('view-3');loadTestDetail();return;
    }
    if (data.user?.isAdmin) {
      showView('view-9');
      refreshAdminNavVisibility();
      switchAdminTab('dashboard');
      loadAdminDashboard();
    } else if (data.user?.isModerator) {
      // Moderator lands on the admin panel too, but only sees the tabs
      // their permissions allow. They default to the first permitted tab.
      showView('view-9');
      refreshAdminNavVisibility();
      const firstTab = firstPermittedTab(data.user.permissions);
      switchAdminTab(firstTab);
    } else {
      showView('view-1');
      loadDashboard();
    }
  } catch (err: any) {
    if (errEl) { errEl.textContent = err.message || 'Authentication failed.'; errEl.classList.remove('hidden'); }
  }
}

// ==========================================
// DASHBOARD
// ==========================================
async function loadDashboard() {
  if (!currentUser) {
    showView('view-0');
    return;
  }
  const nameEl = $('dash-name');
  if (nameEl) nameEl.textContent = currentUser.name || 'Student';
  try {
    const profile = await api('/api/exam/profile');
    const attempts = profile.attempts || [];
    const testsCount = new Set(attempts.map((a: any) => String(a.test?._id))).size;
    const bestScore = attempts.reduce((max: number, a: any) => {
      const pct = a.totalQuestions ? (a.correctCount / a.totalQuestions) * 100 : 0;
      return Math.max(max, pct);
    }, 0);
    const avgPct = attempts.length ? attempts.reduce((s: number, a: any) => {
      const pct = a.totalQuestions ? (a.correctCount / a.totalQuestions) * 100 : 0;
      return s + pct;
    }, 0) / attempts.length : 0;
    renderStats('dash-stats', [
      { label: 'Tests Attempted', value: String(testsCount) },
      { label: 'Total Submissions', value: String(attempts.length) },
      { label: 'Best Score', value: `${Math.round(bestScore)}%` },
      { label: 'Average Score', value: `${Math.round(avgPct)}%` }
    ]);
    renderChart([
      { label: 'Tests Attempted', value: String(testsCount), pct: Math.min(testsCount / 20 * 100, 100) },
      { label: 'Total Submissions', value: String(attempts.length), pct: Math.min(attempts.length / 30 * 100, 100) },
      { label: 'Best Score', value: `${Math.round(bestScore)}%`, pct: bestScore },
      { label: 'Average Score', value: `${Math.round(avgPct)}%`, pct: avgPct }
    ]);
  } catch {
    renderStats('dash-stats', [
      { label: 'Tests Attempted', value: '0' },
      { label: 'Total Submissions', value: '0' },
      { label: 'Best Score', value: '—' },
      { label: 'Average Score', value: '—' }
    ]);
    renderChart([
      { label: 'Tests Attempted', value: '0', pct: 0 },
      { label: 'Total Submissions', value: '0', pct: 0 },
      { label: 'Best Score', value: '—', pct: 0 },
      { label: 'Average Score', value: '—', pct: 0 }
    ]);
  }
}

function renderStats(containerId: string, stats: {label: string, value: string}[]) {
  const c = $(containerId);
  if (!c) return;
  c.innerHTML = stats.map(s => `
    <div class="stat-card">
      <div class="stat-label">${escapeHtml(s.label)}</div>
      <div class="stat-value">${escapeHtml(s.value)}</div>
    </div>
  `).join('');
}

function renderChart(stats: {label: string, value: string, pct: number}[]) {
  const c = $('dash-chart');
  if (!c) return;
  const maxVal = Math.max(...stats.map(s => s.pct), 1);
  c.innerHTML = `
    <div class="chart-bars">
      ${stats.map(s => {
        const h = Math.max(Math.round((s.pct / maxVal) * 100), 4);
        return `
        <div class="chart-bar-wrap">
          <div class="chart-bar-value">${escapeHtml(s.value)}</div>
          <div class="chart-bar-track">
            <div class="chart-bar-fill" data-height="${h}" style="height:0%"></div>
          </div>
          <div class="chart-bar-label">${escapeHtml(s.label)}</div>
        </div>`;
      }).join('')}
    </div>
  `;
  // Trigger animation on next frame
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const bars = c.querySelector('.chart-bars');
      if (!bars) return;
      bars.classList.add('animate');
      bars.querySelectorAll<HTMLElement>('.chart-bar-fill').forEach((bar, i) => {
        const target = bar.getAttribute('data-height') || '0';
        setTimeout(() => { bar.style.height = target + '%'; }, i * 120);
      });
    });
  });
}

// ==========================================
// TESTS LIST
// ==========================================
async function loadTestsList() {
  const grid = $('tests-grid');
  const empty = $('tests-empty');
  if (grid) grid.innerHTML = '<div class="empty-state"><div class="emoji">⏳</div><h3>Loading…</h3></div>';
  try {
    const tests = await api('/api/exam/tests');
    allTests = tests || [];
    if(direct){const id=direct;direct=null;history.replaceState(null,'',location.pathname);openCode(id)}
    renderSubjectPills();
    renderTestsGrid();
  } catch (err: any) {
    if (grid) grid.innerHTML = `<div class="empty-state"><div class="emoji">⚠️</div><h3>Failed to load</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function renderSubjectPills() {
  const pills = $('subject-pills');
  if (!pills) return;
  const subjects = Array.from(new Set(allTests.map((t: any) => t.subject).filter(Boolean))) as string[];
  const all = ['All', ...subjects];
  pills.innerHTML = all.map(s => `
    <button class="pill ${s === activeSubjectFilter ? 'active' : ''}" aria-pressed="${s===activeSubjectFilter}" data-subject="${escapeHtml(s)}"><span>${subjectIcon(s)}${escapeHtml(s)}</span></button>
  `).join('');
  keyEffects(pills);
  pills.querySelectorAll('button').forEach(b => {
    b.addEventListener('click', () => {
      activeSubjectFilter = (b as HTMLElement).dataset.subject || 'All';
      pills.querySelectorAll('button').forEach(key=>{
        key.classList.toggle('active',key===b);
        key.setAttribute('aria-pressed',String(key===b));
      });
      renderTestsGrid();
    });
  });
}

function renderTestsGrid() {
  const grid = $('tests-grid');
  const empty = $('tests-empty');
  if (!grid) return;
  const term=$<HTMLInputElement>('find-test')!.value.toLowerCase();
  const filtered=allTests.filter(t=>(activeSubjectFilter==='All'||t.subject===activeSubjectFilter)&&
    [t.name,t.subject,t.organiser?.name].join(' ').toLowerCase().includes(term));
  $('total')!.textContent=String(filtered.length).padStart(2,'0');
  if (!filtered.length) {
    grid.innerHTML = '';
    empty?.classList.remove('hidden');
    return;
  }
  empty?.classList.add('hidden');
  grid.innerHTML = filtered.map((t: any) => testCardHtml(t)).join('');
  grid.querySelectorAll('[data-test-card]').forEach(el => {
    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      const id = (el as HTMLElement).dataset.testCard;
      if (id) { currentTest = filtered.find((t:any) => String(t._id) === id); showView('view-3'); loadTestDetail(); }
    });
  });
  grid.querySelectorAll('[data-action="start"]').forEach(b => {
    b.addEventListener('click', () => {
      const id = (b as HTMLElement).dataset.testId;
      const t = filtered.find((x:any) => String(x._id) === id);
      if (t) { currentTest = t; showView('view-3'); loadTestDetail(); }
    });
  });
  grid.querySelectorAll('[data-action="ranking"]').forEach(b => {
    b.addEventListener('click', () => {
      const id = (b as HTMLElement).dataset.testId;
      if (id) { lastRankingTestId = id; showView('view-6'); loadTestRanking(); }
    });
  });
}

function openCode(value:string){
  const code=value.trim().toLowerCase();
  const matches=allTests.filter(t=>t._id===code||t._id.slice(-10)===code);
  $('join-error')!.textContent=matches.length===1?'':'Check the code or ask for a direct link.';
  if(matches.length===1){currentTest=matches[0];showView('view-3');loadTestDetail()}
}
function testCardHtml(t:any){
  const soon=t.status==='coming_soon';
  const theme=/biolog|medical|mdcat/i.test(t.name+' '+t.subject)?0:/english|language|usat/i.test(t.name+' '+t.subject)?1:/physic|ecat/i.test(t.name+' '+t.subject)?2:parseInt(t._id.slice(-2),16)%4;
  return `<article class="library-row art-${theme}" data-test-card="${t._id}">
    <div class="cover">${motif(theme)}
    <small>${escapeHtml(t.organiser?.show?t.organiser.name:t.subject)}</small>
    <h3>${escapeHtml(t.name)}</h3></div>
    <div class="facts"><span>${t.totalQuestions} ${t.totalQuestions===1?'question':'questions'}</span><span>${formatDuration(t.durationSec)}</span>
    ${soon?'<div data-countdown="'+escapeHtml(t.scheduledAt||'')+'">'+formatCountdown(t.scheduledAt)+'</div>':'<span class="live-now">Live</span>'}</div>
    <footer><strong>${t.price?'Rs '+t.price:'Free'}</strong>
    <button class="btn" data-action="start" data-test-id="${t._id}">View test <span><svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" fill="none" stroke-width="1.7"><path d="M3 13 13 3M3 3h10v10"/></svg></span></button></footer></article>`
}

// Live countdown ticker (updates every second)
function startCountdownTicker() {
  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    $$('[data-countdown]').forEach(el => {
      const target = (el as HTMLElement).dataset.countdown;
      el.textContent = formatCountdown(target);
    });
  }, 1000);
}

// ==========================================
// TEST DETAIL
// ==========================================
// Per-page-session guard so the organiser popup is only shown once per
// visit to the test detail page (not on every "Start Test" retry).
let organiserModalShownThisSession = false;

async function loadTestDetail() {
  if (!currentTest) return;
  const c = $('test-detail-card');
  if (!c) return;
  const t = currentTest;
  c.textContent='Loading test…';
  // Reset the per-session popup guard whenever we (re)load this test's
  // detail page — so a student returning to this page later sees the
  // popup again, but a quick retry of "Start Test" after Cancel doesn't.
  organiserModalShownThisSession = false;

  // Live re-fetch so we pick up admin edits (showRanking / organiser)
  // without forcing the student to refresh the whole SPA.
  try {
    const fresh = await api(`/api/exam/tests/${t._id}`);
    if (fresh && fresh._id) {
      Object.assign(currentTest, fresh);
    }
  } catch {}

  if(t!==currentTest)return;
  const tt = currentTest;
  const status=tt.status||'live';
  const showRanking = tt.showRanking !== false;
  const org = tt.organiser || {};
  const showOrganiser = org.show === true && !!(org.name && org.name.trim());

  let resumeBlock = '';
  try {
    const session = currentUser && (!tt.price || !currentUser.guest) && await api(`/api/exam/session/${tt._id}`);
    if (session) {
      resumeBlock = `
        <div class="alert alert-info mt-16">
          You have an unfinished attempt with ${formatDuration(session.remainingTime)} left.
          <button class="btn btn-ghost btn-sm mt-8" id="resume-btn">Resume</button>
          <button class="btn btn-danger btn-sm mt-8" id="restart-btn" style="margin-left:8px;">Start Over</button>
        </div>`;
    }
  } catch {}

  // Organiser banner — only rendered if showOrganiser is true. Appears
  // above the title so it's the first thing the student sees.
  const organiserBanner = showOrganiser ? renderOrganiserBanner(org) : '';

  c.innerHTML = `
    ${organiserBanner}
    <span class="test-subject">${escapeHtml(tt.subject)}</span>
    <h1 class="page-title mt-8" style="margin-top:12px;">${escapeHtml(tt.name)}</h1>
    <div class="status-badge ${status === 'live' ? 'live' : 'coming-soon'}" style="margin:8px 0;">
      <span class="dot"></span>${status === 'live' ? 'Live' : 'Coming Soon'}
    </div>
    <div class="stats-row mt-16">
      <div class="stat-card"><div class="stat-label">Duration</div><div class="stat-value">${formatDuration(tt.durationSec)}</div></div>
      <div class="stat-card"><div class="stat-label">Questions</div><div class="stat-value">${tt.totalQuestions || 0}</div></div>
    </div>
    ${status === 'coming_soon' ? `
      <div class="test-countdown mt-16">
        <span class="countdown-label">Starts in</span>
        <span class="countdown-value" data-countdown="${escapeHtml(tt.scheduledAt || '')}">${formatCountdown(tt.scheduledAt)}</span>
        <div style="font-size:11px;opacity:0.7;margin-top:2px;">on ${formatDateTime(tt.scheduledAt)}</div>
      </div>
      <p class="text-mut mt-16">This test isn't live yet. Check back soon!</p>
    ` : ''}
    ${status === 'live' ? `
      <div class="row mt-24">
        <button class="btn btn-gold btn-lg" id="start-test-btn">Start Test →</button>
        ${showRanking
          ? '<button class="btn btn-ghost" id="view-ranking-btn">View Ranking</button>'
          : '<span class="text-mut text-sm" style="align-self:center;">Ranking is hidden for this test.</span>'}
      </div>
    ` : ''}
    ${resumeBlock}
  `;

  if(status==='live')await accessPanel(tt);
  if(t!==currentTest)return;
  // Start Test → if organiser.show is on, surface the acknowledgement
  // modal first; only proceed to the exam engine after the student
  // clicks "Okay, Start Test". Otherwise start immediately.
  $('start-test-btn')?.addEventListener('click', () => {
    if (showOrganiser && !organiserModalShownThisSession) {
      openOrganiserModal(org, () => { showView('view-4'); startExam(); });
    } else {
      showView('view-4');
      startExam();
    }
  });
  $('view-ranking-btn')?.addEventListener('click', () => {
    lastRankingTestId = tt._id;
    showView('view-6');
    loadTestRanking();
  });
  $('resume-btn')?.addEventListener('click', () => {
    if (showOrganiser && !organiserModalShownThisSession) {
      openOrganiserModal(org, () => { showView('view-4'); startExam(true); });
    } else {
      showView('view-4');
      startExam(true);
    }
  });
  $('restart-btn')?.addEventListener('click', async () => {
    try { await api(`/api/exam/session/${tt._id}`, { method: 'DELETE' }); } catch {}
    if (showOrganiser && !organiserModalShownThisSession) {
      openOrganiserModal(org, () => { showView('view-4'); startExam(); });
    } else {
      showView('view-4');
      startExam();
    }
  });
  startCountdownTicker();
}

// Render the organiser banner (the always-visible block on the test
// detail page). Renders a circular logo (image if logoUrl provided,
// otherwise the first letter of the organiser name on a gold disc),
// the name, and an optional tagline.
function renderOrganiserBanner(org: any) {
  const name = escapeHtml(org.name || '');
  const tagline = org.tagline ? escapeHtml(org.tagline) : '';
  const initial = (org.name || '?').charAt(0).toUpperCase();
  const logoHtml = org.logoUrl
    ? `<img src="${escapeHtml(org.logoUrl)}" alt="${name} logo" onerror="this.style.display='none';this.parentElement.textContent='${initial}';" />`
    : initial;
  return `
    <div class="organiser-banner" role="note" aria-label="Test organiser">
      <div class="organiser-banner-logo">${logoHtml}</div>
      <div class="organiser-banner-text">
        <span class="organiser-banner-eyebrow">Conducted by</span>
        <span class="organiser-banner-name">${name}</span>
        ${tagline ? `<span class="organiser-banner-tagline">${tagline}</span>` : ''}
      </div>
    </div>`;
}

// Open the organiser acknowledgement modal. `onConfirm` is invoked when
// the student clicks "Okay, Start Test →". Clicking "Cancel" or the
// backdrop dismisses without proceeding. Sets organiserModalShownThisSession
// to true so a re-click of Start Test within the same page view skips
// the popup (student already acknowledged).
function openOrganiserModal(org: any, onConfirm: () => void) {
  const modal = $('organiser-modal');
  if (!modal) { onConfirm(); return; }
  const name = escapeHtml(org.name || '');
  const tagline = org.tagline ? escapeHtml(org.tagline) : '';
  const initial = (org.name || '?').charAt(0).toUpperCase();
  // Populate
  const nameEl = $('organiser-modal-name'); if (nameEl) nameEl.textContent = org.name || '—';
  const tagEl = $('organiser-modal-tagline'); if (tagEl) tagEl.textContent = tagline;
  const logoEl = $('organiser-modal-logo') as HTMLElement | null;
  if (logoEl) {
    if (org.logoUrl) {
      logoEl.innerHTML = `<img src="${escapeHtml(org.logoUrl)}" alt="${name} logo" onerror="this.style.display='none';this.parentElement.textContent='${initial}';" />`;
    } else {
      logoEl.textContent = initial;
    }
  }
  modal.classList.remove('hidden');

  const okay = $('organiser-modal-okay') as HTMLButtonElement | null;
  const cancel = $('organiser-modal-cancel') as HTMLButtonElement | null;

  const close = () => {
    modal.classList.add('hidden');
    okay?.removeEventListener('click', onOkay);
    cancel?.removeEventListener('click', onCancel);
    modal.removeEventListener('click', onBackdrop);
  };
  function onOkay() {
    organiserModalShownThisSession = true;
    close();
    onConfirm();
  }
  function onCancel() { close(); }
  function onBackdrop(e: MouseEvent) {
    if (e.target === modal) close();
  }
  okay?.addEventListener('click', onOkay);
  cancel?.addEventListener('click', onCancel);
  modal.addEventListener('click', onBackdrop);
}

// ==========================================
// EXAM ENGINE
// ==========================================
async function startExam(resume = false) {
  if (!currentTest) return;
  const t = currentTest;
  $<HTMLButtonElement>('exam-quit')!.disabled = true;
  if(!currentUser){
    try{
      const data=await api('/api/auth/guest',{method:'POST',body:JSON.stringify({name:$<HTMLInputElement>('guest-name')?.value})});
      setUser(data.user);setToken(data.token);
    }catch(e){showView('view-3');alert(e.message);return}
  }
  const nameEl = $('exam-test-name');
  if (nameEl) nameEl.textContent = t.name;

  // Reset submit guard + button state for a fresh attempt
  submitting = false;
  const submitBtn = $('exam-submit') as HTMLButtonElement | null;
  const nextBtn = $('exam-next') as HTMLButtonElement | null;
  if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Submit test'; }
  if (nextBtn) { nextBtn.disabled = false; }

  try {
    const data = await api(`/api/exam/tests/${t._id}/questions`);
    questions = data.questions || [];flagged.clear();runId=data.runId;
    userAnswers = {};
    currentQuestionIndex = 0;
    remainingTime = t.durationSec || 3000;
    examStartedAt = new Date().toISOString();

    if (resume || t.price) {
      try {
        const s = await api(`/api/exam/session/${t._id}`);
        if (s) {
          currentQuestionIndex = s.currentIndex || 0;
          userAnswers = s.answers ? Object.fromEntries(s.answers instanceof Map ? s.answers : Object.entries(s.answers)) : {};
          remainingTime = s.remainingTime || t.durationSec;
          if (s.startedAt) examStartedAt = s.startedAt;
        }
      } catch {}
    }

    if(data.seconds!==undefined)remainingTime=data.seconds;
    renderQuestion();
    startExamTimer();
    startAutoSave();
    examActive = true;
    $<HTMLButtonElement>('exam-quit')!.disabled = false;
    if (!history.state?.exam) history.pushState({exam:true}, '');
  } catch (err: any) {
    // If it's a 401, the api() helper already cleared the token and
    // redirected to login — no need for another alert.
    if (err.status !== 401) {
      alert('Failed to load questions: ' + err.message);
      showView('view-3');loadTestDetail();
    }
  }
}

const flagged=new Set<number>();
function refreshMap(){
  const answered=questions.filter(q=>userAnswers[q._id]).length;
  $('answered')!.textContent=answered+' of '+questions.length+' answered';
  const flag=$('review-flag')!;
  flag.textContent=flagged.has(currentQuestionIndex)?'Flagged for review':'Flag for review';
  flag.setAttribute('aria-pressed',String(flagged.has(currentQuestionIndex)));
  $('question-map')!.innerHTML=questions.map((q,i)=>
    `<button data-step="${i}" aria-label="Question ${i+1}${userAnswers[q._id]?', answered':''}${flagged.has(i)?', flagged':''}" aria-current="${i===currentQuestionIndex}" class="${userAnswers[q._id]?'done':''} ${flagged.has(i)?'marked':''}">${i+1}</button>`).join('');
}
function renderQuestion() {
  if (!questions.length) return;
  window.scrollTo({top:0,behavior:'instant'});
  $<HTMLButtonElement>('exam-prev')!.disabled = currentQuestionIndex === 0;
  refreshMap();
  if(!motionOff)
    $('exam-options')!.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:270,easing:'ease-out'});
  const q = questions[currentQuestionIndex];
  const qNum = $('exam-q-num');
  if (qNum) qNum.textContent = `Q ${currentQuestionIndex + 1}`;
  const prog = $('exam-progress-text');
  if (prog) prog.textContent = `Question ${currentQuestionIndex + 1} of ${questions.length}`;
  const fill = $('exam-progress-fill');
  if (fill) fill.style.width = `${((currentQuestionIndex + 1) / questions.length) * 100}%`;

  // Last-question UX: hide Next, show Submit. Vice-versa on non-last questions.
  const isLast = currentQuestionIndex >= questions.length - 1;
  const nextBtn = $('exam-next');
  const submitBtn = $('exam-submit');
  if (nextBtn) nextBtn.classList.toggle('hidden', isLast);
  if (submitBtn) submitBtn.classList.toggle('hidden', !isLast);

  const passage = $('exam-passage');
  if (passage) {
    if (q.passage) {
      passage.innerHTML = `<span class="passage-label">Passage</span>${escapeHtml(q.passage)}`;
      passage.classList.remove('hidden');
    } else {
      passage.classList.add('hidden');
      passage.innerHTML = '';
    }
  }

  const qt = $('exam-question-text');
  if (qt) qt.textContent = q.question;

  const opts = $('exam-options');
  if (!opts) return;
  const letters = ['A', 'B', 'C', 'D'] as const;
  opts.innerHTML = letters.map(L => {
    const text = q.options?.[L] || '';
    const selected = userAnswers[q._id] === L ? 'selected' : '';
    return `
      <button class="exam-option ${selected}" data-letter="${L}">
        <span class="exam-option-letter">${L}</span>
        <span class="exam-option-text">${escapeHtml(text)}</span>
      </button>`;
  }).join('');
  opts.querySelectorAll('.exam-option').forEach(b => {
    b.addEventListener('click', () => {
      const L = (b as HTMLElement).dataset.letter!;
      userAnswers[q._id] = L;refreshMap();
      opts.querySelectorAll('.exam-option').forEach(o => o.classList.remove('selected'));
      b.classList.add('selected');
      saveSession();
    });
  });
}

function startExamTimer() {
  if (examTimer) clearInterval(examTimer);
  updateTimerDisplay();
  const deadline=Date.now()+remainingTime*1000;
  examTimer = setInterval(() => {
    remainingTime = Math.max(0, Math.ceil((deadline-Date.now())/1000));
    updateTimerDisplay();
    if (remainingTime <= 0) {
      clearInterval(examTimer);
      submitExam(true);
    }
  }, 1000);
}

function updateTimerDisplay() {
  const el = $('exam-timer');
  if (!el) return;
  const h = Math.floor(remainingTime / 3600);
  const m = Math.floor((remainingTime % 3600) / 60);
  const s = remainingTime % 60;
  el.textContent = h > 0
    ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
    : `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  el.classList.toggle('warning', remainingTime <= 300 && remainingTime > 60);
  el.classList.toggle('danger', remainingTime <= 60);
}

let autoSaveTimer: any = null;
function startAutoSave() {
  if (autoSaveTimer) clearInterval(autoSaveTimer);
  autoSaveTimer = setInterval(saveSession, 30000);
}

let examActive = false;
let saving = Promise.resolve(true);
function saveSession() {
  if (!currentTest || !examActive) return Promise.resolve(false);
  const body = JSON.stringify({testId:currentTest._id, runId, currentIndex:currentQuestionIndex,
    answers:userAnswers, remainingTime, startedAt:examStartedAt});
  // Serialize answer writes so a slow request can't overwrite the exit snapshot.
  saving = saving.then(async () => {
    try {
      await api('/api/exam/session/save', {method:'POST', body, keepalive:true});
      return true;
    } catch { return false; }
  });
  return saving;
}

const decision = () => $<HTMLDialogElement>('exam-dialog')!;
let leaving = false;
function askExam(action:'leave'|'submit') {
  if (!examActive || submitting || leaving) return;
  const dialog = decision();
  const answered = questions.filter(q=>userAnswers[q._id]).length;
  const blank = questions.length - answered;
  dialog.dataset.action = action;
  $('decision-count')!.textContent = answered+' of '+questions.length+' answered';
  $('decision-title')!.textContent = action==='leave' ? 'Leave this test?' : 'Submit your answers?';
  $('decision-copy')!.textContent = action==='leave'
    ? 'Your answers and current question will be saved.' + (currentTest?.price
      ? ' The timer keeps running. Resume before time runs out.'
      : currentUser?.guest ? ' Resume in this browser on this device.' : ' You can resume this attempt later.')
    : [blank && blank+' unanswered',flagged.size && flagged.size+' flagged'].filter(Boolean).join(' · ') + '. You can still go back and review your answers.';
  $('decision-error')!.textContent = '';
  $('confirm-exam')!.textContent = action==='leave' ? 'Save & quit' : 'Submit test';
  if (!dialog.open) dialog.showModal();
}

// Double-submit guard — prevents the "Alice clicked Submit twice and got
// two result records" bug. Set synchronously before any await; cleared only
// on view transition (so a stuck request can't accidentally re-enable).
let submitting = false;

async function submitExam(auto = false) {
  // Double-submit protection: ignore any click that arrives while a submit
  // is already in flight. This handles double-clicks, browser autofill
  // re-fires, and the case where the user clicks Submit then Enter.
  if (submitting) return;
  if (!currentTest) return;
  submitting = true;
  decision().close();

  // Disable both possible submit triggers immediately (visual feedback)
  const submitBtn = $('exam-submit') as HTMLButtonElement | null;
  const nextBtn = $('exam-next') as HTMLButtonElement | null;
  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Submitting…'; }
  if (nextBtn) { nextBtn.disabled = true; }

  if (examTimer) clearInterval(examTimer);
  if (autoSaveTimer) clearInterval(autoSaveTimer);

  try {
    if (!auto) await saveSession(); else await saving;
    const result = await api('/api/exam/submit', {
      method: 'POST',
      body: JSON.stringify({
        testId: currentTest._id, runId,
        answers: userAnswers,
        startedAt: examStartedAt
      })
    });
    lastResult = result;
    lastRankingTestId = currentTest._id;
    showView('view-5');
    renderResult();
    $('retry')?.addEventListener('click',()=>{showView('view-3');loadTestDetail()});
    // submitting stays true — we're done, the exam view is gone.
  } catch (err: any) {
    // If 401, api() already handled logout — don't double-alert
    if (err.status === 401) return;
    // Re-enable on error so the user can retry
    submitting = false;
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Submit test'; }
    if (nextBtn) { nextBtn.disabled = false; }
    alert('Submit failed: ' + err.message);
    showView('view-3');loadTestDetail();
  }
}

function renderResult() {
  const el = $('result-hero');
  if (!el || !lastResult) return;
  const r = lastResult;
  const test = r.test || {};

  const ranking = currentTest?.showRanking !== false;
  const answered=questions.filter(q=>userAnswers[q._id]).length;
  el.innerHTML=report(r,answered,ranking,escapeHtml,formatDuration);
  const number=$('score-number')!;
  if(!motionOff){
    const start=performance.now();
    function count(now:number){
      const progress=Math.min(1,Math.max(0,(now-start)/910));
      number.textContent=String(Math.round(r.percentage*(1-(1-progress)**3)));
      if(progress<1&&number.isConnected)requestAnimationFrame(count);
    }
    requestAnimationFrame(count);
  }
  const rank=$('result-rank');
  if(rank){
    $('result-view-ranking')!.onclick=()=>{showView('view-6');loadTestRanking()};
    api(`/api/exam/tests/${test._id||lastRankingTestId}/ranking`).then(data=>{
      const me=data.ranking?.find((row:any)=>String(row.userId)===String(currentUser?.id));
      if(me)rank.textContent='#'+me.rank+' of '+data.ranking.length;
    }).catch(()=>{rank.textContent='Unavailable'});
  }
}

// ==========================================
// RANKING (per-test)
// ==========================================
async function loadTestRanking() {
  if (!lastRankingTestId) return;
  const podium = $('ranking-podium');
  const list = $('ranking-list');
  const title = $('ranking-title');
  const tag = $('ranking-test-tag');
  if (podium) podium.innerHTML = '<div class="empty-state"><div class="emoji">⏳</div></div>';
  if (list) list.innerHTML = '';
  try {
    const data = await api(`/api/exam/tests/${lastRankingTestId}/ranking`);
    const test = data.test || {};
    if (title) title.textContent = test.name || 'Ranking';
    if (tag) tag.textContent = test.subject || 'Ranking';
    const ranking = data.ranking || [];
    if (!ranking.length) {
      if (podium) podium.innerHTML = '';
      if (list) list.innerHTML = '<div class="empty-state"><div class="emoji">🏆</div><h3>No attempts yet</h3><p>Be the first to take this test!</p></div>';
      return;
    }
    // Podium (top 3)
    const top3 = ranking.slice(0, 3);
    const podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean); // 2nd, 1st, 3rd
    if (podium) {
      podium.innerHTML = podiumOrder.map((r:any) => {
        const rank = r.rank;
        const cls = rank === 1 ? 'rank-1' : rank === 2 ? 'rank-2' : 'rank-3';
        const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉';
        const me = String(r.userId) === String(currentUser?.id) ? ' (You)' : '';
        return `
          <div class="podium-card ${cls}">
            <div class="podium-rank">${medal}</div>
            <div class="podium-name">${escapeHtml(r.name)}${me}</div>
            <div class="podium-score">${r.correctCount} / ${r.totalQuestions} • ${formatDuration(r.timeTakenSeconds)}</div>
          </div>`;
      }).join('');
    }
    if (list) {
      list.innerHTML = ranking.map((r:any) => {
        const me = String(r.userId) === String(currentUser?.id) ? 'me' : '';
        return `
          <div class="rank-row ${me}">
            <div class="rank-num">#${r.rank}</div>
            <div>
              <div class="rank-name">${escapeHtml(r.name)}${me ? ' (You)' : ''}</div>
              <div class="rank-detail">${formatDuration(r.timeTakenSeconds)} • ${formatDateTime(r.submittedAt)}</div>
            </div>
            <div class="rank-score">${r.correctCount} / ${r.totalQuestions}</div>
          </div>`;
      }).join('');
    }
  } catch (err:any) {
    // Handle "ranking hidden" gracefully — the API returns 403 with
    // { hidden: true } when the admin has set showRanking=false.
    if (err && err.hidden) {
      if (podium) podium.innerHTML = '';
      if (list) list.innerHTML = '<div class="empty-state"><div class="emoji">🔒</div><h3>Ranking is hidden</h3><p>The organiser has chosen not to show rankings for this test.</p></div>';
      return;
    }
    if (podium) podium.innerHTML = `<div class="empty-state"><div class="emoji">⚠️</div><h3>Failed to load</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

// ==========================================
// PROFILE
// ==========================================
async function loadProfile() {
  if (!currentUser) { showView('view-0'); return; }
  const card = $('profile-card');
  const hist = $('profile-history');
  if (card) {
    const initials = (currentUser.name || 'U').split(' ').map((s:string) => s[0]).slice(0,2).join('').toUpperCase();
    card.innerHTML = `
      <div class="profile-header">
        <div class="avatar">${escapeHtml(initials)}</div>
        <div>
          <h2 style="margin-bottom:4px;">${escapeHtml(currentUser.name)}</h2>
          <p class="text-mut">${escapeHtml(currentUser.email)}</p>
        </div>
      </div>`;
  }
  try {
    const profile = await api('/api/exam/profile');
    const attempts = profile.attempts || [];
    if (hist) {
      if (!attempts.length) {
        hist.innerHTML = '<div class="empty-state"><div class="emoji">📚</div><h3>No attempts yet</h3><p>Take your first test to see history here.</p></div>';
      } else {
        hist.innerHTML = `
          <div class="card">
            <div style="overflow-x:auto;">
              <table class="history-table">
                <thead><tr><th>Test</th><th>Subject</th><th>Score</th><th>Time</th><th>Date</th></tr></thead>
                <tbody>
                  ${attempts.map((a:any) => `
                    <tr>
                      <td>${escapeHtml(a.test?.name || '—')}</td>
                      <td>${escapeHtml(a.test?.subject || '—')}</td>
                      <td><strong>${a.correctCount} / ${a.totalQuestions}</strong> (${a.percentage || 0}%)</td>
                      <td>${formatDuration(a.timeTakenSeconds)}</td>
                      <td>${formatDateTime(a.submittedAt || a.completedAt)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>`;
      }
    }
  } catch (err:any) {
    if (hist) hist.innerHTML = `<div class="empty-state"><div class="emoji">⚠️</div><h3>Failed to load</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

// ==========================================
// ANNOUNCEMENTS
// ==========================================
async function loadAnnouncements() {
  const list = $('announcements-list');
  if (list) list.innerHTML = '<div class="notice">Loading announcements…</div>';
  try {
    const anns = await api('/api/exam/announcements');
    if (list) {
      if (!anns.length) {
        list.innerHTML = '<div class="notice quiet"><h2>No announcements yet</h2><p>New test dates and updates will appear here.</p><button class="btn btn-primary" data-nav="tests">Browse tests →</button></div>';
      } else {
        list.innerHTML = anns.map((a:any) => `
          <article class="notice">
            <time>${escapeHtml(formatDateTime(a.createdAt))}</time>
            <div><h2>${escapeHtml(a.title)}</h2>
            <p>${escapeHtml(a.description || '')}</p></div>
          </article>
        `).join('');
      }
    }
  } catch (err:any) {
    if (list) list.innerHTML = `<div class="empty-state"><div class="emoji">⚠️</div><h3>Failed to load</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

// ==========================================
// ADMIN PANEL
// ==========================================

// The canonical order of admin tabs — used to pick a moderator's first
// permitted tab and to keep nav ordering predictable.
const ADMIN_TAB_ORDER = ['dashboard', 'tests', 'users', 'announcements', 'messages', 'moderators'] as const;
type AdminTab = typeof ADMIN_TAB_ORDER[number];

// Returns true if the current user can access a given admin tab.
// Admins can access everything; moderators only what their permissions allow.
// 'moderators' is admin-only (moderators cannot manage other moderators).
function canAccessTab(tab: string): boolean {
  if (!currentUser) return false;
  if (currentUser.isAdmin) return true;
  if (currentUser.isModerator) {
    if(tab==='keys')return !!currentUser.permissions?.tests;
    if (tab === 'moderators'||tab==='messages') return false; // admin-only
    if (tab === 'logout') return true;
    return !!(currentUser.permissions && (currentUser.permissions as any)[tab]);
  }
  return false;
}

function firstPermittedTab(perms: any): string {
  if (!perms) return 'dashboard';
  for (const t of ADMIN_TAB_ORDER) {
    if (t!=='messages'&&perms[t]) return t;
  }
  return 'unassigned';
}

// Refreshes the visibility of admin-nav items based on the current user's
// permissions. Hides tabs the user can't access so they never see them.
function refreshAdminNavVisibility() {
  $('staff-greeting')!.textContent=currentUser.isModerator?currentUser.name+' · Academy workspace':'PrepGate · Platform administration';
  $('staff-title')!.textContent=currentUser.isModerator?currentUser.name+' · Academy workspace':'PrepGate · Platform administration';
  document.querySelector('.admin-sidebar .brand-tag')!.textContent=currentUser.isModerator?'Academy':'Admin';
  $$('.admin-nav-item').forEach(b => {
    const tab = (b as HTMLElement).dataset.adminTab!;
    if (tab === 'logout') return;
    const allowed = canAccessTab(tab);
    b.style.display = allowed ? '' : 'none';
  });
  $$('.admin-mobile-nav-item').forEach(b => {
    const tab = (b as HTMLElement).dataset.adminTab!;
    if (tab === 'logout') return;
    const allowed = canAccessTab(tab);
    b.style.display = allowed ? '' : 'none';
  });
}

function switchAdminTab(tab: string) {
  // Guard: if the current user can't access this tab (e.g. a moderator
  // clicking a stale URL or a hidden nav item), bounce to their first
  // permitted tab instead.
  if(tab==='unassigned'){
    $$('.admin-tab-content').forEach(el=>el.classList.add('hidden'));
    $('staff-greeting')!.textContent=currentUser.isModerator?currentUser.name+' · Academy workspace':'PrepGate · Platform administration';
  $('staff-title')!.textContent='No permissions assigned. Contact the platform administrator.';
    return;
  }
  if (!canAccessTab(tab)) {
    const fallback = currentUser?.isModerator ? firstPermittedTab(currentUser.permissions) : 'dashboard';
    if (fallback !== tab) { switchAdminTab(fallback); return; }
  }

  $$('.admin-nav-item').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.adminTab === tab));
  $$('.admin-mobile-nav-item').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.adminTab === tab));
  $$('.admin-tab-content').forEach(c => c.classList.add('hidden'));
  const el = $(`admin-tab-${tab}`);
  if (el) el.classList.remove('hidden');
  mount('keys',tab==='keys'?<Keys api={api} select={switchAdminTab}/>:null);
  mount('overview',tab==='dashboard'&&canAccessTab('tests')?<Overview api={api} select={switchAdminTab}/>:null);
  if (tab === 'dashboard') loadAdminDashboard();
  if (tab === 'tests') loadAdminTests();
  if (tab === 'users') loadAdminUsers();
  if (tab === 'announcements') loadAdminAnnouncements();
  if (tab === 'messages') loadAdminMessages();
  if (tab === 'moderators') loadAdminModerators();
  if (tab === 'logout') navigateTo('logout');
}

async function loadAdminDashboard() {
  try {
    const stats = await api('/api/admin/stats');
    renderStats('admin-stats', [
      { label: 'Total Users', value: String(stats.totalUsers || 0) },
      { label: 'Total Tests', value: String(stats.totalTests || 0) },
      { label: 'Total Attempts', value: String(stats.totalAttempts || 0) },
      { label: 'Total Questions', value: String(stats.totalQuestions || 0) }
    ]);
  } catch {}
}

async function loadAdminTests() {
  try {
    adminTests = await api('/api/admin/tests');
    const filter=$<HTMLSelectElement>('academy-filter')!;
    filter.hidden=!currentUser.isAdmin;
    const value=filter.value;
    filter.replaceChildren(new Option('All academies',''));
    const owners=new Map<string,string>();
    for(const t of adminTests)owners.set(t.owner||'platform',t.academyName||'PrepGate');
    owners.forEach((name,id)=>filter.add(new Option(name,id)));
    filter.value=owners.has(value)?value:'';
    filter.onchange=()=>loadAdminTests();
    const tests=adminTests.filter(t=>!filter.value||(t.owner||'platform')===filter.value);
    const tbody = $('admin-tests-tbody');
    const cardsEl = $('admin-tests-cards');
    if (!tests.length) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--text-light);">No tests yet. Click "+ New Test" to create one.</td></tr>';
      if (cardsEl) cardsEl.innerHTML = '<p style="text-align:center; padding:24px; color:var(--text-light);">No tests yet. Click "+ New Test" to create one.</p>';
    } else {
      const rows = tests.map((t:any) => {
        const status = t.status || 'live';
        const statusCls = !t.active ? 'hidden' : status;
        const statusLabel = !t.active ? 'Hidden' : (status === 'live' ? 'Live' : 'Coming Soon');
        const visibilityChip = t.active
          ? '<span class="indicator-chip on">Visible</span>'
          : '<span class="indicator-chip off">Hidden</span>';
        const sched = formatDateTime(t.scheduledAt) === '—' ? '' : '📅 ' + formatDateTime(t.scheduledAt);
        // Ranking + organiser indicators
        const rankingChip = t.showRanking === false
          ? '<span class="indicator-chip off">Off</span>'
          : '<span class="indicator-chip on">On</span>';
        const org = t.organiser || {};
        const organiserChip = (org.show === true && org.name)
          ? `<span class="indicator-chip org" title="${escapeHtml(org.tagline || '')}">${escapeHtml(org.name)}</span>`
          : '<span class="indicator-chip off">—</span>';
        return `
          <tr>
            <td><strong>${escapeHtml(t.name)}</strong><br>${escapeHtml(t.academyName||'PrepGate')} · ${t._id.slice(-10).toUpperCase()} · ${t.price?'Rs '+t.price:'Free'}<br><span class="text-mut text-sm">${sched}</span></td>
            <td>${visibilityChip}</td>
            <td><span class="mini-status ${statusCls}">${statusLabel}</span></td>
            <td>${rankingChip}</td>
            <td>${organiserChip}</td>
            <td>${formatDuration(t.durationSec)}</td>
            <td>${t.totalQuestions || 0}</td>
            <td>
              <button class="icon-btn edit" data-edit="${escapeHtml(t._id)}">Edit</button>
              <button class="icon-btn ${t.active ? 'warn' : 'success'}" data-toggle="${escapeHtml(t._id)}">${t.active ? 'Hide' : 'Show'}</button>
              <button class="icon-btn danger" data-delete="${escapeHtml(t._id)}">Delete</button>
            </td>
          </tr>`;
      }).join('');
      if (tbody) tbody.innerHTML = rows;
      // Mobile cards (stacked, no horizontal scroll)
      if (cardsEl) {
        cardsEl.innerHTML = tests.map((t:any) => {
          const status = t.status || 'live';
          const statusCls = !t.active ? 'hidden' : status;
          const statusLabel = !t.active ? 'Hidden' : (status === 'live' ? 'Live' : 'Coming Soon');
          const sched = formatDateTime(t.scheduledAt) === '—' ? '' : formatDateTime(t.scheduledAt);
          const rankingChip = t.showRanking === false
            ? '<span class="indicator-chip off">Ranking Off</span>'
            : '<span class="indicator-chip on">Ranking On</span>';
          const org = t.organiser || {};
          const organiserChip = (org.show === true && org.name)
            ? `<span class="indicator-chip org">🎯 ${escapeHtml(org.name)}</span>`
            : '';
          return `
            <div class="admin-card-item">
              <div class="admin-card-row">
                <div>
                  <div class="admin-card-name">${escapeHtml(t.name)}</div>
                  <div class="admin-card-sub">${escapeHtml(t.academyName||'PrepGate')} · ${t._id.slice(-10).toUpperCase()} · ${t.price?'Rs '+t.price:'Free'}</div>
                  ${sched ? `<div class="admin-card-sub">📅 ${sched}</div>` : ''}
                  <div class="admin-card-sub" style="margin-top:4px; display:flex; gap:6px; flex-wrap:wrap;">
                    ${rankingChip} ${organiserChip}
                  </div>
                </div>
                <span class="mini-status ${statusCls}">${statusLabel}</span>
              </div>
              <div class="admin-card-row">
                <span class="admin-card-label">Duration</span>
                <span class="admin-card-value">${formatDuration(t.durationSec)}</span>
              </div>
              <div class="admin-card-row">
                <span class="admin-card-label">Questions</span>
                <span class="admin-card-value">${t.totalQuestions || 0}</span>
              </div>
              <div class="admin-card-actions">
                <button class="icon-btn edit" data-edit="${escapeHtml(t._id)}">✎ Edit</button>
                <button class="icon-btn ${t.active ? 'warn' : 'success'}" data-toggle="${escapeHtml(t._id)}">${t.active ? '⊘ Hide' : '◉ Show'}</button>
                <button class="icon-btn danger" data-delete="${escapeHtml(t._id)}">🗑 Delete</button>
              </div>
            </div>`;
        }).join('');
      }
      // Wire up both desktop + mobile buttons
      [tbody, cardsEl].forEach(scope => {
        if (!scope) return;
        scope.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => editTest((b as HTMLElement).dataset.edit!)));
        scope.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => toggleTestActive((b as HTMLElement).dataset.toggle!)));
        scope.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => deleteTest((b as HTMLElement).dataset.delete!)));
      });
    }
    // Populate test selectors
    const opts = tests.map((t:any) => `<option value="${escapeHtml(t._id)}">${escapeHtml(t.name)}</option>`).join('');
    const csvSel = $('csv-test-id'); if (csvSel) csvSel.innerHTML = opts;
    const dlSel = $('dl-test-id'); if (dlSel) dlSel.innerHTML = opts;
  } catch (err:any) {
    const tbody = $('admin-tests-tbody');
    const cardsEl = $('admin-tests-cards');
    if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--red);">${escapeHtml(err.message)}</td></tr>`;
    if (cardsEl) cardsEl.innerHTML = `<p style="text-align:center; padding:24px; color:var(--red);">${escapeHtml(err.message)}</p>`;
  }
}

let editingTestId: string | null = null;
function testFields(t:any={}){
  $<HTMLInputElement>('tf-price')!.value=t.price||'0';
  $<HTMLInputElement>('tf-phone')!.value=t.whatsapp||'';
  $<HTMLInputElement>('tf-subject')!.value=t.subject||'General';
  $('owner-field')!.hidden=!currentUser.isAdmin;
  const field=$<HTMLSelectElement>('tf-owner')!;
  field.innerHTML='<option value="">PrepGate</option>';
  const save=$<HTMLButtonElement>('admin-test-save')!;
  save.disabled=!!currentUser.isAdmin;
  if(currentUser.isAdmin)api('/api/admin/moderators').then(items=>{
    save.disabled=false;
    for(const m of items)field.add(new Option(m.name,m._id));
    field.value=t.owner||'';
  }).catch(()=>alert('Unable to load academies'));
}
function newTestForm() {
  testFields();
  editingTestId = null;
  ($('tf-name') as HTMLInputElement).value = '';
  ($('tf-duration') as HTMLInputElement).value = '3600';
  ($('tf-status') as HTMLSelectElement).value = 'live';
  ($('tf-scheduled') as HTMLInputElement).value = '';
  // New fields — defaults: ranking ON, organiser OFF
  ($('tf-show-ranking') as HTMLInputElement).checked = true;
  ($('tf-show-organiser') as HTMLInputElement).checked = false;
  ($('tf-organiser-name') as HTMLInputElement).value = '';
  ($('tf-organiser-logo') as HTMLInputElement).value = '';
  ($('tf-organiser-tagline') as HTMLInputElement).value = '';
  ($('admin-test-form-title') as HTMLElement).textContent = 'Create New Test';
  $('admin-test-form-card')?.classList.remove('hidden');
}

async function editTest(id: string) {
  const t = adminTests.find(x => x._id === id) || (await api('/api/admin/tests')).find((x:any) => x._id === id);
  if (!t) return;
  editingTestId = id;testFields(t);
  ($('tf-name') as HTMLInputElement).value = t.name || '';
  ($('tf-duration') as HTMLInputElement).value = String(t.durationSec || 3600);
  ($('tf-status') as HTMLSelectElement).value = t.status || 'live';
  if (t.scheduledAt) {
    const dt = new Date(t.scheduledAt);
    const local = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    ($('tf-scheduled') as HTMLInputElement).value = local;
  } else {
    ($('tf-scheduled') as HTMLInputElement).value = '';
  }
  // New fields
  ($('tf-show-ranking') as HTMLInputElement).checked = t.showRanking !== false;
  const org = t.organiser || {};
  ($('tf-show-organiser') as HTMLInputElement).checked = org.show === true;
  ($('tf-organiser-name') as HTMLInputElement).value = org.name || '';
  ($('tf-organiser-logo') as HTMLInputElement).value = org.logoUrl || '';
  ($('tf-organiser-tagline') as HTMLInputElement).value = org.tagline || '';
  ($('admin-test-form-title') as HTMLElement).textContent = `Edit: ${t.name}`;
  $('admin-test-form-card')?.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function saveTest() {
  const name = ($('tf-name') as HTMLInputElement).value.trim();
  const durationSec = parseInt(($('tf-duration') as HTMLInputElement).value, 10);
  const status = ($('tf-status') as HTMLSelectElement).value as 'live' | 'coming_soon';
  const scheduled = ($('tf-scheduled') as HTMLInputElement).value;
  if (!name) { alert('Test name is required.'); return; }
  if (!durationSec || durationSec < 60) { alert('Duration must be at least 60 seconds.'); return; }
  const showRanking = ($('tf-show-ranking') as HTMLInputElement).checked;
  const showOrganiser = ($('tf-show-organiser') as HTMLInputElement).checked;
  const organiserName = ($('tf-organiser-name') as HTMLInputElement).value.trim();
  const organiserLogo = ($('tf-organiser-logo') as HTMLInputElement).value.trim();
  const organiserTagline = ($('tf-organiser-tagline') as HTMLInputElement).value.trim();
  // If admin toggled organiser ON but didn't supply a name, warn — the
  // banner would be empty otherwise.
  if (showOrganiser && !organiserName) {
    alert('You enabled "Show test organiser info" but did not enter an Organiser Name. Please enter one or uncheck the option.');
    return;
  }
  const body: any = {
    name, durationSec, status,
    subject:$<HTMLInputElement>('tf-subject')!.value||'General',
    price:Number($<HTMLInputElement>('tf-price')!.value),
    whatsapp:$<HTMLInputElement>('tf-phone')!.value.replace(/[+ ()-]/g,''),
    owner:currentUser.isAdmin?$<HTMLSelectElement>('tf-owner')!.value:undefined,
    scheduledAt: scheduled ? new Date(scheduled).toISOString() : null,
    showRanking,
    active: editingTestId?undefined:true,
    organiser: {
      name: organiserName,
      logoUrl: organiserLogo,
      tagline: organiserTagline,
      show: showOrganiser
    }
  };
  try {
    if (editingTestId) {
      await api(`/api/admin/tests/${editingTestId}`, { method: 'PATCH', body: JSON.stringify(body) });
    } else {
      await api('/api/admin/tests', { method: 'POST', body: JSON.stringify(body) });
    }
    $('admin-test-form-card')?.classList.add('hidden');
    loadAdminTests();
  } catch (err:any) {
    alert('Save failed: ' + err.message);
  }
}

async function toggleTestActive(id: string) {
  const t = adminTests.find(x => x._id === id) || allTests.find(x => x._id === id);
  try {
    await api(`/api/admin/tests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !(t?.active ?? true) })
    });
    loadAdminTests();
  } catch (err:any) { alert(err.message); }
}

async function deleteTest(id: string) {
  if (!confirm('Delete this test AND all its questions, attempts, sessions? This cannot be undone.')) return;
  try {
    await api(`/api/admin/tests/${id}`, { method: 'DELETE' });
    loadAdminTests();
  } catch (err:any) { alert(err.message); }
}

async function uploadCsv() {
  const testId = ($('csv-test-id') as HTMLSelectElement).value;
  const csv = ($('csv-text') as HTMLTextAreaElement).value;
  const msg = $('csv-upload-msg');
  if (!testId) { if (msg) { msg.textContent = 'Select a test first.'; msg.style.color = 'var(--red)'; } return; }
  if (!csv.trim()) { if (msg) { msg.textContent = 'Paste CSV or pick a file first.'; msg.style.color = 'var(--red)'; } return; }
  if (msg) { msg.textContent = 'Uploading…'; msg.style.color = 'var(--blue-deep)'; }
  try {
    const r = await api(`/api/admin/tests/${testId}/questions/bulk`, {
      method: 'POST',
      body: JSON.stringify({ csv })
    });
    if (msg) { msg.textContent = `✅ ${r.message}`; msg.style.color = 'var(--green)'; }
    loadAdminTests();
  } catch (err:any) {
    if (msg) { msg.textContent = `❌ ${err.message}`; msg.style.color = 'var(--red)'; }
  }
}

async function downloadRankingsCsv() {
  const testId = ($('dl-test-id') as HTMLSelectElement).value;
  if (!testId) { alert('Select a test first.'); return; }
  try {
    const token = getToken();
    const res = await fetch(`${API}/api/admin/tests/${testId}/rankings.csv`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rankings-${testId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err:any) { alert(err.message); }
}

async function loadAdminUsers() {
  try {
    const actor = currentUser;
    const search = $<HTMLInputElement>('user-query')!;
    const count = $('user-count')!;
    const tbody = $<HTMLTableSectionElement>('admin-users-tbody')!;
    const cardsEl = $('admin-users-cards')!;
    const users = await api('/api/admin/users');
    if (currentUser !== actor) return;
    const searchable = users.map((u:any) => [u.name, u.email].join(' ').toLowerCase());
    if (tbody) {
      tbody.innerHTML = users.map((u:any) => `
        <tr>
          <td>${escapeHtml(u.name)}</td>
          <td>${escapeHtml(u.email)}</td>
          <td>${formatDate(u.createdAt)}</td>
          <td>${u.totalAttempts || 0}</td>
          <td><button class="icon-btn danger" data-del-user="${escapeHtml(u._id)}">Delete</button></td>
        </tr>
      `).join('');
    }
    if (cardsEl) {
      cardsEl.innerHTML = users.map((u:any) => `
        <div class="admin-card-item">
          <div class="admin-card-row">
            <div>
              <div class="admin-card-name">${escapeHtml(u.name)}</div>
              <div class="admin-card-sub">${escapeHtml(u.email)}</div>
            </div>
          </div>
          <div class="admin-card-row">
            <span class="admin-card-label">Joined</span>
            <span class="admin-card-value">${formatDate(u.createdAt)}</span>
          </div>
          <div class="admin-card-row">
            <span class="admin-card-label">Attempts</span>
            <span class="admin-card-value">${u.totalAttempts || 0}</span>
          </div>
          <div class="admin-card-actions">
            <button class="icon-btn danger" data-del-user="${escapeHtml(u._id)}">🗑 Delete</button>
          </div>
        </div>
      `).join('');
    }

    const rows = Array.from(tbody.rows);
    const cards = Array.from(cardsEl.children) as HTMLElement[];
    function filterUsers() {
      const terms = search.value.toLowerCase().trim().split(/\s+/);
      let shown = 0;
      searchable.forEach((value:string, i:number) => {
        const match = terms.every(term => value.includes(term));
        rows[i].hidden = cards[i].hidden = !match;
        if (match) shown++;
      });
      count.textContent = !users.length ? 'No users yet' : !shown ? 'No matching users' :
        shown === users.length ? shown + (shown === 1 ? ' user' : ' users') : shown + ' of ' + users.length + ' users';
      tbody.closest<HTMLElement>('.card')!.hidden = !shown;
    }
    search.oninput = filterUsers;
    filterUsers();

    // Wire up both desktop + mobile delete buttons
    [tbody, cardsEl].forEach(scope => {
      if (!scope) return;
      scope.querySelectorAll('[data-del-user]').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('Delete this user and all their attempts?')) return;
        try { await api(`/api/admin/users/${(b as HTMLElement).dataset.delUser}`, { method: 'DELETE' }); loadAdminUsers(); }
        catch (e:any) { alert(e.message); }
      }));
    });
  } catch (err:any) { alert(err.message); }
}

async function loadAdminAnnouncements() {
  try {
    const anns = await api('/api/admin/announcements');
    const list = $('admin-ann-list');
    if (list) {
      list.innerHTML = anns.length ? anns.map((a:any) => `
        <div class="card card-tight row between">
          <div>
            <strong>${escapeHtml(a.emoji || '📢')} ${escapeHtml(a.title)}</strong>
            <p class="text-mut text-sm">${escapeHtml(a.description || '')}</p>
          </div>
          <button class="icon-btn danger" data-del-ann="${escapeHtml(a._id)}">Delete</button>
        </div>
      `).join('') : '<p class="text-mut">No announcements yet.</p>';
      list.querySelectorAll('[data-del-ann]').forEach(b => b.addEventListener('click', async () => {
        try { await api(`/api/admin/announcements/${(b as HTMLElement).dataset.delAnn}`, { method: 'DELETE' }); loadAdminAnnouncements(); }
        catch (e:any) { alert(e.message); }
      }));
    }
  } catch (err:any) { alert(err.message); }
}

async function createAnnouncement() {
  const title = ($('ann-title') as HTMLInputElement).value.trim();
  const description = ($('ann-desc') as HTMLTextAreaElement).value.trim();
  const emoji = ($('ann-emoji') as HTMLInputElement).value.trim() || '📢';
  if (!title) { alert('Title required.'); return; }
  try {
    await api('/api/admin/announcements', { method: 'POST', body: JSON.stringify({ title, description, emoji }) });
    ($('ann-title') as HTMLInputElement).value = '';
    ($('ann-desc') as HTMLTextAreaElement).value = '';
    loadAdminAnnouncements();
  } catch (err:any) { alert(err.message); }
}

// ==========================================
// ADMIN: MESSAGES (Contact Us submissions)
// ==========================================
let msgFilter: 'all' | 'unread' = 'all';

async function loadAdminMessages() {
  const tbody = $('admin-msg-tbody');
  const cardsEl = $('admin-msg-cards');
  const statsEl = $('admin-msg-stats');
  try {
    const path = msgFilter === 'unread' ? '/api/admin/messages?unread=true' : '/api/admin/messages';
    const data = await api(path);
    const msgs = data.messages || [];
    const unread = data.unreadCount || 0;

    // Stats header + sidebar badge
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-pill"><span class="stat-pill-num">${msgs.length}</span><span class="stat-pill-lbl">${msgFilter === 'unread' ? 'Unread' : 'Total shown'}</span></div>
        <div class="stat-pill ${unread ? 'stat-pill-warn' : ''}"><span class="stat-pill-num">${unread}</span><span class="stat-pill-lbl">Unread</span></div>
      `;
    }
    const badge = $('admin-msg-badge');
    if (badge) {
      if (unread > 0) {
        badge.textContent = String(unread);
        badge.style.display = 'inline-block';
      } else {
        badge.style.display = 'none';
      }
    }

    // Filter button states
    $('msg-filter-all')?.classList.toggle('btn-primary', msgFilter === 'all');
    $('msg-filter-all')?.classList.toggle('btn-ghost', msgFilter !== 'all');
    $('msg-filter-unread')?.classList.toggle('btn-primary', msgFilter === 'unread');
    $('msg-filter-unread')?.classList.toggle('btn-ghost', msgFilter !== 'unread');

    if (!msgs.length) {
      const empty = msgFilter === 'unread'
        ? 'No unread messages — you are all caught up!'
        : 'No messages yet. Submissions from the Contact Us form will appear here.';
      if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--text-light);">${empty}</td></tr>`;
      if (cardsEl) cardsEl.innerHTML = `<p style="text-align:center; padding:24px; color:var(--text-light);">${empty}</p>`;
      return;
    }

    const renderRow = (m:any) => `
      <tr class="${m.read ? '' : 'unread-row'}">
        <td><strong>${escapeHtml(m.name)}</strong>${m.age ? `<br><span class="text-mut text-sm">Age ${m.age}</span>` : ''}</td>
        <td>${m.email ? `<a href="mailto:${escapeHtml(m.email)}" style="color:var(--blue-mid);">${escapeHtml(m.email)}</a>` : '<span class="text-mut">—</span>'}</td>
        <td>${m.subject ? escapeHtml(m.subject) : '<span class="text-mut">—</span>'}</td>
        <td class="msg-cell">${escapeHtml(m.message).slice(0, 200)}${m.message.length > 200 ? '…' : ''}</td>
        <td><span class="text-mut text-sm">${formatDateTime(m.createdAt)}</span></td>
        <td>
          <button class="icon-btn ${m.read ? 'warn' : 'success'}" data-msg-toggle="${escapeHtml(m._id)}">${m.read ? 'Mark unread' : 'Mark read'}</button>
          <button class="icon-btn danger" data-msg-del="${escapeHtml(m._id)}">Delete</button>
        </td>
      </tr>`;

    const renderCard = (m:any) => `
      <div class="admin-card-item ${m.read ? '' : 'unread-card'}">
        <div class="admin-card-row">
          <div>
            <div class="admin-card-name">${escapeHtml(m.name)}${m.age ? ` <span class="text-mut text-sm">· Age ${m.age}</span>` : ''}</div>
            ${m.email ? `<div class="admin-card-sub"><a href="mailto:${escapeHtml(m.email)}" style="color:var(--blue-mid);">${escapeHtml(m.email)}</a></div>` : ''}
          </div>
          ${!m.read ? '<span class="mini-status live">New</span>' : ''}
        </div>
        ${m.subject ? `<div class="admin-card-row"><span class="admin-card-label">Subject</span><span class="admin-card-value">${escapeHtml(m.subject)}</span></div>` : ''}
        <div class="admin-card-row"><span class="admin-card-label">Message</span><span class="admin-card-value" style="text-align:left;">${escapeHtml(m.message)}</span></div>
        <div class="admin-card-row"><span class="admin-card-label">Received</span><span class="admin-card-value">${formatDateTime(m.createdAt)}</span></div>
        <div class="admin-card-actions">
          <button class="icon-btn ${m.read ? 'warn' : 'success'}" data-msg-toggle="${escapeHtml(m._id)}">${m.read ? '⊘ Mark unread' : '◉ Mark read'}</button>
          <button class="icon-btn danger" data-msg-del="${escapeHtml(m._id)}">🗑 Delete</button>
        </div>
      </div>`;

    if (tbody) tbody.innerHTML = msgs.map(renderRow).join('');
    if (cardsEl) cardsEl.innerHTML = msgs.map(renderCard).join('');

    [tbody, cardsEl].forEach(scope => {
      if (!scope) return;
      scope.querySelectorAll('[data-msg-toggle]').forEach(b => b.addEventListener('click', async () => {
        const id = (b as HTMLElement).dataset.msgToggle!;
        const m = msgs.find((x:any) => String(x._id) === id);
        try {
          await api(`/api/admin/messages/${id}`, { method: 'PATCH', body: JSON.stringify({ read: !m?.read }) });
          loadAdminMessages();
        } catch (e:any) { alert(e.message); }
      }));
      scope.querySelectorAll('[data-msg-del]').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('Delete this message? This cannot be undone.')) return;
        const id = (b as HTMLElement).dataset.msgDel!;
        try {
          await api(`/api/admin/messages/${id}`, { method: 'DELETE' });
          loadAdminMessages();
        } catch (e:any) { alert(e.message); }
      }));
    });
  } catch (err:any) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--red);">${escapeHtml(err.message)}</td></tr>`;
    if (cardsEl) cardsEl.innerHTML = `<p style="text-align:center; padding:24px; color:var(--red);">${escapeHtml(err.message)}</p>`;
  }
}

async function markAllMessagesRead() {
  try {
    const data = await api('/api/admin/messages?unread=true');
    const unread = data.messages || [];
    for (const m of unread) {
      await api(`/api/admin/messages/${m._id}`, { method: 'PATCH', body: JSON.stringify({ read: true }) });
    }
    loadAdminMessages();
  } catch (e:any) { alert(e.message); }
}

// ==========================================
// ADMIN: MODERATORS (admin-only CRUD)
// ==========================================
let editingModId: string | null = null;

function newModeratorForm() {
  editingModId = null;
  ($('mf-name') as HTMLInputElement).value = '';
  ($('mf-email') as HTMLInputElement).value = '';
  ($('mf-password') as HTMLInputElement).value = '';
  ($('mf-active') as HTMLSelectElement).value = 'true';
  ['mf-perm-dashboard', 'mf-perm-tests', 'mf-perm-users', 'mf-perm-announcements', 'mf-perm-messages']
    .forEach(id => { const el = $(id) as HTMLInputElement | null; if (el) el.checked = false; });
  $<HTMLInputElement>('mf-perm-dashboard')!.checked=true;
  $<HTMLInputElement>('mf-perm-tests')!.checked=true;
  ($('admin-mod-form-title') as HTMLElement).textContent = 'Create academy';
  $('admin-mod-form-card')?.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelModeratorForm() {
  editingModId = null;
  $('admin-mod-form-card')?.classList.add('hidden');
}

async function editModerator(id: string) {
  try {
    const mods = await api('/api/admin/moderators');
    const m = mods.find((x:any) => String(x._id) === id);
    if (!m) return;
    editingModId = id;
    ($('mf-name') as HTMLInputElement).value = m.name || '';
    ($('mf-email') as HTMLInputElement).value = m.email || '';
    ($('mf-password') as HTMLInputElement).value = ''; // never pre-fill password
    ($('mf-active') as HTMLSelectElement).value = m.active ? 'true' : 'false';
    ($('mf-perm-dashboard') as HTMLInputElement).checked = !!m.permissions?.dashboard;
    ($('mf-perm-tests') as HTMLInputElement).checked = !!m.permissions?.tests;
    ($('mf-perm-users') as HTMLInputElement).checked = !!m.permissions?.users;
    ($('mf-perm-announcements') as HTMLInputElement).checked = !!m.permissions?.announcements;
    ($('mf-perm-messages') as HTMLInputElement).checked = !!m.permissions?.messages;
    ($('admin-mod-form-title') as HTMLElement).textContent = `Edit: ${m.name}`;
    $('admin-mod-form-card')?.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err:any) { alert(err.message); }
}

async function saveModerator() {
  const name = ($('mf-name') as HTMLInputElement).value.trim();
  const email = ($('mf-email') as HTMLInputElement).value.trim();
  const password = ($('mf-password') as HTMLInputElement).value;
  const active = ($('mf-active') as HTMLSelectElement).value === 'true';
  const permissions = {
    dashboard:     ($('mf-perm-dashboard') as HTMLInputElement).checked,
    tests:         ($('mf-perm-tests') as HTMLInputElement).checked,
    users:         ($('mf-perm-users') as HTMLInputElement).checked,
    announcements: ($('mf-perm-announcements') as HTMLInputElement).checked,
    messages: false
  };

  if (!name || !email) { alert('Name and email are required.'); return; }
  if (!editingModId && !password) { alert('Password is required for new academies.'); return; }
  if (password && password.length < 6) { alert('Password must be at least 6 characters.'); return; }
  if (!Object.values(permissions).some(Boolean)) {
    alert('Choose at least one permission.');return;
  }

  const body: any = { name, email, permissions, active };
  if (password) body.password = password;

  try {
    if (editingModId) {
      await api(`/api/admin/moderators/${editingModId}`, { method: 'PATCH', body: JSON.stringify(body) });
    } else {
      await api('/api/admin/moderators', { method: 'POST', body: JSON.stringify(body) });
    }
    cancelModeratorForm();
    loadAdminModerators();
  } catch (err:any) { alert('Save failed: ' + err.message); }
}

async function toggleModeratorActive(id: string, currentlyActive: boolean) {
  try {
    await api(`/api/admin/moderators/${id}`, { method: 'PATCH', body: JSON.stringify({ active: !currentlyActive }) });
    loadAdminModerators();
  } catch (err:any) { alert(err.message); }
}

async function deleteModerator(id: string) {
  if (!confirm('Delete this academy account? They will no longer be able to log in.')) return;
  try {
    await api(`/api/admin/moderators/${id}`, { method: 'DELETE' });
    loadAdminModerators();
  } catch (err:any) { alert(err.message); }
}

async function loadAdminModerators() {
  // Moderator-tab is admin-only. If a moderator somehow lands here, show a
  // notice instead of attempting the (admin-only) API call.
  if (currentUser?.isModerator && !currentUser?.isAdmin) {
    const notice = $('admin-mod-notice');
    if (notice) {
      notice.textContent = 'You do not have permission to manage moderators. Only the admin can create or edit moderator accounts.';
      notice.classList.remove('hidden');
    }
    return;
  }

  const tbody = $('admin-mod-tbody');
  const cardsEl = $('admin-mod-cards');
  try {
    const mods = await api('/api/admin/moderators');
    if (!mods.length) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--text-light);">No academies yet. Click "+ New academy" to create one.</td></tr>';
      if (cardsEl) cardsEl.innerHTML = '<p style="text-align:center; padding:24px; color:var(--text-light);">No academies yet.</p>';
      return;
    }

    const permBadges = (p:any) => {
      const list = [
        p.dashboard && 'Overview',
        p.tests && 'Tests',
        p.users && 'Students',
        p.announcements && 'Notices'
      ].filter(Boolean);
      return list.length
        ? `<div class="perm-badges">${list.map(b => `<span class="perm-badge">${b}</span>`).join('')}</div>`
        : '<span class="text-mut text-sm">No permissions</span>';
    };

    if (tbody) {
      tbody.innerHTML = mods.map((m:any) => `
        <tr>
          <td><strong>${escapeHtml(m.name)}</strong></td>
          <td>${escapeHtml(m.email)}</td>
          <td>${permBadges(m.permissions)}</td>
          <td><span class="mini-status ${m.active ? 'live' : 'hidden'}">${m.active ? 'Active' : 'Disabled'}</span></td>
          <td><span class="text-mut text-sm">${formatDate(m.createdAt)}</span></td>
          <td>
            <button class="icon-btn edit" data-mod-edit="${escapeHtml(m._id)}">Edit</button>
            <button class="icon-btn ${m.active ? 'warn' : 'success'}" data-mod-toggle="${escapeHtml(m._id)}" data-active="${m.active}">${m.active ? 'Disable' : 'Enable'}</button>
            <button class="icon-btn danger" data-mod-del="${escapeHtml(m._id)}">Delete</button>
          </td>
        </tr>
      `).join('');
    }
    if (cardsEl) {
      cardsEl.innerHTML = mods.map((m:any) => `
        <div class="admin-card-item">
          <div class="admin-card-row">
            <div>
              <div class="admin-card-name">${escapeHtml(m.name)}</div>
              <div class="admin-card-sub">${escapeHtml(m.email)}</div>
            </div>
            <span class="mini-status ${m.active ? 'live' : 'hidden'}">${m.active ? 'Active' : 'Disabled'}</span>
          </div>
          <div class="admin-card-row">
            <span class="admin-card-label">Permissions</span>
            <span class="admin-card-value" style="text-align:left;">${permBadges(m.permissions)}</span>
          </div>
          <div class="admin-card-row">
            <span class="admin-card-label">Created</span>
            <span class="admin-card-value">${formatDate(m.createdAt)}</span>
          </div>
          <div class="admin-card-actions">
            <button class="icon-btn edit" data-mod-edit="${escapeHtml(m._id)}">✎ Edit</button>
            <button class="icon-btn ${m.active ? 'warn' : 'success'}" data-mod-toggle="${escapeHtml(m._id)}" data-active="${m.active}">${m.active ? '⊘ Disable' : '◉ Enable'}</button>
            <button class="icon-btn danger" data-mod-del="${escapeHtml(m._id)}">🗑 Delete</button>
          </div>
        </div>
      `).join('');
    }

    [tbody, cardsEl].forEach(scope => {
      if (!scope) return;
      scope.querySelectorAll('[data-mod-edit]').forEach(b => b.addEventListener('click', () => editModerator((b as HTMLElement).dataset.modEdit!)));
      scope.querySelectorAll('[data-mod-toggle]').forEach(b => b.addEventListener('click', () => {
        const id = (b as HTMLElement).dataset.modToggle!;
        const active = (b as HTMLElement).dataset.active === 'true';
        toggleModeratorActive(id, active);
      }));
      scope.querySelectorAll('[data-mod-del]').forEach(b => b.addEventListener('click', () => deleteModerator((b as HTMLElement).dataset.modDel!)));
    });
  } catch (err:any) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--red);">${escapeHtml(err.message)}</td></tr>`;
    if (cardsEl) cardsEl.innerHTML = `<p style="text-align:center; padding:24px; color:var(--red);">${escapeHtml(err.message)}</p>`;
  }
}

// ==========================================
// CONTACT US FORM
// ==========================================
function resetContactForm() {
  const form = $('contact-form') as HTMLFormElement | null;
  if (form) form.reset();
  const alertEl = $('contact-alert');
  if (alertEl) { alertEl.classList.add('hidden'); alertEl.textContent = ''; }
  const submit = $('contact-submit') as HTMLButtonElement | null;
  if (submit) { submit.disabled = false; submit.textContent = 'Send message →'; }
}

async function handleContactSubmit(e: Event) {
  e.preventDefault();
  const name = ($('cf-name') as HTMLInputElement).value.trim();
  const email = ($('cf-email') as HTMLInputElement).value.trim();
  const age = ($('cf-age') as HTMLInputElement).value;
  const subject = ($('cf-subject') as HTMLInputElement).value.trim();
  const message = ($('cf-message') as HTMLTextAreaElement).value.trim();
  const alertEl = $('contact-alert');
  const submit = $('contact-submit') as HTMLButtonElement | null;

  if (alertEl) { alertEl.classList.add('hidden'); alertEl.textContent = ''; }

  if (!name || !message) {
    if (alertEl) { alertEl.textContent = 'Name and message are required.'; alertEl.className = 'alert alert-error'; }
    return;
  }

  if (submit) { submit.disabled = true; submit.textContent = 'Sending…'; }

  try {
    const body: any = { name, message };
    if (email) body.email = email;
    if (age) body.age = parseInt(age, 10);
    if (subject) body.subject = subject;
    const res = await api('/api/contact', { method: 'POST', body: JSON.stringify(body) });
    if (alertEl) {
      alertEl.textContent = '✓ ' + (res.message || 'Thanks! Your message has been sent.');
      alertEl.className = 'alert alert-success';
    }
    const form = $('contact-form') as HTMLFormElement | null;
    if (form) form.reset();
  } catch (err:any) {
    if (alertEl) { alertEl.textContent = err.message || 'Something went wrong. Please try again.'; alertEl.className = 'alert alert-error'; }
  } finally {
    if (submit) { submit.disabled = false; submit.textContent = 'Send message →'; }
  }
}

// ==========================================
// EVENT WIRING
// ==========================================
async function accessPanel(t:any){
  const start=$('start-test-btn')!;
  const panel=document.createElement('section');panel.className='access';
  start.parentElement!.before(panel);
  if(!t.price){
    if(!currentUser){
      panel.innerHTML='<label>Guest display name<input id="guest-name" class="form-input" maxlength="60" placeholder="Name shown in rankings"></label><p>Guest access lasts seven days on this browser. Sign in for permanent history.</p>';
      start.textContent='Start as guest →';
    }
    return;
  }
  start.hidden=true;$('restart-btn')?.remove();
  const signed=currentUser&&!currentUser.guest;
  const path='/api/exam/tests/'+t._id;
  let access:any={};
  if(signed)try{access=await api(path+'/access')}catch{
    panel.textContent='Could not check your attempts. Reopen this test to retry.';return
  }
  if(access.unlocked){
    const number=access.limit-access.remaining+1;
    panel.innerHTML=`<h2>Attempt ${number} of ${access.limit}</h2><p>${access.inProgress?'Your timer is running. Resume this attempt before time runs out.':'Your timer starts when you open the questions. A timeout counts as an attempt.'} Your best score counts for ranking.</p>`;
    start.textContent=access.inProgress?'Resume attempt →':'Start attempt '+number+' →';
    start.hidden=!!$('resume-btn');return;
  }
  if(access.state==='used'||access.state==='revoked'){
    panel.textContent=access.state==='used'?'All three attempts completed. Your best score is saved.':'Access revoked. Contact the organiser.';
    return;
  }
  $('resume-btn')?.parentElement?.remove();
  const msg=encodeURIComponent('I would like to buy one key for '+t.name+' ('+t._id.slice(-10).toUpperCase()+') for Rs '+t.price+'. How can I pay?');
  panel.innerHTML=`<h2>Rs ${t.price} · Three attempts</h2>
  <p>Register or sign in first. Give the organiser your PrepGate email on WhatsApp. Only that account can use your key.</p>
  <a class="btn btn-primary" href="https://wa.me/${encodeURIComponent(t.whatsapp)}?text=${msg}" target="_blank" rel="noopener noreferrer">Buy on WhatsApp <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" fill="none" stroke-width="1.7"><path d="M3 13 13 3M3 3h10v10"/></svg></a>
  ${signed?'<form id="claim"><input aria-label="Access key" class="form-input" required placeholder="Paste access key"><button class="btn btn-primary">Unlock test</button></form><p role="alert" id="key-error"></p>':'<button class="btn btn-ghost" data-nav="login">Sign in to redeem a key</button>'}`;
  $('claim')?.addEventListener('submit',async e=>{
    e.preventDefault();
    try{await api(path+'/redeem',{method:'POST',body:JSON.stringify({code:$('claim')!.querySelector('input')!.value})});loadTestDetail()}
    catch(err){$('key-error')!.textContent=err.message}
  });
}
function wireEvents() {
  illustrations();setupChapters();headerEffects();
  horizon($<HTMLCanvasElement>('horizon')!);
  horizon($<HTMLCanvasElement>('auth-sky')!);
  $('review-flag')!.onclick=()=>{
    if(flagged.has(currentQuestionIndex))flagged.delete(currentQuestionIndex);else flagged.add(currentQuestionIndex);
    refreshMap();
  };
  $('question-map')!.onclick=e=>{
    const button=(e.target as HTMLElement).closest('button');
    if(button){currentQuestionIndex=Number(button.dataset.step);renderQuestion();window.scrollTo(0,0)}
  };
  $('join')!.onsubmit=e=>{e.preventDefault();openCode($<HTMLInputElement>('join-code')!.value)};
  $('find-test')!.oninput=renderTestsGrid;
  // Auth tabs
  $('auth-tab-login')?.addEventListener('click', () => setAuthMode('login'));
  $('auth-tab-register')?.addEventListener('click', () => setAuthMode('register'));
  $('auth-form')?.addEventListener('submit', handleAuthSubmit);

  // Global nav buttons (data-nav attribute)
  document.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest('[data-nav]') as HTMLElement | null;
    if (target) {
      e.preventDefault();
      // Close any open nav menu after a nav click
      closeAllNavMenus();
      if (target.classList.contains('topnav-brand') && $('view-2')?.classList.contains('visible')) {
        window.scrollTo({ top: 0, behavior: motionOff ? 'auto' : 'smooth' });
      } else navigateTo(target.dataset.nav!);
      return;
    }

    // 3-dots nav menu button (open/close)
    const menuBtn = (e.target as HTMLElement).closest('.nav-menu-btn') as HTMLElement | null;
    if (menuBtn) {
      e.preventDefault();
      e.stopPropagation();
      const menu = menuBtn.closest('.nav-menu') as HTMLElement | null;
      if (menu) toggleNavMenu(menu);
      return;
    }

    // Outside click closes any open nav menu
    if (!(e.target as HTMLElement).closest('.nav-menu')) {
      closeAllNavMenus();
    }
  });

  // Admin nav (data-admin-tab)
  document.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('[data-admin-tab]') as HTMLElement | null;
    if (t) { e.preventDefault(); switchAdminTab(t.dataset.adminTab!); }
  });

  // Exam buttons
  $('exam-prev')?.addEventListener('click', () => {
    if (currentQuestionIndex > 0) { currentQuestionIndex--; renderQuestion(); }
  });
  $('exam-next')?.addEventListener('click', () => {
    // Next is hidden on the last question (Submit takes over), but guard anyway
    if (currentQuestionIndex < questions.length - 1) { currentQuestionIndex++; renderQuestion(); }
  });
  $('exam-submit')?.addEventListener('click', () => {
    // Submit button is only visible on the last question (toggled by renderQuestion).
    // submitExam() has its own double-click guard via `submitting` flag.
    const blank=questions.filter(q=>!userAnswers[q._id]).length;
    if (blank || flagged.size) return askExam('submit');
    submitExam(false);
  });
  $('exam-quit')!.onclick = () => askExam('leave');
  $('keep-going')!.onclick = () => decision().close();
  decision().oncancel = event => { if (leaving) event.preventDefault(); };
  window.addEventListener('popstate', () => {
    if (!examActive || history.state?.exam) return;
    history.pushState({exam:true}, '');
    askExam('leave');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && examActive && !submitting && !leaving) saveSession();
  });
  $('confirm-exam')!.onclick = async () => {
    if (leaving || submitting) return;
    if (decision().dataset.action==='submit') return submitExam(false);
    leaving = true;
    const confirm = $<HTMLButtonElement>('confirm-exam')!;
    const cancel = $<HTMLButtonElement>('keep-going')!;
    confirm.disabled = cancel.disabled = true;
    confirm.textContent = 'Saving…';
    const ok = await saveSession();
    confirm.disabled = cancel.disabled = leaving = false;
    confirm.textContent = 'Save & quit';
    if (!examActive || submitting) return;
    if (!ok) {
      $('decision-error')!.textContent = 'Could not save. Check your connection and try again.';
      return;
    }
    showView('view-3');
    loadTestDetail();
  };

  // Admin tests tab buttons
  $('admin-new-test-btn')?.addEventListener('click', newTestForm);
  $('admin-test-save')?.addEventListener('click', saveTest);
  $('admin-test-cancel')?.addEventListener('click', () => $('admin-test-form-card')?.classList.add('hidden'));
  $('csv-upload-btn')?.addEventListener('click', uploadCsv);
  $('dl-csv-btn')?.addEventListener('click', downloadRankingsCsv);
  $('ann-create')?.addEventListener('click', createAnnouncement);

  // Admin messages tab buttons
  $('msg-filter-all')?.addEventListener('click', () => { msgFilter = 'all'; loadAdminMessages(); });
  $('msg-filter-unread')?.addEventListener('click', () => { msgFilter = 'unread'; loadAdminMessages(); });
  $('msg-mark-all-read')?.addEventListener('click', markAllMessagesRead);

  // Admin moderators tab buttons
  $('admin-new-mod-btn')?.addEventListener('click', newModeratorForm);
  $('admin-mod-save')?.addEventListener('click', saveModerator);
  $('admin-mod-cancel')?.addEventListener('click', cancelModeratorForm);

  // Contact Us form
  $('contact-form')?.addEventListener('submit', handleContactSubmit);
  $('contact-reset')?.addEventListener('click', resetContactForm);

  // CSV file picker auto-fill
  $('csv-file')?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ta = $('csv-text') as HTMLTextAreaElement | null;
      if (ta) ta.value = String(reader.result || '');
    };
    reader.readAsText(file);
  });
}

// ==========================================
// INIT
// ==========================================
async function init() {
  wireEvents();
  startCountdownTicker();
  const stored = getStoredUser();
  const token = getToken();
  if (stored && token) {
    // ── Validate the stored token before trusting it ──
    // If the JWT has expired or the backend's secret changed,
    // the first authenticated call will trigger our 401 handler
    // which clears credentials and shows login. We proactively
    // check here so the user doesn't see a broken dashboard flash.
    let tokenValid = true;
    try {
      if (stored.isAdmin || stored.isModerator) {
        // Admin/moderator — ping an admin endpoint
        const me=await api('/api/admin/me');
        if(stored.isModerator){stored.permissions=me.permissions;stored.name=me.name}
      } else {
        // Student — ping profile
        await api('/api/exam/profile');
      }
    } catch (err: any) {
      if (err.status === 401) {
        tokenValid = false;
        // 401 handler in api() already cleared token + redirected
      }
    }

    if (tokenValid) {
      currentUser = stored;
      if (stored.isAdmin) {
        showView('view-9');
        refreshAdminNavVisibility();
        switchAdminTab('dashboard');
      } else if (stored.isModerator) {
        showView('view-9');
        refreshAdminNavVisibility();
        switchAdminTab(firstPermittedTab(stored.permissions));
      } else {
        navigateTo(direct||stored.guest?'tests':'dashboard');
      }
    }
  } else {
    navigateTo('tests');
  }
}

init();
