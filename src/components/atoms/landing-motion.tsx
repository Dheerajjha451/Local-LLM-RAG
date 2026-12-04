'use client';

import { useEffect } from 'react';

/** Enhance only below-the-fold elements; content is visible without JavaScript. */
export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.paper-landing');
    if (!root || !('IntersectionObserver' in window)) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const targets = [
      ...root.querySelectorAll<HTMLElement>(
        '.paper-section-head, .paper-step, .paper-how > .paper-text-arrow, .paper-model-copy, .paper-model-grid article, .paper-faq-head, .paper-faq-list details, .paper-cta > div, .paper-cta > a, .paper-footer-brand, .paper-footer-links',
      ),
    ];
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const reveal = (element: HTMLElement) => {
      element.dataset.motionState = 'visible';
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          reveal(entry.target as HTMLElement);
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -8% 0px' },
    );

    if (!preference.matches) {
      // Read positions before changing styles to avoid repeated layout work.
      const belowFold = targets.filter(
        (element) => element.getBoundingClientRect().top > window.innerHeight * 0.85,
      );
      for (const element of belowFold) {
        element.dataset.motionState = 'pending';
        const parent = element.parentElement;
        if (
          parent &&
          (parent.classList.contains('paper-step-grid') ||
            parent.classList.contains('paper-model-grid') ||
            parent.classList.contains('paper-faq-list'))
        ) {
          const index = [...parent.children].indexOf(element);
          element.style.setProperty('--motion-delay', `${Math.min(index * 90, 360)}ms`);
        }
        observer.observe(element);
      }
    }

    const tagline = root.querySelector<HTMLElement>('.paper-tagline');
    const words = tagline ? [...tagline.querySelectorAll<HTMLElement>('.paper-tagline-word')] : [];
    const showWords = () => {
      words.forEach((word, index) => {
        if (preference.matches) {
          word.classList.add('is-revealed');
          return;
        }
        const timer = setTimeout(() => {
          word.classList.add('is-revealed');
          timers.delete(timer);
        }, index * 140);
        timers.add(timer);
      });
    };
    const taglineObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          showWords();
          taglineObserver.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    if (tagline && !preference.matches) {
      tagline.dataset.revealReady = 'true';
      taglineObserver.observe(tagline);
    } else showWords();
    const showAll = () => {
      if (!preference.matches) return;
      observer.disconnect();
      taglineObserver.disconnect();
      targets.forEach(reveal);
      timers.forEach(clearTimeout);
      timers.clear();
      words.forEach((word) => word.classList.add('is-revealed'));
    };
    preference.addEventListener('change', showAll);
    return () => {
      observer.disconnect();
      taglineObserver.disconnect();
      timers.forEach(clearTimeout);
      targets.forEach((element) => {
        delete element.dataset.motionState;
        element.style.removeProperty('--motion-delay');
      });
      if (tagline) delete tagline.dataset.revealReady;
      words.forEach((word) => word.classList.remove('is-revealed'));
      preference.removeEventListener('change', showAll);
    };
  }, []);
  return null;
}
