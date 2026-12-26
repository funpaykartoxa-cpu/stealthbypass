"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const GROUP_LIMIT = 8;
const STAGGER_MS = 70;

function revealNow(node: Element) {
  node.classList.add("is-revealed");
}

export function ScrollReveal() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("reveal-done");

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion || !("IntersectionObserver" in window)) {
      document
        .querySelectorAll<HTMLElement>("[data-reveal]")
        .forEach(revealNow);
      return;
    }

    const observed = new WeakSet<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          revealNow(entry.target);
          observer.unobserve(entry.target);
        }
      },
      {
        rootMargin: "0px 0px -8% 0px",
        threshold: 0.08,
      },
    );

    const applyDelays = (nodes: HTMLElement[]) => {
      const groups = new Map<Element, HTMLElement[]>();

      for (const node of nodes) {
        const group = node.closest("[data-reveal-group]") ?? node.parentElement;
        if (!group) continue;

        const members = groups.get(group) ?? [];
        members.push(node);
        groups.set(group, members);
      }

      for (const members of groups.values()) {
        members.forEach((node, index) => {
          const delay = Math.min(index, GROUP_LIMIT) * STAGGER_MS;
          node.style.setProperty("--reveal-delay", `${delay}ms`);
        });
      }
    };

    const register = () => {
      const nodes = Array.from(
        document.querySelectorAll<HTMLElement>(
          "[data-reveal]:not(.is-revealed)",
        ),
      ).filter((node) => !observed.has(node));

      if (nodes.length === 0) return;

      applyDelays(nodes);

      for (const node of nodes) {
        observed.add(node);
        observer.observe(node);
      }
    };

    register();

    const mutations = new MutationObserver(() => {
      register();
    });

    mutations.observe(document.body, {
      childList: true,
      subtree: true,
    });

    // Some embedded or backgrounded browsers throttle intersection callbacks.
    // If nothing has revealed shortly after hydration, show the content rather
    // than leaving it hidden behind the fallback timer's reveal-done marker.
    const safety = window.setTimeout(() => {
      if (document.querySelector("[data-reveal].is-revealed")) return;
      if (!document.querySelector("[data-reveal]")) return;
      root.classList.add("reveal-fallback");
    }, 2400);

    return () => {
      window.clearTimeout(safety);
      observer.disconnect();
      mutations.disconnect();
    };
  }, [pathname]);

  return null;
}
