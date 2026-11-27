import Image from "next/image";
import Link from "next/link";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="bg-brand-dark text-white">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
          <span className="bg-white rounded-lg p-1"><Image src="/logo-cavla.png" alt="CAVLA" width={40} height={32} /></span>
          <span className="font-semibold flex-1">Club Andino Villa La Angostura · Reservas</span>
          <Link href="/login" className="text-sm text-white/80 hover:text-white">Soy socio</Link>
        </div>
      </header>
      <main className="max-w-4xl mx-auto p-4 md:p-8">{children}</main>
    </div>
  );
}
