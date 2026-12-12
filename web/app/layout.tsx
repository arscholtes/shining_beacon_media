import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Libre_Caslon_Display, Newsreader } from "next/font/google";
import type { ReactNode } from "react";
import { Footer } from "../components/Footer.tsx";
import { Header } from "../components/Header.tsx";
import { PasskeyOffer } from "../components/PasskeyOffer.tsx";
import { StaffBar } from "../components/StaffBar.tsx";
import { adminSettings } from "../lib/admin.ts";
import { SITE_LINE, SITE_NAME } from "../lib/nav.ts";
import { cardMetadata } from "../lib/preview.ts";
import { onAdminAddress } from "../lib/site.ts";
import { passkeyOfferFor } from "../lib/viewer.ts";
import "./globals.css";

const display = Libre_Caslon_Display({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const serif = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-serif" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });
const mono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin"], variable: "--font-mono" });

/** Every page's title and link card unless the page gives its own; addresses in the tags are on the public site's name. */
export function generateMetadata(): Metadata {
  return { ...cardMetadata(SITE_NAME, SITE_LINE), metadataBase: new URL(adminSettings().site), title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [admin, offerFor] = await Promise.all([onAdminAddress(), passkeyOfferFor()]);
  return (
    <html lang="en" className={`${display.variable} ${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <div className="backdrop" aria-hidden="true"><img src="/lincoln.jpg" alt="" /><div className="tint" /><div className="fade" /></div>
        {admin ? <StaffBar /> : <Header />}
        <main>{children}</main>
        {offerFor && <PasskeyOffer email={offerFor} />}
        {!admin && <Footer />}
      </body>
    </html>
  );
}
