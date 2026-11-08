// Fixed synthetic marketing examples. No live workspace data or API requests.
export const previewTasks = [
  {
    id: "ONB-01",
    title: "Map the onboarding journey",
    status: "Done",
    priority: "Medium",
    assignee: "AL",
    date: "Nov 12",
    kind: "done",
  },
  {
    id: "ONB-02",
    title: "Build the authentication API",
    status: "In progress",
    priority: "High",
    assignee: "RK",
    date: "Nov 14",
    kind: "progress",
  },
  {
    id: "ONB-03",
    title: "Connect the frontend",
    status: "To do",
    priority: "High",
    assignee: "JM",
    date: "Nov 16",
    kind: "todo",
  },
  {
    id: "ONB-04",
    title: "Test the complete journey",
    status: "To do",
    priority: "Medium",
    assignee: "AL",
    date: "Nov 18",
    kind: "todo",
  },
  {
    id: "ONB-05",
    title: "Launch onboarding",
    status: "To do",
    priority: "High",
    assignee: "RK",
    date: "Nov 20",
    kind: "todo",
  },
] as const;

export const knowledgeExcerpt =
  "Onboarding is ready to launch once the authentication API, frontend integration, and end-to-end QA are complete.";
