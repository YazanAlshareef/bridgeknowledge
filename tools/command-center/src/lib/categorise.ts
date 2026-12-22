import type { SkillCategory } from "./types";

const RULES: [SkillCategory, RegExp][] = [
  ["UI/UX", /\b(ui|ux|design|accessib|a11y|wcag|typograph|rtl)\b/i],
  ["Frontend development", /\b(react|next\.?js|frontend|css|tailwind|playwright|browser)\b/i],
  ["Backend development", /\b(postgres|database|sql|api|backend|migration|server|mcp)\b/i],
  ["Programming", /\b(code|programming|typescript|refactor|debug|test|review)\b/i],
  ["Data analysis", /\b(data|analysis|analytics|chart|dataviz)\b/i],
  ["Finance", /\b(finance|invoice|accounting|budget|invest)\b/i],
  ["Research", /\b(research|literature|sources|fact)\b/i],
  ["Communication", /\b(email|writing|copy|translat|i18n|locali[sz]ation)\b/i],
  ["Automation", /\b(automat|workflow|schedule|cron|hook)\b/i],
  ["Productivity", /\b(plan|roadmap|log|task|notes|memory)\b/i],
  ["Business", /\b(business|market|seo|strategy|sales)\b/i],
];

/** Keyword-rule guess. The UI labels the result "inferred" because skill files do not declare a category. */
export function categorise(name: string, description: string): SkillCategory {
  const text = `${name} ${description}`;
  for (const [cat, re] of RULES) if (re.test(text)) return cat;
  return "Other";
}
