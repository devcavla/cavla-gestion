import Image from "next/image";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="min-h-screen grid place-items-center px-4 bg-gradient-to-br from-brand-50 via-bg to-accent-50">
      <div className="card w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          <Image src="/logo-cavla.png" alt="CAVLA" width={132} height={107} priority />
          <p className="mt-2 text-sm text-muted">Club Andino Villa La Angostura</p>
        </div>
        <LoginForm next={next} siteKey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || undefined} />
      </div>
    </main>
  );
}
