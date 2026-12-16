import { redirect } from "next/navigation";

/**
 * There is no account overview yet; the only account page is privacy. Send a
 * visitor who types /account there rather than to a 404. (Signed-out visitors
 * then go on to sign-in, which brings them back.)
 */
export default function AccountPage(): never {
  redirect("/account/privacy");
}
