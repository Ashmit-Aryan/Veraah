/**
 * Non-persisted UI state: cart drawer, mobile navigation drawer and toast.
 */
import { atom } from 'nanostores';

export const cartDrawerOpen = atom(false);
export const mobileMenuOpen = atom(false);

export type ToastTone = 'default' | 'success' | 'error';

export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

export const toastStore = atom<ToastMessage | null>(null);

let nextToastId = 1;

export function openCartDrawer(): void {
  cartDrawerOpen.set(true);
}

export function closeCartDrawer(): void {
  cartDrawerOpen.set(false);
}

export function openMobileMenu(): void {
  mobileMenuOpen.set(true);
}

export function closeMobileMenu(): void {
  mobileMenuOpen.set(false);
}

export function showToast(message: string, tone: ToastTone = 'default'): void {
  toastStore.set({ id: nextToastId++, message, tone });
}

export function dismissToast(id?: number): void {
  const current = toastStore.get();
  if (!current) return;
  if (id !== undefined && current.id !== id) return;
  toastStore.set(null);
}
