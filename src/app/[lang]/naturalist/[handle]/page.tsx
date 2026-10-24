import type { Metadata } from "next";
import PublicProfile from "@/components/me/PublicProfile";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  return { title: `@${(await params).handle}` };
}

export default async function Page({ params }: { params: Promise<{ handle: string }> }) {
  return <PublicProfile handle={(await params).handle} />;
}
