/**
 * Wisdom Students, Peruvallur Zone - JavaScript Functionality
 * Core features: Mobile navbar, Stats count-up animation, Gallery card filters, and WhatsApp inquiry router.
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
    const mainNav = document.querySelector('.main-navigation');
    const navLinks = document.querySelectorAll('.nav-link');

    if (mobileMenuBtn && mainNav) {
        mobileMenuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            mainNav.classList.toggle('mobile-active');
        });

        // Close menu when clicking outside
        document.addEventListener('click', (e) => {
            if (!mainNav.contains(e.target) && e.target !== mobileMenuBtn) {
                mainNav.classList.remove('mobile-active');
            }
        });

        // Close menu when a link is clicked
        navLinks.forEach(link => {
            link.addEventListener('click', () => {
                mainNav.classList.remove('mobile-active');
            });
        });
    }
}

/**
 * Sticky Header and Scroll Spy (Active link indicator)
 */
function initStickyHeader() {
    const header = document.querySelector('.site-header');
    const sections = document.querySelectorAll('section');
    const navLinks = document.querySelectorAll('.nav-link');

    window.addEventListener('scroll', () => {
        // Sticky Header shrink
        if (window.scrollY > 50) {
            header.style.padding = '8px 0';
            header.style.backgroundColor = 'rgba(255, 255, 255, 0.98)';
        } else {
            header.style.padding = '';
            header.style.backgroundColor = '';
        }

        // Scroll Spy active link
        let currentSectionId = '';
        const scrollPosition = window.scrollY + 200; // Offset for sticky header

        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.offsetHeight;

            if (scrollPosition >= sectionTop && scrollPosition < (sectionTop + sectionHeight)) {
                currentSectionId = section.getAttribute('id');
            }
        });

        if (currentSectionId) {
            navLinks.forEach(link => {
                link.classList.remove('active');
                if (link.getAttribute('href') === `#${currentSectionId}`) {
                    link.classList.add('active');
                }
            });
        }
    });
}

/**
 * Stats Counter Count-up Animation
 */
function initStatsCounter() {
    const stats = document.querySelectorAll('.stat-number');
    const animationDuration = 1500; // ms

    const countUp = (element) => {
        const target = parseInt(element.getAttribute('data-target'), 10);
        const startTime = performance.now();

        const updateCount = (currentTime) => {
            const elapsedTime = currentTime - startTime;
            const progress = Math.min(elapsedTime / animationDuration, 1);
            
            // Easing function (easeOutQuad)
            const easeProgress = progress * (2 - progress);
            const currentValue = Math.floor(easeProgress * target);

            element.textContent = currentValue;

            if (progress < 1) {
                requestAnimationFrame(updateCount);
            } else {
                element.textContent = target;
            }
        };

        requestAnimationFrame(updateCount);
    };

    // Use IntersectionObserver to trigger animation when visible
    const observerOptions = {
        threshold: 0.5
    };

    const statsObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                countUp(entry.target);
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    stats.forEach(stat => {
        statsObserver.observe(stat);
    });
}

/**
 * Gallery Program Filter System
 */
function initGalleryFilters() {
    const filterButtons = document.querySelectorAll('.filter-btn');
    const galleryItems = document.querySelectorAll('.gallery-item-card');

    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active class from all buttons and add to current
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const filterValue = btn.getAttribute('data-filter');

            galleryItems.forEach(item => {
                const category = item.getAttribute('data-category');
                
                // Show/hide logic with CSS animations
                if (filterValue === 'all' || category === filterValue) {
                    item.style.display = 'flex';
                    // Retrigger animation
                    item.style.opacity = '0';
                    item.style.transform = 'translateY(10px)';
                    setTimeout(() => {
                        item.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
                        item.style.opacity = '1';
                        item.style.transform = 'translateY(0)';
                    }, 50);
                } else {
                    item.style.display = 'none';
                }
            });
        });
    });
}

/**
 * Handles the contact form submission by validating inputs and
 * preparing a formatted WhatsApp message to the official contact.
 */
function handleInquirySubmit(event) {
    event.preventDefault();

    const form = document.getElementById('inquiryForm');
    const successMsg = document.getElementById('formSuccessMessage');
    
    const name = document.getElementById('userName').value.trim();
    const phone = document.getElementById('userPhone').value.trim();
    const message = document.getElementById('userMessage').value.trim();

    if (!name || !phone || !message) {
        alert('Please fill out all fields.');
        return;
    }

    // Format message for WhatsApp
    const whatsAppText = `*Inquiry from Wisdom Students Website*:\n\n` + 
                         `• *Name:* ${name}\n` + 
                         `• *Phone:* ${phone}\n` + 
                         `• *Message:* ${message}`;

    // Target Phone number: 9644889944
    const whatsAppUrl = `https://wa.me/919644889944?text=${encodeURIComponent(whatsAppText)}`;

    // Show success alert in the browser
    form.style.display = 'none';
    successMsg.style.display = 'flex';

    // Redirect user to WhatsApp in a new tab/window after a short delay
    setTimeout(() => {
        window.open(whatsAppUrl, '_blank');
    }, 1500);
}
