/**
 * Halava 3.0 – Registration, Countdown (Asia/Kolkata), Google Calendar,
 * Smooth Page Transitions, Conditional Field Animations & Strict Validation
 */

const HALAVA_TARGET_ISO_IST = '2026-12-27T09:00:00+05:30';
const HALAVA_EVENT = {
    title: 'Halava 3.0 – Members Gathering & Zonal Council',
    startUtc: '20261227T033000Z',
    endUtc: '20261227T073000Z',
    location: 'Masjid Al Hikma, Parambil Peedika',
    description:
        'Halava 3.0 – Members Gathering & Zonal Council of Wisdom Students Peruvallur Zone.\n' +
        'Exclusively for Wisdom Students Peruvallur Zone members.\n' +
        'Venue: Masjid Al Hikma, Parambil Peedika\n' +
        'Google Maps: https://maps.app.goo.gl/NCEM7csmMeJnu4S86'
};

let isSubmitting = false;

document.addEventListener('DOMContentLoaded', () => {
    initPageTransitions();
    initMobileMenu();
    initStickyHeader();
    initCountdown();
    initCalendarLinks();
    initRegistrationForm();
    loadRegistrationStatus();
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

function initMobileMenu() {
    const btn = document.getElementById('mobile-menu-btn');
    const nav = document.getElementById('main-navigation');
    if (!btn || !nav) return;

    const setOpen = (open) => {
        nav.classList.toggle('mobile-active', open);
        btn.setAttribute('aria-expanded', String(open));
    };

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setOpen(!nav.classList.contains('mobile-active'));
    });

    document.addEventListener('click', (e) => {
        if (!nav.contains(e.target) && !btn.contains(e.target)) {
            setOpen(false);
        }
    });

    nav.querySelectorAll('.nav-link').forEach((link) => {
        link.addEventListener('click', () => setOpen(false));
    });
}

function initStickyHeader() {
    const header = document.getElementById('site-header');
    if (!header) return;
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 30);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
}

/**
 * Live Countdown Timer anchored to 27 Dec 2026, 09:00 AM IST (Asia/Kolkata)
 */
function initCountdown() {
    const daysEl = document.getElementById('cd-days');
    const hoursEl = document.getElementById('cd-hours');
    const minutesEl = document.getElementById('cd-minutes');
    const secondsEl = document.getElementById('cd-seconds');
    const gridEl = document.getElementById('countdownGrid');
    const startedEl = document.getElementById('countdownStartedBanner');

    if (!daysEl || !hoursEl || !minutesEl || !secondsEl) return;

    const targetEpochMs = Date.parse(HALAVA_TARGET_ISO_IST);
    let intervalId = null;
    const pad = (n) => String(n).padStart(2, '0');

    const tick = () => {
        const diffMs = targetEpochMs - Date.now();

        if (diffMs <= 0) {
            daysEl.textContent = '00';
            hoursEl.textContent = '00';
            minutesEl.textContent = '00';
            secondsEl.textContent = '00';
            if (gridEl) gridEl.style.display = 'none';
            if (startedEl) startedEl.style.display = 'block';
            if (intervalId) clearInterval(intervalId);
            return;
        }

        const totalSeconds = Math.floor(diffMs / 1000);
        const days = Math.floor(totalSeconds / 86400);
        const hours = Math.floor((totalSeconds % 86400) / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        daysEl.textContent = String(days).padStart(2, '0');
        hoursEl.textContent = pad(hours);
        minutesEl.textContent = pad(minutes);
        secondsEl.textContent = pad(seconds);
    };

    tick();
    intervalId = setInterval(tick, 1000);
}

/**
 * Google Calendar Integration
 */
function initCalendarLinks() {
    const googleBtn = document.getElementById('googleCalendarBtn');
    if (!googleBtn) return;

    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: HALAVA_EVENT.title,
        dates: `${HALAVA_EVENT.startUtc}/${HALAVA_EVENT.endUtc}`,
        location: HALAVA_EVENT.location,
        details: HALAVA_EVENT.description,
        ctz: 'Asia/Kolkata'
    });
    googleBtn.href = `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Registration Open / Closed Status Check
 */
async function loadRegistrationStatus() {
    const loadingCard = document.getElementById('registrationStatusLoading');
    const closedCard = document.getElementById('registrationClosedCard');
    const formWrapper = document.getElementById('registrationFormWrapper');

    try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        const data = await res.json();

        if (loadingCard) loadingCard.style.display = 'none';

        if (data && data.status === 'CLOSED') {
            if (closedCard) closedCard.style.display = 'block';
            if (formWrapper) formWrapper.style.display = 'none';
            setFormDisabled(true);
        } else {
            if (closedCard) closedCard.style.display = 'none';
            if (formWrapper) {
                formWrapper.style.display = 'block';
                formWrapper.classList.add('animate-fade-up');
            }
            setFormDisabled(false);
        }
    } catch {
        if (loadingCard) loadingCard.style.display = 'none';
        if (formWrapper) formWrapper.style.display = 'block';
        setFormDisabled(false);
    }
}

function setFormDisabled(disabled) {
    const form = document.getElementById('halavaRegistrationForm');
    if (!form) return;
    form.querySelectorAll('input, select, button').forEach((el) => {
        el.disabled = disabled;
    });
}

/**
 * Registration Form Setup, Strict Numeric Age Warning, Smooth Conditional Fields & Submit
 */
function initRegistrationForm() {
    const form = document.getElementById('halavaRegistrationForm');
    const ageInput = document.getElementById('age');
    const statusRadios = document.querySelectorAll('input[name="status"]');
    const classSelect = document.getElementById('studentClass');

    if (!form) return;

    if (ageInput) {
        // Block non-numeric key presses & show warning
        ageInput.addEventListener('keydown', (e) => {
            const allowedControlKeys = [
                'Backspace', 'Delete', 'Tab', 'Escape', 'Enter',
                'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'
            ];
            if (e.ctrlKey || e.metaKey || allowedControlKeys.includes(e.key)) {
                return;
            }
            if (!/^[0-9]$/.test(e.key)) {
                e.preventDefault();
                setFieldError('age', 'Please type numbers only (0–9).');
            }
        });

        // Strip any non-numeric characters (e.g. mobile soft keyboard or paste) & warn
        ageInput.addEventListener('input', () => {
            const raw = ageInput.value;
            const cleaned = raw.replace(/\D+/g, '');
            if (raw !== cleaned) {
                ageInput.value = cleaned;
                setFieldError('age', 'Please type numbers only (0–9).');
            } else if (cleaned.length > 0) {
                clearFieldError('age');
            }
        });
    }

    statusRadios.forEach((radio) => {
        radio.addEventListener('change', () => {
            updateConditionalFields();
            clearFieldError('status');
        });
    });

    if (classSelect) {
        classSelect.addEventListener('change', () => {
            updateConditionalFields();
            clearFieldError('studentClass');
        });
    }

    form.querySelectorAll('input, select').forEach((el) => {
        if (el.id === 'age') return;
        const eventName = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(eventName, () => {
            if (el.name) clearFieldError(el.name);
        });
    });

    form.addEventListener('submit', handleRegistrationSubmit);
}

function toggleAnimatedField(el, shouldOpen) {
    if (!el) return;
    el.classList.toggle('is-open', shouldOpen);
    el.setAttribute('aria-hidden', String(!shouldOpen));
}

function updateConditionalFields() {
    const selectedStatus = document.querySelector('input[name="status"]:checked')?.value || '';
    const classGroup = document.getElementById('classGroup');
    const otherClassGroup = document.getElementById('otherClassGroup');
    const professionGroup = document.getElementById('professionGroup');
    const classSelect = document.getElementById('studentClass');
    const otherClassInput = document.getElementById('otherClass');
    const professionInput = document.getElementById('profession');

    if (selectedStatus === 'Studying') {
        toggleAnimatedField(classGroup, true);
        toggleAnimatedField(professionGroup, false);
        if (professionInput) professionInput.value = '';
        clearFieldError('profession');

        if (classSelect?.value === 'Other') {
            toggleAnimatedField(otherClassGroup, true);
        } else {
            toggleAnimatedField(otherClassGroup, false);
            if (otherClassInput) otherClassInput.value = '';
            clearFieldError('otherClass');
        }
    } else if (selectedStatus === 'Working') {
        toggleAnimatedField(classGroup, false);
        toggleAnimatedField(otherClassGroup, false);
        toggleAnimatedField(professionGroup, true);
        if (classSelect) classSelect.value = '';
        if (otherClassInput) otherClassInput.value = '';
        clearFieldError('studentClass');
        clearFieldError('otherClass');
    } else {
        toggleAnimatedField(classGroup, false);
        toggleAnimatedField(otherClassGroup, false);
        toggleAnimatedField(professionGroup, false);
    }
}

function clearFieldError(field) {
    const errEl = document.getElementById(`err-${field}`);
    if (errEl) errEl.textContent = '';
    const inputEl = document.getElementById(field);
    if (inputEl) inputEl.classList.remove('input-invalid');
}

function setFieldError(field, message) {
    const errEl = document.getElementById(`err-${field}`);
    if (errEl) errEl.textContent = message;
    const inputEl = document.getElementById(field);
    if (inputEl) inputEl.classList.add('input-invalid');
}

function clearAllErrors() {
    document.querySelectorAll('.field-error').forEach((el) => {
        el.textContent = '';
    });
    document.querySelectorAll('.input-invalid').forEach((el) => {
        el.classList.remove('input-invalid');
    });
    const errorAlert = document.getElementById('regErrorAlert');
    if (errorAlert) errorAlert.style.display = 'none';
}

function validateFormClient(payload) {
    const errors = {};

    if (!payload.fullName || payload.fullName.length < 2) {
        errors.fullName = 'Full Name is required (at least 2 characters).';
    }

    if (!payload.age || !/^\d+$/.test(payload.age)) {
        errors.age = 'Please type numbers only (0–9).';
    } else {
        const ageNum = parseInt(payload.age, 10);
        if (ageNum < 5 || ageNum > 99) {
            errors.age = 'Please enter a valid age between 5 and 99.';
        }
    }

    if (payload.status !== 'Studying' && payload.status !== 'Working') {
        errors.status = 'Please select Studying or Working.';
    }

    if (payload.status === 'Studying') {
        if (!payload.studentClass) {
            errors.studentClass = 'Please select your Class.';
        } else if (payload.studentClass === 'Other' && payload.otherClass.length < 2) {
            errors.otherClass = 'Please specify your Class or Course.';
        }
    }

    if (payload.status === 'Working' && payload.profession.length < 2) {
        errors.profession = 'Please enter your Profession.';
    }

    if (!payload.unit) {
        errors.unit = 'Please select your Unit.';
    }

    const digits = payload.phoneNumber.replace(/\D/g, '');
    if (!/^\+?[0-9\s\-()]{7,25}$/.test(payload.phoneNumber) || digits.length < 7 || digits.length > 15) {
        errors.phoneNumber = 'Please enter a valid phone number (7 to 15 digits).';
    }

    if (!payload.parentName || payload.parentName.length < 2) {
        errors.parentName = 'Parent Name is required (at least 2 characters).';
    }

    return errors;
}

async function handleRegistrationSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    clearAllErrors();
    const successAlert = document.getElementById('regSuccessAlert');
    if (successAlert) {
        successAlert.style.display = 'none';
        successAlert.classList.remove('animate-pop-in');
    }

    const payload = {
        fullName: document.getElementById('fullName').value.trim(),
        age: document.getElementById('age').value.trim(),
        status: document.querySelector('input[name="status"]:checked')?.value || '',
        studentClass: document.getElementById('studentClass').value.trim(),
        otherClass: document.getElementById('otherClass').value.trim(),
        profession: document.getElementById('profession').value.trim(),
        unit: document.getElementById('unit').value.trim(),
        phoneNumber: document.getElementById('phoneNumber').value.trim(),
        parentName: document.getElementById('parentName').value.trim()
    };

    const clientErrors = validateFormClient(payload);
    if (Object.keys(clientErrors).length > 0) {
        Object.entries(clientErrors).forEach(([field, msg]) => setFieldError(field, msg));
        return;
    }

    setSubmitLoading(true);

    try {
        const res = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok || !data.ok) {
            if (data.closed) {
                document.getElementById('registrationFormWrapper').style.display = 'none';
                document.getElementById('registrationClosedCard').style.display = 'block';
                setFormDisabled(true);
                return;
            }

            if (data.errors) {
                Object.entries(data.errors).forEach(([field, msg]) => setFieldError(field, msg));
            }
            showGlobalError(data.error || 'Unable to complete registration. Please try again.');
            return;
        }

        const form = document.getElementById('halavaRegistrationForm');
        form.reset();
        updateConditionalFields();

        const regId = data.registration?.registrationId || '';
        const successMeta = document.getElementById('regSuccessMeta');
        if (successMeta) {
            successMeta.textContent = regId
                ? `Your Registration ID is ${regId}. We look forward to seeing you at Halava 3.0.`
                : 'We look forward to seeing you at Halava 3.0.';
        }
        if (successAlert) {
            successAlert.style.display = 'flex';
            successAlert.classList.add('animate-pop-in');
            successAlert.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    } catch {
        showGlobalError('Network error while submitting registration. Please check your connection and try again.');
    } finally {
        setSubmitLoading(false);
    }
}

function setSubmitLoading(loading) {
    isSubmitting = loading;
    const btn = document.getElementById('submitRegBtn');
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle('is-submitting', loading);
    const labelEl = btn.querySelector('.btn-label');
    const loadingEl = btn.querySelector('.btn-loading');
    if (labelEl) labelEl.style.display = loading ? 'none' : 'inline';
    if (loadingEl) loadingEl.style.display = loading ? 'inline-flex' : 'none';
}

function showGlobalError(message) {
    const alertBox = document.getElementById('regErrorAlert');
    const textEl = document.getElementById('regErrorText');
    if (textEl) textEl.textContent = message;
    if (alertBox) {
        alertBox.style.display = 'flex';
        alertBox.classList.add('animate-pop-in');
        alertBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}
