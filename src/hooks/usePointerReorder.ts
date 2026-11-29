import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";

type ReorderAxis = "x" | "y" | "both";

interface UsePointerReorderOptions<T> {
  items: T[];
  getId: (item: T) => string;
  onReorder: (newItems: T[]) => void;
  axis?: ReorderAxis;
}

interface DragState {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

function findVerticalTarget<T>(
  items: T[],
  getId: (item: T) => string,
  itemRefs: Map<string, HTMLElement>,
  dragIndex: number,
  dragHeight: number,
  clientY: number,
): number {
  const firstEl = itemRefs.get(getId(items[0]));
  const lastEl = itemRefs.get(getId(items[items.length - 1]));

  if (firstEl && dragIndex > 0 && clientY < firstEl.getBoundingClientRect().top) {
    return 0;
  }
  if (
    lastEl &&
    dragIndex < items.length - 1 &&
    clientY > lastEl.getBoundingClientRect().bottom
  ) {
    return items.length - 1;
  }

  for (let i = 0; i < items.length; i++) {
    if (i === dragIndex) continue;
    const rect = itemRefs.get(getId(items[i]))?.getBoundingClientRect();
    if (!rect) continue;

    const threshold = Math.min(rect.height, dragHeight) * 0.55;
    if (i < dragIndex) {
      if (clientY >= rect.top && clientY <= rect.top + threshold) {
        return i;
      }
    } else if (clientY <= rect.bottom && clientY >= rect.bottom - threshold) {
      return i;
    }
  }

  return -1;
}

function findGridTarget<T>(
  items: T[],
  getId: (item: T) => string,
  itemRefs: Map<string, HTMLElement>,
  dragIndex: number,
  dragRect: DOMRect,
  clientX: number,
  clientY: number,
  axis: "x" | "both",
): number {
  const rects: (DOMRect | null)[] = items.map(
    (item) => itemRefs.get(getId(item))?.getBoundingClientRect() ?? null,
  );

  for (let i = 0; i < items.length; i++) {
    if (i === dragIndex) continue;
    const rect = rects[i];
    if (!rect) continue;

    const inX = clientX >= rect.left && clientX <= rect.right;
    const inY = axis === "x" || (clientY >= rect.top && clientY <= rect.bottom);
    if (inX && inY) {
      return i;
    }
  }

  const isSingleRow = rects.every(
    (r) => !r || Math.abs(r.top - dragRect.top) < dragRect.height * 0.5,
  );
  if (isSingleRow) {
    const firstRect = rects[0];
    const lastRect = rects[rects.length - 1];
    if (firstRect && dragIndex > 0 && clientX < firstRect.left) return 0;
    if (lastRect && dragIndex < items.length - 1 && clientX > lastRect.right) {
      return items.length - 1;
    }
    for (let i = 0; i < items.length; i++) {
      if (i === dragIndex) continue;
      const rect = rects[i];
      if (rect && clientX >= rect.left && clientX <= rect.right) {
        return i;
      }
    }
  }

  return -1;
}

function applyDragTransform(
  el: HTMLElement | undefined,
  axis: ReorderAxis,
  state: DragState,
) {
  if (!el) return;
  const dx = axis === "y" ? 0 : state.currentX - state.startX;
  const dy = axis === "x" ? 0 : state.currentY - state.startY;
  el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
}

export function usePointerReorder<T>({
  items,
  getId,
  onReorder,
  axis = "y",
}: UsePointerReorderOptions<T>) {
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const itemRefs = useRef<Map<string, HTMLElement>>(new Map());
  const dragStateRef = useRef<DragState | null>(null);
  const pendingCompensationRef = useRef<DOMRect | null>(null);

  const itemsRef = useRef(items);
  const getIdRef = useRef(getId);
  const onReorderRef = useRef(onReorder);

  useLayoutEffect(() => {
    itemsRef.current = items;
    getIdRef.current = getId;
    onReorderRef.current = onReorder;
  });

  const registerItemRef = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) itemRefs.current.set(id, el);
      else itemRefs.current.delete(id);
    },
    [],
  );

  const startDrag = useCallback(
    (id: string, e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      dragStateRef.current = {
        id,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
      };
      pendingCompensationRef.current = null;
      setDraggingId(id);
    },
    [],
  );

  useLayoutEffect(() => {
    const prevRect = pendingCompensationRef.current;
    const state = dragStateRef.current;
    if (!prevRect || !state) return;

    pendingCompensationRef.current = null;
    const el = itemRefs.current.get(state.id);
    if (!el) return;

    const newRect = el.getBoundingClientRect();
    state.startX += newRect.left - prevRect.left;
    state.startY += newRect.top - prevRect.top;
    applyDragTransform(el, axis, state);
  }, [items, axis]);

  useEffect(() => {
    if (!draggingId) return;

    const handlePointerMove = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;

      state.currentX = e.clientX;
      state.currentY = e.clientY;

      const dragEl = itemRefs.current.get(state.id);
      applyDragTransform(dragEl, axis, state);

      const currentItems = itemsRef.current;
      const idFn = getIdRef.current;
      const dragIndex = currentItems.findIndex((item) => idFn(item) === state.id);
      if (dragIndex === -1 || !dragEl || currentItems.length < 2) return;

      const dragRect = dragEl.getBoundingClientRect();
      const targetIndex =
        axis === "y"
          ? findVerticalTarget(
              currentItems,
              idFn,
              itemRefs.current,
              dragIndex,
              dragRect.height,
              e.clientY,
            )
          : findGridTarget(
              currentItems,
              idFn,
              itemRefs.current,
              dragIndex,
              dragRect,
              e.clientX,
              e.clientY,
              axis,
            );

      if (targetIndex !== -1 && targetIndex !== dragIndex) {
        pendingCompensationRef.current = dragRect;
        const reordered = [...currentItems];
        const [moved] = reordered.splice(dragIndex, 1);
        reordered.splice(targetIndex, 0, moved);
        itemsRef.current = reordered;
        onReorderRef.current(reordered);
      }
    };

    const clearTransform = (id: string) => {
      const el = itemRefs.current.get(id);
      if (el) el.style.transform = "";
    };

    const stopDrag = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      clearTransform(state.id);
      dragStateRef.current = null;
      pendingCompensationRef.current = null;
      setDraggingId(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopDrag);
    window.addEventListener("pointercancel", stopDrag);

    return () => {
      clearTransform(draggingId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopDrag);
      window.removeEventListener("pointercancel", stopDrag);
    };
  }, [draggingId, axis]);

  const getItemStyle = useCallback(
    (id: string): CSSProperties | undefined => {
      if (draggingId !== id) return undefined;
      return {
        zIndex: 50,
        position: "relative",
      };
    },
    [draggingId],
  );

  return {
    draggingId,
    registerItemRef,
    startDrag,
    getItemStyle,
  };
}
