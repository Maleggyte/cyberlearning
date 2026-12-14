import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Windows OS Simulator",
  description: "Interactive Windows 11 & Windows 10 Desktop Simulator",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
      <body style={{ width: '100%', height: '100%', overflow: 'hidden', margin: 0, padding: 0 }}>
        {children}
      </body>
    </html>
  );
}
