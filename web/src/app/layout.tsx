import type { Metadata } from "next";
import "./globals.css";

// Every page shows live data or depends on who is signed in: render on request, never at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Arodonna Exam Simulator — practise the real exam experience",
    template: "%s · Arodonna Exam Simulator",
  },
  description:
    "Timed, rules-enforced practice exams for Azure certifications: the same question formats, timing, sections, breaks and scoring as the real exam.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
