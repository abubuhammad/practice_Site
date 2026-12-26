import type { Metadata } from "next";
import "./globals.css";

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
