import type { Metadata } from "next";
import "./globals.css";
import LocaleDocumentSync from "./components/LocaleDocumentSync";
import LanguageSwitcher from "./components/LanguageSwitcher";

export const metadata: Metadata = {
  title: "CITY GO — YOUR CITY. ONE APP.",
  description: "Discover food, groceries, local shops and city services in one place.",
  applicationName: "CITY GO",
  icons: { icon: "/city-go-logo.png", apple: "/city-go-logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <LocaleDocumentSync />
        <LanguageSwitcher />
        {children}
      </body>
    </html>
  );
}
