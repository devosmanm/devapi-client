import { useEffect, type RefObject } from 'react';

/**
 * The behaviour behind the welcome page's motion. The page works without any of it: every
 * section is visible and readable until this adds the "welcome-motion" class, and visitors who
 * ask for reduced motion never get that class.
 */

const REVEAL_MARGIN = '0px 0px -6% 0px';

/** Shows `[data-reveal]` elements as they come into view (once), including ones skipped by a fast scroll. */
function watchReveals(root: HTMLElement): () => void {
  if (!('IntersectionObserver' in window)) return () => undefined;

  const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
  const show = (element: HTMLElement) => element.classList.add('is-visible');
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
        show(entry.target);
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: REVEAL_MARGIN },
  );

  // A jump to an anchor or a quick scroll can pass elements without them ever "intersecting".
  const showPassed = () => {
    for (const element of targets) {
      if (element.classList.contains('is-visible')) continue;
      if (element.getBoundingClientRect().top >= window.innerHeight) continue;
      show(element);
      observer.unobserve(element);
    }
  };
  const showAll = () => targets.forEach(show);

  root.classList.add('welcome-motion');
  targets.forEach((target) => observer.observe(target));
  window.addEventListener('scroll', showPassed, { passive: true });
  window.addEventListener('beforeprint', showAll);

  return () => {
    window.removeEventListener('scroll', showPassed);
    window.removeEventListener('beforeprint', showAll);
    observer.disconnect();
    root.classList.remove('welcome-motion');
  };
}

/** Header shadow and height, the reading-progress line, and the current section in the menu. */
function watchScroll(root: HTMLElement): () => void {
  const header = root.querySelector<HTMLElement>('.welcome-header');
  const progress = root.querySelector<HTMLElement>('.welcome-progress');
  const nav = root.querySelector<HTMLElement>('.welcome-nav');
  const sections = Array.from(root.querySelectorAll<HTMLAnchorElement>('.welcome-nav a')).flatMap(
    (link) => {
      const section = link.hash ? root.querySelector<HTMLElement>(link.hash) : null;
      return section ? [{ link, section }] : [];
    },
  );

  const menuLinks = Array.from(root.querySelectorAll<HTMLAnchorElement>('.welcome-menu-nav a'));

  let frame = 0;
  const update = () => {
    frame = 0;
    header?.classList.toggle('is-scrolled', window.scrollY > 8);

    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    progress?.style.setProperty(
      '--welcome-progress',
      String(maxScroll > 0 ? Math.min(1, window.scrollY / maxScroll) : 0),
    );

    // The section whose top has passed just under the header is the current one.
    let current: (typeof sections)[number] | undefined;
    for (const item of sections) {
      const bounds = item.section.getBoundingClientRect();
      if (bounds.top <= 120 && bounds.bottom > 120) current = item;
    }
    for (const { link } of sections) {
      if (link === current?.link) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    // The menu for small screens marks the same section.
    for (const link of menuLinks) {
      if (current && link.hash === current.link.hash) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    // The pill behind the current link slides to it.
    if (nav && current) {
      nav.style.setProperty('--welcome-nav-x', `${current.link.offsetLeft}px`);
      nav.style.setProperty('--welcome-nav-w', `${current.link.offsetWidth}px`);
    }
    nav?.classList.toggle('has-current', Boolean(current));
  };
  const schedule = () => {
    if (!frame) frame = window.requestAnimationFrame(update);
  };

  update();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  return () => {
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    if (frame) window.cancelAnimationFrame(frame);
  };
}

/** When the theme changes, colours fade for a moment instead of snapping. */
function watchThemeFade(root: HTMLElement): () => void {
  let timer: number | undefined;
  const observer = new MutationObserver(() => {
    root.classList.add('welcome-theme-fade');
    window.clearTimeout(timer);
    timer = window.setTimeout(() => root.classList.remove('welcome-theme-fade'), 350);
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    observer.disconnect();
    window.clearTimeout(timer);
    root.classList.remove('welcome-theme-fade');
  };
}

export function useWelcomeEffects(page: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = page.current;
    if (!root) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const cleanups = [watchScroll(root)];
    if (!reduceMotion) cleanups.push(watchReveals(root), watchThemeFade(root));

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [page]);
}
