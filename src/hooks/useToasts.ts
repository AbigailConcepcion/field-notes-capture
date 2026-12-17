import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface Toast {
  id: number;
  /** Toasts sharing a key replace each other instead of stacking. */
  key?: string;
  tone: ToastTone;
  message: string;
  action?: { label: string; onClick: () => void };
}

const MAX_TOASTS = 3;
const DURATION_MS = 4500;

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const push = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId.current++;
      setToasts((prev) => {
        const replaced = toast.key ? prev.filter((item) => item.key === toast.key) : [];
        for (const item of replaced) {
          window.clearTimeout(timers.current.get(item.id));
          timers.current.delete(item.id);
        }
        const kept = toast.key ? prev.filter((item) => item.key !== toast.key) : prev;
        return [...kept, { ...toast, id }].slice(-MAX_TOASTS);
      });
      const duration = toast.action ? DURATION_MS * 1.6 : DURATION_MS;
      timers.current.set(
        id,
        window.setTimeout(() => dismiss(id), duration),
      );
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  return { toasts, push, dismiss };
}
