/**
 * NYDC 2.0 Unified Workspace — UI Controller (Phase 1)
 * Accepts an injected adapter ({ auth, resolveAccess, store }) for clean browser & Vitest execution.
 */
import {
  ROLE_LABELS,
  buildMergedRoster,
  normalizeWorkspaceConfig,
  normalizeEmail,
  slugifyDeptId,
  canActorManageMember,
  canManageDepartment,
  getAllowedRolesToAssign,
  getVisibleDepartments,
  getVisibleMembers,
  getDepartmentMap,
  getMemberInitials,
  getQuickPortalLinks,
  computeWorkspaceStats
} from './workspace-data.js?v=20270102b';
import {
  TASK_STATUS_LABELS,
  TASK_PRIORITY_LABELS,
  normalizeTaskRecord,
  isTaskOverdue,
  isTaskDueSoon,
  isTaskAssignedToUser,
  canViewTask,
  canEditTaskDetails,
  canUpdateTaskProgress,
  getManageableTaskDepts,
  getAssignableMembersForDept,
  adaptSmCalendarItemsToTasks,
  sortTasks,
  computeTaskStats,
  tasksToCsv,
  formatShortDate,
  generateTaskId,
  getTodayIso
} from './workspace-tasks-data.js';
import {
  CALENDAR_WEEKDAYS,
  MEETING_SCOPE_LABELS,
  generateMeetingId,
  generateRoomId,
  buildMeetingJoinUrl,
  normalizeMeetingRecord,
  getMeetingTimingState,
  canViewMeeting,
  canEditMeeting,
  canScheduleMeetingInScope,
  getAllowedMeetingScopes,
  sortMeetings,
  getMonthKey,
  shiftMonthKey,
  formatCalendarMonthLabel,
  formatMeetingDateTime,
  buildMonthGrid,
  buildCalendarEventsByDate,
  getNextJoinableMeeting,
  formatMeetingAudience
} from './workspace-meetings-data.js';
import {
  buildNotifications,
  calcDurationMinutes,
  attendanceToCsv,
  departmentSummaryToCsv
} from './workspace-reports-data.js';
import {
  PR_CATEGORY_LABELS,
  PR_STAGE_LABELS,
  generateLeadId,
  normalizeLeadRecord,
  isLeadAssignedToUser,
  isFollowUpOverdue,
  sortLeads,
  computePrStats,
  leadsToCsv
} from './pr-data.js';

function createEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function openDialog(dlg) {
  if (!dlg) return;
  if (typeof dlg.showModal === 'function') {
    if (!dlg.open) dlg.showModal();
  } else {
    dlg.setAttribute('open', '');
  }
}

function closeDialog(dlg) {
  if (!dlg) return;
  if (typeof dlg.close === 'function') {
    if (dlg.open) dlg.close();
  } else {
    dlg.removeAttribute('open');
  }
}

export function initWorkspaceApp(adapter) {
  const $ = (id) => document.getElementById(id);

  // Views & Auth
  const loginSection = $('login-section');
  const loadingSection = $('loading-section');
  const dashboardSection = $('ws-dashboard');
  const loginForm = $('ws-login-form');
  const emailInput = $('ws-email');
  const passwordInput = $('ws-password');
  const loginBtn = $('ws-login-btn');
  const loginError = $('ws-login-error');
  const pwToggle = $('ws-pw-toggle');
  const eyeShow = $('ws-eye-show');
  const eyeHide = $('ws-eye-hide');
  const loadingText = $('ws-loading-text');
  const spinner = loadingSection?.querySelector('.spinner');

  // Header
  const welcomeHeading = $('ws-welcome-heading');
  const roleBadge = $('ws-role-badge');
  const deptPills = $('ws-dept-pills');
  const userEmailLabel = $('ws-user-email');
  const addMemberBtn = $('ws-add-member-btn');
  const addDeptBtn = $('ws-add-dept-btn');
  const notifBtn = $('ws-notif-btn');
  const notifCount = $('ws-notif-count');
  const notifPanel = $('ws-notif-panel');
  const notifClose = $('ws-notif-close');
  const notifList = $('ws-notif-list');
  const exportSummaryBtn = $('ws-export-summary-btn');
  const smLink = $('ws-sm-link');
  const logoutBtn = $('ws-logout-btn');

  // Tabs & Banner
  const tabsNav = $('ws-tabs');
  const statusNote = $('ws-status-note');
  const overviewManageDeptsBtn = $('ws-overview-manage-depts');

  // Overview
  const statsGrid = $('ws-stats-grid');
  const portalsGrid = $('ws-portals-grid');
  const deptsHeading = $('ws-depts-heading');
  const deptsSub = $('ws-depts-sub');
  const overviewDeptsGrid = $('ws-overview-depts');

  // Roster
  const rosterSearch = $('ws-roster-search');
  const rosterDeptFilter = $('ws-roster-dept');
  const rosterRoleFilter = $('ws-roster-role');
  const rosterAddBtn = $('ws-roster-add-btn');
  const rosterTbody = $('ws-roster-tbody');
  const rosterEmpty = $('ws-roster-empty');

  // Departments
  const deptsAddBtn = $('ws-depts-add-btn');
  const fullDeptsGrid = $('ws-full-depts');

  // Tasks (Phase 2)
  const tasksTabCount = $('ws-tasks-tab-count');
  const tasksHeading = $('ws-tasks-heading');
  const tasksSub = $('ws-tasks-sub');
  const tasksExportBtn = $('ws-tasks-export-btn');
  const createTaskBtn = $('ws-create-task-btn');
  const tasksStatsGrid = $('ws-tasks-stats');
  const tasksProgressLabel = $('ws-tasks-progress-label');
  const tasksProgressPct = $('ws-tasks-progress-pct');
  const tasksProgressFill = $('ws-tasks-progress-fill');
  const taskSearch = $('ws-task-search');
  const taskDeptFilter = $('ws-task-dept');
  const taskStatusFilter = $('ws-task-status');
  const taskPriorityFilter = $('ws-task-priority');
  const taskMineBtn = $('ws-task-mine-btn');
  const tasksList = $('ws-tasks-list');
  const tasksEmpty = $('ws-tasks-empty');

  // Task Dialog
  const taskDlg = $('task-dlg');
  const taskDlgHeading = $('task-dlg-heading');
  const taskDlgClose = $('task-dlg-close');
  const taskCancelBtn = $('task-cancel-btn');
  const taskForm = $('task-form');
  const tTitle = $('t-title');
  const tDept = $('t-dept');
  const tDue = $('t-due');
  const tPriority = $('t-priority');
  const tStatus = $('t-status');
  const tDesc = $('t-desc');
  const tAssigneesWrap = $('t-assignees-wrap');
  const tAssigneesGrid = $('t-assignees-grid');
  const tUrl = $('t-url');
  const tNotes = $('t-notes');
  const tDeleteBtn = $('t-delete-btn');
  const tSaveBtn = $('t-save-btn');
  const taskFormMsg = $('task-form-msg');

  // Calendar & Meetings (Phase 3)
  const meetingsTabCount = $('ws-meetings-tab-count');
  const scheduleMeetingBtn = $('ws-schedule-meeting-btn');
  const nextMeetingBanner = $('ws-next-meeting-banner');
  const calPrevBtn = $('ws-cal-prev');
  const calTodayBtn = $('ws-cal-today');
  const calNextBtn = $('ws-cal-next');
  const calMonthLabel = $('ws-cal-month-label');
  const calWeekdays = $('ws-cal-weekdays');
  const calGrid = $('ws-cal-grid');
  const agendaDateLabel = $('ws-agenda-date-label');
  const dayAgendaList = $('ws-day-agenda-list');
  const meetingsList = $('ws-meetings-list');
  const meetingsEmpty = $('ws-meetings-empty');

  // Meeting Dialog
  const meetingDlg = $('meeting-dlg');
  const meetingDlgHeading = $('meeting-dlg-heading');
  const meetingDlgClose = $('meeting-dlg-close');
  const meetingCancelBtn = $('meeting-cancel-btn');
  const meetingForm = $('meeting-form');
  const mtTitle = $('mt-title');
  const mtDate = $('mt-date');
  const mtTime = $('mt-time');
  const mtDuration = $('mt-duration');
  const mtScope = $('mt-scope');
  const mtDeptsWrap = $('mt-depts-wrap');
  const mtDeptsGrid = $('mt-depts-grid');
  const mtMembersWrap = $('mt-members-wrap');
  const mtMembersGrid = $('mt-members-grid');
  const mtAgenda = $('mt-agenda');
  const mtStatus = $('mt-status');
  const mtRoom = $('mt-room');
  const mtDeleteBtn = $('mt-delete-btn');
  const mtSaveBtn = $('mt-save-btn');
  const meetingFormMsg = $('meeting-form-msg');

  // Attendance Dialog (Phase 5)
  const attendanceDlg = $('attendance-dlg');
  const attendanceDlgClose = $('attendance-dlg-close');
  const attendanceDoneBtn = $('attendance-done-btn');
  const attendanceMeta = $('attendance-meta');
  const attendanceListEl = $('attendance-list');
  const attendanceExportBtn = $('attendance-export-btn');

  // Embedded PR Outreach tab
  const prTabBtn = $('ws-pr-tab-btn');
  const prTabCount = $('ws-pr-tab-count');
  const prAddBtn = $('ws-pr-add-btn');
  const prExportBtn = $('ws-pr-export-btn');
  const prStatsGrid = $('ws-pr-stats');
  const prSearch = $('ws-pr-search');
  const prCatFilter = $('ws-pr-cat');
  const prStageFilter = $('ws-pr-stage');
  const prAssigneeFilter = $('ws-pr-assignee');
  const prMineBtn = $('ws-pr-mine-btn');
  const prTbody = $('ws-pr-tbody');
  const prEmpty = $('ws-pr-empty');

  const prLeadDlg = $('pr-lead-dlg');
  const prLeadHeading = $('pr-lead-heading');
  const prLeadClose = $('pr-lead-close');
  const prLeadCancel = $('pr-lead-cancel');
  const prLeadForm = $('pr-lead-form');
  const plOrg = $('pl-org');
  const plCat = $('pl-cat');
  const plStage = $('pl-stage');
  const plPriority = $('pl-priority');
  const plContactName = $('pl-contact-name');
  const plContactEmail = $('pl-contact-email');
  const plContactPhone = $('pl-contact-phone');
  const plFollowUp = $('pl-followup');
  const plAssignee = $('pl-assignee');
  const plValue = $('pl-value');
  const plNotes = $('pl-notes');
  const plDeleteBtn = $('pl-delete-btn');
  const plSaveBtn = $('pl-save-btn');
  const prLeadMsg = $('pr-lead-msg');

  // Member Dialog
  const memberDlg = $('member-dlg');
  const memberDlgHeading = $('member-dlg-heading');
  const memberDlgClose = $('member-dlg-close');
  const memberCancelBtn = $('member-cancel-btn');
  const memberForm = $('member-form');
  const mName = $('m-name');
  const mEmail = $('m-email');
  const mRole = $('m-role');
  const mTitle = $('m-title');
  const mDeptsGrid = $('m-depts-grid');
  const mStatus = $('m-status');
  const mPasswordWrap = $('m-password-wrap');
  const mPassword = $('m-password');
  const mRemoveBtn = $('m-remove-btn');
  const mResetPwBtn = $('m-reset-pw-btn');
  const mSaveBtn = $('m-save-btn');
  const memberFormMsg = $('member-form-msg');

  // Department Dialog
  const deptDlg = $('dept-dlg');
  const deptDlgHeading = $('dept-dlg-heading');
  const deptDlgClose = $('dept-dlg-close');
  const deptCancelBtn = $('dept-cancel-btn');
  const deptForm = $('dept-form');
  const dName = $('d-name');
  const dShort = $('d-short');
  const dIcon = $('d-icon');
  const dAccent = $('d-accent');
  const dDesc = $('d-desc');
  const dSaveBtn = $('d-save-btn');
  const deptFormMsg = $('dept-form-msg');

  const state = {
    access: null,
    workspaceDoc: null,
    adminDoc: null,
    socialDoc: null,
    workspaceConfig: normalizeWorkspaceConfig({}),
    roster: [],
    rawTasks: {},
    smItemsMap: {},
    tasks: [],
    onlyMyTasks: false,
    rawMeetings: {},
    meetings: [],
    milestoneDates: null,
    calendarMonth: getMonthKey(getTodayIso()),
    selectedDate: getTodayIso(),
    activeTab: 'overview',
    editingMemberEmail: null,
    editingDeptId: null,
    editingTaskId: null,
    editingMeetingId: null,
    rawPrLeads: {},
    prLeads: [],
    onlyMyLeads: false,
    editingLeadId: null,
    attendanceMeeting: null,
    attendanceRows: [],
    notifOpen: false,
    unsubs: []
  };

  function cleanupSubscriptions() {
    state.unsubs.forEach((fn) => {
      try {
        if (typeof fn === 'function') fn();
      } catch (_) {}
    });
    state.unsubs = [];
  }

  function showView(view) {
    if (loginSection) loginSection.style.display = view === 'login' ? 'block' : 'none';
    if (loadingSection) loadingSection.style.display = view === 'loading' ? 'block' : 'none';
    if (dashboardSection) dashboardSection.style.display = view === 'dashboard' ? 'block' : 'none';
  }

  function showLoading(msg, isError = false) {
    if (loadingText) {
      loadingText.textContent = msg;
      loadingText.classList.toggle('ws-error-text', isError);
    }
    if (spinner) spinner.style.display = isError ? 'none' : 'block';
    showView('loading');
  }

  function setStatus(msg, isWarn = false) {
    if (!statusNote) return;
    statusNote.textContent = msg;
    statusNote.classList.toggle('is-warn', Boolean(isWarn));
  }

  function setActiveTab(tabName) {
    state.activeTab = tabName;
    if (tabsNav) {
      tabsNav.querySelectorAll('.ws-tab').forEach((btn) => {
        const active = btn.dataset.tab === tabName;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-current', active ? 'page' : 'false');
      });
    }
    document.querySelectorAll('.ws-panel-view').forEach((panel) => {
      panel.style.display = panel.id === `view-${tabName}` ? 'block' : 'none';
    });
  }

  function canAddAnyMember() {
    const allowed = getAllowedRolesToAssign(state.access);
    if (allowed.length === 0) return false;
    if (state.access?.role === 'dept_head') {
      return state.access.deptIds.length > 0;
    }
    return true;
  }

  function recomputeData() {
    state.workspaceConfig = normalizeWorkspaceConfig(state.workspaceDoc || {});
    state.roster = buildMergedRoster(state.workspaceDoc, state.adminDoc, state.socialDoc);

    const workspaceTasks = Object.entries(state.rawTasks || {})
      .map(([id, raw]) => normalizeTaskRecord(raw, id))
      .filter(Boolean);
    const smTasks = adaptSmCalendarItemsToTasks(state.smItemsMap, state.roster);
    state.tasks = sortTasks([...workspaceTasks, ...smTasks]);

    const normalizedMeetings = Object.entries(state.rawMeetings || {})
      .map(([id, raw]) => normalizeMeetingRecord(raw, id))
      .filter(Boolean);
    state.meetings = sortMeetings(normalizedMeetings);

    state.prLeads = sortLeads(
      Object.entries(state.rawPrLeads || {})
        .map(([id, raw]) => normalizeLeadRecord(raw, id))
        .filter(Boolean)
    );
  }

  function renderHeader() {
    const { access } = state;
    if (!access) return;

    if (welcomeHeading) {
      welcomeHeading.textContent =
        access.displayName && access.displayName !== access.email
          ? `Welcome, ${access.displayName}`
          : 'NYDC 2.0 Workspace';
    }
    if (roleBadge) {
      roleBadge.textContent = access.roleLabel;
      roleBadge.dataset.role = access.role;
    }
    if (userEmailLabel) {
      userEmailLabel.textContent = access.email;
    }
    if (deptPills) {
      const deptMap = getDepartmentMap(state.workspaceConfig.departments);
      deptPills.replaceChildren();
      access.deptIds.forEach((id) => {
        const dept = deptMap.get(id);
        const pill = createEl('span', 'ws-dept-pill', dept ? `${dept.icon} ${dept.shortName}` : id);
        deptPills.append(pill);
      });
    }

    const showAddMember = canAddAnyMember();
    const showAddDept = Boolean(access.canManageDepartments);
    if (addMemberBtn) addMemberBtn.style.display = showAddMember ? 'inline-flex' : 'none';
    if (rosterAddBtn) rosterAddBtn.style.display = showAddMember ? 'inline-flex' : 'none';
    if (addDeptBtn) addDeptBtn.style.display = showAddDept ? 'inline-flex' : 'none';
    if (deptsAddBtn) deptsAddBtn.style.display = showAddDept ? 'inline-flex' : 'none';
    if (overviewManageDeptsBtn) overviewManageDeptsBtn.style.display = showAddDept ? 'inline-flex' : 'none';
    if (smLink) {
      smLink.style.display = access.canSuperviseAll || access.deptIds.includes('sm') ? 'inline-flex' : 'none';
    }

    if (createTaskBtn) {
      createTaskBtn.style.display = access.canAssignTasks ? 'inline-flex' : 'none';
    }
    if (scheduleMeetingBtn) {
      scheduleMeetingBtn.style.display = access.canScheduleMeetings ? 'inline-flex' : 'none';
    }
    if (exportSummaryBtn) {
      exportSummaryBtn.style.display = access.canSuperviseAll || access.role === 'dept_head' ? 'inline-flex' : 'none';
    }
    const canSeePr = canAccessPrTab();
    if (prTabBtn) prTabBtn.style.display = canSeePr ? 'inline-flex' : 'none';
    if (prAddBtn) prAddBtn.style.display = canEditPrLeads() ? 'inline-flex' : 'none';
  }

  function getVisibleTasks() {
    if (!state.access) return [];
    return state.tasks.filter((t) => canViewTask(state.access, t));
  }

  function getVisibleMeetings() {
    if (!state.access) return [];
    return state.meetings.filter((m) => canViewMeeting(state.access, m));
  }

  function renderStats() {
    if (!statsGrid || !state.access) return;
    const visibleDepts = getVisibleDepartments(state.access, state.workspaceConfig.departments);
    const visibleMembers = getVisibleMembers(state.access, state.roster);
    const stats = computeWorkspaceStats(visibleMembers, visibleDepts);
    const taskStats = computeTaskStats(getVisibleTasks());
    const visibleMeetings = getVisibleMeetings();
    const upcomingCount = visibleMeetings.filter((m) => {
      const st = getMeetingTimingState(m);
      return st === 'live' || st === 'upcoming';
    }).length;

    if (tasksTabCount) tasksTabCount.textContent = String(taskStats.open);
    if (meetingsTabCount) meetingsTabCount.textContent = String(upcomingCount);

    const cards = [
      {
        label: state.access.canSuperviseAll ? 'Total Team Members' : 'Your Team Size',
        value: String(stats.totalMembers),
        hint: state.access.canSuperviseAll ? 'Active across NYDC 2.0' : 'Members in your department(s)',
        accent: '#e5152f'
      },
      {
        label: 'Upcoming Meetings',
        value: String(upcomingCount),
        hint: upcomingCount > 0 ? 'Join on-site from Calendar tab' : 'No meetings scheduled yet',
        accent: '#38bdf8'
      },
      {
        label: 'Leaders & Heads',
        value: String(stats.headsCount + stats.execCoreCount),
        hint: `${stats.execCoreCount} core/exec · ${stats.headsCount} dept heads`,
        accent: '#f2b400'
      },
      {
        label: 'Open Tasks',
        value: String(taskStats.open),
        hint: taskStats.overdue > 0 ? `${taskStats.overdue} overdue · ${taskStats.completionPct}% done` : `${taskStats.completed} completed (${taskStats.completionPct}%)`,
        accent: taskStats.overdue > 0 ? '#ef4444' : '#22c55e'
      }
    ];

    statsGrid.replaceChildren();
    cards.forEach((c) => {
      const card = createEl('article', 'ws-stat-card');
      card.style.setProperty('--stat-accent', c.accent);
      card.append(
        createEl('div', 'ws-stat-label', c.label),
        createEl('div', 'ws-stat-value', c.value),
        createEl('div', 'ws-stat-hint', c.hint)
      );
      statsGrid.append(card);
    });
  }

  function renderPortals() {
    if (!portalsGrid || !state.access) return;
    const links = getQuickPortalLinks(state.access);
    portalsGrid.replaceChildren();
    links.forEach((item) => {
      const a = createEl('a', 'ws-portal-card');
      a.href = item.href;
      a.style.setProperty('--portal-accent', item.accent);

      const top = createEl('div', 'ws-portal-top');
      top.append(
        createEl('h3', '', item.title),
        createEl('span', 'ws-portal-badge', item.badge)
      );

      a.append(
        top,
        createEl('p', '', item.description),
        createEl('span', 'ws-portal-link', 'Open →')
      );
      portalsGrid.append(a);
    });
  }

  function buildDepartmentCard(dept, stats, allowEdit) {
    const card = createEl('article', 'ws-dept-card');
    card.style.setProperty('--dept-accent', dept.accent || '#e5152f');

    const top = createEl('div', 'ws-dept-card-top');
    const count = stats.byDept[dept.id] || 0;
    top.append(
      createEl('span', 'ws-dept-icon', dept.icon || '🧩'),
      createEl('span', 'ws-dept-count', `${count} ${count === 1 ? 'member' : 'members'}`)
    );

    card.append(top, createEl('h3', '', dept.name), createEl('p', 'ws-dept-desc', dept.description || 'NYDC department workspace.'));

    const meta = createEl('div', 'ws-dept-meta');
    const heads = state.roster.filter(
      (m) => m.status !== 'inactive' && m.deptIds.includes(dept.id) && (m.role === 'dept_head' || m.role === 'founder')
    );
    const headLabel = heads.length > 0 ? `Lead: ${heads.map((h) => h.name || h.email).slice(0, 2).join(', ')}` : 'No head assigned yet';
    meta.append(createEl('span', '', headLabel));

    const actions = createEl('div', 'ws-row-actions');
    const viewBtn = createEl('button', 'ws-btn ws-btn-ghost ws-btn-sm', 'View Team');
    viewBtn.type = 'button';
    viewBtn.addEventListener('click', () => {
      if (rosterDeptFilter) rosterDeptFilter.value = dept.id;
      setActiveTab('roster');
      renderRoster();
    });
    actions.append(viewBtn);

    if (allowEdit) {
      const editBtn = createEl('button', 'ws-btn ws-btn-ghost ws-btn-sm', 'Edit');
      editBtn.type = 'button';
      editBtn.addEventListener('click', () => openDeptDialog(dept));
      actions.append(editBtn);
    }

    meta.append(actions);
    card.append(meta);
    return card;
  }

  function renderDepartments() {
    if (!state.access) return;
    const allDepts = state.workspaceConfig.departments;
    const visibleDepts = getVisibleDepartments(state.access, allDepts);
    const stats = computeWorkspaceStats(state.roster, allDepts);

    if (deptsHeading) {
      deptsHeading.textContent = state.access.canSuperviseAll ? 'All Departments' : 'Your Departments';
    }
    if (deptsSub) {
      deptsSub.textContent = state.access.canSuperviseAll
        ? 'Supervise headcount and jump directly into any department roster.'
        : 'Department overview for your assigned team scope.';
    }

    if (overviewDeptsGrid) {
      overviewDeptsGrid.replaceChildren();
      visibleDepts.forEach((dept) => {
        overviewDeptsGrid.append(buildDepartmentCard(dept, stats, state.access.canManageDepartments));
      });
    }

    if (fullDeptsGrid) {
      fullDeptsGrid.replaceChildren();
      const list = state.access.canSuperviseAll ? allDepts : visibleDepts;
      list.forEach((dept) => {
        fullDeptsGrid.append(buildDepartmentCard(dept, stats, state.access.canManageDepartments));
      });
    }

    if (rosterDeptFilter) {
      const prev = rosterDeptFilter.value;
      rosterDeptFilter.replaceChildren();
      rosterDeptFilter.append(new Option('All departments', ''));
      visibleDepts.forEach((dept) => {
        rosterDeptFilter.append(new Option(`${dept.icon} ${dept.shortName}`, dept.id));
      });
      if ([...rosterDeptFilter.options].some((o) => o.value === prev)) {
        rosterDeptFilter.value = prev;
      }
    }
  }

  function renderRoster() {
    if (!rosterTbody || !state.access) return;
    const query = String(rosterSearch?.value || '').trim().toLowerCase();
    const deptFilter = String(rosterDeptFilter?.value || '').trim();
    const roleFilter = String(rosterRoleFilter?.value || '').trim();
    const deptMap = getDepartmentMap(state.workspaceConfig.departments);

    const visible = getVisibleMembers(state.access, state.roster).filter((m) => {
      if (deptFilter && !m.deptIds.includes(deptFilter)) return false;
      if (roleFilter && m.role !== roleFilter) return false;
      if (query) {
        const hay = `${m.name} ${m.email} ${m.title} ${ROLE_LABELS[m.role] || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    rosterTbody.replaceChildren();
    if (rosterEmpty) rosterEmpty.style.display = visible.length === 0 ? 'block' : 'none';

    visible.forEach((member) => {
      const tr = document.createElement('tr');

      // Member identity cell
      const tdMember = document.createElement('td');
      const wrap = createEl('div', 'ws-member-cell');
      wrap.append(createEl('span', 'ws-avatar', getMemberInitials(member.name, member.email)));
      const info = document.createElement('div');
      info.append(
        createEl('div', 'ws-member-name', member.name || member.email),
        createEl('div', 'ws-member-sub', member.title ? `${member.title} · ${member.email}` : member.email)
      );
      wrap.append(info);
      tdMember.append(wrap);

      // Role cell
      const tdRole = document.createElement('td');
      const badge = createEl('span', 'ws-role-badge', ROLE_LABELS[member.role] || member.role);
      badge.dataset.role = member.role;
      tdRole.append(badge);

      // Departments cell
      const tdDepts = document.createElement('td');
      const pills = createEl('div', 'ws-dept-pills');
      if (member.deptIds.length === 0) {
        pills.append(createEl('span', 'ws-dept-pill', 'Unassigned'));
      } else {
        member.deptIds.forEach((id) => {
          const dept = deptMap.get(id);
          pills.append(createEl('span', 'ws-dept-pill', dept ? `${dept.icon} ${dept.shortName}` : id));
        });
      }
      tdDepts.append(pills);

      // Status cell
      const tdStatus = document.createElement('td');
      const statusText = member.status === 'inactive' ? 'Inactive' : 'Active';
      const statusPill = createEl(
        'span',
        `ws-status-pill ${member.status === 'inactive' ? 'is-inactive' : 'is-active'}`,
        statusText
      );
      tdStatus.append(statusPill);

      // Actions cell
      const tdActions = document.createElement('td');
      const actions = createEl('div', 'ws-row-actions');
      if (canActorManageMember(state.access, member.role, member.deptIds)) {
        const editBtn = createEl('button', 'ws-btn ws-btn-ghost ws-btn-sm', 'Edit');
        editBtn.type = 'button';
        editBtn.addEventListener('click', () => openMemberDialog(member));
        actions.append(editBtn);
      } else {
        actions.append(createEl('span', 'ws-member-sub', member.email === state.access.email ? 'You' : '—'));
      }
      tdActions.append(actions);

      tr.append(tdMember, tdRole, tdDepts, tdStatus, tdActions);
      rosterTbody.append(tr);
    });
  }

  function getFilteredTasks() {
    const query = String(taskSearch?.value || '').trim().toLowerCase();
    const dept = String(taskDeptFilter?.value || '').trim();
    const status = String(taskStatusFilter?.value || '').trim();
    const priority = String(taskPriorityFilter?.value || '').trim();
    return getVisibleTasks().filter((t) => {
      if (state.onlyMyTasks && !isTaskAssignedToUser(t, state.access)) return false;
      if (dept && t.deptId !== dept) return false;
      if (status && t.status !== status) return false;
      if (priority && t.priority !== priority) return false;
      if (query) {
        const hay = `${t.title} ${t.description} ${t.notes} ${t.assigneeNames.join(' ')} ${t.assigneeEmails.join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }

  function renderTasks() {
    if (!tasksList || !state.access) return;
    const deptMap = getDepartmentMap(state.workspaceConfig.departments);
    const visibleDepts = getVisibleDepartments(state.access, state.workspaceConfig.departments);

    if (tasksHeading) {
      tasksHeading.textContent = state.access.canAssignTasks ? 'Tasks & Supervision' : 'My Assigned Tasks';
    }
    if (tasksSub) {
      tasksSub.textContent = state.access.canSuperviseAll
        ? 'Assign, filter, and track tasks across every NYDC department (plus Social Media calendar deliverables).'
        : state.access.role === 'dept_head'
        ? 'Assign work inside your department, review deliverables, and track overdue deadlines.'
        : 'Stay on top of deadlines, update progress, and attach deliverable links.';
    }

    if (taskDeptFilter) {
      const prev = taskDeptFilter.value;
      taskDeptFilter.replaceChildren();
      taskDeptFilter.append(new Option('All departments', ''));
      visibleDepts.forEach((d) => taskDeptFilter.append(new Option(`${d.icon} ${d.shortName}`, d.id)));
      if ([...taskDeptFilter.options].some((o) => o.value === prev)) taskDeptFilter.value = prev;
    }

    const allVisible = getVisibleTasks();
    const stats = computeTaskStats(allVisible);

    if (tasksStatsGrid) {
      tasksStatsGrid.replaceChildren();
      [
        { label: 'Total Tasks', value: String(stats.total), hint: 'In your scope', accent: '#38bdf8' },
        { label: 'In Progress', value: String(stats.inProgress), hint: 'Active / In Review', accent: '#f2b400' },
        { label: 'Overdue', value: String(stats.overdue), hint: stats.overdue > 0 ? 'Needs attention' : 'All on track', accent: '#ef4444' },
        { label: 'Completed', value: String(stats.completed), hint: `${stats.completionPct}% done`, accent: '#22c55e' }
      ].forEach((c) => {
        const card = createEl('article', 'ws-stat-card');
        card.style.setProperty('--stat-accent', c.accent);
        card.append(
          createEl('div', 'ws-stat-label', c.label),
          createEl('div', 'ws-stat-value', c.value),
          createEl('div', 'ws-stat-hint', c.hint)
        );
        tasksStatsGrid.append(card);
      });
    }

    if (tasksProgressLabel) {
      tasksProgressLabel.textContent = `${stats.completed} of ${stats.total} tasks completed`;
    }
    if (tasksProgressPct) tasksProgressPct.textContent = `${stats.completionPct}%`;
    if (tasksProgressFill) tasksProgressFill.style.width = `${stats.completionPct}%`;

    const filtered = getFilteredTasks();
    tasksList.replaceChildren();
    if (tasksEmpty) tasksEmpty.style.display = filtered.length === 0 ? 'block' : 'none';

    filtered.forEach((task) => {
      const dept = deptMap.get(task.deptId);
      const overdue = isTaskOverdue(task);
      const dueSoon = isTaskDueSoon(task);
      const isDone = task.status === 'completed';

      const card = createEl('article', 'ws-task-card');
      if (overdue) card.classList.add('is-overdue');
      if (isDone) card.classList.add('is-done');
      if (dept?.accent) card.style.setProperty('--task-accent', dept.accent);

      const top = createEl('div', 'ws-task-top');
      const titleWrap = createEl('div', 'ws-task-title-wrap');

      const badges = createEl('div', 'ws-task-badges');
      badges.append(
        createEl('span', 'ws-dept-pill', dept ? `${dept.icon} ${dept.shortName}` : task.deptId)
      );
      const prioPill = createEl('span', 'ws-priority-pill', TASK_PRIORITY_LABELS[task.priority] || task.priority);
      prioPill.dataset.priority = task.priority;
      badges.append(prioPill);

      if (task.dueDate) {
        const dueLabel = overdue
          ? `Overdue · ${formatShortDate(task.dueDate)}`
          : dueSoon
          ? `Due soon · ${formatShortDate(task.dueDate)}`
          : `Due ${formatShortDate(task.dueDate)}`;
        const duePill = createEl('span', `ws-due-pill${overdue ? ' is-overdue' : dueSoon ? ' is-soon' : ''}`, dueLabel);
        badges.append(duePill);
      }

      if (task.source === 'sm_calendar') {
        badges.append(createEl('span', 'ws-source-pill', 'SM Calendar'));
      }

      titleWrap.append(badges, createEl('h3', 'ws-task-title', task.title));
      if (task.description) {
        titleWrap.append(createEl('p', 'ws-task-desc', task.description));
      }

      const controls = createEl('div', 'ws-task-controls');
      if (task.source === 'sm_calendar') {
        const pill = createEl(
          'span',
          `ws-status-pill ${isDone ? 'is-active' : ''}`,
          TASK_STATUS_LABELS[task.status] || task.status
        );
        const jump = createEl('a', 'ws-btn ws-btn-ghost ws-btn-sm', 'Open SM Portal →');
        jump.href = 'social-media.html';
        controls.append(pill, jump);
      } else {
        if (canUpdateTaskProgress(state.access, task)) {
          const sel = createEl('select', 'ws-select ws-status-select');
          sel.setAttribute('aria-label', `Status for ${task.title}`);
          Object.entries(TASK_STATUS_LABELS).forEach(([val, lbl]) => {
            sel.append(new Option(lbl, val));
          });
          sel.value = task.status;
          sel.addEventListener('change', async () => {
            const next = {
              ...task,
              status: sel.value,
              updatedAt: new Date().toISOString(),
              updatedBy: state.access.email
            };
            try {
              await adapter.store.saveTask(task.id, next);
              state.rawTasks[task.id] = next;
              recomputeData();
              renderAll();
              setStatus(`Updated "${task.title}" to ${TASK_STATUS_LABELS[sel.value]}.`);
            } catch (err) {
              setStatus('Could not update task status.', true);
            }
          });
          controls.append(sel);

          const editBtn = createEl(
            'button',
            'ws-btn ws-btn-ghost ws-btn-sm',
            canEditTaskDetails(state.access, task) ? 'Edit' : 'Update'
          );
          editBtn.type = 'button';
          editBtn.addEventListener('click', () => openTaskDialog(task));
          controls.append(editBtn);
        } else {
          controls.append(
            createEl('span', `ws-status-pill ${isDone ? 'is-active' : ''}`, TASK_STATUS_LABELS[task.status] || task.status)
          );
        }
      }

      top.append(titleWrap, controls);

      const meta = createEl('div', 'ws-task-meta');
      const assigneeText =
        task.assigneeNames.length > 0
          ? task.assigneeNames.join(', ')
          : task.assigneeEmails.length > 0
          ? task.assigneeEmails.join(', ')
          : 'Unassigned';
      meta.append(createEl('span', '', `Assigned: ${assigneeText}`));

      const rightMeta = createEl('div', 'ws-row-actions');
      if (task.notes) rightMeta.append(createEl('span', '', `Note: ${task.notes}`));
      if (task.deliverableUrl && /^https?:\/\//i.test(task.deliverableUrl)) {
        const link = createEl('a', '', 'View Deliverable ↗');
        link.href = task.deliverableUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        rightMeta.append(link);
      }
      meta.append(rightMeta);

      card.append(top, meta);
      tasksList.append(card);
    });
  }

  function buildMeetingCard(meeting, deptMap) {
    const timing = getMeetingTimingState(meeting);
    const card = createEl('article', 'ws-agenda-item');
    card.style.setProperty('--item-accent', timing === 'live' ? '#22c55e' : timing === 'upcoming' ? '#38bdf8' : '#71717a');

    const topRow = createEl('div', 'ws-task-badges');
    const pillLabel =
      timing === 'live' ? '● Live / Join Now' : timing === 'upcoming' ? 'Upcoming' : timing === 'cancelled' ? 'Cancelled' : 'Ended';
    topRow.append(
      createEl('span', `ws-live-pill is-${timing}`, pillLabel),
      createEl('span', 'ws-dept-pill', formatMeetingAudience(meeting, deptMap))
    );

    card.append(
      topRow,
      createEl('h4', '', meeting.title),
      createEl('p', '', formatMeetingDateTime(meeting))
    );
    if (meeting.agenda) {
      card.append(createEl('p', '', meeting.agenda));
    }

    const actions = createEl('div', 'ws-agenda-actions');
    if (timing === 'live' || timing === 'upcoming') {
      const joinLink = createEl('a', 'ws-btn ws-btn-primary ws-btn-sm', timing === 'live' ? 'Join Now →' : 'Open Room');
      joinLink.href = buildMeetingJoinUrl(meeting.roomId);
      actions.append(joinLink);
    }
    if (canEditMeeting(state.access, meeting)) {
      const editBtn = createEl('button', 'ws-btn ws-btn-ghost ws-btn-sm', 'Edit');
      editBtn.type = 'button';
      editBtn.addEventListener('click', () => openMeetingDialog(meeting));
      actions.append(editBtn);

      if (adapter.store?.fetchMeetingAttendance) {
        const attBtn = createEl('button', 'ws-btn ws-btn-ghost ws-btn-sm', 'Attendance');
        attBtn.type = 'button';
        attBtn.addEventListener('click', () => openAttendanceDialog(meeting));
        actions.append(attBtn);
      }
    }
    if (actions.children.length > 0) card.append(actions);
    return card;
  }

  function renderCalendarAndMeetings() {
    if (!calGrid || !state.access) return;
    const deptMap = getDepartmentMap(state.workspaceConfig.departments);
    const visibleMeetings = getVisibleMeetings();
    const visibleTasks = getVisibleTasks();
    const eventsByDate = buildCalendarEventsByDate({
      meetings: visibleMeetings,
      tasks: visibleTasks,
      milestoneDates: state.milestoneDates
    });
    const todayIso = getTodayIso();

    // Next Meeting spotlight banner
    if (nextMeetingBanner) {
      const next = getNextJoinableMeeting(visibleMeetings);
      if (!next) {
        nextMeetingBanner.style.display = 'none';
      } else {
        const timing = getMeetingTimingState(next);
        nextMeetingBanner.style.display = 'flex';
        nextMeetingBanner.classList.toggle('is-live', timing === 'live');
        nextMeetingBanner.replaceChildren();

        const left = document.createElement('div');
        left.append(
          createEl('span', `ws-live-pill is-${timing}`, timing === 'live' ? '● Ready to Join' : 'Next Scheduled Meeting'),
          createEl('h3', '', next.title),
          createEl('p', '', `${formatMeetingDateTime(next)} · ${formatMeetingAudience(next, deptMap)}`)
        );

        const joinBtn = createEl('a', 'ws-btn ws-btn-primary', 'Join On-Site Meeting →');
        joinBtn.href = buildMeetingJoinUrl(next.roomId);
        nextMeetingBanner.append(left, joinBtn);
      }
    }

    if (calMonthLabel) calMonthLabel.textContent = formatCalendarMonthLabel(state.calendarMonth);

    if (calWeekdays && calWeekdays.children.length === 0) {
      CALENDAR_WEEKDAYS.forEach((d) => {
        calWeekdays.append(createEl('div', 'ws-cal-weekday', d));
      });
    }

    const cells = buildMonthGrid(state.calendarMonth);
    calGrid.replaceChildren();
    cells.forEach((cell) => {
      if (cell.empty) {
        calGrid.append(createEl('div', 'ws-cal-cell is-empty'));
        return;
      }
      const btn = createEl('button', 'ws-cal-cell');
      btn.type = 'button';
      btn.dataset.date = cell.date;
      if (cell.date === todayIso) btn.classList.add('is-today');
      if (cell.date === state.selectedDate) btn.classList.add('is-selected');

      btn.append(createEl('span', 'ws-cal-daynum', String(cell.day)));

      const dayData = eventsByDate[cell.date];
      if (dayData) {
        const chips = [];
        dayData.meetings.forEach((m) => chips.push({ cls: 'is-meeting', text: `🎥 ${m.startTime} ${m.title}` }));
        dayData.milestones.forEach((ms) => chips.push({ cls: 'is-milestone', text: `★ ${ms.title}` }));
        dayData.tasks.forEach((t) => chips.push({ cls: 'is-task', text: `✓ ${t.title}` }));

        chips.slice(0, 3).forEach((ch) => {
          btn.append(createEl('span', `ws-cal-chip ${ch.cls}`, ch.text));
        });
        if (chips.length > 3) {
          btn.append(createEl('span', 'ws-cal-more', `+${chips.length - 3} more`));
        }
      }

      btn.addEventListener('click', () => {
        state.selectedDate = cell.date;
        renderCalendarAndMeetings();
      });
      calGrid.append(btn);
    });

    // Selected day agenda
    if (agendaDateLabel) agendaDateLabel.textContent = formatShortDate(state.selectedDate);
    if (dayAgendaList) {
      dayAgendaList.replaceChildren();
      const dayData = eventsByDate[state.selectedDate] || { meetings: [], tasks: [], milestones: [] };
      const totalDay = dayData.meetings.length + dayData.tasks.length + dayData.milestones.length;
      if (totalDay === 0) {
        dayAgendaList.append(createEl('p', 'ws-member-sub', 'Nothing scheduled on this day.'));
      } else {
        dayData.meetings.forEach((m) => dayAgendaList.append(buildMeetingCard(m, deptMap)));
        dayData.milestones.forEach((ms) => {
          const item = createEl('article', 'ws-agenda-item');
          item.style.setProperty('--item-accent', '#f2b400');
          item.append(createEl('span', 'ws-dept-pill', 'NYDC Milestone'), createEl('h4', '', ms.title));
          dayAgendaList.append(item);
        });
        dayData.tasks.forEach((t) => {
          const item = createEl('article', 'ws-agenda-item');
          item.style.setProperty('--item-accent', '#38bdf8');
          item.append(
            createEl('span', 'ws-dept-pill', `Task Deadline · ${TASK_STATUS_LABELS[t.status] || t.status}`),
            createEl('h4', '', t.title)
          );
          const openTasksBtn = createEl('button', 'ws-btn ws-btn-ghost ws-btn-sm', 'View in Tasks');
          openTasksBtn.type = 'button';
          openTasksBtn.addEventListener('click', () => setActiveTab('tasks'));
          const actions = createEl('div', 'ws-agenda-actions');
          actions.append(openTasksBtn);
          item.append(actions);
          dayAgendaList.append(item);
        });
      }
    }

    // All visible meetings list
    if (meetingsList) {
      meetingsList.replaceChildren();
      if (meetingsEmpty) meetingsEmpty.style.display = visibleMeetings.length === 0 ? 'block' : 'none';
      visibleMeetings.slice(0, 10).forEach((m) => {
        meetingsList.append(buildMeetingCard(m, deptMap));
      });
    }
  }

  function renderNotifications() {
    if (!state.access) return;
    const notes = buildNotifications({
      access: state.access,
      tasks: getVisibleTasks(),
      meetings: getVisibleMeetings()
    });

    if (notifCount) {
      notifCount.textContent = String(notes.length);
      notifCount.style.display = notes.length > 0 ? 'inline-flex' : 'none';
    }
    if (!notifList) return;
    notifList.replaceChildren();
    if (notes.length === 0) {
      notifList.append(createEl('p', 'ws-member-sub', 'All caught up! No overdue tasks or urgent meetings.'));
      return;
    }

    notes.forEach((n) => {
      const item = createEl('div', `ws-notif-item is-${n.severity}`);
      const left = document.createElement('div');
      left.append(createEl('strong', '', n.title), createEl('span', '', n.detail));
      item.append(left);

      if (n.href) {
        const a = createEl('a', 'ws-btn ws-btn-primary ws-btn-sm', 'Join →');
        a.href = n.href;
        item.append(a);
      } else if (n.tab) {
        const btn = createEl('button', 'ws-btn ws-btn-ghost ws-btn-sm', 'View');
        btn.type = 'button';
        btn.addEventListener('click', () => {
          setActiveTab(n.tab);
          if (notifPanel) notifPanel.style.display = 'none';
          state.notifOpen = false;
          if (notifBtn) notifBtn.setAttribute('aria-expanded', 'false');
        });
        item.append(btn);
      }
      notifList.append(item);
    });
  }

  function downloadCsvFile(filename, csvText) {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function openAttendanceDialog(meeting) {
    if (!attendanceDlg || !adapter.store?.fetchMeetingAttendance) return;
    state.attendanceMeeting = meeting;
    state.attendanceRows = [];
    if (attendanceMeta) {
      attendanceMeta.textContent = `${meeting.title} · ${formatMeetingDateTime(meeting)} · Room: ${meeting.roomId}`;
    }
    if (attendanceListEl) {
      attendanceListEl.replaceChildren(createEl('p', 'ws-member-sub', 'Loading attendance log…'));
    }
    openDialog(attendanceDlg);

    try {
      const rows = await adapter.store.fetchMeetingAttendance(meeting.roomId);
      state.attendanceRows = rows || [];
      if (!attendanceListEl) return;
      attendanceListEl.replaceChildren();
      if (state.attendanceRows.length === 0) {
        attendanceListEl.append(createEl('p', 'ws-member-sub', 'No participants recorded yet for this room.'));
        return;
      }
      state.attendanceRows.forEach((row) => {
        const el = createEl('div', 'ws-attendance-row');
        const left = document.createElement('div');
        left.append(createEl('strong', '', row.name || row.email), createEl('div', 'ws-member-sub', `${row.email} · ${row.roleLabel || 'Member'}`));
        const mins = calcDurationMinutes(row.joinedAt, row.leftAt);
        const rightText = mins ? `${mins} min` : row.joinedAt ? 'Joined' : '—';
        el.append(left, createEl('span', 'ws-dept-pill', rightText));
        attendanceListEl.append(el);
      });
    } catch (_) {
      if (attendanceListEl) {
        attendanceListEl.replaceChildren(createEl('p', 'ws-error-text', 'Could not load attendance log. Check Firestore rules.'));
      }
    }
  }

  function handleExportSummaryCsv() {
    const csv = departmentSummaryToCsv({
      departments: getVisibleDepartments(state.access, state.workspaceConfig.departments),
      roster: getVisibleMembers(state.access, state.roster),
      tasks: getVisibleTasks(),
      meetings: getVisibleMeetings()
    });
    downloadCsvFile(`nydc-operations-summary-${getTodayIso()}.csv`, csv);
  }

  function canAccessPrTab() {
    return Boolean(state.access?.canSuperviseAll || state.access?.deptIds?.includes('pr'));
  }

  function canEditPrLeads() {
    return Boolean(
      state.access?.canSuperviseAll ||
      (state.access?.role === 'dept_head' && state.access?.deptIds?.includes('pr'))
    );
  }

  function getPrPeople() {
    return state.roster.filter(
      (m) => m.status !== 'inactive' && (m.deptIds.includes('pr') || ['founder', 'core', 'admin'].includes(m.role))
    );
  }

  function fillPrAssigneeDropdown(selectEl, emptyLabel, selectedEmail = '') {
    if (!selectEl) return;
    selectEl.replaceChildren();
    selectEl.append(new Option(emptyLabel, ''));
    getPrPeople().forEach((m) => {
      const opt = new Option(m.name ? `${m.name} (${m.email})` : m.email, m.email);
      opt.dataset.memberName = m.name || m.email;
      selectEl.append(opt);
    });
    if ([...selectEl.options].some((o) => o.value === selectedEmail)) selectEl.value = selectedEmail;
  }

  function getFilteredPrLeads() {
    const q = String(prSearch?.value || '').trim().toLowerCase();
    const cat = String(prCatFilter?.value || '').trim();
    const stage = String(prStageFilter?.value || '').trim();
    const assignee = normalizeEmail(prAssigneeFilter?.value || '');
    return state.prLeads.filter((l) => {
      if (state.onlyMyLeads && !isLeadAssignedToUser(l, state.access)) return false;
      if (cat && l.category !== cat) return false;
      if (stage && l.stage !== stage) return false;
      if (assignee && l.assignedEmail !== assignee) return false;
      if (q) {
        const hay = `${l.orgName} ${l.contactName} ${l.contactEmail} ${l.contactPhone} ${l.assignedName} ${l.notes} ${l.valueNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderPrOutreach() {
    if (!prTbody || !state.access) return;
    const stats = computePrStats(state.prLeads);
    if (prTabCount) prTabCount.textContent = String(stats.active);
    if (!canAccessPrTab()) return;

    if (prStatsGrid) {
      prStatsGrid.replaceChildren();
      [
        { label: 'Total Outreach', value: String(stats.total), hint: `${stats.active} active`, accent: '#38bdf8' },
        { label: 'Follow-ups Overdue', value: String(stats.overdueFollowUps), hint: stats.overdueFollowUps > 0 ? 'Needs follow-up' : 'All caught up', accent: '#ef4444' },
        { label: 'Confirmed', value: String(stats.confirmed), hint: `${stats.conversionPct}% conversion`, accent: '#22c55e' },
        { label: 'In Follow-up', value: String(stats.byStage.followup || 0), hint: `${stats.byStage.contacted || 0} contacted`, accent: '#f2b400' }
      ].forEach((c) => {
        const card = createEl('article', 'ws-stat-card');
        card.style.setProperty('--stat-accent', c.accent);
        card.append(
          createEl('div', 'ws-stat-label', c.label),
          createEl('div', 'ws-stat-value', c.value),
          createEl('div', 'ws-stat-hint', c.hint)
        );
        prStatsGrid.append(card);
      });
    }

    const prevAssignee = prAssigneeFilter?.value || '';
    fillPrAssigneeDropdown(prAssigneeFilter, 'All assignees', prevAssignee);

    const rows = getFilteredPrLeads();
    prTbody.replaceChildren();
    if (prEmpty) prEmpty.style.display = rows.length === 0 ? 'block' : 'none';
    const isEditor = canEditPrLeads();

    rows.forEach((lead) => {
      const tr = document.createElement('tr');
      const overdue = isFollowUpOverdue(lead);

      const tdOrg = document.createElement('td');
      tdOrg.append(createEl('div', 'ws-member-name', lead.orgName || 'Untitled'));
      if (lead.valueNote) tdOrg.append(createEl('div', 'ws-member-sub', lead.valueNote));

      const tdCat = document.createElement('td', '', PR_CATEGORY_LABELS[lead.category] || lead.category);

      const tdContact = document.createElement('td');
      tdContact.append(createEl('div', '', lead.contactName || '—'));
      const sub = [lead.contactEmail, lead.contactPhone].filter(Boolean).join(' · ');
      if (sub) tdContact.append(createEl('div', 'ws-member-sub', sub));

      const tdStage = document.createElement('td');
      const pill = createEl('span', 'ws-stage-pill', PR_STAGE_LABELS[lead.stage] || lead.stage);
      pill.dataset.stage = lead.stage;
      tdStage.append(pill);

      const tdFollow = document.createElement('td');
      if (lead.followUpDate) {
        tdFollow.append(
          createEl('span', overdue ? 'ws-pr-overdue' : '', overdue ? `Overdue · ${formatShortDate(lead.followUpDate)}` : formatShortDate(lead.followUpDate))
        );
      } else {
        tdFollow.textContent = '—';
      }

      const tdAssignee = document.createElement('td', '', lead.assignedName || lead.assignedEmail || 'Unassigned');

      const tdAct = document.createElement('td');
      const actions = createEl('div', 'ws-row-actions');
      if (isEditor || isLeadAssignedToUser(lead, state.access)) {
        const btn = createEl('button', 'ws-btn ws-btn-ghost ws-btn-sm', isEditor ? 'Edit' : 'Update');
        btn.type = 'button';
        btn.addEventListener('click', () => openPrLeadDialog(lead));
        actions.append(btn);
      } else {
        actions.append(createEl('span', 'ws-member-sub', 'View only'));
      }
      tdAct.append(actions);

      tr.append(tdOrg, tdCat, tdContact, tdStage, tdFollow, tdAssignee, tdAct);
      prTbody.append(tr);
    });
  }

  function openPrLeadDialog(lead = null) {
    if (!prLeadDlg || !canAccessPrTab()) return;
    const isEdit = Boolean(lead);
    const fullEdit = canEditPrLeads();
    if (!isEdit && !fullEdit) return;
    if (isEdit && !fullEdit && !isLeadAssignedToUser(lead, state.access)) return;

    state.editingLeadId = lead ? lead.id : null;
    if (prLeadHeading) prLeadHeading.textContent = !isEdit ? 'Add Outreach Lead' : fullEdit ? 'Edit Outreach Lead' : 'Update Outreach Status';
    if (plOrg) { plOrg.value = lead?.orgName || ''; plOrg.disabled = !fullEdit; }
    if (plCat) { plCat.value = lead?.category || 'school'; plCat.disabled = !fullEdit; }
    if (plStage) plStage.value = lead?.stage || 'lead';
    if (plPriority) { plPriority.value = lead?.priority || 'normal'; plPriority.disabled = !fullEdit; }
    if (plContactName) { plContactName.value = lead?.contactName || ''; plContactName.disabled = !fullEdit; }
    if (plContactEmail) { plContactEmail.value = lead?.contactEmail || ''; plContactEmail.disabled = !fullEdit; }
    if (plContactPhone) { plContactPhone.value = lead?.contactPhone || ''; plContactPhone.disabled = !fullEdit; }
    if (plFollowUp) plFollowUp.value = lead?.followUpDate || '';
    if (plValue) { plValue.value = lead?.valueNote || ''; plValue.disabled = !fullEdit; }
    if (plNotes) plNotes.value = lead?.notes || '';
    fillPrAssigneeDropdown(plAssignee, 'Unassigned', lead?.assignedEmail || '');
    if (plAssignee) plAssignee.disabled = !fullEdit;
    if (plDeleteBtn) plDeleteBtn.style.display = isEdit && fullEdit ? 'inline-flex' : 'none';

    setFormMsg(prLeadMsg, '');
    openDialog(prLeadDlg);
  }

  async function handleSavePrLead(e) {
    e.preventDefault();
    if (!canAccessPrTab()) return;
    const existing = state.editingLeadId ? state.prLeads.find((l) => l.id === state.editingLeadId) : null;
    const fullEdit = canEditPrLeads();
    const id = existing ? existing.id : generateLeadId();

    let payload;
    if (!fullEdit && existing) {
      payload = {
        ...existing,
        stage: String(plStage?.value || existing.stage),
        followUpDate: String(plFollowUp?.value || ''),
        notes: String(plNotes?.value || '').trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: state.access.email
      };
    } else {
      const orgName = String(plOrg?.value || '').trim();
      if (!orgName) {
        setFormMsg(prLeadMsg, 'Please enter an organization name.');
        return;
      }
      const assignedEmail = normalizeEmail(plAssignee?.value || '');
      const selectedOpt = plAssignee?.selectedOptions?.[0];
      const assignedName = assignedEmail ? selectedOpt?.dataset?.memberName || assignedEmail : '';
      const nowIso = new Date().toISOString();
      payload = normalizeLeadRecord(
        {
          id,
          orgName,
          category: plCat?.value,
          stage: plStage?.value,
          priority: plPriority?.value,
          contactName: plContactName?.value,
          contactEmail: plContactEmail?.value,
          contactPhone: plContactPhone?.value,
          assignedEmail,
          assignedName,
          followUpDate: plFollowUp?.value,
          valueNote: plValue?.value,
          notes: plNotes?.value,
          createdBy: existing?.createdBy || state.access.email,
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso,
          updatedBy: state.access.email
        },
        id
      );
    }

    if (plSaveBtn) plSaveBtn.disabled = true;
    try {
      await adapter.store.savePrLead(id, payload);
      state.rawPrLeads[id] = payload;
      recomputeData();
      renderAll();
      setStatus(existing ? `Updated PR lead "${payload.orgName}".` : `Added PR lead "${payload.orgName}".`);
      closeDialog(prLeadDlg);
    } catch (err) {
      setFormMsg(prLeadMsg, err?.message || 'Could not save PR lead. Check Firestore rules.');
    } finally {
      if (plSaveBtn) plSaveBtn.disabled = false;
    }
  }

  async function handleDeletePrLead() {
    if (!state.editingLeadId || !canEditPrLeads()) return;
    if (plDeleteBtn) plDeleteBtn.disabled = true;
    try {
      await adapter.store.deletePrLead(state.editingLeadId);
      delete state.rawPrLeads[state.editingLeadId];
      recomputeData();
      renderAll();
      setStatus('Deleted PR lead.');
      closeDialog(prLeadDlg);
    } catch (err) {
      setFormMsg(prLeadMsg, err?.message || 'Could not delete PR lead.');
    } finally {
      if (plDeleteBtn) plDeleteBtn.disabled = false;
    }
  }

  function renderAll() {
    renderHeader();
    renderStats();
    renderPortals();
    renderDepartments();
    renderRoster();
    renderTasks();
    renderCalendarAndMeetings();
    renderPrOutreach();
    renderNotifications();
  }

  function populateMemberDialogRoles(selectedRole) {
    if (!mRole) return;
    const allowed = getAllowedRolesToAssign(state.access);
    mRole.replaceChildren();
    allowed.forEach((role) => {
      mRole.append(new Option(ROLE_LABELS[role], role));
    });
    mRole.value = allowed.includes(selectedRole) ? selectedRole : allowed[allowed.length - 1] || 'member';
  }

  function populateMemberDialogDepts(selectedDeptIds) {
    if (!mDeptsGrid) return;
    mDeptsGrid.replaceChildren();
    const list = state.access?.canSuperviseAll
      ? state.workspaceConfig.departments
      : state.workspaceConfig.departments.filter((d) => canManageDepartment(state.access, d.id));

    list.forEach((dept) => {
      const label = createEl('label', 'ws-check-item');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = dept.id;
      cb.checked = selectedDeptIds.includes(dept.id);
      label.append(cb, createEl('span', '', `${dept.icon} ${dept.shortName}`));
      mDeptsGrid.append(label);
    });
  }

  function setFormMsg(el, text, isOk = false) {
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-ok', Boolean(isOk));
  }

  function openMemberDialog(member = null) {
    if (!memberDlg || !state.access) return;
    state.editingMemberEmail = member ? member.email : null;
    if (memberDlgHeading) {
      memberDlgHeading.textContent = member ? 'Edit Team Member' : 'Add Team Member';
    }
    if (mName) mName.value = member?.name || '';
    if (mEmail) {
      mEmail.value = member?.email || '';
      mEmail.disabled = Boolean(member);
    }
    if (mTitle) mTitle.value = member?.title || '';
    if (mStatus) mStatus.value = member?.status === 'inactive' ? 'inactive' : 'active';
    if (mPassword) mPassword.value = '';
    if (mPasswordWrap) mPasswordWrap.style.display = member ? 'none' : 'flex';
    if (mRemoveBtn) {
      mRemoveBtn.style.display = member && member.email !== state.access.email ? 'inline-flex' : 'none';
    }
    if (mResetPwBtn) {
      mResetPwBtn.style.display = member && adapter.auth?.sendPasswordReset ? 'inline-flex' : 'none';
    }

    const defaultDepts = member
      ? [...member.deptIds]
      : state.access.role === 'dept_head'
      ? [...state.access.deptIds]
      : [];
    populateMemberDialogRoles(member?.role || 'member');
    populateMemberDialogDepts(defaultDepts);
    setFormMsg(memberFormMsg, '');
    openDialog(memberDlg);
  }

  function openDeptDialog(dept = null) {
    if (!deptDlg || !state.access?.canManageDepartments) return;
    state.editingDeptId = dept ? dept.id : null;
    if (deptDlgHeading) {
      deptDlgHeading.textContent = dept ? 'Edit Department' : 'Add Department';
    }
    if (dName) dName.value = dept?.name || '';
    if (dShort) dShort.value = dept?.shortName || '';
    if (dIcon) dIcon.value = dept?.icon || '🧩';
    if (dAccent) dAccent.value = dept?.accent || '#e5152f';
    if (dDesc) dDesc.value = dept?.description || '';
    setFormMsg(deptFormMsg, '');
    openDialog(deptDlg);
  }

  function buildPersistableWorkspaceConfig(nextMembers, nextDepartments) {
    const founderEmails = nextMembers.filter((m) => m.role === 'founder' && m.status !== 'inactive').map((m) => m.email);
    const coreEmails = nextMembers.filter((m) => m.role === 'core' && m.status !== 'inactive').map((m) => m.email);
    return {
      departments: nextDepartments.map(({ isDefault, ...rest }) => rest),
      founderEmails,
      coreEmails,
      members: nextMembers.map(({ source, ...rest }) => rest),
      updatedAt: new Date().toISOString(),
      updatedBy: state.access?.email || ''
    };
  }

  async function handleSaveMember(e) {
    e.preventDefault();
    if (!state.access) return;

    const email = normalizeEmail(state.editingMemberEmail || mEmail?.value);
    const name = String(mName?.value || '').trim();
    const role = String(mRole?.value || 'member').trim();
    const title = String(mTitle?.value || '').trim();
    const status = String(mStatus?.value || 'active').trim();
    const password = String(mPassword?.value || '').trim();
    const deptIds = Array.from(mDeptsGrid?.querySelectorAll('input[type="checkbox"]:checked') || []).map(
      (cb) => cb.value
    );

    if (!email || !email.includes('@')) {
      setFormMsg(memberFormMsg, 'Please enter a valid email address.');
      return;
    }
    if (!name) {
      setFormMsg(memberFormMsg, 'Please enter the member’s full name.');
      return;
    }
    if (deptIds.length === 0) {
      setFormMsg(memberFormMsg, 'Select at least one department.');
      return;
    }
    if (!canActorManageMember(state.access, role, deptIds)) {
      setFormMsg(memberFormMsg, 'You do not have permission to assign that role or department.');
      return;
    }
    if (!state.editingMemberEmail && password && password.length < 6) {
      setFormMsg(memberFormMsg, 'Initial password must be at least 6 characters.');
      return;
    }

    if (mSaveBtn) mSaveBtn.disabled = true;
    try {
      let authNote = '';
      if (!state.editingMemberEmail && password && adapter.auth?.createMemberAccount) {
        const res = await adapter.auth.createMemberAccount(email, password);
        authNote = res?.alreadyExists
          ? ' (Auth account already existed.)'
          : ' (Login account created.)';
      }

      const existing = state.workspaceConfig.members;
      const idx = existing.findIndex((m) => m.email === email);
      const record = {
        email,
        name,
        role,
        title,
        deptIds,
        status,
        addedAt: idx >= 0 ? existing[idx].addedAt || new Date().toISOString() : new Date().toISOString()
      };
      const nextMembers = idx >= 0 ? existing.map((m, i) => (i === idx ? record : m)) : [...existing, record];
      const payload = buildPersistableWorkspaceConfig(nextMembers, state.workspaceConfig.departments);

      await adapter.store.saveWorkspaceConfig(payload);
      state.workspaceDoc = payload;
      recomputeData();
      renderAll();
      setStatus(`Saved ${name}${authNote}`);
      closeDialog(memberDlg);
    } catch (err) {
      setFormMsg(memberFormMsg, err?.message || 'Could not save member. Check Firestore rules and try again.');
    } finally {
      if (mSaveBtn) mSaveBtn.disabled = false;
    }
  }

  async function handleRemoveMember() {
    if (!state.editingMemberEmail || !state.access) return;
    if (state.editingMemberEmail === state.access.email) {
      setFormMsg(memberFormMsg, 'You cannot remove your own account.');
      return;
    }

    if (mRemoveBtn) mRemoveBtn.disabled = true;
    try {
      const nextMembers = state.workspaceConfig.members.filter((m) => m.email !== state.editingMemberEmail);
      const payload = buildPersistableWorkspaceConfig(nextMembers, state.workspaceConfig.departments);
      await adapter.store.saveWorkspaceConfig(payload);
      state.workspaceDoc = payload;
      recomputeData();
      renderAll();
      setStatus(`Removed ${state.editingMemberEmail} from workspace roster.`);
      closeDialog(memberDlg);
    } catch (err) {
      setFormMsg(memberFormMsg, err?.message || 'Could not remove member.');
    } finally {
      if (mRemoveBtn) mRemoveBtn.disabled = false;
    }
  }

  async function handleSaveDept(e) {
    e.preventDefault();
    if (!state.access?.canManageDepartments) return;

    const name = String(dName?.value || '').trim();
    const shortName = String(dShort?.value || '').trim() || name;
    const icon = String(dIcon?.value || '🧩').trim() || '🧩';
    const accent = String(dAccent?.value || '#e5152f').trim();
    const description = String(dDesc?.value || '').trim();
    const id = state.editingDeptId || slugifyDeptId(shortName || name);

    if (!name || !id) {
      setFormMsg(deptFormMsg, 'Please enter a valid department name.');
      return;
    }

    if (dSaveBtn) dSaveBtn.disabled = true;
    try {
      const current = state.workspaceConfig.departments;
      const idx = current.findIndex((d) => d.id === id);
      if (!state.editingDeptId && idx >= 0) {
        setFormMsg(deptFormMsg, 'A department with that ID already exists.');
        return;
      }
      const nextDept = { id, name, shortName, icon, accent, description };
      const nextDepts = idx >= 0 ? current.map((d, i) => (i === idx ? nextDept : d)) : [...current, nextDept];
      const payload = buildPersistableWorkspaceConfig(state.workspaceConfig.members, nextDepts);

      await adapter.store.saveWorkspaceConfig(payload);
      state.workspaceDoc = payload;
      recomputeData();
      renderAll();
      setStatus(`Saved department: ${name}.`);
      closeDialog(deptDlg);
    } catch (err) {
      setFormMsg(deptFormMsg, err?.message || 'Could not save department.');
    } finally {
      if (dSaveBtn) dSaveBtn.disabled = false;
    }
  }

  function populateTaskAssigneeCheckboxes(deptId, selectedEmails = []) {
    if (!tAssigneesGrid) return;
    tAssigneesGrid.replaceChildren();
    const members = getAssignableMembersForDept(deptId, state.roster);
    if (members.length === 0) {
      tAssigneesGrid.append(createEl('span', 'ws-member-sub', 'No active members in this department yet.'));
      return;
    }
    members.forEach((m) => {
      const label = createEl('label', 'ws-check-item');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = m.email;
      cb.dataset.memberName = m.name || m.email;
      cb.checked = selectedEmails.includes(m.email);
      label.append(cb, createEl('span', '', m.name ? `${m.name}` : m.email));
      tAssigneesGrid.append(label);
    });
  }

  function openTaskDialog(task = null) {
    if (!taskDlg || !state.access) return;
    const isEdit = Boolean(task);
    const fullEdit = !isEdit || canEditTaskDetails(state.access, task);
    if (!isEdit && !state.access.canAssignTasks) return;
    if (isEdit && !canUpdateTaskProgress(state.access, task)) return;

    state.editingTaskId = task ? task.id : null;
    if (taskDlgHeading) {
      taskDlgHeading.textContent = !isEdit ? 'Assign New Task' : fullEdit ? 'Edit Task' : 'Update Task Progress';
    }

    const manageableDepts = getManageableTaskDepts(state.access, state.workspaceConfig.departments);
    const deptOptions = fullEdit && manageableDepts.length > 0 ? manageableDepts : state.workspaceConfig.departments;
    if (tDept) {
      tDept.replaceChildren();
      deptOptions.forEach((d) => tDept.append(new Option(`${d.icon} ${d.shortName}`, d.id)));
      tDept.value = task?.deptId || deptOptions[0]?.id || 'core';
      tDept.disabled = !fullEdit;
    }

    if (tTitle) {
      tTitle.value = task?.title || '';
      tTitle.disabled = !fullEdit;
    }
    if (tDue) {
      tDue.value = task?.dueDate || '';
      tDue.disabled = !fullEdit;
    }
    if (tPriority) {
      tPriority.value = task?.priority || 'normal';
      tPriority.disabled = !fullEdit;
    }
    if (tStatus) tStatus.value = task?.status || 'todo';
    if (tDesc) {
      tDesc.value = task?.description || '';
      tDesc.disabled = !fullEdit;
    }
    if (tUrl) tUrl.value = task?.deliverableUrl || '';
    if (tNotes) tNotes.value = task?.notes || '';
    if (tAssigneesWrap) tAssigneesWrap.style.display = fullEdit ? 'block' : 'none';
    if (tDeleteBtn) tDeleteBtn.style.display = isEdit && fullEdit ? 'inline-flex' : 'none';

    if (fullEdit) {
      populateTaskAssigneeCheckboxes(tDept?.value || '', task?.assigneeEmails || []);
    }

    setFormMsg(taskFormMsg, '');
    openDialog(taskDlg);
  }

  async function handleSaveTask(e) {
    e.preventDefault();
    if (!state.access) return;

    const existing = state.editingTaskId ? state.tasks.find((t) => t.id === state.editingTaskId) : null;
    const fullEdit = !existing || canEditTaskDetails(state.access, existing);
    const id = existing ? existing.id : generateTaskId();

    let payload;
    if (!fullEdit && existing) {
      payload = {
        ...existing,
        status: String(tStatus?.value || existing.status),
        deliverableUrl: String(tUrl?.value || '').trim(),
        notes: String(tNotes?.value || '').trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: state.access.email
      };
    } else {
      const title = String(tTitle?.value || '').trim();
      const deptId = String(tDept?.value || 'core').trim();
      if (!title) {
        setFormMsg(taskFormMsg, 'Please enter a task title.');
        return;
      }
      if (!canManageDepartment(state.access, deptId)) {
        setFormMsg(taskFormMsg, 'You can only assign tasks within your own department.');
        return;
      }
      const checked = Array.from(tAssigneesGrid?.querySelectorAll('input[type="checkbox"]:checked') || []);
      const assigneeEmails = checked.map((cb) => cb.value);
      const assigneeNames = checked.map((cb) => cb.dataset.memberName || cb.value);
      const nowIso = new Date().toISOString();
      payload = normalizeTaskRecord(
        {
          id,
          title,
          description: String(tDesc?.value || '').trim(),
          deptId,
          priority: String(tPriority?.value || 'normal'),
          status: String(tStatus?.value || 'todo'),
          dueDate: String(tDue?.value || ''),
          assigneeEmails,
          assigneeNames,
          deliverableUrl: String(tUrl?.value || '').trim(),
          notes: String(tNotes?.value || '').trim(),
          createdBy: existing?.createdBy || state.access.email,
          createdByName: existing?.createdByName || state.access.displayName,
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso,
          updatedBy: state.access.email,
          source: 'workspace'
        },
        id
      );
    }

    if (tSaveBtn) tSaveBtn.disabled = true;
    try {
      await adapter.store.saveTask(id, payload);
      state.rawTasks[id] = payload;
      recomputeData();
      renderAll();
      setStatus(existing ? `Saved updates to "${payload.title}".` : `Assigned task "${payload.title}".`);
      closeDialog(taskDlg);
    } catch (err) {
      setFormMsg(taskFormMsg, err?.message || 'Could not save task. Check Firestore rules.');
    } finally {
      if (tSaveBtn) tSaveBtn.disabled = false;
    }
  }

  async function handleDeleteTask() {
    if (!state.editingTaskId || !state.access) return;
    const existing = state.tasks.find((t) => t.id === state.editingTaskId);
    if (!existing || !canEditTaskDetails(state.access, existing)) return;

    if (tDeleteBtn) tDeleteBtn.disabled = true;
    try {
      await adapter.store.deleteTask(existing.id);
      delete state.rawTasks[existing.id];
      recomputeData();
      renderAll();
      setStatus(`Deleted task "${existing.title}".`);
      closeDialog(taskDlg);
    } catch (err) {
      setFormMsg(taskFormMsg, err?.message || 'Could not delete task.');
    } finally {
      if (tDeleteBtn) tDeleteBtn.disabled = false;
    }
  }

  function handleExportTasksCsv() {
    const deptNameMap = new Map(state.workspaceConfig.departments.map((d) => [d.id, d.name]));
    const csv = tasksToCsv(getFilteredTasks(), deptNameMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nydc-tasks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function syncMeetingScopeVisibility() {
    const scope = mtScope?.value || 'department';
    if (mtDeptsWrap) mtDeptsWrap.style.display = scope === 'department' ? 'block' : 'none';
    if (mtMembersWrap) mtMembersWrap.style.display = scope === 'custom' ? 'block' : 'none';
  }

  function openMeetingDialog(meeting = null) {
    if (!meetingDlg || !state.access?.canScheduleMeetings) return;
    if (meeting && !canEditMeeting(state.access, meeting)) return;

    state.editingMeetingId = meeting ? meeting.id : null;
    if (meetingDlgHeading) {
      meetingDlgHeading.textContent = meeting ? 'Edit Meeting' : 'Schedule On-Site Meeting';
    }
    if (mtTitle) mtTitle.value = meeting?.title || '';
    if (mtDate) mtDate.value = meeting?.date || state.selectedDate || getTodayIso();
    if (mtTime) mtTime.value = meeting?.startTime || '18:00';
    if (mtDuration) mtDuration.value = String(meeting?.durationMin || 45);
    if (mtAgenda) mtAgenda.value = meeting?.agenda || '';
    if (mtStatus) mtStatus.value = meeting?.status || 'scheduled';
    if (mtRoom) mtRoom.value = meeting?.roomId || generateRoomId('nydc-sync');
    if (mtDeleteBtn) mtDeleteBtn.style.display = meeting ? 'inline-flex' : 'none';

    const allowedScopes = getAllowedMeetingScopes(state.access);
    if (mtScope) {
      mtScope.replaceChildren();
      allowedScopes.forEach((s) => mtScope.append(new Option(MEETING_SCOPE_LABELS[s] || s, s)));
      mtScope.value = meeting && allowedScopes.includes(meeting.scope) ? meeting.scope : allowedScopes[0];
    }

    if (mtDeptsGrid) {
      mtDeptsGrid.replaceChildren();
      const deptOptions = state.access.canSuperviseAll
        ? state.workspaceConfig.departments
        : state.workspaceConfig.departments.filter((d) => canManageDepartment(state.access, d.id));
      const preselected = meeting?.deptIds || (state.access.role === 'dept_head' ? state.access.deptIds : []);
      deptOptions.forEach((d) => {
        const label = createEl('label', 'ws-check-item');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = d.id;
        cb.checked = preselected.includes(d.id);
        label.append(cb, createEl('span', '', `${d.icon} ${d.shortName}`));
        mtDeptsGrid.append(label);
      });
    }

    if (mtMembersGrid) {
      mtMembersGrid.replaceChildren();
      const activeRoster = state.roster.filter((m) => m.status !== 'inactive');
      const preEmails = meeting?.attendeeEmails || [state.access.email];
      activeRoster.forEach((m) => {
        const label = createEl('label', 'ws-check-item');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = m.email;
        cb.dataset.memberName = m.name || m.email;
        cb.checked = preEmails.includes(m.email);
        label.append(cb, createEl('span', '', m.name || m.email));
        mtMembersGrid.append(label);
      });
    }

    syncMeetingScopeVisibility();
    setFormMsg(meetingFormMsg, '');
    openDialog(meetingDlg);
  }

  async function handleSaveMeeting(e) {
    e.preventDefault();
    if (!state.access?.canScheduleMeetings) return;

    const existing = state.editingMeetingId ? state.meetings.find((m) => m.id === state.editingMeetingId) : null;
    const id = existing ? existing.id : generateMeetingId();
    const title = String(mtTitle?.value || '').trim();
    const date = String(mtDate?.value || '').trim();
    const startTime = String(mtTime?.value || '18:00').trim();
    const durationMin = Number(mtDuration?.value) || 45;
    const scope = String(mtScope?.value || 'department').trim();
    const deptIds = Array.from(mtDeptsGrid?.querySelectorAll('input[type="checkbox"]:checked') || []).map((cb) => cb.value);
    const checkedMembers = Array.from(mtMembersGrid?.querySelectorAll('input[type="checkbox"]:checked') || []);
    const attendeeEmails = checkedMembers.map((cb) => cb.value);
    const attendeeNames = checkedMembers.map((cb) => cb.dataset.memberName || cb.value);

    if (!title || !date) {
      setFormMsg(meetingFormMsg, 'Please enter a title and date.');
      return;
    }
    if (scope === 'department' && deptIds.length === 0) {
      setFormMsg(meetingFormMsg, 'Select at least one department.');
      return;
    }
    if (scope === 'custom' && attendeeEmails.length === 0) {
      setFormMsg(meetingFormMsg, 'Select at least one participant.');
      return;
    }
    if (!canScheduleMeetingInScope(state.access, scope, deptIds)) {
      setFormMsg(meetingFormMsg, 'You do not have permission to schedule a meeting for that audience.');
      return;
    }

    const nowIso = new Date().toISOString();
    const roomId = existing?.roomId || generateRoomId(title);
    const payload = normalizeMeetingRecord(
      {
        id,
        title,
        agenda: String(mtAgenda?.value || '').trim(),
        date,
        startTime,
        durationMin,
        scope,
        deptIds: scope === 'department' ? deptIds : [],
        attendeeEmails: scope === 'custom' ? attendeeEmails : [],
        attendeeNames: scope === 'custom' ? attendeeNames : [],
        roomId,
        status: String(mtStatus?.value || 'scheduled'),
        hostEmail: existing?.hostEmail || state.access.email,
        hostName: existing?.hostName || state.access.displayName,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso
      },
      id
    );

    if (mtSaveBtn) mtSaveBtn.disabled = true;
    try {
      await adapter.store.saveMeeting(id, payload);
      state.rawMeetings[id] = payload;
      state.calendarMonth = getMonthKey(payload.date);
      state.selectedDate = payload.date;
      recomputeData();
      renderAll();
      setStatus(existing ? `Updated meeting "${payload.title}".` : `Scheduled meeting "${payload.title}" on ${formatShortDate(payload.date)}.`);
      closeDialog(meetingDlg);
    } catch (err) {
      setFormMsg(meetingFormMsg, err?.message || 'Could not save meeting. Check Firestore rules.');
    } finally {
      if (mtSaveBtn) mtSaveBtn.disabled = false;
    }
  }

  async function handleDeleteMeeting() {
    if (!state.editingMeetingId || !state.access) return;
    const existing = state.meetings.find((m) => m.id === state.editingMeetingId);
    if (!existing || !canEditMeeting(state.access, existing)) return;

    if (mtDeleteBtn) mtDeleteBtn.disabled = true;
    try {
      await adapter.store.deleteMeeting(existing.id);
      delete state.rawMeetings[existing.id];
      recomputeData();
      renderAll();
      setStatus(`Deleted meeting "${existing.title}".`);
      closeDialog(meetingDlg);
    } catch (err) {
      setFormMsg(meetingFormMsg, err?.message || 'Could not delete meeting.');
    } finally {
      if (mtDeleteBtn) mtDeleteBtn.disabled = false;
    }
  }

  async function enterWorkspaceForUser(user) {
    if (!user?.email) {
      cleanupSubscriptions();
      state.access = null;
      showView('login');
      return;
    }

    showLoading('Checking NYDC workspace permissions...');
    try {
      const resolved = await adapter.resolveAccess(user.email);
      if (!resolved?.access?.authorized) {
        await adapter.auth.signOut();
        showView('login');
        if (loginError) {
          loginError.textContent = 'Access denied. Your email is not registered in the NYDC workspace.';
        }
        return;
      }

      state.access = resolved.access;
      state.workspaceDoc = resolved.workspaceDoc || null;
      state.adminDoc = resolved.adminDoc || null;
      state.socialDoc = resolved.socialDoc || null;
      recomputeData();
      showView('dashboard');
      setActiveTab(state.activeTab);
      renderAll();
      setStatus(`Live · Signed in as ${resolved.access.roleLabel} (${resolved.access.email})`);

      cleanupSubscriptions();
      if (adapter.store?.subscribeWorkspaceConfig) {
        const unsub = adapter.store.subscribeWorkspaceConfig(
          (docData) => {
            state.workspaceDoc = docData;
            recomputeData();
            renderAll();
          },
          () => {
            setStatus('Live sync interrupted. Check your connection or Firestore permissions.', true);
          }
        );
        if (typeof unsub === 'function') state.unsubs.push(unsub);
      }
      if (adapter.store?.subscribeTasks) {
        const unsubTasks = adapter.store.subscribeTasks(
          (map) => {
            state.rawTasks = map || {};
            recomputeData();
            renderAll();
          },
          () => {
            setStatus('Could not sync tasks. Check Firestore rules for workspace_tasks.', true);
          }
        );
        if (typeof unsubTasks === 'function') state.unsubs.push(unsubTasks);
      }
      if (
        adapter.store?.subscribeSmCalendarItems &&
        (resolved.access.canSuperviseAll || resolved.access.deptIds.includes('sm'))
      ) {
        const unsubSm = adapter.store.subscribeSmCalendarItems(
          (map) => {
            state.smItemsMap = map || {};
            recomputeData();
            renderAll();
          },
          () => {}
        );
        if (typeof unsubSm === 'function') state.unsubs.push(unsubSm);
      }
      if (adapter.store?.subscribeMeetings) {
        const unsubMtgs = adapter.store.subscribeMeetings(
          (map) => {
            state.rawMeetings = map || {};
            recomputeData();
            renderAll();
          },
          () => {
            setStatus('Could not sync meetings. Check Firestore rules for workspace_meetings.', true);
          }
        );
        if (typeof unsubMtgs === 'function') state.unsubs.push(unsubMtgs);
      }
      if (adapter.store?.subscribeMilestoneDates) {
        const unsubDates = adapter.store.subscribeMilestoneDates(
          (dates) => {
            state.milestoneDates = dates || null;
            renderCalendarAndMeetings();
          },
          () => {}
        );
        if (typeof unsubDates === 'function') state.unsubs.push(unsubDates);
      }
      if (
        adapter.store?.subscribePrLeads &&
        (resolved.access.canSuperviseAll || resolved.access.deptIds.includes('pr'))
      ) {
        const unsubPr = adapter.store.subscribePrLeads(
          (map) => {
            state.rawPrLeads = map || {};
            recomputeData();
            renderPrOutreach();
          },
          () => setStatus('Could not sync PR outreach leads. Check Firestore rules for pr_outreach.', true)
        );
        if (typeof unsubPr === 'function') state.unsubs.push(unsubPr);
      }
    } catch (err) {
      showLoading(err?.message || 'Could not load workspace permissions.', true);
    }
  }

  // Event bindings
  if (pwToggle && passwordInput) {
    pwToggle.addEventListener('click', () => {
      const show = passwordInput.type === 'password';
      passwordInput.type = show ? 'text' : 'password';
      if (eyeShow) eyeShow.style.display = show ? 'none' : 'inline';
      if (eyeHide) eyeHide.style.display = show ? 'inline' : 'none';
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (loginError) loginError.textContent = '';
      const email = normalizeEmail(emailInput?.value);
      const pw = passwordInput?.value || '';
      if (loginBtn) loginBtn.disabled = true;
      try {
        await adapter.auth.signIn(email, pw);
      } catch (err) {
        if (loginError) {
          loginError.textContent =
            err?.code === 'auth/invalid-credential'
              ? 'Invalid email or password.'
              : err?.message || 'Login failed. Please try again.';
        }
      } finally {
        if (loginBtn) loginBtn.disabled = false;
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      cleanupSubscriptions();
      state.access = null;
      await adapter.auth.signOut();
      showView('login');
    });
  }

  if (tabsNav) {
    tabsNav.querySelectorAll('.ws-tab').forEach((btn) => {
      btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
    });
  }

  [addMemberBtn, rosterAddBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => openMemberDialog(null));
  });
  [addDeptBtn, deptsAddBtn, overviewManageDeptsBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => openDeptDialog(null));
  });

  [rosterSearch, rosterDeptFilter, rosterRoleFilter].forEach((el) => {
    if (el) el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', renderRoster);
  });

  [memberDlgClose, memberCancelBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => closeDialog(memberDlg));
  });
  [deptDlgClose, deptCancelBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => closeDialog(deptDlg));
  });

  if (memberForm) memberForm.addEventListener('submit', handleSaveMember);
  if (mRemoveBtn) mRemoveBtn.addEventListener('click', handleRemoveMember);
  if (mResetPwBtn) {
    mResetPwBtn.addEventListener('click', async () => {
      if (!state.editingMemberEmail || !adapter.auth?.sendPasswordReset) return;
      try {
        await adapter.auth.sendPasswordReset(state.editingMemberEmail);
        setFormMsg(memberFormMsg, `Password reset email sent to ${state.editingMemberEmail}.`, true);
      } catch (err) {
        setFormMsg(memberFormMsg, err?.message || 'Could not send reset email.');
      }
    });
  }
  if (deptForm) deptForm.addEventListener('submit', handleSaveDept);

  if (createTaskBtn) createTaskBtn.addEventListener('click', () => openTaskDialog(null));
  if (tasksExportBtn) tasksExportBtn.addEventListener('click', handleExportTasksCsv);
  [taskSearch, taskDeptFilter, taskStatusFilter, taskPriorityFilter].forEach((el) => {
    if (el) el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', renderTasks);
  });
  if (taskMineBtn) {
    taskMineBtn.addEventListener('click', () => {
      state.onlyMyTasks = !state.onlyMyTasks;
      taskMineBtn.classList.toggle('is-toggled', state.onlyMyTasks);
      taskMineBtn.setAttribute('aria-pressed', String(state.onlyMyTasks));
      renderTasks();
    });
  }
  if (tDept) {
    tDept.addEventListener('change', () => {
      const checkedEmails = Array.from(tAssigneesGrid?.querySelectorAll('input[type="checkbox"]:checked') || []).map(
        (cb) => cb.value
      );
      populateTaskAssigneeCheckboxes(tDept.value, checkedEmails);
    });
  }
  [taskDlgClose, taskCancelBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => closeDialog(taskDlg));
  });
  if (taskForm) taskForm.addEventListener('submit', handleSaveTask);
  if (tDeleteBtn) tDeleteBtn.addEventListener('click', handleDeleteTask);

  if (scheduleMeetingBtn) scheduleMeetingBtn.addEventListener('click', () => openMeetingDialog(null));
  if (calPrevBtn) {
    calPrevBtn.addEventListener('click', () => {
      state.calendarMonth = shiftMonthKey(state.calendarMonth, -1);
      renderCalendarAndMeetings();
    });
  }
  if (calNextBtn) {
    calNextBtn.addEventListener('click', () => {
      state.calendarMonth = shiftMonthKey(state.calendarMonth, 1);
      renderCalendarAndMeetings();
    });
  }
  if (calTodayBtn) {
    calTodayBtn.addEventListener('click', () => {
      const today = getTodayIso();
      state.calendarMonth = getMonthKey(today);
      state.selectedDate = today;
      renderCalendarAndMeetings();
    });
  }
  if (mtScope) mtScope.addEventListener('change', syncMeetingScopeVisibility);
  [meetingDlgClose, meetingCancelBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => closeDialog(meetingDlg));
  });
  if (meetingForm) meetingForm.addEventListener('submit', handleSaveMeeting);
  if (mtDeleteBtn) mtDeleteBtn.addEventListener('click', handleDeleteMeeting);

  if (notifBtn) {
    notifBtn.addEventListener('click', () => {
      state.notifOpen = !state.notifOpen;
      if (notifPanel) notifPanel.style.display = state.notifOpen ? 'block' : 'none';
      notifBtn.setAttribute('aria-expanded', String(state.notifOpen));
    });
  }
  if (notifClose) {
    notifClose.addEventListener('click', () => {
      state.notifOpen = false;
      if (notifPanel) notifPanel.style.display = 'none';
      if (notifBtn) notifBtn.setAttribute('aria-expanded', 'false');
    });
  }
  if (exportSummaryBtn) exportSummaryBtn.addEventListener('click', handleExportSummaryCsv);
  [attendanceDlgClose, attendanceDoneBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => closeDialog(attendanceDlg));
  });
  if (attendanceExportBtn) {
    attendanceExportBtn.addEventListener('click', () => {
      if (!state.attendanceMeeting) return;
      const csv = attendanceToCsv(state.attendanceMeeting, state.attendanceRows);
      downloadCsvFile(`nydc-attendance-${state.attendanceMeeting.roomId}.csv`, csv);
    });
  }

  if (prAddBtn) prAddBtn.addEventListener('click', () => openPrLeadDialog(null));
  if (prExportBtn) {
    prExportBtn.addEventListener('click', () => {
      downloadCsvFile(`nydc-pr-outreach-${getTodayIso()}.csv`, leadsToCsv(getFilteredPrLeads()));
    });
  }
  [prSearch, prCatFilter, prStageFilter, prAssigneeFilter].forEach((el) => {
    if (el) el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', renderPrOutreach);
  });
  if (prMineBtn) {
    prMineBtn.addEventListener('click', () => {
      state.onlyMyLeads = !state.onlyMyLeads;
      prMineBtn.classList.toggle('is-toggled', state.onlyMyLeads);
      prMineBtn.setAttribute('aria-pressed', String(state.onlyMyLeads));
      renderPrOutreach();
    });
  }
  [prLeadClose, prLeadCancel].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => closeDialog(prLeadDlg));
  });
  if (prLeadForm) prLeadForm.addEventListener('submit', handleSavePrLead);
  if (plDeleteBtn) plDeleteBtn.addEventListener('click', handleDeletePrLead);

  showLoading('Checking active session...');
  adapter.auth.onAuthChange((user) => {
    enterWorkspaceForUser(user);
  });
}
