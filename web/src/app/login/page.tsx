import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  if (await currentUser()) redirect(typeof next === "string" && next.startsWith("/") ? next : "/dashboard");
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 items-center bg-wash px-4 py-16">
        <AuthForm mode="login" next={typeof next === "string" ? next : undefined} />
      </main>
      <SiteFooter />
    </>
  );
}
