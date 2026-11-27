import Link from "next/link";

/** Selector de refugio (Dormilón / Yeti / …) para el formulario de alta */
export function LodgingPicker({ options, current, basePath }: { options: { slug: string; name: string; capacity: number }[]; current: string; basePath: string }) {
  if (options.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Link key={o.slug} href={`${basePath}?r=${o.slug}`} className={`rounded-lg px-4 py-2 text-sm border ${o.slug === current ? "bg-brand text-white border-brand" : "border-border bg-white hover:border-brand"}`}>
          {o.name} <span className="opacity-70">· {o.capacity} lugares</span>
        </Link>
      ))}
    </div>
  );
}
