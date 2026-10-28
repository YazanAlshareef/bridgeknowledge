/**
 * Whether human education-agent ("agency") accounts can sign up and sign in.
 *
 * They cannot (D-0052). The accounts, `agent_links` and the agent routes are
 * all still here, dormant, so this is a switch and not a deletion: set it back
 * to `true` and agencies can register and sign in again, with their existing
 * accounts and links intact. It is read by the registration roles
 * (`PUBLIC_REGISTRATION_ROLES`), by sign-in, and by session resolution.
 *
 * This is NOT about the AI agents (`ai_agent*`), which are unrelated.
 */
export const AGENCY_SIGN_IN_ENABLED: boolean = false;
