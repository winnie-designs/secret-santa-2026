import type { Metadata } from "next";
import { Fraunces, Nunito } from "next/font/google";
import localFont from "next/font/local";
import { ToastProvider } from "@/components/ui";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
  style: ["normal", "italic"],
  variable: "--font-display",
});

// Handwritten face for headers.
const heading = localFont({ src: "./fonts/OnlyYou.otf", variable: "--font-heading", display: "swap" });

const body = Nunito({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "secret santa paws",
  description: "a small, cosy secret santa for the family.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${heading.variable} ${body.variable}`}>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
