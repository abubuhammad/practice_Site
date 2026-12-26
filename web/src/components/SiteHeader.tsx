import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { LogoutButton } from "./LogoutButton";

export async function SiteHeader() {
  const user = await currentUser();
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-brand text-sm font-bold text-white">A</span>
          <span>Arodonna Exam Simulator</span>
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/#exams" className="hover:text-brand">
            Exams
          </Link>
          <Link href="/pricing" className="hover:text-brand">
            Pricing
          </Link>
          {user ? (
            <>
              <Link href="/dashboard" className="hover:text-brand">
                My exams
              </Link>
              {user.role === "admin" && (
                <Link href="/admin" className="hover:text-brand">
                  Admin
                </Link>
              )}
              <Link href="/account" className="hidden text-muted hover:text-brand sm:inline">
                {user.name}
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="hover:text-brand">
                Sign in
              </Link>
              <Link href="/register" className="btn-primary">
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-wash">
      <div className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted">
        <p>
          Arodonna Exam Simulator is an independent practice tool. It is not affiliated with, endorsed by, or sponsored by
          Microsoft Corporation or Pearson VUE. Azure and Microsoft are trademarks of Microsoft Corporation. All practice
          questions are original and written from the public skills outlines; they are not questions from any real exam.
        </p>
        <p className="mt-2">© {new Date().getFullYear()} Arodonna ICT</p>
      </div>
    </footer>
  );
}
