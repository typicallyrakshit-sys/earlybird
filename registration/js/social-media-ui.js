/**
 * NYDC 2.0 Social Media Content Calendar — Interactive UI Controller
 * Accepts an injected adapter ({ auth, store, resolveAccess }) for clean browser & Vitest execution.
 */
import {
  DEF_DATES,
  KEY_DATE_LABELS,
  WEEKDAYS,
  HOLIDAYS,
  dayNumber,
  isoFromDay,
  weekdayIndex,
  areDatesInOrder,
  getCountdownText,
  formatMonthLabel,
  mergeItems,
  getKnownAssignees,
  parseAssignees,
  getItemAssignees,
  formatAssignees,
  canEditItemStatus,
  isAssignedToUser,
  normalizeEmailList,
  normalizeTeamConfig,
  itemsToCsv
} from './social-calendar-data.js';

function createEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function openDialog(dlg) {
  if (!dlg) return;
  dlg.returnValue = '';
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

export function initSocialMediaApp(adapter) {
  const $ = (id) => document.getElementById(id);

  const loginSection = $('login-section');
  const loadingSection = $('loading-section');
  const dashboardSection = $('sm-dashboard');
  const loginForm = $('sm-login-form');
  const loginEmailInput = $('sm-email');
  const loginPasswordInput = $('sm-password');
  const loginBtn = $('login-btn');
  const loginError = $('login-error');
  const pwToggle = $('sm-pw-toggle');
  const eyeShow = $('eye-show');
  const eyeHide = $('eye-hide');
  const loadingText = $('loading-text');
  const spinner = loadingSection?.querySelector('.spinner');

  const roleBadge = $('role-badge');
  const userEmailLabel = $('user-email-label');
  const countEl = $('count');
  const manageTeamBtn = $('manage-team-btn');
  const exportCsvBtn = $('export-csv-btn');
  const adminNavBtn = $('admin-nav-btn');
  const logoutBtn = $('sm-logout-btn');

  const datesBar = $('dates');
  const datesModePill = $('dates-mode-pill');
  const searchInput = $('q');
  const typeFilter = $('ft');
  const statusFilter = $('fs');
  const assigneeFilter = $('fi');
  const myTasksBtn = $('my-tasks-btn');
  const monthsNav = $('months');
  const noteEl = $('note');
  const titleEl = $('title');
  const statsEl = $('stats');
  const progressPctEl = $('progress-pct');
  const progressFillEl = $('progress-fill');
  const gridEl = $('grid');

  const dlg = $('dlg');
  const dlgHeading = $('dlg-heading');
  const dlgCloseX = $('dlg-close-x');
  const dlgForm = $('dlg-form');
  const eT = $('eT');
  const eY = $('eY');
  const eD = $('eD');
  const eI = $('eI');
  const eIAddBtn = $('eI-add-btn');
  const eIInputRow = $('eI-input-row');
  const eIChips = $('eI-chips');
  const eIPicker = $('eI-picker');
  const eICount = $('eI-count');
  const eS = $('eS');
  const eN = $('eN');
  const namesList = $('names');
  const dlgMeta = $('dlg-meta');
  const dlgSaveBtn = $('dlg-save-btn');
  const dlgDelBtn = $('dlg-del-btn');

  const teamDlg = $('team-dlg');
  const teamCloseX = $('team-close-x');
  const teamForm = $('team-form');
  const cfgFounders = $('cfg-founders');
  const cfgHeads = $('cfg-heads');
  const cfgMembersList = $('cfg-members-list');
  const addMemberRowBtn = $('add-member-row-btn');
  const newMemberName = $('new-member-name');
  const newMemberEmail = $('new-member-email');
  const newMemberPassword = $('new-member-password');
  const newMemberRole = $('new-member-role');
  const newMemberPwToggle = $('new-member-pw-toggle');
  const createMemberBtn = $('create-member-btn');
  const createMemberStatus = $('create-member-status');

  let state = {
    access: null,
    dates: { ...DEF_DATES },
    saved: {},
    teamConfig: normalizeTeamConfig({}),
    month: '2026-12',
    onlyMine: false,
    editingItem: null,
    editingAssignees: [],
    ready: false,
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
      loadingText.classList.toggle('sm-error-text', isError);
    }
    if (spinner) spinner.style.display = isError ? 'none' : 'block';
    showView('loading');
  }

  function setNote(msg, isWarn = false) {
    if (!noteEl) return;
    noteEl.textContent = msg;
    noteEl.classList.toggle('is-warn', Boolean(isWarn));
  }

  function buildKeyDateInputs() {
    if (!datesBar) return;
    datesBar.replaceChildren();
    Object.keys(KEY_DATE_LABELS).forEach((key) => {
      const label = createEl('label', 'sm-field', KEY_DATE_LABELS[key]);
      const input = createEl('input', 'sm-input');
      input.type = 'date';
      input.id = 'k-' + key;
      input.disabled = true;
      input.value = state.dates[key];
      input.addEventListener('change', async () => {
        if (!state.access?.isEditor) return;
        if (!/^202[6-8]-\d{2}-\d{2}$/.test(input.value)) return;
        const nextDates = { ...state.dates, [key]: input.value };
        state.dates = nextDates;
        render();
        try {
          await adapter.store.saveDates(nextDates);
          setNote('Live: key milestone dates saved for the team.');
        } catch (err) {
          setNote('Could not save key date change. Check your access and try again.', true);
        }
      });
      label.append(input);
      datesBar.append(label);
    });
    const warn = createEl('strong', 'sm-warn');
    warn.id = 'warn';
    datesBar.append(warn);
  }

  function syncRoleUI() {
    const access = state.access;
    if (!access) return;

    if (roleBadge) {
      roleBadge.textContent = access.roleLabel;
      roleBadge.className = `sm-role-badge role-${access.role}`;
    }
    if (userEmailLabel) {
      userEmailLabel.textContent = access.displayName && access.displayName !== access.email
        ? `${access.displayName} · ${access.email}`
        : access.email;
    }

    if (manageTeamBtn) manageTeamBtn.style.display = access.canManageAccess ? 'inline-flex' : 'none';
    if (adminNavBtn) adminNavBtn.style.display = access.role === 'admin' ? 'inline-flex' : 'none';
    if (datesModePill) datesModePill.style.display = access.isEditor ? 'none' : 'inline-flex';
    if (myTasksBtn) myTasksBtn.style.display = 'inline-flex';

    Object.keys(KEY_DATE_LABELS).forEach((key) => {
      const inp = $('k-' + key);
      if (inp) inp.disabled = !access.isEditor || !state.ready;
    });
  }

  function getAllKnownAssignees() {
    return getKnownAssignees(mergeItems(state.dates, state.saved), state.teamConfig);
  }

  function renderAssigneeEditor(isEditor) {
    const selected = state.editingAssignees || [];
    if (eICount) {
      eICount.textContent = selected.length === 1 ? '1 selected' : `${selected.length} selected`;
    }
    if (eIInputRow) {
      eIInputRow.style.display = isEditor ? 'flex' : 'none';
    }
    if (eIChips) {
      eIChips.replaceChildren();
      if (selected.length === 0) {
        const empty = createEl('span', 'sm-helper-text', 'Unassigned');
        eIChips.append(empty);
      } else {
        selected.forEach((name) => {
          const chip = createEl('span', 'sm-chip', name);
          if (isEditor) {
            const rm = createEl('button', 'sm-chip-remove', '×');
            rm.type = 'button';
            rm.setAttribute('aria-label', `Remove ${name}`);
            rm.addEventListener('click', () => {
              state.editingAssignees = state.editingAssignees.filter(
                (n) => n.toLowerCase() !== name.toLowerCase()
              );
              renderAssigneeEditor(true);
            });
            chip.append(rm);
          }
          eIChips.append(chip);
        });
      }
    }
    if (eIPicker) {
      eIPicker.replaceChildren();
      if (isEditor) {
        const selectedKeys = new Set(selected.map((n) => n.toLowerCase()));
        const known = getAllKnownAssignees();
        known.forEach((name) => {
          const isSel = selectedKeys.has(name.toLowerCase());
          const pill = createEl('button', `sm-picker-pill${isSel ? ' is-selected' : ''}`, name);
          pill.type = 'button';
          pill.setAttribute('aria-pressed', String(isSel));
          pill.addEventListener('click', () => {
            if (isSel) {
              state.editingAssignees = state.editingAssignees.filter(
                (n) => n.toLowerCase() !== name.toLowerCase()
              );
            } else {
              state.editingAssignees = parseAssignees([...state.editingAssignees, name]);
            }
            renderAssigneeEditor(true);
          });
          eIPicker.append(pill);
        });
      }
    }
  }

  function addAssigneesFromInput() {
    if (!eI || !state.access?.isEditor) return;
    const incoming = parseAssignees(eI.value);
    if (!incoming.length) return;
    state.editingAssignees = parseAssignees([...state.editingAssignees, ...incoming]);
    eI.value = '';
    renderAssigneeEditor(true);
  }

  function openItemDialog(item) {
    if (!state.access || !state.ready) {
      setNote('Still connecting to the calendar. Please wait a moment.', true);
      return;
    }

    state.editingItem = item;
    state.editingAssignees = getItemAssignees(item);
    const isEditor = state.access.isEditor;
    const canStatus = canEditItemStatus(state.access, item);

    if (dlgHeading) {
      if (item.custom) dlgHeading.textContent = 'Add Content Item';
      else if (isEditor) dlgHeading.textContent = 'Edit & Assign Item';
      else if (canStatus) dlgHeading.textContent = 'Update Assigned Task';
      else dlgHeading.textContent = 'View Content Item';
    }

    eT.value = item.title || '';
    eY.value = item.type || 'Post';
    eD.value = item.date || `${state.month}-01`;
    eI.value = '';
    eS.value = item.status || 'Not completed';
    if (eN) eN.value = item.notes || '';

    // Strict field-level locks by role
    eT.disabled = !isEditor;
    eY.disabled = !isEditor;
    eD.disabled = !isEditor;
    eI.disabled = !isEditor;
    eS.disabled = !canStatus;
    if (eN) eN.disabled = !canStatus;
    renderAssigneeEditor(isEditor);

    if (dlgSaveBtn) {
      dlgSaveBtn.style.display = canStatus ? 'inline-flex' : 'none';
      dlgSaveBtn.textContent = isEditor ? 'Save' : 'Update Status';
    }
    if (dlgDelBtn) {
      dlgDelBtn.style.display = isEditor && !item.custom ? 'inline-flex' : 'none';
    }

    if (dlgMeta) {
      if (item.updatedBy) {
        const when = item.updatedAt ? ` on ${new Date(item.updatedAt).toLocaleString('en-IN')}` : '';
        dlgMeta.textContent = `Last updated by ${item.updatedBy}${when}`;
        dlgMeta.style.display = 'block';
      } else if (!isEditor && !canStatus) {
        dlgMeta.textContent = 'View-only mode: only the assigned member, SM Dept. Head, or Founder can edit this item.';
        dlgMeta.style.display = 'block';
      } else {
        dlgMeta.style.display = 'none';
      }
    }

    openDialog(dlg);
  }

  async function handleItemFormSubmit(action) {
    const item = state.editingItem;
    if (!item || !state.access) return;

    if (action === 'cancel') {
      closeDialog(dlg);
      return;
    }

    const isEditor = state.access.isEditor;
    const canStatus = canEditItemStatus(state.access, item);
    if (!canStatus) {
      closeDialog(dlg);
      return;
    }

    if (action === 'del' && !isEditor) {
      closeDialog(dlg);
      return;
    }

    const nowIso = new Date().toISOString();
    let patch;

    if (isEditor) {
      const mergedAssignees = parseAssignees([...(state.editingAssignees || []), ...parseAssignees(eI.value)]);
      patch = {
        ...(state.saved[item.id] || {}),
        id: item.id,
        assignees: mergedAssignees,
        intern: formatAssignees(mergedAssignees),
        status: eS.value,
        notes: eN ? eN.value.trim() : '',
        updatedBy: state.access.email,
        updatedByRole: state.access.role,
        updatedAt: nowIso
      };
      if (item.custom) patch.custom = true;
      [
        ['title', eT.value.trim()],
        ['type', eY.value],
        ['date', eD.value]
      ].forEach(([k, val]) => {
        if (item.custom || val !== item[k]) patch[k] = val;
      });
      if (action === 'del') patch.deleted = true;
    } else {
      // Team member can only update status and notes on their assigned work
      patch = {
        ...(state.saved[item.id] || {}),
        id: item.id,
        status: eS.value,
        notes: eN ? eN.value.trim() : '',
        updatedBy: state.access.email,
        updatedByRole: state.access.role,
        updatedAt: nowIso
      };
    }

    state.saved = { ...state.saved, [patch.id]: patch };
    closeDialog(dlg);
    render();

    try {
      await adapter.store.saveItem(patch.id, patch);
      setNote(action === 'del' ? 'Item removed for the team.' : 'Live: last change saved for everyone.');
    } catch (err) {
      setNote('That change did not save. Check your access, then try again.', true);
    }
  }

  function setMemberStatus(msg, tone = 'success') {
    if (!createMemberStatus) return;
    if (!msg) {
      createMemberStatus.style.display = 'none';
      createMemberStatus.textContent = '';
      return;
    }
    createMemberStatus.textContent = msg;
    createMemberStatus.className = `sm-inline-msg is-${tone}`;
    createMemberStatus.style.display = 'block';
  }

  function appendMemberRow(email = '', name = '') {
    if (!cfgMembersList) return;
    const row = createEl('div', 'sm-member-row');
    const emailInp = createEl('input', 'sm-input');
    emailInp.type = 'email';
    emailInp.placeholder = 'member@nydc.com';
    emailInp.value = email;
    emailInp.dataset.field = 'email';

    const nameInp = createEl('input', 'sm-input');
    nameInp.type = 'text';
    nameInp.placeholder = 'Display name (e.g. Aryan Kumar)';
    nameInp.value = name;
    nameInp.dataset.field = 'name';

    const resetBtn = createEl('button', 'sm-btn sm-btn-ghost', 'Reset PW');
    resetBtn.type = 'button';
    resetBtn.title = 'Send Firebase password reset email';
    resetBtn.addEventListener('click', async () => {
      const targetEmail = emailInp.value.trim().toLowerCase();
      if (!targetEmail || !targetEmail.includes('@')) {
        setMemberStatus('Enter a valid email before sending a password reset link.', 'error');
        return;
      }
      if (typeof adapter.auth.sendPasswordReset !== 'function') {
        setMemberStatus('Password reset is unavailable in this environment.', 'error');
        return;
      }
      resetBtn.disabled = true;
      try {
        await adapter.auth.sendPasswordReset(targetEmail);
        setMemberStatus(`Password reset email sent to ${targetEmail}.`, 'success');
      } catch (err) {
        setMemberStatus(`Could not send reset email (${err?.code || 'error'}).`, 'error');
      } finally {
        resetBtn.disabled = false;
      }
    });

    const removeBtn = createEl('button', 'sm-btn sm-btn-danger', 'Remove');
    removeBtn.type = 'button';
    removeBtn.addEventListener('click', () => row.remove());

    row.append(emailInp, nameInp, resetBtn, removeBtn);
    cfgMembersList.append(row);
  }

  function syncTeamDialogFields() {
    const cfg = normalizeTeamConfig(state.teamConfig);
    if (cfgFounders) cfgFounders.value = cfg.founderEmails.join(', ');
    if (cfgHeads) cfgHeads.value = cfg.headEmails.join(', ');
    if (cfgMembersList) {
      cfgMembersList.replaceChildren();
      if (cfg.members.length === 0) {
        appendMemberRow('', '');
      } else {
        cfg.members.forEach((m) => appendMemberRow(m.email, m.name));
      }
    }
  }

  function openTeamDialog() {
    if (!state.access?.canManageAccess) return;
    setMemberStatus('');
    syncTeamDialogFields();
    openDialog(teamDlg);
  }

  async function handleCreateMemberAccount() {
    if (!state.access?.canManageAccess) return;
    const name = (newMemberName?.value || '').trim();
    const email = (newMemberEmail?.value || '').trim().toLowerCase();
    const password = newMemberPassword?.value || '';
    const role = newMemberRole?.value || 'sm_member';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMemberStatus('Please enter a valid email address.', 'error');
      return;
    }
    if (password.length < 6) {
      setMemberStatus('Password must be at least 6 characters (Firebase requirement).', 'error');
      return;
    }
    if (typeof adapter.auth.createMemberAccount !== 'function') {
      setMemberStatus('Account creation is not configured in this view.', 'error');
      return;
    }

    if (createMemberBtn) {
      createMemberBtn.disabled = true;
      createMemberBtn.textContent = 'Creating…';
    }
    setMemberStatus('Creating Firebase Auth account & updating access list…', 'warn');

    try {
      const result = await adapter.auth.createMemberAccount(email, password);

      // Build updated config preserving existing entries from both dialog inputs and state
      const currentFounderEmails = normalizeEmailList((cfgFounders?.value || '').split(','));
      const currentHeadEmails = normalizeEmailList((cfgHeads?.value || '').split(','));
      const membersMap = new Map();

      cfgMembersList?.querySelectorAll('.sm-member-row').forEach((row) => {
        const mEmail = (row.querySelector('[data-field="email"]')?.value || '').trim().toLowerCase();
        const mName = (row.querySelector('[data-field="name"]')?.value || '').trim();
        if (mEmail) membersMap.set(mEmail, { email: mEmail, name: mName });
      });

      // Ensure new email is recorded with its display name
      const prevMember = membersMap.get(email);
      if (role === 'sm_member' || name || prevMember) {
        membersMap.set(email, { email, name: name || prevMember?.name || '' });
      }

      const nextFounders = role === 'founder'
        ? normalizeEmailList([...currentFounderEmails, email])
        : currentFounderEmails;
      const nextHeads = role === 'sm_head'
        ? normalizeEmailList([...currentHeadEmails, email])
        : currentHeadEmails;
      const nextMembers = Array.from(membersMap.values());

      const nextConfig = {
        founderEmails: nextFounders,
        headEmails: nextHeads,
        memberEmails: nextMembers.map((m) => m.email),
        members: nextMembers,
        updatedBy: state.access.email,
        updatedAt: new Date().toISOString()
      };

      await adapter.store.saveTeamConfig(nextConfig);
      state.teamConfig = normalizeTeamConfig(nextConfig);
      syncTeamDialogFields();
      render();

      if (newMemberName) newMemberName.value = '';
      if (newMemberEmail) newMemberEmail.value = '';
      if (newMemberPassword) newMemberPassword.value = '';

      if (result?.alreadyExists) {
        setMemberStatus(
          `${email} already existed in Firebase Auth. Portal access has been granted (existing password unchanged — use "Reset PW" if needed).`,
          'warn'
        );
      } else {
        setMemberStatus(
          `Account created for ${name ? `${name} (${email})` : email}. They can sign in now with the password you set.`,
          'success'
        );
      }
      setNote(`Team updated: ${email} can now access the Social Media portal.`);
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/weak-password') {
        setMemberStatus('Password is too weak. Use at least 6 characters.', 'error');
      } else if (code === 'auth/invalid-email') {
        setMemberStatus('Invalid email address format.', 'error');
      } else {
        setMemberStatus(`Could not create account (${code || err?.message || 'unknown error'}).`, 'error');
      }
    } finally {
      if (createMemberBtn) {
        createMemberBtn.disabled = false;
        createMemberBtn.textContent = '+ Create & Grant Access';
      }
    }
  }

  async function handleTeamFormSubmit(action) {
    if (action === 'cancel' || !state.access?.canManageAccess) {
      closeDialog(teamDlg);
      return;
    }

    const founderEmails = normalizeEmailList((cfgFounders?.value || '').split(','));
    const headEmails = normalizeEmailList((cfgHeads?.value || '').split(','));
    const members = [];
    const seen = new Set();

    cfgMembersList?.querySelectorAll('.sm-member-row').forEach((row) => {
      const email = (row.querySelector('[data-field="email"]')?.value || '').trim().toLowerCase();
      const name = (row.querySelector('[data-field="name"]')?.value || '').trim();
      if (email && !seen.has(email)) {
        seen.add(email);
        members.push({ email, name });
      }
    });

    const nextConfig = {
      founderEmails,
      headEmails,
      memberEmails: members.map((m) => m.email),
      members,
      updatedBy: state.access.email,
      updatedAt: new Date().toISOString()
    };

    try {
      await adapter.store.saveTeamConfig(nextConfig);
      state.teamConfig = normalizeTeamConfig(nextConfig);
      closeDialog(teamDlg);
      render();
      setNote('Social Media department access list updated.');
    } catch (err) {
      setNote('Could not save team access list. Check Firestore permissions.', true);
    }
  }

  function render() {
    if (!gridEl) return;
    const allItems = mergeItems(state.dates, state.saved);
    const assignees = getKnownAssignees(allItems, state.teamConfig);

    // Populate assignee filter & datalist while preserving selected value
    const prevAssignee = assigneeFilter?.value || '';
    if (assigneeFilter) {
      assigneeFilter.replaceChildren(
        new Option('All team members', ''),
        new Option('Unassigned', '-'),
        ...assignees.map((name) => new Option(name, name))
      );
      assigneeFilter.value = prevAssignee;
    }
    if (namesList) {
      namesList.replaceChildren(...assignees.map((name) => new Option(name)));
    }

    // Month buttons
    const months = Array.from(new Set(allItems.map((x) => x.date.slice(0, 7)))).sort();
    if (months.length && !months.includes(state.month)) {
      state.month = months[0];
    }
    if (monthsNav) {
      monthsNav.replaceChildren(
        ...months.map((m) => {
          const count = allItems.filter((x) => x.date.startsWith(m)).length;
          const btn = createEl('button', 'sm-btn sm-month-btn');
          btn.type = 'button';
          btn.setAttribute('aria-pressed', String(m === state.month));
          btn.append(document.createTextNode(formatMonthLabel(m) + ' '));
          btn.append(createEl('span', 'sm-month-count', `(${count})`));
          btn.addEventListener('click', () => {
            state.month = m;
            render();
          });
          return btn;
        })
      );
    }

    if (titleEl) titleEl.textContent = formatMonthLabel(state.month);

    const inMonth = allItems.filter((x) => x.date.startsWith(state.month));
    const countStatus = (s) => inMonth.filter((x) => x.status === s).length;
    const completed = countStatus('Completed');
    const delayed = countStatus('Delayed');
    const pending = countStatus('Not completed');
    const pct = inMonth.length ? Math.round((completed / inMonth.length) * 100) : 0;

    if (statsEl) {
      statsEl.textContent = `${inMonth.length} items: ${completed} completed, ${delayed} delayed, ${pending} not completed.`;
    }
    if (progressPctEl) progressPctEl.textContent = `${pct}%`;
    if (progressFillEl) progressFillEl.style.width = `${pct}%`;

    // Active filters
    const q = (searchInput?.value || '').toLowerCase().trim();
    const typeVal = typeFilter?.value || '';
    const statusVal = statusFilter?.value || '';
    const whoVal = assigneeFilter?.value || '';

    const visibleItems = inMonth.filter((item) => {
      const itemAssignees = getItemAssignees(item);
      const assignedText = formatAssignees(itemAssignees);
      const hay = `${item.title} ${assignedText} ${item.notes || ''}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (typeVal && item.type !== typeVal) return false;
      if (statusVal && item.status !== statusVal) return false;
      if (whoVal) {
        if (whoVal === '-') {
          if (itemAssignees.length > 0) return false;
        } else if (!itemAssignees.some((n) => n.toLowerCase() === whoVal.toLowerCase())) {
          return false;
        }
      }
      if (state.onlyMine && !isAssignedToUser(item, state.access)) return false;
      return true;
    });

    // Build grid
    const firstDay = dayNumber(state.month + '-01');
    const nodes = WEEKDAYS.map((wd) => createEl('div', 'sm-wd', wd));
    for (let i = 0; i < weekdayIndex(firstDay); i++) {
      nodes.push(createEl('div', 'sm-blank'));
    }

    const isEditor = Boolean(state.access?.isEditor);
    for (let n = firstDay; isoFromDay(n).startsWith(state.month); n++) {
      const d = isoFromDay(n);
      const dayItems = visibleItems.filter((x) => x.date === d);
      const dayHols = HOLIDAYS.filter((h) => h.d === d);
      const dayKeys = Object.keys(KEY_DATE_LABELS).filter(
        (k) => state.dates[k] === d || (k === 'event' && isoFromDay(n - 1) === state.dates[k])
      );

      const box = createEl(
        'div',
        'sm-day' +
          (dayKeys.length ? ' key' : '') +
          (dayItems.length || dayHols.length || dayKeys.length ? '' : ' empty')
      );

      const top = createEl('div', 'sm-day-num');
      top.append(createEl('span', '', `${Number(d.slice(8))} ${WEEKDAYS[weekdayIndex(n)]}`));

      if (isEditor) {
        const addBtn = createEl('button', 'sm-add-btn', '+');
        addBtn.type = 'button';
        addBtn.setAttribute('aria-label', `Add content on ${d}`);
        addBtn.addEventListener('click', () =>
          openItemDialog({
            id: `c-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            custom: true,
            date: d,
            type: 'Post',
            title: '',
            intern: '',
            status: 'Not completed',
            notes: ''
          })
        );
        top.append(addBtn);
      }

      box.append(top);
      dayKeys.forEach((k) => {
        box.append(createEl('div', 'sm-hol', k === 'event' ? 'NYDC 2.0 event' : KEY_DATE_LABELS[k]));
      });
      dayHols.forEach((h) => {
        box.append(createEl('div', 'sm-hol', h.n));
      });
      dayItems.forEach((item) => {
        const mine = isAssignedToUser(item, state.access);
        const btn = createEl(
          'button',
          `sm-item ${item.type}${item.status === 'Completed' ? ' done' : item.status === 'Delayed' ? ' late' : ''}${mine ? ' is-mine' : ''}`
        );
        btn.type = 'button';
        btn.dataset.itemId = item.id;
        const assignedText = formatAssignees(getItemAssignees(item));
        btn.append(createEl('small', '', item.type + (assignedText ? ` · ${assignedText}` : '')));
        btn.append(document.createTextNode(item.title));
        btn.addEventListener('click', () => openItemDialog(item));
        box.append(btn);
      });

      nodes.push(box);
    }

    if (visibleItems.length === 0 && (q || typeVal || statusVal || whoVal || state.onlyMine)) {
      nodes.push(createEl('div', 'sm-empty-state', 'No content items match the current filters for this month.'));
    }

    gridEl.replaceChildren(...nodes);

    if (countEl) {
      countEl.textContent = getCountdownText(state.dates.event);
    }

    Object.keys(KEY_DATE_LABELS).forEach((key) => {
      const inp = $('k-' + key);
      if (inp && inp !== document.activeElement) {
        inp.value = state.dates[key];
      }
      if (inp) {
        inp.disabled = !isEditor || !state.ready;
      }
    });

    const warnEl = $('warn');
    if (warnEl) {
      warnEl.textContent = areDatesInOrder(state.dates) ? '' : 'Check the key dates: they are out of order.';
    }
  }

  function exportCsv() {
    const allItems = mergeItems(state.dates, state.saved);
    const csv = itemsToCsv(allItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'NYDC2_Social_Media_Content_Calendar.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function subscribeCalendarData() {
    cleanupSubscriptions();
    let gotDates = false;
    let gotItems = false;

    const markReady = () => {
      if (gotDates && gotItems && !state.ready) {
        state.ready = true;
        syncRoleUI();
        setNote(
          state.access?.isEditor
            ? 'Live: changes you make appear immediately for the entire Social Media team.'
            : 'Live view: click any task assigned to you to update its status or add a link.'
        );
        render();
      }
    };

    const onErr = () => {
      setNote('Could not sync the calendar from Firestore. Check rules/connection and refresh.', true);
    };

    state.unsubs.push(
      adapter.store.subscribeDates((datesData) => {
        if (datesData) state.dates = { ...DEF_DATES, ...datesData };
        gotDates = true;
        markReady();
        if (state.ready) render();
      }, onErr)
    );

    state.unsubs.push(
      adapter.store.subscribeItems((itemsMap) => {
        state.saved = itemsMap || {};
        gotItems = true;
        markReady();
        if (state.ready) render();
      }, onErr)
    );
  }

  // Event bindings
  buildKeyDateInputs();

  if (pwToggle && loginPasswordInput) {
    pwToggle.addEventListener('click', () => {
      const hidden = loginPasswordInput.type === 'password';
      loginPasswordInput.type = hidden ? 'text' : 'password';
      if (eyeShow) eyeShow.style.display = hidden ? 'none' : '';
      if (eyeHide) eyeHide.style.display = hidden ? '' : 'none';
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (loginError) loginError.textContent = '';
      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = 'Verifying…';
      }
      try {
        await adapter.auth.signIn(loginEmailInput.value.trim(), loginPasswordInput.value);
      } catch (err) {
        if (loginError) {
          loginError.textContent =
            err?.code === 'auth/invalid-credential' ||
            err?.code === 'auth/wrong-password' ||
            err?.code === 'auth/user-not-found'
              ? 'Incorrect department email or password.'
              : `Login failed${err?.code ? ` (${err.code})` : ''}. Please verify your credentials and try again.`;
        }
      } finally {
        if (loginBtn) {
          loginBtn.disabled = false;
          loginBtn.textContent = 'Authorize Entry →';
        }
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => adapter.auth.signOut());
  }

  if (manageTeamBtn) {
    manageTeamBtn.addEventListener('click', openTeamDialog);
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', exportCsv);
  }

  if (myTasksBtn) {
    myTasksBtn.addEventListener('click', () => {
      state.onlyMine = !state.onlyMine;
      myTasksBtn.setAttribute('aria-pressed', String(state.onlyMine));
      render();
    });
  }

  [searchInput, typeFilter, statusFilter, assigneeFilter].forEach((node) => {
    if (node) node.addEventListener('input', render);
  });

  if (dlgForm) {
    dlgForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const action = e.submitter?.value || 'save';
      handleItemFormSubmit(action);
    });
  }
  if (dlgCloseX) dlgCloseX.addEventListener('click', () => closeDialog(dlg));
  if (eIAddBtn) eIAddBtn.addEventListener('click', addAssigneesFromInput);
  if (eI) {
    eI.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addAssigneesFromInput();
      }
    });
  }

  if (teamForm) {
    teamForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const action = e.submitter?.value || 'save';
      handleTeamFormSubmit(action);
    });
  }
  if (teamCloseX) teamCloseX.addEventListener('click', () => closeDialog(teamDlg));
  if (addMemberRowBtn) addMemberRowBtn.addEventListener('click', () => appendMemberRow('', ''));
  if (createMemberBtn) createMemberBtn.addEventListener('click', handleCreateMemberAccount);
  if (newMemberPwToggle && newMemberPassword) {
    newMemberPwToggle.addEventListener('click', () => {
      newMemberPassword.type = newMemberPassword.type === 'password' ? 'text' : 'password';
    });
  }

  // Auth state subscription
  let authResolved = false;
  const fallbackTimer = setTimeout(() => {
    if (!authResolved) showView('login');
  }, 5000);

  const authUnsub = adapter.auth.onAuthChange(async (user) => {
    authResolved = true;
    clearTimeout(fallbackTimer);

    if (!user) {
      cleanupSubscriptions();
      state.access = null;
      state.ready = false;
      state.onlyMine = false;
      if (myTasksBtn) myTasksBtn.setAttribute('aria-pressed', 'false');
      showView('login');
      return;
    }

    showLoading('Verifying Social Media department access...');
    try {
      const { access, teamConfig } = await adapter.resolveAccess(user.email);
      if (!access.authorized) {
        cleanupSubscriptions();
        showLoading('Access Denied: Your account is not authorized for the Social Media department portal.', true);
        if (loginError) {
          loginError.textContent = 'Access denied. Use authorized Social Media department credentials.';
        }
        await adapter.auth.signOut();
        return;
      }

      state.access = access;
      state.teamConfig = normalizeTeamConfig(teamConfig);
      state.ready = false;
      syncRoleUI();
      render();
      showView('dashboard');
      setNote('Connecting to shared calendar…');
      subscribeCalendarData();
    } catch (err) {
      cleanupSubscriptions();
      showLoading('Unable to verify permissions. Please try again.', true);
    }
  });

  return {
    getState: () => state,
    destroy: () => {
      clearTimeout(fallbackTimer);
      cleanupSubscriptions();
      if (typeof authUnsub === 'function') authUnsub();
    }
  };
}
