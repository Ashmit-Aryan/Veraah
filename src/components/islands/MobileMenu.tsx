/**
 * MobileMenu — hamburger trigger + full-height Oxblood dialog drawer.
 * Focus trap, Escape, scroll lock and focus return are handled by useDialog.
 * Hydrated with `client:load` inside Navbar, but drawn in <body>: the header's blur would keep a
 * `fixed` drawer inside the header.
 */
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '@nanostores/react';
import { Menu, X } from '@/lib/icons';
import { ACCOUNT_LINKS, isNavActive, MOBILE_MENU_EXTRA, type NavLink } from '@/lib/config';
import { formatINR } from '@/lib/format';
import type { ShopSettings } from '@/lib/schemas';
import { closeMobileMenu, mobileMenuOpen, openMobileMenu } from '@/stores/ui';
import { useDialog } from './useDialog';

interface Props {
  pathname: string;
  links: NavLink[];
  contact: ShopSettings['contact'];
  freeShippingThreshold: number;
}

export default function MobileMenu({ pathname, links, contact, freeShippingThreshold }: Props) {
  const open = useStore(mobileMenuOpen);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialog(open, closeMobileMenu, panelRef, closeRef);

  return (
    <>
      <button
        type="button"
        className="btn-icon lg:hidden"
        aria-label="Open navigation menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="mobile-menu-dialog"
        onClick={openMobileMenu}
      >
        <Menu size={24} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      </button>

      {open &&
        createPortal(
          <div
            id="mobile-menu-dialog"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-menu-title"
            tabIndex={-1}
            className="fixed inset-0 z-50 flex animate-fade-in flex-col overflow-y-auto bg-deep-oxblood text-parchment focus:outline-none"
          >
            <div className="border-b border-champagne-gold/40">
              <div className="container-page flex items-center justify-between py-sm">
                <span
                  id="mobile-menu-title"
                  className="font-display text-wordmark tracking-wordmark text-parchment uppercase"
                >
                  VERAAH
                </span>
                <button
                  ref={closeRef}
                  type="button"
                  className="btn-icon text-parchment hover:bg-champagne-gold/10 hover:text-parchment"
                  aria-label="Close navigation menu"
                  onClick={closeMobileMenu}
                >
                  <X size={24} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                </button>
              </div>
            </div>

            <nav aria-label="Mobile" className="container-page flex flex-1 flex-col py-lg">
              <ul className="flex flex-col">
                {links.map((link) => {
                  const active = isNavActive(pathname, link.href);
                  return (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        aria-current={active ? 'page' : undefined}
                        onClick={closeMobileMenu}
                        className={`flex min-h-[56px] items-center justify-between gap-md border-b border-champagne-gold/25 py-sm font-display text-h3-mobile transition-colors duration-200 ease-brand hover:text-champagne-gold sm:text-h3 ${
                          active
                            ? 'text-champagne-gold underline decoration-champagne-gold decoration-1 underline-offset-8'
                            : 'text-parchment'
                        }`}
                      >
                        {link.label}
                      </a>
                    </li>
                  );
                })}
              </ul>

              <ul className="mt-lg grid gap-x-lg gap-y-0 sm:grid-cols-2">
                {[...MOBILE_MENU_EXTRA, ...ACCOUNT_LINKS].map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      onClick={closeMobileMenu}
                      aria-current={isNavActive(pathname, link.href) ? 'page' : undefined}
                      className="flex min-h-[44px] items-center font-body text-body text-blush-mauve transition-colors duration-200 ease-brand hover:text-parchment"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>

              <div className="mt-auto border-t border-champagne-gold/40 pt-lg">
                <a
                  href={contact.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center font-body text-eyebrow tracking-eyebrow text-champagne-gold uppercase hover:text-parchment"
                >
                  {contact.instagramHandle}
                </a>
                <p className="mt-xs font-body text-small text-blush-mauve">
                  Complimentary shipping across India above {formatINR(freeShippingThreshold)}.
                </p>
              </div>
            </nav>
          </div>,
          document.body,
        )}
    </>
  );
}
