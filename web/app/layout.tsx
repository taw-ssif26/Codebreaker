import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CODEBREAKERS: ORBIT-9",
  description: "ORBIT-9 was wiped the night before demo day. Type real Python, watch it run, and bring the terminal back. A CodeBite Camp coding adventure.",
  applicationName: "Codebreakers",
  icons: { icon: "/assets/byte.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
