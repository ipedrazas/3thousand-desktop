import { create } from "zustand";

export type ToastType = "error" | "success" | "info";

export interface Toast {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastState {
  toasts: Toast[];
  showToast: (message: string, type?: ToastType) => number;
  dismissToast: (id: number) => void;
}

// How long a toast stays visible; errors linger a bit longer
const DURATION_MS: Record<ToastType, number> = {
  error: 8000,
  success: 4000,
  info: 5000,
};

// Keep the stack from growing unbounded if errors burst
const MAX_VISIBLE = 5;

let nextId = 1;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],

  showToast: (message, type = "info") => {
    const id = nextId++;
    set((state) => ({
      toasts: [...state.toasts, { id, type, message }].slice(-MAX_VISIBLE),
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, DURATION_MS[type]);
    return id;
  },

  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },
}));

// Convenience helpers for non-React callers (stores)
export const toastError = (message: string): number =>
  useToastStore.getState().showToast(message, "error");

export const toastSuccess = (message: string): number =>
  useToastStore.getState().showToast(message, "success");

export const toastInfo = (message: string): number =>
  useToastStore.getState().showToast(message, "info");
