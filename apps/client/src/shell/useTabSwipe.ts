import { useLocation, useNavigate } from "@tanstack/react-router";
import { useRef, type TouchEvent } from "react";
import { tabs } from "./tabs.ts";

const EDGE = 28;
const MIN_DISTANCE = 64;

/** Observe touches without capturing them or blocking native scrolling and zoom. */
export function useTabSwipe() {
  const path = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const start = useRef<{ x: number; y: number; path: string } | null>(null);

  function onTouchStart(event: TouchEvent) {
    start.current = null;
    const touch = event.touches[0];
    if (
      !touch ||
      event.touches.length !== 1 ||
      touch.clientX < EDGE ||
      touch.clientX > window.innerWidth - EDGE ||
      (window.visualViewport?.scale ?? 1) > 1 ||
      !(event.target instanceof Element) ||
      !event.currentTarget.contains(event.target) ||
      event.target.closest(
        'input, textarea, select, [contenteditable], [role="slider"], [data-no-tab-swipe]',
      ) ||
      document.querySelector('[role="dialog"], [role="alertdialog"]')
    )
      return;
    start.current = { x: touch.clientX, y: touch.clientY, path };
  }

  function onTouchMove(event: TouchEvent) {
    const origin = start.current;
    const touch = event.touches[0];
    if (!origin || !touch) return;
    const dy = Math.abs(touch.clientY - origin.y);
    // A scroll that later turns sideways still belongs to the page.
    if (
      event.touches.length !== 1 ||
      (dy > 12 && dy > Math.abs(touch.clientX - origin.x))
    ) {
      start.current = null;
    }
  }

  function onTouchEnd(event: TouchEvent) {
    const origin = start.current;
    start.current = null;
    const touch = event.changedTouches[0];
    if (!origin || origin.path !== path || !touch || event.touches.length)
      return;
    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;
    if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < 2 * Math.abs(dy)) return;
    const index = tabs.findIndex((tab) => tab.to === path);
    if (index < 0) return;
    const next = tabs[index + (dx < 0 ? 1 : -1)];
    if (next) void navigate({ to: next.to });
  }

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel: () => {
      start.current = null;
    },
  };
}
