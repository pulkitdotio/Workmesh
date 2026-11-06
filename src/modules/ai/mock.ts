import type { AIProvider } from "./provider";
import type { Plan } from "./schemas";
export const mockPlan: Plan = {
  project: {
    name: "Synthetic onboarding launch",
    description:
      "A deterministic offline planning fixture for an onboarding release.",
  },
  tasks: [
    {
      tempId: "t1",
      title: "Implement authentication API",
      description: "Build and verify the server authentication boundary.",
      priority: "high",
      dueAt: null,
    },
    {
      tempId: "t2",
      title: "Add profile setup",
      description: "Create the profile setup flow against verified identity.",
      priority: "medium",
      dueAt: null,
    },
    {
      tempId: "t3",
      title: "Run integration verification",
      description: "Verify the complete onboarding flow and tenant isolation.",
      priority: "high",
      dueAt: null,
    },
    {
      tempId: "t4",
      title: "Review release readiness",
      description: "Review verification results and approve release readiness.",
      priority: "medium",
      dueAt: null,
    },
  ],
  dependencies: [
    { prerequisiteTempId: "t1", dependentTempId: "t2" },
    { prerequisiteTempId: "t2", dependentTempId: "t3" },
    { prerequisiteTempId: "t3", dependentTempId: "t4" },
  ],
  milestones: ["Implementation", "Verification", "Readiness review"],
};
export class MockProvider implements AIProvider {
  readonly name = "mock";
  readonly model = "mock-plan-v1";
  async generate(_brief: string, signal: AbortSignal) {
    signal.throwIfAborted();
    return JSON.stringify(mockPlan);
  }
}
