import { Suspense } from "react";
import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import SignIn from "@/components/me/SignIn";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).me.signinPage;
  return { title: t.title, description: t.metaDesc };
}

export default function Page() {
  return (
    <Suspense>
      <SignIn />
    </Suspense>
  );
}
