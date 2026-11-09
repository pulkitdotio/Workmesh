import type { components, operations } from "@/types/api";

export type Schema<K extends keyof components["schemas"]> =
  components["schemas"][K];
export type Role = Schema<"Workspace">["role"];
export type Workspace = Schema<"Workspace">;
export type Project = Schema<"Project">;
export type Task = Schema<"Task">;
export type Member = Schema<"Member">;
export type Document = Schema<"Document">;
export type DocumentMetadata = Schema<"DocumentMetadata">;
export type Proposal = Schema<"Proposal">;
export type Page<T> = {
  data: T[];
  pagination: { limit: number; nextCursor: string | null };
};
export type Operation = keyof operations;
type Json<T> = T extends { content: { "application/json": infer J } }
  ? J
  : never;
export type Reply<K extends Operation> = operations[K]["responses"] extends {
  200: infer R;
}
  ? Json<R>
  : operations[K]["responses"] extends { 201: infer R }
    ? Json<R>
    : never;
export type Input<K extends Operation> = operations[K] extends {
  requestBody: { content: { "application/json": infer B } };
}
  ? B
  : never;

export const canEdit = (role: Role) => role !== "viewer";
export const canAdmin = (role: Role) => role === "owner" || role === "admin";
export const canDeleteWorkspace = (role: Role) => role === "owner";
