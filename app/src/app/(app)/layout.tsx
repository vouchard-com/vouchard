import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.workspaceId) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" aria-label="Dashboard" className="inline-flex items-center rounded-lg bg-[#0b0d10] p-1.5">
              <img src="/logo.png" alt="Logo" width={26} height={26} className="block object-contain" />
            </Link>
            <nav className="flex items-center gap-4 text-sm font-medium text-slate-600">
              <Link href="/dashboard" className="hover:text-slate-900">
                Dashboard
              </Link>
              <Link href="/drafts" className="hover:text-slate-900">
                Drafts
              </Link>
              <Link href="/upload" className="hover:text-slate-900">
                Upload
              </Link>
              <Link href="/claims/new" className="hover:text-slate-900">
                New Claim
              </Link>
              <Link href="/import" className="hover:text-slate-900">
                CSV Import
              </Link>
              <Link href="/settings" className="hover:text-slate-900">
                Settings
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>{session.user.email}</span>
            <Link
              href="/api/auth/signout"
              className="rounded border border-slate-200 px-2.5 py-1 text-slate-600 hover:bg-slate-50"
            >
              Sign out
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
