export const ALLOWED_STATUSES = ['Studying', 'Working'];
export const ALLOWED_CLASSES = ['8', '9', '10', '+1', '+2', 'Degree', 'Other'];
export const ALLOWED_UNITS = [
    'Parambil Peedika',
    'Velimukku',
    'Kadappadi',
    'Mathamkulam',
    'Super Bazar'
];

export function sanitizeText(value, maxLength = 120) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/[<>]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLength);
}

export function validateRegistrationPayload(rawBody) {
    const body = rawBody && typeof rawBody === 'object' ? rawBody : {};
    const errors = {};

    const fullName = sanitizeText(body.fullName, 100);
    if (fullName.length < 2) {
        errors.fullName = 'Please enter your full name (at least 2 characters).';
    }

    const ageRaw = String(body.age ?? '').trim();
    if (!/^\d+$/.test(ageRaw)) {
        errors.age = 'Age must be a valid whole number (digits only).';
    } else {
        const ageNum = Number.parseInt(ageRaw, 10);
        if (ageNum < 5 || ageNum > 99) {
            errors.age = 'Please enter a valid age between 5 and 99.';
        }
    }

    const status = sanitizeText(body.status, 20);
    if (!ALLOWED_STATUSES.includes(status)) {
        errors.status = 'Please select whether you are Studying or Working.';
    }

    let studentClass = '';
    let otherClass = '';
    let profession = '';

    if (status === 'Studying') {
        studentClass = sanitizeText(body.studentClass ?? body.class, 20);
        if (!ALLOWED_CLASSES.includes(studentClass)) {
            errors.studentClass = 'Please select your class.';
        } else if (studentClass === 'Other') {
            otherClass = sanitizeText(body.otherClass, 100);
            if (otherClass.length < 2) {
                errors.otherClass = 'Please specify your class or course.';
            }
        }
    } else if (status === 'Working') {
        profession = sanitizeText(body.profession, 100);
        if (profession.length < 2) {
            errors.profession = 'Please enter your profession.';
        }
    }

    const unit = sanitizeText(body.unit, 50);
    if (!ALLOWED_UNITS.includes(unit)) {
        errors.unit = 'Please select a valid unit.';
    }

    const phoneRaw = sanitizeText(body.phoneNumber, 25);
    const digitsOnly = phoneRaw.replace(/\D/g, '');
    if (!/^\+?[0-9\s\-()]{7,25}$/.test(phoneRaw) || digitsOnly.length < 7 || digitsOnly.length > 15) {
        errors.phoneNumber = 'Please enter a valid phone number (7 to 15 digits, international format allowed).';
    }

    const parentName = sanitizeText(body.parentName, 100);
    if (parentName.length < 2) {
        errors.parentName = "Please enter your parent's name (at least 2 characters).";
    }

    if (Object.keys(errors).length > 0) {
        return { valid: false, errors };
    }

    return {
        valid: true,
        data: {
            fullName,
            age: Number.parseInt(ageRaw, 10),
            status,
            studentClass,
            otherClass,
            profession,
            unit,
            phoneNumber: phoneRaw,
            parentName
        }
    };
}

export function computeDashboardStats(registrations) {
    const unitCounts = {};
    for (const unit of ALLOWED_UNITS) {
        unitCounts[unit] = 0;
    }

    let studyingCount = 0;
    let workingCount = 0;

    for (const reg of registrations) {
        if (reg.unit && Object.hasOwn(unitCounts, reg.unit)) {
            unitCounts[reg.unit] += 1;
        } else if (reg.unit) {
            unitCounts[reg.unit] = (unitCounts[reg.unit] || 0) + 1;
        }

        if (reg.status === 'Studying') studyingCount += 1;
        else if (reg.status === 'Working') workingCount += 1;
    }

    const latest = [...registrations].slice(-5).reverse();

    return {
        total: registrations.length,
        studyingCount,
        workingCount,
        unitCounts,
        latest
    };
}
