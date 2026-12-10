import type { ReactNode } from "react";
import { analyticsEnabled } from "./analytics/config.server";
import { CookieControls } from "./analytics/cookie-controls";
import { LocalizationProvider } from "./localization";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ro">
      <body><LocalizationProvider>
        {children}
        <CookieControls enabled={analyticsEnabled()} />
      </LocalizationProvider></body>
    </html>
  );
}
