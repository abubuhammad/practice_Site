import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next } = await searchParams;
  if (await currentUser()) redirect("/dashboard");
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 items-center bg-wash px-4 py-16">
        <AuthForm mode="register" next={typeof next === "string" ? next : undefined} />
      </main>
      <SiteFooter />
    </>
  );
}
