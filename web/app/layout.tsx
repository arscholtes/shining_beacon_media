import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Libre_Caslon_Display, Newsreader } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const display = Libre_Caslon_Display({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const serif = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-serif" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });
const mono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = { title: "Shining Beacon Media" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <header className="masthead">
          <span className="wordmark">Shining Beacon</span>
          <span className="motto">MEDIA · E PLURIBUS UNUM</span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
