import React from "react";
import type { Session } from "@/lib/types";

type ShellProps = {
  title: string;
  sub: string;
  children: React.ReactNode;
  session?: Session | null;
};

export function Shell({ title, sub, children }: ShellProps) {
  return (
    <main className="container-site min-w-0 py-5 md:py-8">
      <header className="mb-5 border-b border-line pb-4 md:mb-7 md:pb-5">
        <h1 className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">{title}</h1>
        <p className="mt-1 text-sm text-stone">{sub}</p>
      </header>
      {children}
    </main>
  );
}
