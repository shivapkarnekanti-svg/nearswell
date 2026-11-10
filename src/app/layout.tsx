import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/Providers";
import "./globals.css";

// Figtree, self-hosted from the fontsource package (no request to Google at build or run time).
const figtree = localFont({
  src: [
    { path: "../../node_modules/@fontsource/figtree/files/figtree-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/figtree/files/figtree-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Nearswell", template: "%s · Nearswell" },
  description: "What's rising near you. Top local trends for your radius, city, state, or country.",
  applicationName: "Nearswell",
  appleWebApp: { capable: true, title: "Nearswell", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#5B3DF5",
};

// Sets the theme before first paint so there is no light flash for dark-mode users.
const themeScript = `try{var s=JSON.parse(localStorage.getItem("nearswell:v1")||"{}");document.documentElement.setAttribute("data-theme",s.ap==="light"||s.ap==="dark"?s.ap:"system")}catch(e){document.documentElement.setAttribute("data-theme","system")}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="system" className={figtree.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
