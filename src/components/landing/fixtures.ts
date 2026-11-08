// Fixed synthetic marketing examples, never live workspace data.
export const previewTasks = [
  {
    id: "ONB-01",
    title: "Backend API",
    status: "In progress",
    priority: "High",
    assignee: "RK",
    date: "Nov 14",
    kind: "progress",
  },
  {
    id: "ONB-02",
    title: "Frontend Integration",
    status: "To do",
    priority: "High",
    assignee: "JM",
    date: "Nov 16",
    kind: "todo",
  },
  {
    id: "ONB-03",
    title: "QA",
    status: "To do",
    priority: "Medium",
    assignee: "AL",
    date: "Nov 18",
    kind: "todo",
  },
  {
    id: "ONB-04",
    title: "Launch",
    status: "To do",
    priority: "Medium",
    assignee: "RK",
    date: "Nov 20",
    kind: "todo",
  },
] as const;

export const dependencyPath = [
  {
    title: "Backend API",
    state: "Overdue",
    detail: "Due Nov 14",
    source: true,
  },
  {
    title: "Frontend Integration",
    state: "Waiting on API",
    detail: "Direct dependency",
    source: false,
  },
  {
    title: "QA",
    state: "Downstream impact",
    detail: "Through frontend integration",
    source: false,
  },
  {
    title: "Launch",
    state: "Downstream impact",
    detail: "Through QA",
    source: false,
  },
] as const;

export const knowledgeExcerpt =
  "Onboarding is ready to launch once the authentication API, frontend integration, and end-to-end QA are complete.";
