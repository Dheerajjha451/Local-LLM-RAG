'use client';

import { useEffect } from 'react';

/** Progressive enhancement: markup remains visible without JavaScript or animation support. */
export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector('.editorial');
    if (!root || !('IntersectionObserver' in window) || !('animate' in Element.prototype)) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const animations = new Set<Animation>();
    function reveal(element: Element, delay = 0) {
      if (preference.matches) return;
      const animation = element.animate(
        [
          { opacity: 0, transform: 'translateY(22px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 650, delay, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
      );
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    }
    root
      .querySelectorAll('.ed-hero > .ed-kicker, .ed-hero-grid > *, .ed-note, .ed-hero-image')
      .forEach((element, index) => reveal(element, index * 85));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const items = entry.target.querySelectorAll('article');
          if (items.length) items.forEach((item, index) => reveal(item, index * 90));
          else reveal(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12 },
    );
    root
      .querySelectorAll('.ed-cards, .ed-heading, .ed-stages, .ed-model-cards, .ed-cta')
      .forEach((element) => observer.observe(element));
    function cancelMotion() {
      if (preference.matches) {
        animations.forEach((animation) => animation.cancel());
        animations.clear();
      }
    }
    preference.addEventListener('change', cancelMotion);
    return () => {
      observer.disconnect();
      animations.forEach((animation) => animation.cancel());
      preference.removeEventListener('change', cancelMotion);
    };
  }, []);
  return null;
}
