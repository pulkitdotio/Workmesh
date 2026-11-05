declare const authenticated: unique symbol;
export type AuthenticatedActor = Readonly<{
  userId: string;
  method: "bearer" | "cookie";
  [authenticated]: true;
}>;
