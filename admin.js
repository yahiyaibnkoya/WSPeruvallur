/**
 * Halava 3.0 – Admin Panel Client Application
 * Uses server-side HttpOnly session auth and live two-way sync with Google Sheets.
 */

const UNITS = [
    'Parambil Peedika',
    'Velimukku',
    'Kadappadi',
    'Mathamkulam',
    'Super Bazar'
];

const state = {
    authenticated: false,
    registrations: [],
    status: 'OPEN',
    stats: null,
    syncTimerId: null,
    isSyncing: false,
    pendingDeleteId: null
};

document.addEventListener('DOMContentLoaded', () => {
    initPageTransitions();
    bindAuthEvents();
    bindDashboardEvents();
    bindModalEvents();
    checkAuthSession();
});

window.addEventListener('pageshow', () => {
    document.body.classList.remove('page-exiting');
});

function initPageTransitions() {
    document.querySelectorAll('a.page-transition-link').forEach((link) => {
        link.addEventListener('click', (e) => {
            const href = link.getAttribute('href');
            if (!href || href.startsWith('#') || link.target === '_blank') return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

            e.preventDefault();
            document.body.classList.add('page-exiting');
            setTimeout(() => {
                window.location.href = href;
            }, 220);
        });
    });
}

/* ==========================================================================
   Authentication
   ========================================================================== */

async function checkAuthSession() {
    try {
        const res = await fetch('/api/admin/login', { cache: 'no-store' });
        const data = await res.json();

        document.getElementById('authCheckingView').style.display = 'none';

        if (data.authenticated) {
            enterDashboard();
        } else {
            showLoginView();
            if (data.configured === false) {
                showLoginError('Admin environment variables are not configured on Vercel.');
            }
        }
    } catch {
        document.getElementById('authCheckingView').style.display = 'none';
        showLoginView();
        showLoginError('Unable to verify session. Please try again.');
    }
}

function showLoginView() {
    stopAutoSync();
    state.authenticated = false;
    document.getElementById('loginView').style.display = 'flex';
    document.getElementById('dashboardView').style.display = 'none';
    document.getElementById('logoutBtn').style.display = 'none';
}

function enterDashboard() {
    state.authenticated = true;
    document.getElementById('loginView').style.display = 'none';
    document.getElementById('dashboardView').style.display = 'block';
    document.getElementById('logoutBtn').style.display = 'inline-flex';
    syncRegistrations(false);
    startAutoSync();
}

function bindAuthEvents() {
    const loginForm = document.getElementById('adminLoginForm');
    const logoutBtn = document.getElementById('logoutBtn');

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideLoginError();

            const mobile = document.getElementById('adminMobile').value.trim();
            const pin = document.getElementById('adminPin').value.trim();

            if (!mobile || !pin) {
                showLoginError('Please enter both mobile number and PIN.');
                return;
            }

            setLoginLoading(true);
            try {
                const res = await fetch('/api/admin/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mobile, pin })
                });
                const data = await res.json();

                if (!res.ok || !data.ok) {
                    showLoginError(data.error || 'Invalid mobile number or PIN.');
                    return;
                }

                loginForm.reset();
                enterDashboard();
            } catch {
                showLoginError('Network error while logging in.');
            } finally {
                setLoginLoading(false);
            }
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await fetch('/api/admin/logout', { method: 'POST' });
            } finally {
                showLoginView();
            }
        });
    }
}

function setLoginLoading(loading) {
    const btn = document.getElementById('loginSubmitBtn');
    if (!btn) return;
    btn.disabled = loading;
    btn.querySelector('.btn-label').style.display = loading ? 'none' : 'inline';
    btn.querySelector('.btn-loading').style.display = loading ? 'inline-flex' : 'none';
}

function showLoginError(msg) {
    const box = document.getElementById('loginErrorAlert');
    document.getElementById('loginErrorText').textContent = msg;
    box.style.display = 'flex';
}

function hideLoginError() {
    document.getElementById('loginErrorAlert').style.display = 'none';
}

/* ==========================================================================
   Two-Way Sync & Dashboard Data
   ========================================================================== */

function startAutoSync() {
    stopAutoSync();
    state.syncTimerId = setInterval(() => {
        if (state.authenticated && document.visibilityState === 'visible' && !isAnyModalOpen()) {
            syncRegistrations(true);
        }
    }, 15000);
}

function stopAutoSync() {
    if (state.syncTimerId) {
        clearInterval(state.syncTimerId);
        state.syncTimerId = null;
    }
}

async function syncRegistrations(silent = false) {
    if (state.isSyncing) return;
    state.isSyncing = true;

    const syncBtn = document.getElementById('syncNowBtn');
    if (syncBtn && !silent) {
        syncBtn.disabled = true;
    }

    try {
        const res = await fetch('/api/admin/registrations', { cache: 'no-store' });
        if (res.status === 401) {
            showLoginView();
            return;
        }

        const data = await res.json();
        if (!res.ok || !data.ok) {
            showDashboardError(data.error || 'Failed to sync with Google Sheets.');
            return;
        }

        hideDashboardError();
        state.registrations = Array.isArray(data.registrations) ? data.registrations : [];
        state.status = data.status === 'CLOSED' ? 'CLOSED' : 'OPEN';
        state.stats = data.stats || null;

        renderStatusControl();
        renderStats();
        renderTable();

        const timeStr = new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        document.getElementById('lastSyncedText').textContent = `Last synced with Google Sheets at ${timeStr}`;
    } catch {
        if (!silent) {
            showDashboardError('Network error while syncing with Google Sheets.');
        }
    } finally {
        state.isSyncing = false;
        if (syncBtn) syncBtn.disabled = false;
    }
}

function bindDashboardEvents() {
    document.getElementById('syncNowBtn')?.addEventListener('click', () => syncRegistrations(false));
    document.getElementById('setOpenBtn')?.addEventListener('click', () => updateRegistrationStatus('OPEN'));
    document.getElementById('setClosedBtn')?.addEventListener('click', () => updateRegistrationStatus('CLOSED'));
    document.getElementById('openAddModalBtn')?.addEventListener('click', () => openFormModal('add'));

    const filterInputs = ['searchInput', 'filterUnit', 'filterAge', 'filterStatus', 'filterClass', 'filterDate'];
    filterInputs.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const evt = el.tagName === 'SELECT' || el.type === 'date' ? 'change' : 'input';
        el.addEventListener(evt, () => {
            if (id === 'filterAge') {
                el.value = el.value.replace(/\D+/g, '');
            }
            renderTable();
        });
    });

    document.getElementById('clearFiltersBtn')?.addEventListener('click', () => {
        document.getElementById('searchInput').value = '';
        document.getElementById('filterUnit').value = '';
        document.getElementById('filterAge').value = '';
        document.getElementById('filterStatus').value = '';
        document.getElementById('filterClass').value = '';
        document.getElementById('filterDate').value = '';
        renderTable();
    });
}

async function updateRegistrationStatus(nextStatus) {
    if (state.status === nextStatus) return;

    const openBtn = document.getElementById('setOpenBtn');
    const closedBtn = document.getElementById('setClosedBtn');
    openBtn.disabled = true;
    closedBtn.disabled = true;

    try {
        const res = await fetch('/api/admin/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: nextStatus })
        });
        if (res.status === 401) {
            showLoginView();
            return;
        }
        const data = await res.json();
        if (!res.ok || !data.ok) {
            showDashboardError(data.error || 'Failed to update registration status.');
            return;
        }

        state.status = data.status;
        renderStatusControl();
        showDashboardToast(`Registration status updated to ${state.status}.`);
    } catch {
        showDashboardError('Network error while updating registration status.');
    } finally {
        openBtn.disabled = false;
        closedBtn.disabled = false;
    }
}

/* ==========================================================================
   Rendering: Status, Stats & Table
   ========================================================================== */

function renderStatusControl() {
    const heading = document.getElementById('regStatusHeading');
    const badge = document.getElementById('regStatusBadge');
    const openBtn = document.getElementById('setOpenBtn');
    const closedBtn = document.getElementById('setClosedBtn');

    const isOpen = state.status !== 'CLOSED';
    heading.textContent = isOpen ? 'Registrations are OPEN' : 'Registrations are CLOSED';
    badge.textContent = isOpen ? 'OPEN' : 'CLOSED';
    badge.className = `status-badge ${isOpen ? 'status-open' : 'status-closed'}`;
    openBtn.classList.toggle('active-open', isOpen);
    closedBtn.classList.toggle('active-closed', !isOpen);
}

function renderStats() {
    const regs = state.registrations;
    const total = regs.length;
    const studying = regs.filter((r) => r.status === 'Studying').length;
    const working = regs.filter((r) => r.status === 'Working').length;

    document.getElementById('statTotal').textContent = String(total);
    document.getElementById('statStudying').textContent = String(studying);
    document.getElementById('statWorking').textContent = String(working);
    document.getElementById('statStudyingPct').textContent =
        total ? `${Math.round((studying / total) * 100)}% of total` : '0% of total';
    document.getElementById('statWorkingPct').textContent =
        total ? `${Math.round((working / total) * 100)}% of total` : '0% of total';

    // Unit-wise counts
    const unitGrid = document.getElementById('unitCountsGrid');
    unitGrid.textContent = '';
    UNITS.forEach((unit) => {
        const count = regs.filter((r) => r.unit === unit).length;
        const item = document.createElement('div');
        item.className = 'unit-stat-pill';

        const nameEl = document.createElement('span');
        nameEl.className = 'unit-stat-name';
        nameEl.textContent = unit;

        const valEl = document.createElement('strong');
        valEl.className = 'unit-stat-val';
        valEl.textContent = String(count);

        item.append(nameEl, valEl);
        unitGrid.appendChild(item);
    });

    // Latest 5 registrations
    const latestList = document.getElementById('latestRegistrationsList');
    latestList.textContent = '';
    const latest = [...regs].slice(-5).reverse();

    if (latest.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'latest-empty';
        empty.textContent = 'No registrations recorded yet.';
        latestList.appendChild(empty);
        return;
    }

    latest.forEach((reg) => {
        const row = document.createElement('div');
        row.className = 'latest-row';

        const left = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = reg.fullName || 'Unnamed';
        const sub = document.createElement('span');
        sub.className = 'latest-sub';
        sub.textContent = `${reg.registrationId} • ${reg.unit || '-'}`;
        left.append(name, sub);

        const dateEl = document.createElement('span');
        dateEl.className = 'latest-time';
        dateEl.textContent = reg.registeredAt || '';

        row.append(left, dateEl);
        latestList.appendChild(row);
    });
}

function getFilteredRegistrations() {
    const query = document.getElementById('searchInput').value.trim().toLowerCase();
    const unit = document.getElementById('filterUnit').value;
    const age = document.getElementById('filterAge').value.trim();
    const status = document.getElementById('filterStatus').value;
    const studentClass = document.getElementById('filterClass').value;
    const dateVal = document.getElementById('filterDate').value;

    return state.registrations.filter((reg) => {
        if (query) {
            const haystack = [
                reg.fullName,
                reg.phoneNumber,
                reg.parentName,
                reg.registrationId
            ]
                .join(' ')
                .toLowerCase();
            if (!haystack.includes(query)) return false;
        }
        if (unit && reg.unit !== unit) return false;
        if (age && String(reg.age) !== age) return false;
        if (status && reg.status !== status) return false;
        if (studentClass && reg.studentClass !== studentClass) return false;
        if (dateVal && reg.registrationDateISO !== dateVal) return false;
        return true;
    });
}

function formatClassOrProfession(reg) {
    if (reg.status === 'Working') {
        return reg.profession || '-';
    }
    if (reg.studentClass === 'Other') {
        return reg.otherClass ? `Other (${reg.otherClass})` : 'Other';
    }
    return reg.studentClass || '-';
}

function renderTable() {
    const tbody = document.getElementById('registrationsTableBody');
    const emptyState = document.getElementById('emptyTableState');
    const filtered = getFilteredRegistrations();

    document.getElementById('filteredCount').textContent = String(filtered.length);
    document.getElementById('totalCountMirror').textContent = String(state.registrations.length);

    tbody.textContent = '';

    if (filtered.length === 0) {
        emptyState.style.display = 'block';
        return;
    }

    emptyState.style.display = 'none';

    const columnLabels = [
        'Sl. No.',
        'Registration ID',
        'Full Name',
        'Age',
        'Status',
        'Class / Profession',
        'Unit',
        'Phone Number',
        'Parent Name',
        'Registration Date'
    ];

    filtered.forEach((reg, idx) => {
        const tr = document.createElement('tr');

        const cells = [
            String(idx + 1),
            reg.registrationId,
            reg.fullName,
            String(reg.age ?? ''),
            reg.status,
            formatClassOrProfession(reg),
            reg.unit,
            reg.phoneNumber,
            reg.parentName,
            reg.registeredAt
        ];

        cells.forEach((val, cellIdx) => {
            const td = document.createElement('td');
            td.setAttribute('data-label', columnLabels[cellIdx]);
            if (cellIdx === 1) {
                const badge = document.createElement('span');
                badge.className = 'reg-id-pill';
                badge.textContent = val;
                td.appendChild(badge);
            } else if (cellIdx === 4) {
                const pill = document.createElement('span');
                pill.className = `table-status-pill ${val === 'Studying' ? 'pill-studying' : 'pill-working'}`;
                pill.textContent = val;
                td.appendChild(pill);
            } else {
                td.textContent = val || '-';
            }
            tr.appendChild(td);
        });

        const actionTd = document.createElement('td');
        actionTd.className = 'actions-cell';
        actionTd.setAttribute('data-label', 'Actions');

        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'btn-action btn-view';
        viewBtn.textContent = 'View';
        viewBtn.addEventListener('click', () => openViewModal(reg));

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-action btn-edit';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => openFormModal('edit', reg));

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn-action btn-delete';
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', () => openDeleteModal(reg));

        actionTd.append(viewBtn, editBtn, deleteBtn);
        tr.appendChild(actionTd);

        tbody.appendChild(tr);
    });
}

/* ==========================================================================
   Modals (View, Add/Edit, Delete)
   ========================================================================== */

function isAnyModalOpen() {
    return ['viewModal', 'formModal', 'deleteModal'].some((id) => {
        const el = document.getElementById(id);
        return el && el.style.display !== 'none';
    });
}

function bindModalEvents() {
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => {
            closeModal(btn.getAttribute('data-close-modal'));
        });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) {
                backdrop.style.display = 'none';
            }
        });
    });

    document.getElementById('mAge')?.addEventListener('input', (e) => {
        e.target.value = e.target.value.replace(/\D+/g, '');
    });

    document.querySelectorAll('input[name="mStatus"]').forEach((r) => {
        r.addEventListener('change', updateModalConditionalFields);
    });
    document.getElementById('mStudentClass')?.addEventListener('change', updateModalConditionalFields);

    document.getElementById('adminRecordForm')?.addEventListener('submit', handleSaveRecord);
    document.getElementById('confirmDeleteBtn')?.addEventListener('click', handleConfirmDelete);
}

function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
}

function openViewModal(reg) {
    const body = document.getElementById('viewModalBody');
    body.textContent = '';

    const pairs = [
        ['Registration ID', reg.registrationId],
        ['Registration Date & Time', reg.registeredAt],
        ['Full Name', reg.fullName],
        ['Age', String(reg.age ?? '')],
        ['Status', reg.status],
        ['Class', reg.studentClass || '-'],
        ['Other Class Details', reg.otherClass || '-'],
        ['Profession', reg.profession || '-'],
        ['Unit', reg.unit],
        ['Phone Number', reg.phoneNumber],
        ['Parent Name', reg.parentName]
    ];

    pairs.forEach(([label, value]) => {
        const item = document.createElement('div');
        item.className = 'view-detail-item';
        const lbl = document.createElement('span');
        lbl.className = 'view-detail-label';
        lbl.textContent = label;
        const val = document.createElement('strong');
        val.className = 'view-detail-value';
        val.textContent = value || '-';
        item.append(lbl, val);
        body.appendChild(item);
    });

    document.getElementById('viewModal').style.display = 'flex';
}

function openFormModal(mode, reg = null) {
    const form = document.getElementById('adminRecordForm');
    form.reset();
    document.getElementById('modalFormError').style.display = 'none';

    if (mode === 'edit' && reg) {
        document.getElementById('formModalTitle').textContent = `Edit Registration (${reg.registrationId})`;
        document.getElementById('editRegId').value = reg.registrationId;
        document.getElementById('editVersion').value = String(reg.version || 1);
        document.getElementById('mFullName').value = reg.fullName || '';
        document.getElementById('mAge').value = String(reg.age ?? '');
        document.getElementById('mUnit').value = reg.unit || '';
        document.getElementById('mPhoneNumber').value = reg.phoneNumber || '';
        document.getElementById('mParentName').value = reg.parentName || '';

        if (reg.status === 'Studying') {
            document.getElementById('mStatusStudying').checked = true;
            document.getElementById('mStudentClass').value = reg.studentClass || '';
            document.getElementById('mOtherClass').value = reg.otherClass || '';
        } else if (reg.status === 'Working') {
            document.getElementById('mStatusWorking').checked = true;
            document.getElementById('mProfession').value = reg.profession || '';
        }
    } else {
        document.getElementById('formModalTitle').textContent = 'Add New Registration';
        document.getElementById('editRegId').value = '';
        document.getElementById('editVersion').value = '';
    }

    updateModalConditionalFields();
    document.getElementById('formModal').style.display = 'flex';
}

function updateModalConditionalFields() {
    const status = document.querySelector('input[name="mStatus"]:checked')?.value || '';
    const classGroup = document.getElementById('mClassGroup');
    const otherGroup = document.getElementById('mOtherClassGroup');
    const profGroup = document.getElementById('mProfessionGroup');
    const classSelect = document.getElementById('mStudentClass');

    if (status === 'Studying') {
        classGroup.style.display = 'flex';
        profGroup.style.display = 'none';
        otherGroup.style.display = classSelect.value === 'Other' ? 'flex' : 'none';
    } else if (status === 'Working') {
        classGroup.style.display = 'none';
        otherGroup.style.display = 'none';
        profGroup.style.display = 'flex';
    } else {
        classGroup.style.display = 'none';
        otherGroup.style.display = 'none';
        profGroup.style.display = 'none';
    }
}

async function handleSaveRecord(e) {
    e.preventDefault();
    const errBox = document.getElementById('modalFormError');
    const errText = document.getElementById('modalFormErrorText');
    errBox.style.display = 'none';

    const editRegId = document.getElementById('editRegId').value.trim();
    const editVersion = document.getElementById('editVersion').value.trim();
    const isEdit = Boolean(editRegId);

    const payload = {
        fullName: document.getElementById('mFullName').value.trim(),
        age: document.getElementById('mAge').value.trim(),
        status: document.querySelector('input[name="mStatus"]:checked')?.value || '',
        studentClass: document.getElementById('mStudentClass').value.trim(),
        otherClass: document.getElementById('mOtherClass').value.trim(),
        profession: document.getElementById('mProfession').value.trim(),
        unit: document.getElementById('mUnit').value.trim(),
        phoneNumber: document.getElementById('mPhoneNumber').value.trim(),
        parentName: document.getElementById('mParentName').value.trim()
    };

    if (isEdit) {
        payload.registrationId = editRegId;
        payload.version = editVersion ? Number(editVersion) : null;
    }

    const saveBtn = document.getElementById('saveRecordBtn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
        const res = await fetch('/api/admin/registrations', {
            method: isEdit ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.status === 401) {
            closeModal('formModal');
            showLoginView();
            return;
        }

        const data = await res.json();
        if (!res.ok || !data.ok) {
            let msg = data.error || 'Failed to save registration.';
            if (data.errors) {
                msg = Object.values(data.errors).join(' ');
            }
            if (data.conflict) {
                syncRegistrations(true);
            }
            errText.textContent = msg;
            errBox.style.display = 'flex';
            return;
        }

        closeModal('formModal');
        await syncRegistrations(true);
        showDashboardToast(
            isEdit
                ? `Updated registration ${editRegId} and synced to Google Sheets.`
                : 'New registration added and synced to Google Sheets.'
        );
    } catch {
        errText.textContent = 'Network error while saving registration.';
        errBox.style.display = 'flex';
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Registration';
    }
}

function openDeleteModal(reg) {
    state.pendingDeleteId = reg.registrationId;
    document.getElementById('deleteConfirmMessage').textContent =
        `Are you sure you want to delete ${reg.fullName} (${reg.registrationId})? This will also remove the row from Google Sheets.`;
    document.getElementById('deleteModal').style.display = 'flex';
}

async function handleConfirmDelete() {
    const regId = state.pendingDeleteId;
    if (!regId) return;

    const btn = document.getElementById('confirmDeleteBtn');
    btn.disabled = true;
    btn.textContent = 'Deleting...';

    try {
        const res = await fetch(`/api/admin/registrations?id=${encodeURIComponent(regId)}`, {
            method: 'DELETE'
        });
        if (res.status === 401) {
            closeModal('deleteModal');
            showLoginView();
            return;
        }

        const data = await res.json();
        if (!res.ok || !data.ok) {
            closeModal('deleteModal');
            showDashboardError(data.error || 'Failed to delete registration.');
            return;
        }

        closeModal('deleteModal');
        state.pendingDeleteId = null;
        await syncRegistrations(true);
        showDashboardToast(`Deleted registration ${regId} from website and Google Sheets.`);
    } catch {
        closeModal('deleteModal');
        showDashboardError('Network error while deleting registration.');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Delete Registration';
    }
}

/* ==========================================================================
   Alerts / Toasts
   ========================================================================== */

function showDashboardError(msg) {
    const box = document.getElementById('dashboardAlert');
    document.getElementById('dashboardAlertText').textContent = msg;
    box.style.display = 'flex';
}

function hideDashboardError() {
    document.getElementById('dashboardAlert').style.display = 'none';
}

function showDashboardToast(msg) {
    const toast = document.getElementById('dashboardToast');
    document.getElementById('dashboardToastText').textContent = msg;
    toast.style.display = 'flex';
    setTimeout(() => {
        toast.style.display = 'none';
    }, 4500);
}
