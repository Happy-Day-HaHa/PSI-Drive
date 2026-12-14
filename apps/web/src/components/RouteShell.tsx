"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { DriveStoreProvider } from "@/lib/drive-store";

export function RouteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const content = pathname === "/" || pathname === "/login" ? children : <AppShell>{children}</AppShell>;
  return <DriveStoreProvider>{content}</DriveStoreProvider>;
}
