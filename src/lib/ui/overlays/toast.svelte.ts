interface ToastAction {
  label: string;
  onclick: () => void;
}

export interface Toast {
  id: number;
  message: string;
  action?: ToastAction;
}

const TOAST_DURATION = 3000;
const ACTION_TOAST_DURATION = 5000;

let toasts: Toast[] = $state([]);
let nextId = 0;
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- Not used by components
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export const getToasts = () => toasts;

const startTimer = (id: number) => {
  const toast = toasts.find((toast) => toast.id === id);
  if (toast) {
    timers.set(
      id,
      setTimeout(() => closeToast(id), toast.action ? ACTION_TOAST_DURATION : TOAST_DURATION),
    );
  }
};

const stopTimer = (id: number) => {
  clearTimeout(timers.get(id));
  timers.delete(id);
};

export const closeToast = (id: number) => {
  stopTimer(id);
  toasts = toasts.filter((toast) => toast.id !== id);
};

// Not closed by itself until `releaseToast` is called
export const holdToast = stopTimer;

export const releaseToast = startTimer;

export const showToast = (message: string, action?: ToastAction) => {
  const id = nextId++;
  toasts.push({ id, message, action });
  startTimer(id);
};
