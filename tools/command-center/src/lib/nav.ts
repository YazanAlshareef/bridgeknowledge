export const NAV = [
  ["/", "Overview"], ["/agents", "Agents"], ["/skills", "Skills & Tools"], ["/workflows", "Workflows"], ["/tasks", "Tasks"],
  ["/projects", "Projects"], ["/activity", "Live Activity"], ["/logs", "Logs & Errors"], ["/integrations", "Integrations"], ["/settings", "Settings"],
] as const;

export interface SearchItem { label: string; href: string; kind: string }
