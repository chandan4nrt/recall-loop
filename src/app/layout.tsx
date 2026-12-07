import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Recall Loop — learn by writing your own questions",
  description: "Author questions, practise mutated versions on a spaced schedule, rebuild chapters from memory, and recover when you blank out.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
