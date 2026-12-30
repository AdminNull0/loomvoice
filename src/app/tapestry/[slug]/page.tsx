import { TapestryHeirloomClient } from "@/components/TapestryHeirloomClient";

export default async function TapestryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="atelier-linen-ground">
      <TapestryHeirloomClient slug={slug} />
    </div>
  );
}
