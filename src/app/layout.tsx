import type { Metadata } from "next";
import { Inter, Outfit } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { Toaster } from "sonner";
import { MetaPixelAndWhatsApp } from "@/components/shared/meta-pixel-and-whatsapp";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://apexflowpk.vercel.app"),
  title: "ApexFlow — One Engine. Every Industry. Unstoppable Scale.",
  description: "ApexFlow is the operating layer your industry has been missing. 21 purpose-built ERPs, one unified core, zero compromises. From factory floors to hotel lobbies — one platform, infinite scale.",
  openGraph: {
    title: "ApexFlow — 21 Industry-Specific Enterprise ERPs",
    description: "Run your entire industry on one intelligent ERP. Monthly & annual cloud subscriptions with built-in AI, 99.9% uptime SLA, and 24-hour onboarding.",
    url: "https://apexflowpk.vercel.app",
    siteName: "ApexFlow Enterprise ERP",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ApexFlow — One Engine. Every Industry. Unstoppable Scale.",
    description: "21 purpose-built industry ERPs with monthly subscriptions and built-in AI.",
  },
  icons: {
    icon: [
      { url: "/logo-icon.png", sizes: "76x76", type: "image/png" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${outfit.variable} font-sans antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <MetaPixelAndWhatsApp />
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: 'var(--card)',
                border: '1px solid var(--border)',
                color: 'var(--foreground)',
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
