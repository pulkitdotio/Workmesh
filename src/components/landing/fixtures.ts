// Fixed synthetic marketing examples, never live workspace data.
// Listed in prerequisite order for the proposal and dependency example.
export const previewTasks = [
  {
    id: "ONB-01",
    title: "Backend API",
    status: "In progress",
    riskState: "Overdue",
    assignee: "RK",
    date: "Nov 14",
    kind: "progress",
  },
  {
    id: "ONB-02",
    title: "Frontend Integration",
    status: "To do",
    riskState: "Waiting on API",
    assignee: "JM",
    date: "Nov 16",
    kind: "todo",
  },
  {
    id: "ONB-03",
    title: "QA",
    status: "To do",
    riskState: "Downstream impact",
    assignee: "AL",
    date: "Nov 18",
    kind: "todo",
  },
  {
    id: "ONB-04",
    title: "Launch",
    status: "To do",
    riskState: "Downstream impact",
    assignee: "RK",
    date: "Nov 20",
    kind: "todo",
  },
] as const;

export const knowledgeExcerpt =
  "Onboarding is ready to launch once the authentication API, frontend integration, and end-to-end QA are complete.";
