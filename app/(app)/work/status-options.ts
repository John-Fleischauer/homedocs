/* A job's statuses in the order they happen, for its pickers. */
export const STATUS_OPTIONS = [
  ["idea", "Someday"],
  ["planning", "To Do"],
  ["quoted", "Getting Quotes"],
  ["scheduled", "Scheduled"],
  ["in_progress", "In Progress"],
  ["done", "Done"],
  ["dropped", "Dropped"],
] as const;
