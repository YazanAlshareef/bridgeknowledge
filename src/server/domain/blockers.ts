import type {
  BlockerBlocks,
  BlockerCategory,
  BlockerStatus,
} from "./agent-runtime";

/**
 * The blockers known when the register was created (D-0046). Each states what
 * is missing, why it matters, and what keeps going meanwhile. They are seeded
 * once (by key); after that the database row is the truth and an administrator
 * changes its status. A key is never reused for a different blocker.
 *
 * None of these text fields may hold a secret, a key or a person's data.
 */
export interface KnownBlocker {
  key: string;
  title: string;
  category: BlockerCategory;
  description: string;
  affected: string;
  missing: string;
  whyNeeded: string;
  canContinue: string;
  proposedResolution: string;
  blocks: readonly BlockerBlocks[];
  ownerAction: string;
  status: BlockerStatus;
}

export const KNOWN_BLOCKERS: readonly KnownBlocker[] = [
  {
    key: "BLK-001",
    title: "Gemini key and model are not set in the hosting environment",
    category: "credential",
    description:
      "The shared model service is built and tested against a fake provider. In production it reports 'No model is connected' until GEMINI_API_KEY and GEMINI_MODEL exist as server-side environment variables.",
    affected:
      "Sales Advisor wording, and every agent that will draft with a model (Marketing, Visa Guidance, Student Care, Admissions drafts).",
    missing:
      "GEMINI_API_KEY (marked Sensitive) and GEMINI_MODEL set for Production in the Vercel project, then a redeploy.",
    whyNeeded:
      "Without them no agent can call Gemini. Agents fall back to fixed wording and say so.",
    canContinue:
      "All deterministic work, the queue and worker, scheduled checks, the Control Room, and every test (they use a mock provider).",
    proposedResolution:
      "Set the key in Vercel > Settings > Environment Variables, choose a stable model (for example gemini-2.5-flash), redeploy, then press 'Run a check' on Google Gemini in /admin/agents.",
    blocks: ["integration", "production"],
    ownerAction:
      "Add GEMINI_API_KEY and GEMINI_MODEL in Vercel for Production and redeploy. Never paste the key into chat or a file.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-002",
    title: "A real Gemini text generation has not been proven end to end",
    category: "integration",
    description:
      "From the build environment the key was accepted by Google (the model list returned successfully), but a real generate call through the project's provider was not completed, so response parsing and usage reporting are unproven against the live API.",
    affected: "Shared Gemini service (src/server/ai).",
    missing:
      "One successful 'Run a check' from /admin/agents in an environment where the key is configured, which stores a verified result.",
    whyNeeded:
      "'Configured' is not 'working'. The Control Room only shows Verified after a real call succeeds.",
    canContinue:
      "Everything that does not need a live model. Agents degrade to plain wording.",
    proposedResolution:
      "After BLK-001, press 'Run a check' on Google Gemini. If it fails with 'rejected', the key or model name is wrong; 'rate_limited' means wait.",
    blocks: ["integration", "production"],
    ownerAction: "Press 'Run a check' on the Gemini row after BLK-001 is done.",
    status: "workaround_available",
  },
  {
    key: "BLK-003",
    title: "An API key was pasted into a chat message and must be rotated",
    category: "credential",
    description:
      "A Gemini API key appeared in plain text in a conversation. It was not written to any file, commit or log by the build agent, but a secret that has been in a chat transcript should be treated as exposed.",
    affected: "Gemini account and billing.",
    missing:
      "A new key created in Google AI Studio and the old one deleted there.",
    whyNeeded: "An exposed key can be used by anyone who reads the transcript.",
    canContinue: "All work. No code depends on the old key.",
    proposedResolution:
      "In https://aistudio.google.com/apikey delete the exposed key, create a new one, and put only the new one in Vercel (BLK-001).",
    blocks: ["production"],
    ownerAction: "Rotate the Gemini key and store the new one only in Vercel.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-004",
    title: "Nothing calls the worker on a schedule in production yet",
    category: "infrastructure",
    description:
      "The queue and worker exist and are secured by CRON_SECRET, but a scheduler must call /api/v1/internal/worker/tick. Vercel Hobby crons run at most daily; the GitHub Actions workflow in the repository can call it every five minutes once two repository secrets exist.",
    affected: "All scheduled and background agent work.",
    missing:
      "CRON_SECRET in Vercel (32+ random characters), and repository secrets WORKER_TICK_URL and CRON_SECRET for the GitHub Actions scheduler.",
    whyNeeded:
      "Without a caller the platform processes queued work only when something else triggers a tick. It cannot be called continuous.",
    canContinue:
      "Building and testing everything else. The tick can be run by hand with the secret.",
    proposedResolution:
      "Generate a random secret, add it to Vercel and to GitHub Actions secrets, add the production URL as WORKER_TICK_URL. A paid Vercel plan allows a per-minute cron instead.",
    blocks: ["production"],
    ownerAction:
      "Add CRON_SECRET (Vercel and GitHub) and WORKER_TICK_URL (GitHub) once the production URL is known.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-005",
    title: "The live site cannot be inspected from the build environment",
    category: "infrastructure",
    description:
      "The build container's network policy refuses connections to *.vercel.app, so the deployed commit, the live database and the live environment variables could not be checked directly. Vercel reports preview deployments succeed for the pull request.",
    affected: "Any claim about what is running in production.",
    missing:
      "Either the environment's network policy allowing the production host, or the owner reading the deployed commit and /api/v1/health from the live site.",
    whyNeeded:
      "'Deployed' and 'verified in production' can only be claimed after a live check.",
    canContinue: "All development, tests and previews reported by GitHub.",
    proposedResolution:
      "Add the production host under Allowed domains in the environment's network settings, or paste the output of /api/v1/health.",
    blocks: ["production"],
    ownerAction:
      "Allow the production domain in the environment network settings, or report what /api/v1/health returns.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-006",
    title: "Production database is not confirmed",
    category: "infrastructure",
    description:
      "The project documents that a Neon database must be attached to the Vercel project. It has not been confirmed, and migrations 0009 to 0017 have never run in production.",
    affected: "Every feature that stores data, including all agents.",
    missing:
      "Confirmation that Neon is attached, and a successful dry run of migrations 0009 to 0017 on a Neon branch.",
    whyNeeded:
      "A deploy of this branch runs the migrations on the production database.",
    canContinue: "Everything against local and CI databases.",
    proposedResolution:
      "Create a Neon branch, point a Preview deployment at it, deploy, check /api/v1/health, then merge.",
    blocks: ["production"],
    ownerAction:
      "Confirm the database, and run the migrations on a Neon branch first.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-007",
    title: "The agent platform is not on main: review and merge are required",
    category: "decision",
    description:
      "All agent work, security and privacy work lives in pull request 30, not on main. Repository policy requires a reviewer who did not write the code before merging.",
    affected: "Everything that should reach production.",
    missing: "An independent review and an explicit merge of pull request 30.",
    whyNeeded:
      "Merging to main starts a production deployment that migrates the database.",
    canContinue: "Building on top of the branch in stacked pull requests.",
    proposedResolution:
      "Have a fresh session or person review the diff, then merge once checks are green and BLK-006 is done.",
    blocks: ["production"],
    ownerAction: "Arrange the independent review and merge pull request 30.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-008",
    title: "No email provider is chosen",
    category: "integration",
    description:
      "No agent can send email. Admissions, Support, Student Care and Marketing produce drafts for staff only.",
    affected: "Admissions, Omnichannel Support, Student Care, Marketing.",
    missing:
      "A provider decision, a sending domain with verified DNS, and an API key.",
    whyNeeded:
      "Any external message needs a real channel plus the approval controls already built.",
    canContinue:
      "Drafting, review queues and approvals. The send tool does not exist and is guarded by a test.",
    proposedResolution:
      "Choose a provider (for example Resend or Postmark), verify the domain, add the key as a server secret.",
    blocks: ["integration", "production"],
    ownerAction: "Choose an email provider and supply a domain and key.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-009",
    title: "Legal business details for the legal pages",
    category: "legal",
    description:
      "The privacy notice, terms and cookie pages need the operator's legal name, registered address, governing law and a privacy contact. These are not in the repository and are not invented.",
    affected: "/privacy, /terms, /cookies and data-request handling.",
    missing:
      "Registered legal name, address, governing law and jurisdiction, privacy contact address.",
    whyNeeded:
      "A privacy notice that names no controller is not a usable notice.",
    canContinue: "The existing pages stay, with the missing items marked.",
    proposedResolution:
      "Owner supplies the details; a lawyer reviews the wording.",
    blocks: ["production"],
    ownerAction: "Provide the legal details and arrange a legal read.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-010",
    title: "Real college and course data",
    category: "data",
    description:
      "The catalogue holds 20 illustrative schools and 60 courses. The Sales Advisor and Admissions agents recommend whatever is published.",
    affected: "Sales Advisor, Admissions, Pricing & Database.",
    missing:
      "Verified school, course, price and accreditation data with a named source for each.",
    whyNeeded:
      "Agents must never recommend or quote invented data to real families.",
    canContinue:
      "Data-quality tooling, import validation, and clearly labelled demo data.",
    proposedResolution:
      "Provide a spreadsheet per college; the validated import workflow checks it before publishing.",
    blocks: ["production"],
    ownerAction: "Provide verified college and course data.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-011",
    title: "Verified knowledge-base articles and visa sources",
    category: "business",
    description:
      "The knowledge base is empty. Customer Support answers only from verified public articles, and Visa Guidance must cite verified official sources.",
    affected:
      "Omnichannel Support, Visa Guidance, Complaints (policy article).",
    missing:
      "Written and verified articles (support policies, complaints policy) and a list of official visa sources per destination.",
    whyNeeded: "Agents may not invent policies or immigration rules.",
    canContinue: "The workflow, review queue and unanswered-question handling.",
    proposedResolution:
      "Staff write articles at /admin/knowledge and press Verify.",
    blocks: ["production"],
    ownerAction: "Write and verify the first articles.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-012",
    title: "WhatsApp and social messaging channels are not connected",
    category: "integration",
    description:
      "Omnichannel Support works on the website only. Other channels need a provider account and credentials.",
    affected: "Omnichannel Support, Student Care.",
    missing:
      "A messaging provider (for example WhatsApp Business) account, credentials and message templates.",
    whyNeeded:
      "A channel is not claimed connected until a real end-to-end test passes.",
    canContinue:
      "Website support, ticketing, escalation, and the channel boundary.",
    proposedResolution: "Choose the channels and open provider accounts.",
    blocks: ["integration"],
    ownerAction: "Choose channels and provide provider credentials.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-013",
    title: "Native Arabic review of agent and legal copy",
    category: "business",
    description:
      "Arabic wording for the agents and legal pages was not read by a native speaker; register differs between pages.",
    affected: "All Arabic pages.",
    missing: "A native Arabic read and a decision on register.",
    whyNeeded: "Quality and consistency for the target audience.",
    canContinue: "All English and structural work.",
    proposedResolution: "A native speaker reviews the copy files.",
    blocks: ["production"],
    ownerAction: "Arrange a native Arabic review.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-014",
    title: "Retention, deletion and the model data flow are not authorised",
    category: "legal",
    description:
      "Data requests are recorded but no code deletes or exports data. Sending personal, immigration or financial data to a model provider abroad has not been reviewed.",
    affected: "Privacy features, every agent that could send data to Gemini.",
    missing:
      "A lawyer's view under PDPL and the other target markets, and retention periods.",
    whyNeeded:
      "Until reviewed, agents send no sensitive personal data to a model.",
    canContinue:
      "Agents use only minimised, non-sensitive prompts or no model at all.",
    proposedResolution: "Legal review, then build deletion and export.",
    blocks: ["production"],
    ownerAction: "Arrange the legal review and decide retention periods.",
    status: "waiting_for_owner",
  },
  {
    key: "BLK-015",
    title: "Flights and payments are not built",
    category: "integration",
    description:
      "No flight provider (Almatar) or payment provider is integrated. The site must not claim a booking or payment was made.",
    affected: "Flight section, payments, Student Care reminders.",
    missing: "Provider decisions, credentials and test accounts.",
    whyNeeded: "Real bookings and payments need real providers.",
    canContinue:
      "All other work. Pages state plainly that these are unavailable.",
    proposedResolution: "Choose providers and open test accounts.",
    blocks: ["integration"],
    ownerAction: "Choose the providers and supply test credentials.",
    status: "waiting_for_provider",
  },
  {
    key: "BLK-016",
    title: "No error monitoring or alerting is configured",
    category: "infrastructure",
    description:
      "The Control Room shows agent runs and worker heartbeats, but there is no external error reporting or paging.",
    affected: "Production operations.",
    missing:
      "A monitoring/error-reporting account and a destination for alerts.",
    whyNeeded:
      "A failure at night is otherwise noticed only when someone opens the Control Room.",
    canContinue: "In-app health, findings and heartbeats work now.",
    proposedResolution:
      "Enable Vercel's observability or add an error-reporting service.",
    blocks: ["production"],
    ownerAction: "Choose and configure monitoring and an alert destination.",
    status: "waiting_for_owner",
  },
];
