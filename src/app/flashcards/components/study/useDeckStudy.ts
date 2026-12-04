import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useCallback } from "react";

export type StudyCard = {
  id: string;
  front: string;
  back: string;
  example?: string;
  hint?: string;
};

export type Grade = "again" | "hard" | "good" | "easy";

export type SRStats = {
  /** Number of new cards in the current session */
  new: number;
  /** Number of cards currently being relearned in the session */
  learning: number;
  /** Number of cards completed in the session */
  review: number;
  /** Number of remaining cards due in this session */
  dueToday: number;
};

type Options = {
  /** Non-blocking callback invoked when a card is graded */
  onGrade?: (card: StudyCard, grade: Grade) => void | Promise<void>;
  /** Number of queue slots to defer a "hard" card (default: 3) */
  hardOffset?: number;
};

export default function useDeckStudy(items: StudyCard[], opts: Options = {}) {
  const { onGrade, hardOffset = 3 } = opts;

  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [order, setOrder] = useState<number[]>([]);
  const [shuffle, setShuffle] = useState(false);
  const total = items.length;

  const [stats, setStats] = useState<SRStats>({
    new: 0,
    learning: 0,
    review: 0,
    dueToday: 0,
  });

  const router = useRouter();

  // Re-initialize queue whenever deck length changes
  useEffect(() => {
    if (!total) {
      setIndex(0);
      setOrder([]);
      setShuffle(false);
      setFlipped(false);
      setStats({ new: 0, learning: 0, review: 0, dueToday: 0 });
      return;
    }
    const base = Array.from({ length: total }, (_, i) => i);
    setOrder(base);
    setIndex(0);
    setShuffle(false);
    setFlipped(false);
    setStats({
      new: total,
      learning: 0,
      review: 0,
      dueToday: total,
    });
  }, [total]);

  // Active card resolved via queue order
  const card = useMemo(() => {
    if (!order.length) return undefined;
    const realIdx = order[index];
    return items[realIdx];
  }, [items, order, index]);

  // ===== Helpers =====
  const clampIndex = (arrLen: number, prefer: number) =>
    Math.max(0, Math.min(prefer, Math.max(arrLen - 1, 0)));

  const setDue = (len: number) => setStats((s) => ({ ...s, dueToday: len }));

  // ===== Actions =====
  const flip = useCallback(() => setFlipped((v) => !v), []);

  const next = useCallback(() => {
    setIndex((i) => (i + 1 < (order.length || 0) ? i + 1 : i));
    setFlipped(false);
  }, [order.length]);

  const prev = useCallback(() => {
    setIndex((i) => (i - 1 >= 0 ? i - 1 : i));
    setFlipped(false);
  }, []);

  /** Reposition or remove the current card based on the selected grade */
  const grade = useCallback(
    (g: Grade) => {
      if (!order.length) return;

      const curPos = clampIndex(order.length, index);
      const cur = order[curPos];
      const rest = order.filter((_, i) => i !== curPos);

      let newOrder = rest;
      const newIndex = curPos;

      switch (g) {
        case "again": {
          // Move card to the end of the session queue
          newOrder = [...rest, cur];
          break;
        }
        case "hard": {
          // Re-insert card a few positions ahead
          const insertPos = Math.min(rest.length, curPos + hardOffset);
          newOrder = [
            ...rest.slice(0, insertPos),
            cur,
            ...rest.slice(insertPos),
          ];
          break;
        }
        case "good":
        case "easy": {
          // Complete card and remove from session queue
          newOrder = rest;
          break;
        }
      }

      const nextIdx = clampIndex(newOrder.length, newIndex);
      setOrder(newOrder);
      setIndex(nextIdx);
      setFlipped(false);
      setStats((s) => ({
        ...s,
        learning: g === "again" || g === "hard" ? s.learning + 1 : s.learning,
        review: g === "good" || g === "easy" ? s.review + 1 : s.review,
        new: Math.max(0, s.new - 1),
        dueToday: newOrder.length,
      }));

      if (card && onGrade) {
        try {
          Promise.resolve(onGrade(card, g)).catch(() => {});
        } catch {}
      }
    },
    [order, index, card, onGrade, hardOffset]
  );

  const again = useCallback(() => grade("again"), [grade]);
  const know = useCallback(() => grade("good"), [grade]);

  const toggleShuffle = useCallback(() => {
    if (!order.length) return;
    if (shuffle) {
      const sorted = [...order].sort((a, b) => a - b);
      setOrder(sorted);
      setShuffle(false);
    } else {
      const arr = [...order];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      setOrder(arr);
      setShuffle(true);
    }
    setIndex(0);
    setFlipped(false);
    setDue(order.length);
  }, [order, shuffle]);

  const handleExit = useCallback(() => {
    router.back();
  }, [router]);

  return {
    card,
    index,
    total: order.length || total,
    flipped,
    flip,
    prev,
    next,
    again,
    know,
    grade,
    stats,
    shuffle,
    toggleShuffle,
    handleExit,
  };
}
