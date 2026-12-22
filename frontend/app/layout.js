import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";

// Atkinson Hyperlegible was designed by the Braille Institute for low-vision readers:
// letterforms that are easy to tell apart (I l 1, O 0, b d p q).
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
  display: "swap",
  adjustFontFallback: false,
});

const atkinsonMono = Atkinson_Hyperlegible_Mono({
  variable: "--font-atkinson-mono",
  subsets: ["latin"],
  display: "swap",
  adjustFontFallback: false,
});

export const metadata = {
  title: "SceneVoice: hear what your camera sees",
  description:
    "An assistive web app that detects objects, reads printed text and speaks a short description of the scene in front of your camera.",
  applicationName: "SceneVoice",
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070b14" },
    { media: "(prefers-color-scheme: light)", color: "#f3f5f9" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Applies the saved theme, text size and motion preference before the first paint,
// so a user who chose high contrast never sees a flash of the default theme.
const PREFERENCES_SCRIPT = `
try {
  var s = JSON.parse(localStorage.getItem("scenevoice.settings") || "{}");
  var d = document.documentElement;
  var theme = s.theme || (matchMedia("(prefers-contrast: more)").matches ? "contrast" : "midnight");
  d.dataset.theme = theme;
  d.dataset.scale = s.textScale || "md";
  if (s.reduceMotion) d.dataset.motion = "reduce";
} catch (e) {}
`;

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      data-theme="midnight"
      data-scale="md"
      suppressHydrationWarning
      className={`${atkinson.variable} ${atkinsonMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFERENCES_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}
