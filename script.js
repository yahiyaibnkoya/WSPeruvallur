/**
 * Peruvallur Zone | Wisdom Students - Interactive Script
 * Features: Mobile navigation, sticky header & scroll spy, stat count-up,
 * program gallery filters, and WhatsApp inquiry submission.
 */

document.addEventListener('DOMContentLoaded', () => {
    initMobileMenu();
    initStickyHeader();
    initStatsCounter();
    initGalleryFilters();
});

/**
 * Mobile Navigation Menu Toggle
 */
function initMobileMenu() {
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mainNav = document.getElementById('main-navigation');
    const navLinks = document.querySelectorAll('.nav-link');

    if (!mobileMenuBtn || !mainNav) return;

    const setMenuState = (isOpen) => {
        mainNav.classList.toggle('mobile-active', isOpen);
        mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
    };

    mobileMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = !mainNav.classList.contains('mobile-active');
        setMenuState(isOpen);
    });

    document.addEventListener('click', (e) => {
        if (!mainNav.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
            setMenuState(false);
        }
    });

    navLinks.forEach((link) => {
        link.addEventListener('click', () => setMenuState(false));
    });
}

/**
 * Sticky Header State & Scroll Spy Navigation
 */
function initStickyHeader() {
    const header = document.getElementById('site-header');
    const sections = document.querySelectorAll('section[id]');
    const navLinks = document.querySelectorAll('.nav-link');

    if (!header) return;

    const updateOnScroll = () => {
        header.classList.toggle('scrolled', window.scrollY > 30);

        let currentSectionId = '';
        const scrollPosition = window.scrollY + 180;

        sections.forEach((section) => {
            const top = section.offsetTop;
            const height = section.offsetHeight;
            if (scrollPosition >= top && scrollPosition < top + height) {
                currentSectionId = section.getAttribute('id');
            }
        });

        if (currentSectionId) {
            navLinks.forEach((link) => {
                const isActive = link.getAttribute('href') === `#${currentSectionId}`;
                link.classList.toggle('active', isActive);
            });
        }
    };

    window.addEventListener('scroll', updateOnScroll, { passive: true });
    updateOnScroll();
}

/**
 * Stats Counter Animation
 */
function initStatsCounter() {
    const stats = document.querySelectorAll('.stat-number');
    const duration = 1200;

    const animateValue = (element) => {
        const target = parseInt(element.getAttribute('data-target'), 10);
        if (Number.isNaN(target)) return;

        const startTime = performance.now();

        const step = (now) => {
            const progress = Math.min((now - startTime) / duration, 1);
            const eased = progress * (2 - progress);
            element.textContent = String(Math.floor(eased * target));

            if (progress < 1) {
                requestAnimationFrame(step);
            } else {
                element.textContent = String(target);
            }
        };

        requestAnimationFrame(step);
    };

    if (!('IntersectionObserver' in window)) {
        stats.forEach(animateValue);
        return;
    }

    const observer = new IntersectionObserver(
        (entries, obs) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    animateValue(entry.target);
                    obs.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.4 }
    );

    stats.forEach((stat) => observer.observe(stat));
}

/**
 * Program Gallery Category Filter
 */
function initGalleryFilters() {
    const filterButtons = document.querySelectorAll('.filter-btn');
    const galleryItems = document.querySelectorAll('.gallery-item-card');

    filterButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            filterButtons.forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');

            const filterValue = btn.getAttribute('data-filter');

            galleryItems.forEach((item) => {
                const matches = filterValue === 'all' || item.getAttribute('data-category') === filterValue;

                if (matches) {
                    item.style.display = 'flex';
                    item.style.opacity = '0';
                    item.style.transform = 'translateY(10px)';
                    requestAnimationFrame(() => {
                        item.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
                        item.style.opacity = '1';
                        item.style.transform = 'translateY(0)';
                    });
                } else {
                    item.style.display = 'none';
                }
            });
        });
    });
}

/**
 * Contact Form Submission -> WhatsApp Redirect
 */
function handleInquirySubmit(event) {
    event.preventDefault();

    const form = document.getElementById('inquiryForm');
    const successMsg = document.getElementById('formSuccessMessage');
    const name = document.getElementById('userName').value.trim();
    const phone = document.getElementById('userPhone').value.trim();
    const message = document.getElementById('userMessage').value.trim();

    if (!name || !phone || !message) {
        return;
    }

    const whatsAppText =
        `*Inquiry from Wisdom Students Peruvallur Zone Website*\n\n` +
        `• *Name:* ${name}\n` +
        `• *Phone:* ${phone}\n` +
        `• *Message:* ${message}`;

    const whatsAppUrl = `https://wa.me/919644889944?text=${encodeURIComponent(whatsAppText)}`;

    form.style.display = 'none';
    successMsg.style.display = 'flex';

    setTimeout(() => {
        window.open(whatsAppUrl, '_blank', 'noopener,noreferrer');
    }, 1000);
}
