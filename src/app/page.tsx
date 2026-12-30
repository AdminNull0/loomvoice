import { LoomStudio } from "@/components/LoomStudio";

export default function HomePage() {
  return (
    <div className="atelier-linen-ground">
      <section className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 pt-8 pb-6">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-end border-b border-border-hairline pb-5">
          <div>
            <p className="m-0 mb-2 font-mono text-[11px] uppercase tracking-widest text-accent-cochineal">
              Acoustic Handloom Atelier · #personal-expression
            </p>
            <h1 className="m-0 font-serif text-3xl sm:text-5xl font-medium tracking-tight text-text-primary leading-[1.08]">
              Weave a voice you can hold and hear.
            </h1>
          </div>
          <p className="m-0 text-sm text-text-secondary leading-relaxed">
            Speak five seconds or type any phrase to generate a mathematically weaveable 4- or 8-shaft draft, strummable cloth, printable loom card, and downloadable <span className="font-mono text-xs">.wif v1.1</span> CAD file — persisted for free on AWS Amplify Gen 3.
          </p>
        </div>
      </section>

      <LoomStudio />
    </div>
  );
}
