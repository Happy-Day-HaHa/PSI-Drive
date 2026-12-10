import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { RouteShell } from "@/components/RouteShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "PSI Studio",
  description: "주행 영상과 운전 습관을 확인하는 PSI Studio",
};

export const viewport: Viewport = {
  themeColor: "#12233f",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>
        <RouteShell>{children}</RouteShell>
      </body>
    </html>
  );
}
