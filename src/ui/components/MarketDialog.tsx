'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export function MarketDialog({ title, onDismiss, className = '', children, id }: {
  title: string; onDismiss: () => void; className?: string; children: ReactNode; id?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} id={id} aria-label={title}
    className={`market-dialog rounded-md border border-line bg-white text-graphite ${className}`}
    onCancel={(event) => { event.preventDefault(); onDismiss(); }}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onDismiss();
    }}>
    {children}
  </dialog>;
}
