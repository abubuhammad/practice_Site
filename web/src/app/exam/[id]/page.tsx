import { notFound } from "next/navigation";
import { ExamApp } from "@/components/exam/ExamApp";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Exam" };

export default async function ExamPage({ params }: PageProps<"/exam/[id]">) {
  const { id } = await params;
  const attemptId = Number(id);
  if (!Number.isInteger(attemptId)) notFound();
  await requireUser(`/exam/${attemptId}`);
  return <ExamApp attemptId={attemptId} />;
}
