import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CODEBREAKERS: NULL PROTOCOL",
  description: "Enter the system. Break the code. Find NULL. A CodeBite Camp coding adventure.",
  applicationName: "Codebreakers",
  icons: { icon: "/assets/byte.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
