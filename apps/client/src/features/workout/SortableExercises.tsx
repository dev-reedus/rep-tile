import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { isLanguage } from "../../i18n/language.ts";
import { usePrefersReducedMotion } from "../../platform/usePrefersReducedMotion.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import type { Exercise } from "@reptile/shared";

function SortableItem({
  id,
  handleLabel,
  reducedMotion,
  children,
}: {
  id: string;
  handleLabel: string;
  reducedMotion: boolean;
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, ...(reducedMotion ? { transition: null } : {}) });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
        position: "relative",
      }}
      className={isDragging ? "opacity-90 shadow-xl" : ""}
    >
      {children(
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={handleLabel}
          className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-muted"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="9" cy="6" r="1.6" />
            <circle cx="15" cy="6" r="1.6" />
            <circle cx="9" cy="12" r="1.6" />
            <circle cx="15" cy="12" r="1.6" />
            <circle cx="9" cy="18" r="1.6" />
            <circle cx="15" cy="18" r="1.6" />
          </svg>
        </button>,
      )}
    </div>
  );
}

/**
 * Exercise cards in a vertical sortable list: drag by the handle (touch,
 * mouse or keyboard). Shows the new order at once while the move is saved.
 */
export function SortableExercises<T extends { exercise: Exercise }>({
  items,
  idOf,
  onMove,
  renderItem,
}: {
  items: readonly T[];
  /** The row id passed to `onMove` (a workout or routine exercise id). */
  idOf: (item: T) => string;
  onMove: (id: string, toIndex: number) => void;
  renderItem: (item: T, handle: ReactNode) => ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const reducedMotion = usePrefersReducedMotion();
  const stored = useMemo(() => items.map(idOf), [items, idOf]);
  const [moved, setMoved] = useState<string[] | null>(null);
  // Drop the local order once the saved order matches it (or the list changed).
  if (
    moved !== null &&
    (moved.join() === stored.join() || moved.length !== stored.length)
  ) {
    setMoved(null);
  }
  const order = moved ?? stored;
  const byId = new Map(items.map((i) => [idOf(i), i]));

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { delay: 150, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const nameOf = (id: unknown) => {
    const item = byId.get(String(id));
    return item === undefined ? "" : exerciseDisplayName(item.exercise, lang);
  };
  const pos = (id: unknown) => order.indexOf(String(id)) + 1;

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over === null || active.id === over.id) return;
    const from = order.indexOf(String(active.id));
    const to = order.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    setMoved(arrayMove(order, from, to));
    onMove(String(active.id), to);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: t("log.dnd.instructions") },
        announcements: {
          onDragStart: ({ active }) =>
            t("log.dnd.start", { name: nameOf(active.id) }),
          onDragOver: ({ active, over }) =>
            over === null
              ? undefined
              : t("log.dnd.over", {
                  name: nameOf(active.id),
                  pos: pos(over.id),
                  total: order.length,
                }),
          onDragEnd: ({ active, over }) =>
            over === null
              ? t("log.dnd.cancel")
              : t("log.dnd.end", {
                  name: nameOf(active.id),
                  pos: pos(over.id),
                  total: order.length,
                }),
          onDragCancel: () => t("log.dnd.cancel"),
        },
      }}
    >
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-3">
          {order.map((id) => {
            const item = byId.get(id);
            return item === undefined ? null : (
              <SortableItem
                key={id}
                id={id}
                handleLabel={t("log.reorder", { name: nameOf(id) })}
                reducedMotion={reducedMotion}
              >
                {(handle) => renderItem(item, handle)}
              </SortableItem>
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
}
