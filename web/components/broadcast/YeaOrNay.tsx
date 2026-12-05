// Yea or Nay's broadcast scenes, converted from the design canvas's StreamYon boards (Open, Host, Desk, End, Thumbnail).
// Each draws one fixed frame, 1920 by 1080 (the thumbnail 1280 by 720), that OBS loads as a browser source. The boxes the
// boards fill with "[Camera]" and "[Screen]" are left clear, for OBS to put the camera and the document behind them.
import { documentFor, factLine, factsFor, sourceItem, sourceLine, type BroadcastEpisode } from "../../lib/broadcast.ts";
import { Clock } from "./Clock.tsx";

type Scene = { episode: BroadcastEpisode };
type Segmented = Scene & { segment: string; host: string | null };

/** The open title: the show's lockup and tagline over the Capitol. */
export function YonOpen(_: Scene) {
  return (
    <>
      <div style={{ position: "relative", width: "1920px", height: "1080px", boxSizing: "border-box", overflow: "hidden", background: "#0A1230", color: "#E8ECF7", fontFamily: "var(--font-sans), system-ui, sans-serif", scrollbarColor: "#2E5BFF #0A1020" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: "0", overflow: "hidden", pointerEvents: "none" }}>
          <img src="/broadcast/capitol.jpg" alt="" className="sb3-drift" style={{ position: "absolute", left: "-5%", top: "-5%", width: "110%", height: "110%", objectFit: "cover", objectPosition: "50% 46%", filter: "grayscale(1) contrast(1.15) brightness(0.5)" }} />
          <div style={{ position: "absolute", inset: "0", background: "#1B3BB5", mixBlendMode: "color" }} />
          <div style={{ position: "absolute", inset: "0", background: "linear-gradient(180deg, rgba(7,11,22,.66) 0%, rgba(7,11,22,.28) 42%, rgba(7,11,22,.93) 100%)" }} />
        </div>
        <div aria-hidden="true" style={{ position: "absolute", inset: "0", pointerEvents: "none", opacity: "1", background: "linear-gradient(90deg, rgba(79,123,255,.13), rgba(79,123,255,0) 44%, rgba(242,140,56,0) 56%, rgba(242,140,56,.11))" }} />
        <div aria-hidden="true" style={{ position: "absolute", top: "0", bottom: "0", left: "50%", width: "1px", background: "rgba(232,236,247,.1)", pointerEvents: "none" }} />
        <div aria-hidden="true" style={{ position: "absolute", left: "0", right: "0", bottom: "0", height: "240px", background: "linear-gradient(180deg, rgba(5,8,18,0), rgba(5,8,18,.92))", pointerEvents: "none" }} />
        <div style={{ position: "absolute", left: "64px", top: "44px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "17px" }}>
            <span style={{ display: "inline-flex", width: "60px", height: "60px" }}>
              <svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="" style={{ display: "block" }}>
                <defs>
                  <clipPath id="sbcn">
                    <circle cx="60" cy="60" r="56" />
                  </clipPath>
                  <radialGradient id="sbgn" cx="60" cy="44" r="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#3559E8" />
                    <stop offset=".5" stopColor="#17276A" />
                    <stop offset="1" stopColor="#0A1232" />
                  </radialGradient>
                </defs>
                <circle cx="60" cy="60" r="58.5" fill="#0A1232" stroke="#2E5BFF" strokeWidth="3" />
                <g clipPath="url(#sbcn)">
                  <rect x="0" y="0" width="120" height="120" fill="url(#sbgn)" />
                  <polygon points="50.22,41.92 10.74,35.40 11.51,31.82" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.00s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="50.94,39.77 25.10,28.97 26.05,26.93" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.40s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="52.12,37.84 19.50,14.68 21.75,11.79" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.80s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="53.71,36.23 35.22,15.19 36.97,13.77" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.20s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="55.62,35.01 36.45,-0.11 39.74,-1.71" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.60s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="57.75,34.26 50.36,7.24 52.55,6.74" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.00s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="60.00,34.00 58.17,-5.97 61.83,-5.97" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.40s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="62.25,34.26 67.45,6.74 69.64,7.24" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.80s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="64.38,35.01 80.26,-1.71 83.55,-0.11" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.20s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="66.29,36.23 83.03,13.77 84.78,15.19" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.60s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="67.88,37.84 98.25,11.79 100.50,14.68" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.00s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="69.06,39.77 93.95,26.93 94.90,28.97" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.40s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="69.78,41.92 108.49,31.82 109.26,35.40" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.80s" repeatCount="indefinite" />
                  </polygon>
                  <circle cx="60" cy="44" r="7" fill="#DCE4FF" opacity=".3">
                    <animate attributeName="r" values="6.5;9;6.5" dur="3.6s" repeatCount="indefinite" />
                  </circle>
                  <path d="M0 94 Q30 72 60 80 T120 82 V120 H0Z" fill="#132257" />
                  <path d="M56.5 50 L63.5 50 L66 82 L54 82Z" fill="#C9D5FF" />
                  <polygon points="55.9,58 64.1,58 64.5,63 55.5,63" fill="#2E5BFF" />
                  <polygon points="54.9,70 65.1,70 65.5,75 54.5,75" fill="#2E5BFF" />
                  <rect x="54.5" y="48.4" width="11" height="1.8" rx=".6" fill="#9DB2FF" />
                  <rect x="57" y="40" width="6" height="8.4" fill="#EEF2FF" />
                  <path d="M55.8 40 L60 34.5 L64.2 40Z" fill="#6C8BFF" />
                  <circle cx="60" cy="33.6" r="1" fill="#9DB2FF" />
                  <rect x="58.6" y="77" width="2.8" height="5" rx="1.4" fill="#16245E" />
                  <path d="M0 104 Q34 86 66 94 T120 98 V120 H0Z" fill="#0E1A47" />
                </g>
              </svg>
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
              <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "30px", lineHeight: "1", color: "#E8ECF7" }}>
                Shining Beacon
              </span>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "11px", letterSpacing: ".3em", color: "#C3CCE2" }}>
                MEDIA
              </span>
            </span>
          </span>
        </div>
        <div style={{ position: "absolute", right: "64px", top: "62px" }}>
          <span style={{ display: "block", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "18px", fontWeight: "500", color: "#C3CCE2", letterSpacing: ".26em" }}>
            A SHINING BEACON MEDIA PRODUCTION
          </span>
        </div>
        <div style={{ position: "absolute", left: "480px", top: "40px" }}>
          <div className="sb3-stage" style={{ position: "relative", width: "960px", height: "960px", flex: "none" }}>
            <div className="sb3-3d" style={{ position: "absolute", inset: "0" }}>
              <div style={{ position: "absolute", inset: "0", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
                  <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: ".3em", fontSize: "132px" }}>
                    <svg viewBox="0 0 40 40" aria-hidden="true" style={{ width: "1.7em", height: "1.7em", flex: "none", display: "block" }}>
                      <path d="M18.6 4a16 16 0 0 0 0 32z" fill="#4F7BFF" />
                      <path d="M21.4 4a16 16 0 0 1 0 32z" fill="#F28C38" />
                    </svg>
                    <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "1em", lineHeight: "1", letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>
                      <span style={{ color: "#4F7BFF" }}>
                        Yea
                      </span>
                      <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontStyle: "italic", fontSize: ".7em", color: "#C3CCE2" }}>
                        or
                      </span>
                      <span style={{ color: "#F28C38" }}>
                        Nay
                      </span>
                    </span>
                  </span>
                </div>
              </div>
              <div className="sb3-3d sb3-orbit" aria-hidden="true" style={{ position: "absolute", inset: "0" }}>
                <span className="sb3-face" style={{ position: "absolute", left: "100.00%", top: "50.00%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "94.27%", top: "73.24%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "78.40%", top: "91.15%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "56.03%", top: "99.64%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "32.27%", top: "96.75%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "12.57%", top: "83.16%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "1.45%", top: "61.97%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "1.45%", top: "38.03%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "12.57%", top: "16.84%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "32.27%", top: "3.25%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "56.03%", top: "0.36%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "78.40%", top: "8.85%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
                <span className="sb3-face" style={{ position: "absolute", left: "94.27%", top: "26.76%", width: "26px", height: "26px" }}>
                  <svg viewBox="0 0 20 20" width="100%" height="100%" style={{ display: "block" }}>
                    <polygon points="10.00,0.00 12.25,6.91 19.51,6.91 13.63,11.18 15.88,18.09 10.00,13.82 4.12,18.09 6.37,11.18 0.49,6.91 7.75,6.91" fill="#E8D9A8" />
                  </svg>
                </span>
              </div>
              <div className="sb3-3d" aria-hidden="true" style={{ position: "absolute", inset: "62px", transform: "rotateZ(-21deg) rotateX(-9deg)" }}>
                <div className="sb3-3d sb3-orbit" style={{ position: "absolute", inset: "0", animationDuration: "34s", animationDirection: "reverse" }}>
                  <span style={{ position: "absolute", left: "100.00%", top: "50.00%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "98.55%", top: "61.97%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "94.27%", top: "73.24%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "87.43%", top: "83.16%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "78.40%", top: "91.15%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "67.73%", top: "96.75%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "56.03%", top: "99.64%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "43.97%", top: "99.64%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "32.27%", top: "96.75%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "21.60%", top: "91.15%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "12.57%", top: "83.16%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "5.73%", top: "73.24%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "1.45%", top: "61.97%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "0.00%", top: "50.00%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "1.45%", top: "38.03%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "5.73%", top: "26.76%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "12.57%", top: "16.84%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "21.60%", top: "8.85%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "32.27%", top: "3.25%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "43.97%", top: "0.36%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "56.03%", top: "0.36%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "67.73%", top: "3.25%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "78.40%", top: "8.85%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "87.43%", top: "16.84%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                  <span style={{ position: "absolute", left: "94.27%", top: "26.76%", width: "4.7px", height: "4.7px", margin: "-3.1px", borderRadius: "50%", background: "#9DB2FF", opacity: "0.6" }} />
                  <span style={{ position: "absolute", left: "98.55%", top: "38.03%", width: "7.8px", height: "7.8px", margin: "-3.1px", borderRadius: "50%", background: "#E8D9A8", opacity: "0.85" }} />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div style={{ position: "absolute", left: "0px", top: "812px", width: "1920px" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", textAlign: "center" }}>
            <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "20px", fontWeight: "500", letterSpacing: ".3em", textTransform: "uppercase", color: "#4F7BFF" }}>
              ART. I · BILLS IN CONGRESS
            </span>
            <span style={{ display: "block", fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "54px", fontWeight: "400", color: "#E8ECF7", lineHeight: "1.1" }}>
              One bill. Both sides. Your call.
            </span>
          </div>
        </div>
        <div style={{ position: "absolute", left: "0px", top: "992px", width: "1920px" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
            <svg width="324" height="12" viewBox="0 0 324 12" aria-hidden="true" style={{ display: "block", flex: "none" }}>
              <g fill="#E8D9A8" opacity="0.9">
                <polygon points="6.00,0.00 7.35,4.15 11.71,4.15 8.18,6.71 9.53,10.85 6.00,8.29 2.47,10.85 3.82,6.71 0.29,4.15 4.65,4.15" />
                <polygon points="32.00,0.00 33.35,4.15 37.71,4.15 34.18,6.71 35.53,10.85 32.00,8.29 28.47,10.85 29.82,6.71 26.29,4.15 30.65,4.15" />
                <polygon points="58.00,0.00 59.35,4.15 63.71,4.15 60.18,6.71 61.53,10.85 58.00,8.29 54.47,10.85 55.82,6.71 52.29,4.15 56.65,4.15" />
                <polygon points="84.00,0.00 85.35,4.15 89.71,4.15 86.18,6.71 87.53,10.85 84.00,8.29 80.47,10.85 81.82,6.71 78.29,4.15 82.65,4.15" />
                <polygon points="110.00,0.00 111.35,4.15 115.71,4.15 112.18,6.71 113.53,10.85 110.00,8.29 106.47,10.85 107.82,6.71 104.29,4.15 108.65,4.15" />
                <polygon points="136.00,0.00 137.35,4.15 141.71,4.15 138.18,6.71 139.53,10.85 136.00,8.29 132.47,10.85 133.82,6.71 130.29,4.15 134.65,4.15" />
                <polygon points="162.00,0.00 163.35,4.15 167.71,4.15 164.18,6.71 165.53,10.85 162.00,8.29 158.47,10.85 159.82,6.71 156.29,4.15 160.65,4.15" />
                <polygon points="188.00,0.00 189.35,4.15 193.71,4.15 190.18,6.71 191.53,10.85 188.00,8.29 184.47,10.85 185.82,6.71 182.29,4.15 186.65,4.15" />
                <polygon points="214.00,0.00 215.35,4.15 219.71,4.15 216.18,6.71 217.53,10.85 214.00,8.29 210.47,10.85 211.82,6.71 208.29,4.15 212.65,4.15" />
                <polygon points="240.00,0.00 241.35,4.15 245.71,4.15 242.18,6.71 243.53,10.85 240.00,8.29 236.47,10.85 237.82,6.71 234.29,4.15 238.65,4.15" />
                <polygon points="266.00,0.00 267.35,4.15 271.71,4.15 268.18,6.71 269.53,10.85 266.00,8.29 262.47,10.85 263.82,6.71 260.29,4.15 264.65,4.15" />
                <polygon points="292.00,0.00 293.35,4.15 297.71,4.15 294.18,6.71 295.53,10.85 292.00,8.29 288.47,10.85 289.82,6.71 286.29,4.15 290.65,4.15" />
                <polygon points="318.00,0.00 319.35,4.15 323.71,4.15 320.18,6.71 321.53,10.85 318.00,8.29 314.47,10.85 315.82,6.71 312.29,4.15 316.65,4.15" />
              </g>
            </svg>
            <span style={{ display: "block", fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "19px", fontWeight: "400", color: "#E8D9A8", letterSpacing: ".32em" }}>
              E PLURIBUS UNUM
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

/** The host overlay: the bug, the clock, the segment, the host's name, the ticker and the segment's source over the keyed camera. */
export function YonHost({ episode, segment, host }: Segmented) {
  const source = sourceLine(episode, segment);
  return (
    <>
      <div style={{ position: "relative", width: "1920px", height: "1080px", boxSizing: "border-box", overflow: "hidden", background: "transparent", color: "#E8ECF7", fontFamily: "var(--font-sans), system-ui, sans-serif", scrollbarColor: "#2E5BFF #0A1020" }}>
        <div style={{ position: "absolute", left: "64px", top: "44px", width: "1792px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "26px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "16px" }}>
              <span style={{ display: "inline-flex", width: "56px", height: "56px" }}>
                <svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="" style={{ display: "block" }}>
                  <defs>
                    <clipPath id="sbcn">
                      <circle cx="60" cy="60" r="56" />
                    </clipPath>
                    <radialGradient id="sbgn" cx="60" cy="44" r="56" gradientUnits="userSpaceOnUse">
                      <stop offset="0" stopColor="#3559E8" />
                      <stop offset=".5" stopColor="#17276A" />
                      <stop offset="1" stopColor="#0A1232" />
                    </radialGradient>
                  </defs>
                  <circle cx="60" cy="60" r="58.5" fill="#0A1232" stroke="#2E5BFF" strokeWidth="3" />
                  <g clipPath="url(#sbcn)">
                    <rect x="0" y="0" width="120" height="120" fill="url(#sbgn)" />
                    <polygon points="50.22,41.92 10.74,35.40 11.51,31.82" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="50.94,39.77 25.10,28.97 26.05,26.93" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="52.12,37.84 19.50,14.68 21.75,11.79" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.80s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="53.71,36.23 35.22,15.19 36.97,13.77" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.20s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="55.62,35.01 36.45,-0.11 39.74,-1.71" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.60s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="57.75,34.26 50.36,7.24 52.55,6.74" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="60.00,34.00 58.17,-5.97 61.83,-5.97" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="62.25,34.26 67.45,6.74 69.64,7.24" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.80s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="64.38,35.01 80.26,-1.71 83.55,-0.11" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.20s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="66.29,36.23 83.03,13.77 84.78,15.19" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.60s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="67.88,37.84 98.25,11.79 100.50,14.68" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="69.06,39.77 93.95,26.93 94.90,28.97" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="69.78,41.92 108.49,31.82 109.26,35.40" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.80s" repeatCount="indefinite" />
                    </polygon>
                    <circle cx="60" cy="44" r="7" fill="#DCE4FF" opacity=".3">
                      <animate attributeName="r" values="6.5;9;6.5" dur="3.6s" repeatCount="indefinite" />
                    </circle>
                    <path d="M0 94 Q30 72 60 80 T120 82 V120 H0Z" fill="#132257" />
                    <path d="M56.5 50 L63.5 50 L66 82 L54 82Z" fill="#C9D5FF" />
                    <polygon points="55.9,58 64.1,58 64.5,63 55.5,63" fill="#2E5BFF" />
                    <polygon points="54.9,70 65.1,70 65.5,75 54.5,75" fill="#2E5BFF" />
                    <rect x="54.5" y="48.4" width="11" height="1.8" rx=".6" fill="#9DB2FF" />
                    <rect x="57" y="40" width="6" height="8.4" fill="#EEF2FF" />
                    <path d="M55.8 40 L60 34.5 L64.2 40Z" fill="#6C8BFF" />
                    <circle cx="60" cy="33.6" r="1" fill="#9DB2FF" />
                    <rect x="58.6" y="77" width="2.8" height="5" rx="1.4" fill="#16245E" />
                    <path d="M0 104 Q34 86 66 94 T120 98 V120 H0Z" fill="#0E1A47" />
                  </g>
                </svg>
              </span>
              <span style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "28px", lineHeight: "1", color: "#E8ECF7" }}>
                  Shining Beacon
                </span>
                <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "11px", letterSpacing: ".3em", color: "#C3CCE2" }}>
                  MEDIA
                </span>
              </span>
            </span>
            <span aria-hidden="true" style={{ width: "1px", height: "44px", background: "rgba(255,255,255,.25)" }} />
            <span style={{ display: "inline-flex", flexDirection: "row", alignItems: "center", gap: ".34em", fontSize: "32px" }}>
              <svg viewBox="0 0 40 40" aria-hidden="true" style={{ width: "1.25em", height: "1.25em", flex: "none", display: "block" }}>
                <path d="M18.6 4a16 16 0 0 0 0 32z" fill="#4F7BFF" />
                <path d="M21.4 4a16 16 0 0 1 0 32z" fill="#F28C38" />
              </svg>
              <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "1em", lineHeight: "1", letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>
                <span style={{ color: "#4F7BFF" }}>
                  Yea
                </span>
                <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontStyle: "italic", fontSize: ".7em", color: "#C3CCE2" }}>
                  or
                </span>
                <span style={{ color: "#F28C38" }}>
                  Nay
                </span>
              </span>
            </span>
            <span style={{ flex: "1" }} />
            <span style={{ display: "inline-flex", alignItems: "center", gap: "12px", padding: "10px 16px", border: "1px solid #E8D9A8", borderRadius: "6px", background: "rgba(5,8,18,.72)", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "20px", fontWeight: "600", letterSpacing: ".16em", color: "#E8D9A8", whiteSpace: "nowrap" }}>
              <svg width="16" height="16" viewBox="0 0 10 10" aria-hidden="true" style={{ flex: "none", overflow: "visible" }}>
                <circle cx="5" cy="5" r="3" fill="#E8D9A8">
                  <animate attributeName="opacity" values="1;.4;1" dur="1.6s" repeatCount="indefinite" />
                </circle>
                <circle cx="5" cy="5" r="3" fill="none" stroke="#E8D9A8" strokeWidth="1">
                  <animate attributeName="r" values="3;6" dur="1.6s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values=".7;0" dur="1.6s" repeatCount="indefinite" />
                </circle>
              </svg>
              ON AIR
            </span>
            <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "22px", color: "#E8ECF7", whiteSpace: "nowrap" }}>
              {<Clock />}
            </span>
          </div>
        </div>
        <div style={{ position: "absolute", left: "64px", top: "150px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "14px", padding: "10px 18px", background: "linear-gradient(180deg, rgba(24,36,78,.92), rgba(9,14,32,.94))", boxShadow: "inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.5), 0 18px 40px rgba(0,0,0,.45)", border: "1px solid rgba(255,255,255,.16)", borderRadius: "6px" }}>
            <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "17px", letterSpacing: ".2em", color: "#4F7BFF" }}>
              SEGMENT
            </span>
            <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontSize: "28px", fontWeight: "600" }}>
              {segment}
            </span>
          </span>
        </div>
        <div style={{ position: "absolute", left: "64px", top: "786px" }}>
          <div className="sb3-stage sb3-reflect" aria-hidden="true" style={{ width: "136px", height: "136px", flex: "none" }}>
            <div className="sb3-3d sb3-spin" style={{ position: "relative", width: "100%", height: "100%" }}>
              <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(-7px)" }} />
              <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(-5px)" }} />
              <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(-3px)" }} />
              <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(-1px)" }} />
              <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(1px)" }} />
              <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(3px)" }} />
              <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(5px)" }} />
              <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(7px)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(0.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.92)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(9.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.95)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(18.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.98)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(27.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.99)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(36.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(1.00)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(45.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(1.00)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(54.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.99)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(63.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.96)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(72.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.94)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(81.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.90)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(90.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.85)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(99.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.80)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(108.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.75)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(117.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.69)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(126.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.63)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(135.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.67)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(144.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.72)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(153.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.78)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(162.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.83)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(171.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.88)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(180.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.92)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(189.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.95)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(198.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.98)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(207.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.99)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(216.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(1.00)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(225.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(1.00)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(234.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.99)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(243.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.96)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(252.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.94)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(261.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.90)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(270.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.85)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(279.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.80)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(288.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.75)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(297.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.69)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(306.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.63)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(315.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.67)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(324.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.72)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(333.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.78)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(342.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.83)" }} />
              <span style={{ position: "absolute", left: "50%", top: "50%", width: "11.5px", height: "16.4px", margin: "-8.2px 0 0 -5.8px", transform: "rotateZ(351.0deg) translateY(-68.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.88)" }} />
              <span className="sb3-hide" style={{ position: "absolute", inset: "0", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", transform: "translateZ(8px)", background: "radial-gradient(circle at 35% 28%, #1F3486, #0A1232 72%)", boxShadow: "inset 0 0 0 3px #E8D9A8, inset 0 0 0 7px rgba(10,18,50,.9), inset 0 0 0 8px rgba(232,217,168,.4), inset 0 0 0 10.6px rgba(10,18,50,0), inset 0 0 0 11.6px rgba(232,217,168,.3)", overflow: "hidden" }}>
                <span aria-hidden="true" style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "repeating-conic-gradient(rgba(232,217,168,.85) 0 1.6deg, rgba(0,0,0,0) 1.6deg 5deg)", WebkitMask: "radial-gradient(circle, rgba(0,0,0,0) 0 89%, #000 89.6% 92.6%, rgba(0,0,0,0) 93.2%)", mask: "radial-gradient(circle, rgba(0,0,0,0) 0 89%, #000 89.6% 92.6%, rgba(0,0,0,0) 93.2%)" }} />
                <svg viewBox="0 0 40 40" aria-hidden="true" style={{ width: "56%", height: "56%", flex: "none", display: "block" }}>
                  <path d="M18.6 4a16 16 0 0 0 0 32z" fill="#4F7BFF" />
                  <path d="M21.4 4a16 16 0 0 1 0 32z" fill="#F28C38" />
                </svg>
                <span className="sb3-glint" style={{ position: "absolute", inset: "0", borderRadius: "50%", mixBlendMode: "screen" }} />
              </span>
              <span className="sb3-hide" style={{ position: "absolute", inset: "0", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", transform: "rotateY(180deg) translateZ(8px)", background: "radial-gradient(circle at 35% 28%, #1F3486, #0A1232 72%)", boxShadow: "inset 0 0 0 3px #E8D9A8, inset 0 0 0 7px rgba(10,18,50,.9), inset 0 0 0 8px rgba(232,217,168,.4), inset 0 0 0 10.6px rgba(10,18,50,0), inset 0 0 0 11.6px rgba(232,217,168,.3)", overflow: "hidden" }}>
                <span aria-hidden="true" style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "repeating-conic-gradient(rgba(232,217,168,.85) 0 1.6deg, rgba(0,0,0,0) 1.6deg 5deg)", WebkitMask: "radial-gradient(circle, rgba(0,0,0,0) 0 89%, #000 89.6% 92.6%, rgba(0,0,0,0) 93.2%)", mask: "radial-gradient(circle, rgba(0,0,0,0) 0 89%, #000 89.6% 92.6%, rgba(0,0,0,0) 93.2%)" }} />
                <svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="" style={{ display: "block" }}>
                  <defs>
                    <clipPath id="sbcm">
                      <circle cx="60" cy="60" r="56" />
                    </clipPath>
                    <radialGradient id="sbgm" cx="60" cy="44" r="56" gradientUnits="userSpaceOnUse">
                      <stop offset="0" stopColor="#3559E8" />
                      <stop offset=".5" stopColor="#17276A" />
                      <stop offset="1" stopColor="#0A1232" />
                    </radialGradient>
                  </defs>
                  <circle cx="60" cy="60" r="58.5" fill="#0A1232" stroke="#2E5BFF" strokeWidth="3" />
                  <g clipPath="url(#sbcm)">
                    <rect x="0" y="0" width="120" height="120" fill="url(#sbgm)" />
                    <polygon points="50.22,41.92 10.74,35.40 11.51,31.82" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="50.94,39.77 25.10,28.97 26.05,26.93" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="52.12,37.84 19.50,14.68 21.75,11.79" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.80s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="53.71,36.23 35.22,15.19 36.97,13.77" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.20s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="55.62,35.01 36.45,-0.11 39.74,-1.71" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.60s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="57.75,34.26 50.36,7.24 52.55,6.74" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="60.00,34.00 58.17,-5.97 61.83,-5.97" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="62.25,34.26 67.45,6.74 69.64,7.24" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.80s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="64.38,35.01 80.26,-1.71 83.55,-0.11" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.20s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="66.29,36.23 83.03,13.77 84.78,15.19" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.60s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="67.88,37.84 98.25,11.79 100.50,14.68" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="69.06,39.77 93.95,26.93 94.90,28.97" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="69.78,41.92 108.49,31.82 109.26,35.40" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.80s" repeatCount="indefinite" />
                    </polygon>
                    <circle cx="60" cy="44" r="7" fill="#DCE4FF" opacity=".3">
                      <animate attributeName="r" values="6.5;9;6.5" dur="3.6s" repeatCount="indefinite" />
                    </circle>
                    <path d="M0 94 Q30 72 60 80 T120 82 V120 H0Z" fill="#132257" />
                    <path d="M56.5 50 L63.5 50 L66 82 L54 82Z" fill="#C9D5FF" />
                    <polygon points="55.9,58 64.1,58 64.5,63 55.5,63" fill="#2E5BFF" />
                    <polygon points="54.9,70 65.1,70 65.5,75 54.5,75" fill="#2E5BFF" />
                    <rect x="54.5" y="48.4" width="11" height="1.8" rx=".6" fill="#9DB2FF" />
                    <rect x="57" y="40" width="6" height="8.4" fill="#EEF2FF" />
                    <path d="M55.8 40 L60 34.5 L64.2 40Z" fill="#6C8BFF" />
                    <circle cx="60" cy="33.6" r="1" fill="#9DB2FF" />
                    <rect x="58.6" y="77" width="2.8" height="5" rx="1.4" fill="#16245E" />
                    <path d="M0 104 Q34 86 66 94 T120 98 V120 H0Z" fill="#0E1A47" />
                  </g>
                </svg>
                <span className="sb3-glint" style={{ position: "absolute", inset: "0", borderRadius: "50%", mixBlendMode: "screen" }} />
              </span>
            </div>
          </div>
        </div>
        <div style={{ position: "absolute", left: "228px", top: "806px", width: "900px" }}>
          {host && (
          <div className="sb3-stage" style={{ perspective: "1600px" }}>
            <div className="sb3-flip" style={{ position: "relative", display: "flex", alignItems: "stretch", background: "linear-gradient(180deg, rgba(24,36,78,.92), rgba(9,14,32,.94))", boxShadow: "inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.5), 0 18px 40px rgba(0,0,0,.45)", border: "1px solid rgba(255,255,255,.18)", borderRadius: "8px", overflow: "hidden" }}>
              <span style={{ width: "12px", background: "#4F7BFF" }} />
              <span style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "20px 30px 22px" }}>
                <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontSize: "46px", fontWeight: "600", lineHeight: "1.05", color: "#E8ECF7" }}>
                  {host}
                </span>
                <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "20px", letterSpacing: ".08em", color: "#4F7BFF" }}>
                  HOST
                </span>
              </span>
              <span className="sb3-glint" style={{ position: "absolute", inset: "0", mixBlendMode: "screen", opacity: ".4" }} />
            </div>
          </div>
          )}
        </div>
        <div style={{ position: "absolute", left: "64px", top: "972px", width: "1792px" }}>
          <div style={{ display: "flex", alignItems: "stretch", height: "64px", background: "linear-gradient(180deg, rgba(24,36,78,.92), rgba(9,14,32,.94))", boxShadow: "inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.5), 0 18px 40px rgba(0,0,0,.45)", border: "1px solid rgba(255,255,255,.16)", borderRadius: "6px", overflow: "hidden" }}>
            {episode.ticker && (
            <span style={{ display: "flex", alignItems: "center", padding: "0 22px", background: "#4F7BFF", color: "#070B16", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "20px", fontWeight: "600", letterSpacing: ".14em", whiteSpace: "nowrap" }}>
              NOW
            </span>
            )}
            {episode.ticker && (
            <span style={{ flex: "1", display: "flex", alignItems: "center", padding: "0 24px", fontSize: "28px", color: "#E8ECF7", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {episode.ticker}
            </span>
            )}
            {source && (
            <span style={{ display: "flex", alignItems: "center", gap: "10px", padding: "0 22px", borderLeft: "1px solid rgba(255,255,255,.16)", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "17px", color: "#C3CCE2", whiteSpace: "nowrap" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
                <path d="M6 3h8l4 4v14H6z" />
                <path d="M14 3v4h4M9 12h6M9 16h6" />
              </svg>
              {source}
            </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** The desk: the document on screen, the camera beside it, the segment's key facts and the document's source. */
export function YonDesk({ episode, segment, host }: Segmented) {
  const source = sourceLine(episode, segment);
  const shown = documentFor(episode, segment);
  const facts = factsFor(episode, segment);
  return (
    <>
      <div style={{ position: "relative", width: "1920px", height: "1080px", boxSizing: "border-box", overflow: "hidden", background: "#0A1230", color: "#E8ECF7", fontFamily: "var(--font-sans), system-ui, sans-serif", scrollbarColor: "#2E5BFF #0A1020" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: "0", overflow: "hidden", pointerEvents: "none" }}>
          <img src="/broadcast/capitol.jpg" alt="" className="sb3-drift" style={{ position: "absolute", left: "-5%", top: "-5%", width: "110%", height: "110%", objectFit: "cover", objectPosition: "50% 46%", filter: "grayscale(1) contrast(1.15) brightness(0.3) blur(6px)" }} />
          <div style={{ position: "absolute", inset: "0", background: "#1B3BB5", mixBlendMode: "color" }} />
          <div style={{ position: "absolute", inset: "0", background: "linear-gradient(180deg, rgba(7,11,22,.66) 0%, rgba(7,11,22,.28) 42%, rgba(7,11,22,.93) 100%)" }} />
        </div>
        <div aria-hidden="true" style={{ position: "absolute", inset: "0", pointerEvents: "none", opacity: "1", background: "linear-gradient(90deg, rgba(79,123,255,.13), rgba(79,123,255,0) 44%, rgba(242,140,56,0) 56%, rgba(242,140,56,.11))" }} />
        <div aria-hidden="true" style={{ position: "absolute", top: "0", bottom: "0", left: "50%", width: "1px", background: "rgba(232,236,247,.1)", pointerEvents: "none" }} />
        <div aria-hidden="true" style={{ position: "absolute", left: "0", right: "0", bottom: "0", height: "240px", background: "linear-gradient(180deg, rgba(5,8,18,0), rgba(5,8,18,.92))", pointerEvents: "none" }} />
        <div style={{ position: "absolute", left: "64px", top: "44px", width: "1792px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "26px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "16px" }}>
              <span style={{ display: "inline-flex", width: "56px", height: "56px" }}>
                <svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="" style={{ display: "block" }}>
                  <defs>
                    <clipPath id="sbcn">
                      <circle cx="60" cy="60" r="56" />
                    </clipPath>
                    <radialGradient id="sbgn" cx="60" cy="44" r="56" gradientUnits="userSpaceOnUse">
                      <stop offset="0" stopColor="#3559E8" />
                      <stop offset=".5" stopColor="#17276A" />
                      <stop offset="1" stopColor="#0A1232" />
                    </radialGradient>
                  </defs>
                  <circle cx="60" cy="60" r="58.5" fill="#0A1232" stroke="#2E5BFF" strokeWidth="3" />
                  <g clipPath="url(#sbcn)">
                    <rect x="0" y="0" width="120" height="120" fill="url(#sbgn)" />
                    <polygon points="50.22,41.92 10.74,35.40 11.51,31.82" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="50.94,39.77 25.10,28.97 26.05,26.93" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="52.12,37.84 19.50,14.68 21.75,11.79" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.80s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="53.71,36.23 35.22,15.19 36.97,13.77" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.20s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="55.62,35.01 36.45,-0.11 39.74,-1.71" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.60s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="57.75,34.26 50.36,7.24 52.55,6.74" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="60.00,34.00 58.17,-5.97 61.83,-5.97" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="62.25,34.26 67.45,6.74 69.64,7.24" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.80s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="64.38,35.01 80.26,-1.71 83.55,-0.11" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.20s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="66.29,36.23 83.03,13.77 84.78,15.19" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.60s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="67.88,37.84 98.25,11.79 100.50,14.68" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.00s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="69.06,39.77 93.95,26.93 94.90,28.97" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.40s" repeatCount="indefinite" />
                    </polygon>
                    <polygon points="69.78,41.92 108.49,31.82 109.26,35.40" fill="#C9D5FF" opacity=".5">
                      <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.80s" repeatCount="indefinite" />
                    </polygon>
                    <circle cx="60" cy="44" r="7" fill="#DCE4FF" opacity=".3">
                      <animate attributeName="r" values="6.5;9;6.5" dur="3.6s" repeatCount="indefinite" />
                    </circle>
                    <path d="M0 94 Q30 72 60 80 T120 82 V120 H0Z" fill="#132257" />
                    <path d="M56.5 50 L63.5 50 L66 82 L54 82Z" fill="#C9D5FF" />
                    <polygon points="55.9,58 64.1,58 64.5,63 55.5,63" fill="#2E5BFF" />
                    <polygon points="54.9,70 65.1,70 65.5,75 54.5,75" fill="#2E5BFF" />
                    <rect x="54.5" y="48.4" width="11" height="1.8" rx=".6" fill="#9DB2FF" />
                    <rect x="57" y="40" width="6" height="8.4" fill="#EEF2FF" />
                    <path d="M55.8 40 L60 34.5 L64.2 40Z" fill="#6C8BFF" />
                    <circle cx="60" cy="33.6" r="1" fill="#9DB2FF" />
                    <rect x="58.6" y="77" width="2.8" height="5" rx="1.4" fill="#16245E" />
                    <path d="M0 104 Q34 86 66 94 T120 98 V120 H0Z" fill="#0E1A47" />
                  </g>
                </svg>
              </span>
              <span style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "28px", lineHeight: "1", color: "#E8ECF7" }}>
                  Shining Beacon
                </span>
                <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "11px", letterSpacing: ".3em", color: "#C3CCE2" }}>
                  MEDIA
                </span>
              </span>
            </span>
            <span aria-hidden="true" style={{ width: "1px", height: "44px", background: "rgba(255,255,255,.25)" }} />
            <span style={{ display: "inline-flex", flexDirection: "row", alignItems: "center", gap: ".34em", fontSize: "32px" }}>
              <svg viewBox="0 0 40 40" aria-hidden="true" style={{ width: "1.25em", height: "1.25em", flex: "none", display: "block" }}>
                <path d="M18.6 4a16 16 0 0 0 0 32z" fill="#4F7BFF" />
                <path d="M21.4 4a16 16 0 0 1 0 32z" fill="#F28C38" />
              </svg>
              <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "1em", lineHeight: "1", letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>
                <span style={{ color: "#4F7BFF" }}>
                  Yea
                </span>
                <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontStyle: "italic", fontSize: ".7em", color: "#C3CCE2" }}>
                  or
                </span>
                <span style={{ color: "#F28C38" }}>
                  Nay
                </span>
              </span>
            </span>
            <span style={{ flex: "1" }} />
            <span style={{ display: "inline-flex", alignItems: "center", gap: "12px", padding: "10px 16px", border: "1px solid #E8D9A8", borderRadius: "6px", background: "rgba(5,8,18,.72)", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "20px", fontWeight: "600", letterSpacing: ".16em", color: "#E8D9A8", whiteSpace: "nowrap" }}>
              <svg width="16" height="16" viewBox="0 0 10 10" aria-hidden="true" style={{ flex: "none", overflow: "visible" }}>
                <circle cx="5" cy="5" r="3" fill="#E8D9A8">
                  <animate attributeName="opacity" values="1;.4;1" dur="1.6s" repeatCount="indefinite" />
                </circle>
                <circle cx="5" cy="5" r="3" fill="none" stroke="#E8D9A8" strokeWidth="1">
                  <animate attributeName="r" values="3;6" dur="1.6s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values=".7;0" dur="1.6s" repeatCount="indefinite" />
                </circle>
              </svg>
              ON AIR
            </span>
            <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "22px", color: "#E8ECF7", whiteSpace: "nowrap" }}>
              {<Clock />}
            </span>
          </div>
        </div>
        <div style={{ position: "absolute", left: "64px", top: "140px", width: "1280px" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "18px" }}>
            <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "17px", letterSpacing: ".2em", color: "#4F7BFF" }}>
              {segment.toUpperCase()}
            </span>
            {episode.ticker && (
            <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontSize: "30px", fontWeight: "600" }}>
              {episode.ticker}
            </span>
            )}
          </div>
        </div>
        <div style={{ position: "absolute", left: "64px", top: "196px", width: "1280px", height: "720px" }}>
          <span aria-hidden="true" style={{ position: "absolute", left: "-2px", top: "-2px", width: "22px", height: "22px", borderLeft: "2px solid #4F7BFF", borderTop: "2px solid #4F7BFF" }} />
          <span aria-hidden="true" style={{ position: "absolute", right: "-2px", top: "-2px", width: "22px", height: "22px", borderRight: "2px solid #4F7BFF", borderTop: "2px solid #4F7BFF" }} />
          <span aria-hidden="true" style={{ position: "absolute", left: "-2px", bottom: "-2px", width: "22px", height: "22px", borderLeft: "2px solid #4F7BFF", borderBottom: "2px solid #4F7BFF" }} />
          <span aria-hidden="true" style={{ position: "absolute", right: "-2px", bottom: "-2px", width: "22px", height: "22px", borderRight: "2px solid #4F7BFF", borderBottom: "2px solid #4F7BFF" }} />
        </div>
        <div style={{ position: "absolute", left: "1384px", top: "196px", width: "472px", height: "354px" }}>

        </div>
        {host && (
        <div style={{ position: "absolute", left: "1384px", top: "566px", width: "472px" }}>
          <div style={{ background: "linear-gradient(180deg, rgba(24,36,78,.92), rgba(9,14,32,.94))", boxShadow: "inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.5), 0 18px 40px rgba(0,0,0,.45)", border: "1px solid rgba(255,255,255,.16)", borderRadius: "6px", padding: "12px 18px" }}>
            <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontSize: "26px", fontWeight: "600" }}>
              {host}
            </span>
          </div>
        </div>
        )}
        {facts.length > 0 && (
        <div style={{ position: "absolute", left: "1384px", top: "650px", width: "472px" }}>
          <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "17px", fontWeight: "500", letterSpacing: ".24em", textTransform: "uppercase", color: "#E8D9A8" }}>
            Key facts
          </span>
          <div style={{ paddingTop: "10px" }}>
            {facts[0] && (
            <div style={{ display: "flex", gap: "14px", alignItems: "baseline", padding: "12px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "34px", lineHeight: "1", color: "#4F7BFF" }}>
                1
              </span>
              <span style={{ fontSize: "22px", lineHeight: "1.35", color: "#C3CCE2" }}>
                {facts[0] && factLine(facts[0])}
              </span>
            </div>
            )}
            {facts[1] && (
            <div style={{ display: "flex", gap: "14px", alignItems: "baseline", padding: "12px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "34px", lineHeight: "1", color: "#4F7BFF" }}>
                2
              </span>
              <span style={{ fontSize: "22px", lineHeight: "1.35", color: "#C3CCE2" }}>
                {facts[1] && factLine(facts[1])}
              </span>
            </div>
            )}
            {facts[2] && (
            <div style={{ display: "flex", gap: "14px", alignItems: "baseline", padding: "12px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "34px", lineHeight: "1", color: "#4F7BFF" }}>
                3
              </span>
              <span style={{ fontSize: "22px", lineHeight: "1.35", color: "#C3CCE2" }}>
                {facts[2] && factLine(facts[2])}
              </span>
            </div>
            )}
          </div>
        </div>
        )}
        <div style={{ position: "absolute", left: "64px", top: "972px", width: "1792px" }}>
          <div style={{ display: "flex", alignItems: "stretch", height: "64px", background: "linear-gradient(180deg, rgba(24,36,78,.92), rgba(9,14,32,.94))", boxShadow: "inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.5), 0 18px 40px rgba(0,0,0,.45)", border: "1px solid rgba(255,255,255,.16)", borderRadius: "6px", overflow: "hidden" }}>
            {shown && (
            <span style={{ display: "flex", alignItems: "center", padding: "0 22px", background: "#4F7BFF", color: "#070B16", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "20px", fontWeight: "600", letterSpacing: ".14em", whiteSpace: "nowrap" }}>
              ON SCREEN
            </span>
            )}
            {shown && (
            <span style={{ flex: "1", display: "flex", alignItems: "center", padding: "0 24px", fontSize: "28px", color: "#E8ECF7", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {shown?.title}
            </span>
            )}
            {source && (
            <span style={{ display: "flex", alignItems: "center", gap: "10px", padding: "0 22px", borderLeft: "1px solid rgba(255,255,255,.16)", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "17px", color: "#C3CCE2", whiteSpace: "nowrap" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
                <path d="M6 3h8l4 4v14H6z" />
                <path d="M14 3v4h4M9 12h6M9 16h6" />
              </svg>
              {source}
            </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** The end card: every source of the episode in rundown order, the credits, and how to send a correction. */
export function YonEnd({ episode, host }: Scene & { host: string | null }) {
  return (
    <>
      <div style={{ position: "relative", width: "1920px", height: "1080px", boxSizing: "border-box", overflow: "hidden", background: "#0A1230", color: "#E8ECF7", fontFamily: "var(--font-sans), system-ui, sans-serif", scrollbarColor: "#2E5BFF #0A1020" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: "0", overflow: "hidden", pointerEvents: "none" }}>
          <img src="/broadcast/capitol.jpg" alt="" className="sb3-drift" style={{ position: "absolute", left: "-5%", top: "-5%", width: "110%", height: "110%", objectFit: "cover", objectPosition: "50% 46%", filter: "grayscale(1) contrast(1.15) brightness(0.3) blur(8px)" }} />
          <div style={{ position: "absolute", inset: "0", background: "#1B3BB5", mixBlendMode: "color" }} />
          <div style={{ position: "absolute", inset: "0", background: "linear-gradient(180deg, rgba(7,11,22,.66) 0%, rgba(7,11,22,.28) 42%, rgba(7,11,22,.93) 100%)" }} />
        </div>
        <div aria-hidden="true" style={{ position: "absolute", inset: "0", pointerEvents: "none", opacity: "1", background: "linear-gradient(90deg, rgba(79,123,255,.13), rgba(79,123,255,0) 44%, rgba(242,140,56,0) 56%, rgba(242,140,56,.11))" }} />
        <div aria-hidden="true" style={{ position: "absolute", top: "0", bottom: "0", left: "50%", width: "1px", background: "rgba(232,236,247,.1)", pointerEvents: "none" }} />
        <div aria-hidden="true" style={{ position: "absolute", left: "0", right: "0", bottom: "0", height: "240px", background: "linear-gradient(180deg, rgba(5,8,18,0), rgba(5,8,18,.92))", pointerEvents: "none" }} />
        <div style={{ position: "absolute", left: "64px", top: "44px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "16px" }}>
            <span style={{ display: "inline-flex", width: "56px", height: "56px" }}>
              <svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="" style={{ display: "block" }}>
                <defs>
                  <clipPath id="sbcn">
                    <circle cx="60" cy="60" r="56" />
                  </clipPath>
                  <radialGradient id="sbgn" cx="60" cy="44" r="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#3559E8" />
                    <stop offset=".5" stopColor="#17276A" />
                    <stop offset="1" stopColor="#0A1232" />
                  </radialGradient>
                </defs>
                <circle cx="60" cy="60" r="58.5" fill="#0A1232" stroke="#2E5BFF" strokeWidth="3" />
                <g clipPath="url(#sbcn)">
                  <rect x="0" y="0" width="120" height="120" fill="url(#sbgn)" />
                  <polygon points="50.22,41.92 10.74,35.40 11.51,31.82" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.00s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="50.94,39.77 25.10,28.97 26.05,26.93" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.40s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="52.12,37.84 19.50,14.68 21.75,11.79" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.80s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="53.71,36.23 35.22,15.19 36.97,13.77" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.20s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="55.62,35.01 36.45,-0.11 39.74,-1.71" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.60s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="57.75,34.26 50.36,7.24 52.55,6.74" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.00s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="60.00,34.00 58.17,-5.97 61.83,-5.97" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.40s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="62.25,34.26 67.45,6.74 69.64,7.24" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.80s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="64.38,35.01 80.26,-1.71 83.55,-0.11" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.20s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="66.29,36.23 83.03,13.77 84.78,15.19" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.60s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="67.88,37.84 98.25,11.79 100.50,14.68" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.00s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="69.06,39.77 93.95,26.93 94.90,28.97" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.40s" repeatCount="indefinite" />
                  </polygon>
                  <polygon points="69.78,41.92 108.49,31.82 109.26,35.40" fill="#C9D5FF" opacity=".5">
                    <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.80s" repeatCount="indefinite" />
                  </polygon>
                  <circle cx="60" cy="44" r="7" fill="#DCE4FF" opacity=".3">
                    <animate attributeName="r" values="6.5;9;6.5" dur="3.6s" repeatCount="indefinite" />
                  </circle>
                  <path d="M0 94 Q30 72 60 80 T120 82 V120 H0Z" fill="#132257" />
                  <path d="M56.5 50 L63.5 50 L66 82 L54 82Z" fill="#C9D5FF" />
                  <polygon points="55.9,58 64.1,58 64.5,63 55.5,63" fill="#2E5BFF" />
                  <polygon points="54.9,70 65.1,70 65.5,75 54.5,75" fill="#2E5BFF" />
                  <rect x="54.5" y="48.4" width="11" height="1.8" rx=".6" fill="#9DB2FF" />
                  <rect x="57" y="40" width="6" height="8.4" fill="#EEF2FF" />
                  <path d="M55.8 40 L60 34.5 L64.2 40Z" fill="#6C8BFF" />
                  <circle cx="60" cy="33.6" r="1" fill="#9DB2FF" />
                  <rect x="58.6" y="77" width="2.8" height="5" rx="1.4" fill="#16245E" />
                  <path d="M0 104 Q34 86 66 94 T120 98 V120 H0Z" fill="#0E1A47" />
                </g>
              </svg>
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
              <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "28px", lineHeight: "1", color: "#E8ECF7" }}>
                Shining Beacon
              </span>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "11px", letterSpacing: ".3em", color: "#C3CCE2" }}>
                MEDIA
              </span>
            </span>
          </span>
        </div>
        <div style={{ position: "absolute", right: "64px", top: "40px" }}>
          <span style={{ display: "inline-flex", flexDirection: "row", alignItems: "center", gap: ".34em", fontSize: "40px" }}>
            <svg viewBox="0 0 40 40" aria-hidden="true" style={{ width: "1.25em", height: "1.25em", flex: "none", display: "block" }}>
              <path d="M18.6 4a16 16 0 0 0 0 32z" fill="#4F7BFF" />
              <path d="M21.4 4a16 16 0 0 1 0 32z" fill="#F28C38" />
            </svg>
            <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "1em", lineHeight: "1", letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>
              <span style={{ color: "#4F7BFF" }}>
                Yea
              </span>
              <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontStyle: "italic", fontSize: ".7em", color: "#C3CCE2" }}>
                or
              </span>
              <span style={{ color: "#F28C38" }}>
                Nay
              </span>
            </span>
          </span>
        </div>
        <div style={{ position: "absolute", left: "110px", top: "170px", width: "1000px" }}>
          <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "18px", fontWeight: "500", letterSpacing: ".26em", textTransform: "uppercase", color: "#E8D9A8" }}>
            Read it yourself
          </span>
          <span style={{ display: "block", fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "76px", fontWeight: "400", color: "#E8ECF7", lineHeight: "1.05", paddingTop: "12px" }}>
            Sources for this episode
          </span>
          <ol style={{ listStyle: "none", margin: "26px 0 0", padding: "0" }}>
            {episode.sources[0] && (
            <li style={{ display: "flex", gap: "18px", alignItems: "baseline", padding: "13px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "18px", color: "#4F7BFF", width: "34px" }}>
                01
              </span>
              <span style={{ fontSize: "25px", lineHeight: "1.3", color: "#E8ECF7" }}>
                {episode.sources[0] && sourceItem(episode.sources[0])}
              </span>
            </li>
            )}
            {episode.sources[1] && (
            <li style={{ display: "flex", gap: "18px", alignItems: "baseline", padding: "13px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "18px", color: "#4F7BFF", width: "34px" }}>
                02
              </span>
              <span style={{ fontSize: "25px", lineHeight: "1.3", color: "#E8ECF7" }}>
                {episode.sources[1] && sourceItem(episode.sources[1])}
              </span>
            </li>
            )}
            {episode.sources[2] && (
            <li style={{ display: "flex", gap: "18px", alignItems: "baseline", padding: "13px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "18px", color: "#4F7BFF", width: "34px" }}>
                03
              </span>
              <span style={{ fontSize: "25px", lineHeight: "1.3", color: "#E8ECF7" }}>
                {episode.sources[2] && sourceItem(episode.sources[2])}
              </span>
            </li>
            )}
            {episode.sources[3] && (
            <li style={{ display: "flex", gap: "18px", alignItems: "baseline", padding: "13px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "18px", color: "#4F7BFF", width: "34px" }}>
                04
              </span>
              <span style={{ fontSize: "25px", lineHeight: "1.3", color: "#E8ECF7" }}>
                {episode.sources[3] && sourceItem(episode.sources[3])}
              </span>
            </li>
            )}
            {episode.sources[4] && (
            <li style={{ display: "flex", gap: "18px", alignItems: "baseline", padding: "13px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "18px", color: "#4F7BFF", width: "34px" }}>
                05
              </span>
              <span style={{ fontSize: "25px", lineHeight: "1.3", color: "#E8ECF7" }}>
                {episode.sources[4] && sourceItem(episode.sources[4])}
              </span>
            </li>
            )}
            {episode.sources[5] && (
            <li style={{ display: "flex", gap: "18px", alignItems: "baseline", padding: "13px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "18px", color: "#4F7BFF", width: "34px" }}>
                06
              </span>
              <span style={{ fontSize: "25px", lineHeight: "1.3", color: "#E8ECF7" }}>
                {episode.sources[5] && sourceItem(episode.sources[5])}
              </span>
            </li>
            )}
          </ol>
        </div>
        <div style={{ position: "absolute", left: "1220px", top: "190px", width: "590px" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "34px" }}>
            <div className="sb3-stage sb3-reflect" aria-hidden="true" style={{ width: "200px", height: "200px", flex: "none" }}>
              <div className="sb3-3d sb3-spin" style={{ position: "relative", width: "100%", height: "100%" }}>
                <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(-7px)" }} />
                <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(-5px)" }} />
                <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(-3px)" }} />
                <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(-1px)" }} />
                <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(1px)" }} />
                <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(3px)" }} />
                <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(5px)" }} />
                <span style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "#16245E", transform: "translateZ(7px)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(0.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.92)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(9.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.95)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(18.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.98)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(27.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.99)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(36.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(1.00)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(45.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(1.00)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(54.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.99)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(63.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.96)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(72.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.94)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(81.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.90)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(90.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.85)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(99.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.80)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(108.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.75)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(117.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.69)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(126.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.63)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(135.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.67)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(144.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.72)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(153.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.78)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(162.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.83)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(171.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.88)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(180.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.92)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(189.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.95)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(198.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.98)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(207.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.99)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(216.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(1.00)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(225.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(1.00)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(234.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.99)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(243.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.96)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(252.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.94)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(261.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.90)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(270.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.85)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(279.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.80)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(288.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.75)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(297.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.69)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(306.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.63)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(315.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.67)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(324.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.72)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(333.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.78)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(342.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.83)" }} />
                <span style={{ position: "absolute", left: "50%", top: "50%", width: "16.5px", height: "16.4px", margin: "-8.2px 0 0 -8.3px", transform: "rotateZ(351.0deg) translateY(-100.3px) rotateX(90deg)", background: "linear-gradient(180deg, #E8D9A8 0 9%, rgba(0,0,0,0) 9% 91%, #E8D9A8 91%), repeating-linear-gradient(90deg, #3A56C8 0 1.4px, #101B4A 1.4px 2.9px)", filter: "brightness(0.88)" }} />
                <span className="sb3-hide" style={{ position: "absolute", inset: "0", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", transform: "translateZ(8px)", background: "radial-gradient(circle at 35% 28%, #1F3486, #0A1232 72%)", boxShadow: "inset 0 0 0 3px #E8D9A8, inset 0 0 0 7px rgba(10,18,50,.9), inset 0 0 0 8px rgba(232,217,168,.4), inset 0 0 0 15.6px rgba(10,18,50,0), inset 0 0 0 16.6px rgba(232,217,168,.3)", overflow: "hidden" }}>
                  <span aria-hidden="true" style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "repeating-conic-gradient(rgba(232,217,168,.85) 0 1.6deg, rgba(0,0,0,0) 1.6deg 5deg)", WebkitMask: "radial-gradient(circle, rgba(0,0,0,0) 0 89%, #000 89.6% 92.6%, rgba(0,0,0,0) 93.2%)", mask: "radial-gradient(circle, rgba(0,0,0,0) 0 89%, #000 89.6% 92.6%, rgba(0,0,0,0) 93.2%)" }} />
                  <svg viewBox="0 0 40 40" aria-hidden="true" style={{ width: "56%", height: "56%", flex: "none", display: "block" }}>
                    <path d="M18.6 4a16 16 0 0 0 0 32z" fill="#4F7BFF" />
                    <path d="M21.4 4a16 16 0 0 1 0 32z" fill="#F28C38" />
                  </svg>
                  <span className="sb3-glint" style={{ position: "absolute", inset: "0", borderRadius: "50%", mixBlendMode: "screen" }} />
                </span>
                <span className="sb3-hide" style={{ position: "absolute", inset: "0", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", transform: "rotateY(180deg) translateZ(8px)", background: "radial-gradient(circle at 35% 28%, #1F3486, #0A1232 72%)", boxShadow: "inset 0 0 0 3px #E8D9A8, inset 0 0 0 7px rgba(10,18,50,.9), inset 0 0 0 8px rgba(232,217,168,.4), inset 0 0 0 15.6px rgba(10,18,50,0), inset 0 0 0 16.6px rgba(232,217,168,.3)", overflow: "hidden" }}>
                  <span aria-hidden="true" style={{ position: "absolute", inset: "0", borderRadius: "50%", background: "repeating-conic-gradient(rgba(232,217,168,.85) 0 1.6deg, rgba(0,0,0,0) 1.6deg 5deg)", WebkitMask: "radial-gradient(circle, rgba(0,0,0,0) 0 89%, #000 89.6% 92.6%, rgba(0,0,0,0) 93.2%)", mask: "radial-gradient(circle, rgba(0,0,0,0) 0 89%, #000 89.6% 92.6%, rgba(0,0,0,0) 93.2%)" }} />
                  <svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="" style={{ display: "block" }}>
                    <defs>
                      <clipPath id="sbcm">
                        <circle cx="60" cy="60" r="56" />
                      </clipPath>
                      <radialGradient id="sbgm" cx="60" cy="44" r="56" gradientUnits="userSpaceOnUse">
                        <stop offset="0" stopColor="#3559E8" />
                        <stop offset=".5" stopColor="#17276A" />
                        <stop offset="1" stopColor="#0A1232" />
                      </radialGradient>
                    </defs>
                    <circle cx="60" cy="60" r="58.5" fill="#0A1232" stroke="#2E5BFF" strokeWidth="3" />
                    <g clipPath="url(#sbcm)">
                      <rect x="0" y="0" width="120" height="120" fill="url(#sbgm)" />
                      <polygon points="50.22,41.92 10.74,35.40 11.51,31.82" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.00s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="50.94,39.77 25.10,28.97 26.05,26.93" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.40s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="52.12,37.84 19.50,14.68 21.75,11.79" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-0.80s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="53.71,36.23 35.22,15.19 36.97,13.77" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.20s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="55.62,35.01 36.45,-0.11 39.74,-1.71" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-1.60s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="57.75,34.26 50.36,7.24 52.55,6.74" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.00s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="60.00,34.00 58.17,-5.97 61.83,-5.97" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.40s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="62.25,34.26 67.45,6.74 69.64,7.24" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-2.80s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="64.38,35.01 80.26,-1.71 83.55,-0.11" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.20s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="66.29,36.23 83.03,13.77 84.78,15.19" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-3.60s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="67.88,37.84 98.25,11.79 100.50,14.68" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.00s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="69.06,39.77 93.95,26.93 94.90,28.97" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.40s" repeatCount="indefinite" />
                      </polygon>
                      <polygon points="69.78,41.92 108.49,31.82 109.26,35.40" fill="#C9D5FF" opacity=".5">
                        <animate attributeName="opacity" values=".26;.96;.26" dur="5.2s" begin="-4.80s" repeatCount="indefinite" />
                      </polygon>
                      <circle cx="60" cy="44" r="7" fill="#DCE4FF" opacity=".3">
                        <animate attributeName="r" values="6.5;9;6.5" dur="3.6s" repeatCount="indefinite" />
                      </circle>
                      <path d="M0 94 Q30 72 60 80 T120 82 V120 H0Z" fill="#132257" />
                      <path d="M56.5 50 L63.5 50 L66 82 L54 82Z" fill="#C9D5FF" />
                      <polygon points="55.9,58 64.1,58 64.5,63 55.5,63" fill="#2E5BFF" />
                      <polygon points="54.9,70 65.1,70 65.5,75 54.5,75" fill="#2E5BFF" />
                      <rect x="54.5" y="48.4" width="11" height="1.8" rx=".6" fill="#9DB2FF" />
                      <rect x="57" y="40" width="6" height="8.4" fill="#EEF2FF" />
                      <path d="M55.8 40 L60 34.5 L64.2 40Z" fill="#6C8BFF" />
                      <circle cx="60" cy="33.6" r="1" fill="#9DB2FF" />
                      <rect x="58.6" y="77" width="2.8" height="5" rx="1.4" fill="#16245E" />
                      <path d="M0 104 Q34 86 66 94 T120 98 V120 H0Z" fill="#0E1A47" />
                    </g>
                  </svg>
                  <span className="sb3-glint" style={{ position: "absolute", inset: "0", borderRadius: "50%", mixBlendMode: "screen" }} />
                </span>
              </div>
            </div>
          </div>
        </div>
        <div style={{ position: "absolute", left: "1220px", top: "500px", width: "590px" }}>
          <div>
            {host && (
            <div style={{ display: "flex", justifyContent: "space-between", gap: "20px", padding: "10px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "17px", letterSpacing: ".14em", color: "#C3CCE2" }}>
                HOST
              </span>
              <span style={{ fontSize: "23px", color: "#E8ECF7" }}>
                {host}
              </span>
            </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", gap: "20px", padding: "10px 0", borderTop: "1px solid rgba(255,255,255,.14)" }}>
              <span style={{ fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "17px", letterSpacing: ".14em", color: "#C3CCE2" }}>
                NEXT EPISODE
              </span>
              <span style={{ fontSize: "23px", color: "#E8ECF7" }}>
                Tue & Thu · 7 PM ET
              </span>
            </div>
          </div>
          <span style={{ display: "block", fontFamily: "var(--font-sans), system-ui, sans-serif", fontSize: "20px", fontWeight: "400", color: "#C3CCE2", lineHeight: "1.45", paddingTop: "22px" }}>
            Got something wrong? Tell us. Corrections are posted with the episode and read on the next one.
          </span>
          <span style={{ display: "block", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "24px", fontWeight: "500", color: "#4F7BFF", paddingTop: "18px" }}>
            shiningbeaconmedia.com/yeaornay
          </span>
          <span style={{ display: "block", fontFamily: "var(--font-sans), system-ui, sans-serif", fontSize: "15px", fontWeight: "400", color: "#9AA6C3", paddingTop: "16px", lineHeight: "1.4" }}>
            U.S. Capitol, west front. Photo: Architect of the Capitol (public domain).
          </span>
        </div>
        <div style={{ position: "absolute", left: "0px", top: "1000px", width: "1920px" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
            <svg width="299" height="11" viewBox="0 0 299 11" aria-hidden="true" style={{ display: "block", flex: "none" }}>
              <g fill="#E8D9A8" opacity="0.9">
                <polygon points="5.50,0.00 6.73,3.80 10.73,3.80 7.50,6.15 8.73,9.95 5.50,7.60 2.27,9.95 3.50,6.15 0.27,3.80 4.27,3.80" />
                <polygon points="29.50,0.00 30.73,3.80 34.73,3.80 31.50,6.15 32.73,9.95 29.50,7.60 26.27,9.95 27.50,6.15 24.27,3.80 28.27,3.80" />
                <polygon points="53.50,0.00 54.73,3.80 58.73,3.80 55.50,6.15 56.73,9.95 53.50,7.60 50.27,9.95 51.50,6.15 48.27,3.80 52.27,3.80" />
                <polygon points="77.50,0.00 78.73,3.80 82.73,3.80 79.50,6.15 80.73,9.95 77.50,7.60 74.27,9.95 75.50,6.15 72.27,3.80 76.27,3.80" />
                <polygon points="101.50,0.00 102.73,3.80 106.73,3.80 103.50,6.15 104.73,9.95 101.50,7.60 98.27,9.95 99.50,6.15 96.27,3.80 100.27,3.80" />
                <polygon points="125.50,0.00 126.73,3.80 130.73,3.80 127.50,6.15 128.73,9.95 125.50,7.60 122.27,9.95 123.50,6.15 120.27,3.80 124.27,3.80" />
                <polygon points="149.50,0.00 150.73,3.80 154.73,3.80 151.50,6.15 152.73,9.95 149.50,7.60 146.27,9.95 147.50,6.15 144.27,3.80 148.27,3.80" />
                <polygon points="173.50,0.00 174.73,3.80 178.73,3.80 175.50,6.15 176.73,9.95 173.50,7.60 170.27,9.95 171.50,6.15 168.27,3.80 172.27,3.80" />
                <polygon points="197.50,0.00 198.73,3.80 202.73,3.80 199.50,6.15 200.73,9.95 197.50,7.60 194.27,9.95 195.50,6.15 192.27,3.80 196.27,3.80" />
                <polygon points="221.50,0.00 222.73,3.80 226.73,3.80 223.50,6.15 224.73,9.95 221.50,7.60 218.27,9.95 219.50,6.15 216.27,3.80 220.27,3.80" />
                <polygon points="245.50,0.00 246.73,3.80 250.73,3.80 247.50,6.15 248.73,9.95 245.50,7.60 242.27,9.95 243.50,6.15 240.27,3.80 244.27,3.80" />
                <polygon points="269.50,0.00 270.73,3.80 274.73,3.80 271.50,6.15 272.73,9.95 269.50,7.60 266.27,9.95 267.50,6.15 264.27,3.80 268.27,3.80" />
                <polygon points="293.50,0.00 294.73,3.80 298.73,3.80 295.50,6.15 296.73,9.95 293.50,7.60 290.27,9.95 291.50,6.15 288.27,3.80 292.27,3.80" />
              </g>
            </svg>
            <span style={{ display: "block", fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "18px", fontWeight: "400", color: "#E8D9A8", letterSpacing: ".32em" }}>
              E PLURIBUS UNUM
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

/** The video thumbnail, 1280 by 720: the episode's hook and what is at stake. */
export function YonThumb({ episode }: Scene) {
  return (
    <>
      <div style={{ position: "relative", width: "1280px", height: "720px", boxSizing: "border-box", overflow: "hidden", background: "#0A1230", color: "#E8ECF7", fontFamily: "var(--font-sans), system-ui, sans-serif", scrollbarColor: "#2E5BFF #0A1020" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: "0", overflow: "hidden", pointerEvents: "none" }}>
          <img src="/broadcast/capitol.jpg" alt="" style={{ position: "absolute", left: "-5%", top: "-5%", width: "110%", height: "110%", objectFit: "cover", objectPosition: "50% 46%", filter: "grayscale(1) contrast(1.15) brightness(0.5)" }} />
          <div style={{ position: "absolute", inset: "0", background: "#1B3BB5", mixBlendMode: "color" }} />
          <div style={{ position: "absolute", inset: "0", background: "linear-gradient(90deg, rgba(7,11,22,.9) 0%, rgba(7,11,22,.55) 55%, rgba(7,11,22,.25) 100%)" }} />
        </div>
        <div aria-hidden="true" style={{ position: "absolute", inset: "0", pointerEvents: "none", opacity: "1", background: "linear-gradient(90deg, rgba(79,123,255,.13), rgba(79,123,255,0) 44%, rgba(242,140,56,0) 56%, rgba(242,140,56,.11))" }} />
        <div aria-hidden="true" style={{ position: "absolute", top: "0", bottom: "0", left: "50%", width: "1px", background: "rgba(232,236,247,.1)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", left: "56px", top: "48px" }}>
          <span style={{ display: "inline-flex", padding: "10px 18px", background: "#4F7BFF", color: "#070B16", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "22px", fontWeight: "600", letterSpacing: ".12em" }}>
            BILL BREAKDOWN
          </span>
        </div>
        {episode.hook && (
        <div style={{ position: "absolute", left: "56px", top: "150px", width: "760px" }}>
          <span style={{ display: "block", fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "118px", fontWeight: "400", color: "#E8ECF7", lineHeight: ".98", textTransform: "uppercase", letterSpacing: "-.01em", textShadow: "0 4px 24px rgba(0,0,0,.6)" }}>
            {episode.hook}
          </span>
        </div>
        )}
        {episode.stake && (
        <div style={{ position: "absolute", left: "56px", top: "430px", width: "700px" }}>
          <span style={{ display: "block", fontFamily: "var(--font-serif), Georgia, serif", fontSize: "36px", fontWeight: "400", color: "#C3CCE2", lineHeight: "1.2" }}>
            {episode.stake}
          </span>
        </div>
        )}
        <div style={{ position: "absolute", left: "56px", bottom: "48px" }}>
          <span style={{ display: "inline-flex", flexDirection: "row", alignItems: "center", gap: ".34em", fontSize: "50px" }}>
            <svg viewBox="0 0 40 40" aria-hidden="true" style={{ width: "1.25em", height: "1.25em", flex: "none", display: "block" }}>
              <path d="M18.6 4a16 16 0 0 0 0 32z" fill="#4F7BFF" />
              <path d="M21.4 4a16 16 0 0 1 0 32z" fill="#F28C38" />
            </svg>
            <span style={{ fontFamily: "var(--font-display), var(--font-serif), Georgia, serif", fontSize: "1em", lineHeight: "1", letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>
              <span style={{ color: "#4F7BFF" }}>
                Yea
              </span>
              <span style={{ fontFamily: "var(--font-serif), Georgia, serif", fontStyle: "italic", fontSize: ".7em", color: "#C3CCE2" }}>
                or
              </span>
              <span style={{ color: "#F28C38" }}>
                Nay
              </span>
            </span>
          </span>
        </div>
        <span aria-hidden="true" style={{ position: "absolute", left: "0", right: "0", bottom: "0", height: "12px", background: "linear-gradient(90deg, #4F7BFF 0 50%, #F28C38 50% 100%)" }} />
      </div>
    </>
  );
}

/** The desk's document, filling OBS's document box: our saved copy in the browser's own PDF viewer, without its toolbar. */
export function YonDocument({ fetchId, title }: { fetchId: number; title: string }) {
  return <iframe className="yon-document" src={`/broadcast/saved/${fetchId}#toolbar=0&navpanes=0&view=FitH`} title={title} />;
}
