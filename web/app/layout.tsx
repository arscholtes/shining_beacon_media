import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Libre_Caslon_Display, Newsreader } from "next/font/google";
import type { ReactNode } from "react";
import { Footer } from "../components/Footer.tsx";
import { Header } from "../components/Header.tsx";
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
        <div className="backdrop" aria-hidden="true"><img src="/lincoln.jpg" alt="" /><div className="tint" /><div className="fade" /></div>
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
