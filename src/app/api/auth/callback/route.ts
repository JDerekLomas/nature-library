import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Email links and Google both land here, and the one-time code or email token becomes the session cookie.
// Emails carry a token hash (not a PKCE code) so a link requested on a laptop still works when opened on a phone.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as "email" | "magiclink" | "signup" | null;
  const next = searchParams.get("next") ?? "/me";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/me";
  const res = NextResponse.redirect(`${origin}${safeNext}`);
  // the sign-in page sends its own language in `next` (/es/me), so a failed link returns to the same edition
  const failed = `${origin}${/^\/es(?=[/?#]|$)/.test(safeNext) ? "/es" : ""}/signin?error=link`;
  if (!code && !tokenHash) return NextResponse.redirect(failed);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
      },
    }
  );
  const { error } = tokenHash
    ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type ?? "email" })
    : await supabase.auth.exchangeCodeForSession(code!);
  if (error) return NextResponse.redirect(failed);
  return res;
}
