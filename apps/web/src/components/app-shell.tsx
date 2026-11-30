"use client";

import type { ReactNode } from "react";
import { SiteFooter } from "@/components/marketing/site-footer";
import { fpDisplay, fpSans } from "@/components/marketing/fonts";
import { SiteNav } from "@/components/marketing/site-nav";
import "@/app/marketing.css";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className={`fp ${fpDisplay.variable} ${fpSans.variable}`}>
      <a className="fp-skip" href="#content">
        Skip to content
      </a>
      <SiteNav prefix="/" logo="footer" />
      {children}
      <SiteFooter prefix="/" />
    </div>
  );
}
