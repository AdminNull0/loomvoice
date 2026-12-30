import { GalleryClient } from "@/components/GalleryClient";

export default function GalleryPage() {
  return (
    <div className="atelier-linen-ground">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
        <div className="border-b border-border-hairline pb-5">
          <p className="m-0 mb-2 font-mono text-[11px] uppercase tracking-widest text-accent-cochineal">
            Public Collection · Managed PostgreSQL 17
          </p>
          <h1 className="m-0 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-text-primary leading-tight">
            Museum Archive
          </h1>
          <p className="mt-2 mb-0 text-sm text-text-secondary max-w-2xl">
            Every tapestry is served strictly through the RLS-protected <span className="font-mono text-xs">public.public_tapestries</span> view. Open any piece to strum its threads, inspect its handloom draft, or append a family band.
          </p>
        </div>

        <GalleryClient />
      </div>
    </div>
  );
}
