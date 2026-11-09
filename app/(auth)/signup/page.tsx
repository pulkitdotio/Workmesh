import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthScreen } from "@/components/workspace/auth-screen";
import { Loading } from "@/components/workspace/ui";
export const metadata: Metadata = { title: "Create account — AI Work OS" };
export default function SignupPage() {
  return (
    <Suspense fallback={<Loading label="Loading sign up" />}>
      <AuthScreen mode="signup" />
    </Suspense>
  );
}
