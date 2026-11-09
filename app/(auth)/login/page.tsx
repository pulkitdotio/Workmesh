import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthScreen } from "@/components/workspace/auth-screen";
import { Loading } from "@/components/workspace/ui";
export const metadata: Metadata = { title: "Sign in — AI Work OS" };
export default function LoginPage() {
  return (
    <Suspense fallback={<Loading label="Loading sign in" />}>
      <AuthScreen mode="login" />
    </Suspense>
  );
}
