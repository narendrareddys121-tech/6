import type { Metadata } from "next";
import AppChrome from "./AppChrome";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "PICKUP | Local delivery, made thoughtful",
    template: "%s | PICKUP"
  },
  description: "Book, track, and manage local deliveries with PICKUP.",
  applicationName: "PICKUP"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <AppChrome>{children}</AppChrome>
      </body>
    </html>
  );
}
