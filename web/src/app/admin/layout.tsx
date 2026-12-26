import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { requireAdminPage } from "@/lib/auth";

export const metadata = { title: "Admin" };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdminPage();
  return (
    <>
      <SiteHeader />
      <div className="border-b border-line bg-wash">
        <nav className="mx-auto flex max-w-7xl gap-5 px-4 py-2 text-sm">
          <Link href="/admin" className="hover:text-brand">
            Overview
          </Link>
          <Link href="/admin/import" className="hover:text-brand">
            Import content
          </Link>
          <Link href="/admin/users" className="hover:text-brand">
            Users
          </Link>
          <Link href="/admin/payments" className="hover:text-brand">
            Payments
          </Link>
        </nav>
      </div>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
    </>
  );
}
