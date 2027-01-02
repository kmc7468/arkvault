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

export const getToasts = () => toasts;

export const closeToast = (id: number) => {
  toasts = toasts.filter((toast) => toast.id !== id);
};

export const showToast = (message: string, action?: ToastAction) => {
  const id = nextId++;
  toasts.push({ id, message, action });
  setTimeout(() => closeToast(id), action ? ACTION_TOAST_DURATION : TOAST_DURATION);
};
