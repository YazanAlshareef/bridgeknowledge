import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import type { ProductLocale } from "@/server/domain/locale";

/**
 * The words of every email this application sends, in English and Arabic
 * (D-0073). Pure functions: no database, no clock, no environment, so a unit
 * test can read every message.
 *
 * Rules the copy keeps:
 *  - Nothing personal beyond what the link itself needs. A notice says that
 *    something changed and links to it; it never quotes a message, a status, a
 *    school or a price. Email is forwarded, shared and read on lock screens.
 *  - No claim the platform cannot back (bridge-design §5): no "approved", no
 *    "verified by", no urgency.
 *  - Every message says why it was sent and what to do if it was not expected.
 *
 * The Arabic needs a native read before launch, like the rest of the site
 * (docs/MVP_READINESS.md).
 */

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

const BRAND: Record<ProductLocale, string> = {
  en: "Bridge Knowledge",
  ar: "بريدج نولدج",
};

interface Layout {
  locale: ProductLocale;
  heading: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  /** Shown under the button: the link as text, for clients that strip buttons. */
  fallbackLabel?: string;
  footer: string;
}

/** Escapes text for HTML element content and double-quoted attributes. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/*
 * Email clients ignore stylesheets and CSS variables, so these few values are
 * inline here and nowhere else. They follow the site's ink, paper and cobalt
 * tokens (src/design/tokens.ts) by eye; an email is not a component.
 */
const INK = "#16181d";
const MUTED = "#5a6170";
const LINE = "#e3e5ea";
const ACCENT = "#1f4fd1";

function render({
  locale,
  heading,
  paragraphs,
  action,
  fallbackLabel,
  footer,
}: Layout): { text: string; html: string } {
  const dir = locale === "ar" ? "rtl" : "ltr";
  const align = locale === "ar" ? "right" : "left";
  const brand = BRAND[locale];

  const text = [
    heading,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...(action ? [`${action.label}: ${action.url}`, ""] : []),
    "—",
    footer,
    brand,
  ].join("\n");

  const p = (content: string, color = INK) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${color}">${content}</p>`;

  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:24px 16px;background:#ffffff;font-family:'IBM Plex Sans','IBM Plex Sans Arabic',Arial,sans-serif;text-align:${align}" dir="${dir}">
<div style="max-width:560px;margin:0 auto">
${p(`<strong>${escapeHtml(brand)}</strong>`, MUTED)}
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;color:${INK}">${escapeHtml(heading)}</h1>
${paragraphs.map((x) => p(escapeHtml(x))).join("\n")}
${
  action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:${ACCENT};color:#ffffff;text-decoration:none;font-weight:600;font-size:16px">${escapeHtml(action.label)}</a></p>
${fallbackLabel ? p(`${escapeHtml(fallbackLabel)}<br><span dir="ltr" style="word-break:break-all">${escapeHtml(action.url)}</span>`, MUTED) : ""}`
    : ""
}
<hr style="border:0;border-top:1px solid ${LINE};margin:24px 0">
${p(escapeHtml(footer), MUTED)}
</div>
</body>
</html>`;

  return { text, html };
}

const FALLBACK: Record<ProductLocale, string> = {
  en: "If the button does not work, copy this address into your browser:",
  ar: "إذا لم يعمل الزر، انسخ هذا الرابط وافتحه في المتصفح:",
};

export function passwordResetEmail(
  locale: ProductLocale,
  url: string,
  validMinutes: number,
): RenderedEmail {
  const copy =
    locale === "ar"
      ? {
          subject: "إعادة تعيين كلمة المرور",
          heading: "إعادة تعيين كلمة المرور",
          body: [
            "طلب أحدهم إعادة تعيين كلمة المرور لحسابك. لاختيار كلمة مرور جديدة، افتح الرابط أدناه.",
            `الرابط صالح لمدة ${arabicCount(validMinutes, ARABIC_NOUNS.minute, { oblique: true })} ولمرة واحدة فقط.`,
          ],
          action: "اختيار كلمة مرور جديدة",
          footer:
            "إذا لم تطلب ذلك، تجاهل هذه الرسالة: كلمة المرور الحالية لن تتغير.",
        }
      : {
          subject: "Reset your password",
          heading: "Reset your password",
          body: [
            "Someone asked to reset the password for your account. To choose a new one, open the link below.",
            `The link works once, for ${validMinutes} minutes.`,
          ],
          action: "Choose a new password",
          footer:
            "If you did not ask for this, ignore this email: your password stays as it is.",
        };
  return {
    subject: copy.subject,
    ...render({
      locale,
      heading: copy.heading,
      paragraphs: copy.body,
      action: { label: copy.action, url },
      fallbackLabel: FALLBACK[locale],
      footer: copy.footer,
    }),
  };
}

export function passwordChangedEmail(
  locale: ProductLocale,
  resetUrl: string,
): RenderedEmail {
  const copy =
    locale === "ar"
      ? {
          subject: "تم تغيير كلمة المرور",
          heading: "تم تغيير كلمة المرور",
          body: [
            "تم تغيير كلمة المرور لحسابك للتو، وتم تسجيل الخروج من جميع الأجهزة.",
            "إذا كنت أنت من قام بذلك، فلا حاجة لأي إجراء.",
          ],
          action: "لم أقم بذلك: إعادة تعيين كلمة المرور",
          footer: "أُرسلت هذه الرسالة لأنها تخص أمان حسابك.",
        }
      : {
          subject: "Your password was changed",
          heading: "Your password was changed",
          body: [
            "The password for your account was just changed, and every device was signed out.",
            "If this was you, there is nothing to do.",
          ],
          action: "This was not me: reset my password",
          footer:
            "We sent this because it concerns the security of your account.",
        };
  return {
    subject: copy.subject,
    ...render({
      locale,
      heading: copy.heading,
      paragraphs: copy.body,
      action: { label: copy.action, url: resetUrl },
      footer: copy.footer,
    }),
  };
}

export function verificationEmail(
  locale: ProductLocale,
  url: string,
  validHours: number,
): RenderedEmail {
  const copy =
    locale === "ar"
      ? {
          subject: "تأكيد بريدك الإلكتروني",
          heading: "تأكيد بريدك الإلكتروني",
          body: [
            "شكرًا لإنشاء حساب. افتح الرابط أدناه لتأكيد أن هذا البريد يخصك، حتى نتمكن من مراسلتك بشأن حسابك وطلباتك.",
            `الرابط صالح لمدة ${arabicCount(validHours, ARABIC_NOUNS.hour, { oblique: true })}.`,
          ],
          action: "تأكيد البريد الإلكتروني",
          footer:
            "إذا لم تنشئ حسابًا، تجاهل هذه الرسالة ولن يُستخدم هذا البريد.",
        }
      : {
          subject: "Confirm your email address",
          heading: "Confirm your email address",
          body: [
            "Thanks for creating an account. Open the link below to confirm this address is yours, so we can reach you about your account and applications.",
            `The link works for ${validHours} hours.`,
          ],
          action: "Confirm my email",
          footer:
            "If you did not create an account, ignore this email and the address will not be used.",
        };
  return {
    subject: copy.subject,
    ...render({
      locale,
      heading: copy.heading,
      paragraphs: copy.body,
      action: { label: copy.action, url },
      fallbackLabel: FALLBACK[locale],
      footer: copy.footer,
    }),
  };
}

const NOTICE_FOOTER: Record<ProductLocale, string> = {
  en: "We sent this because you are part of this application. Sign in to read it; details are never put in email.",
  ar: "أُرسلت هذه الرسالة لأنك طرف في هذا الطلب. سجّل الدخول للاطلاع عليه؛ لا نضع التفاصيل في البريد الإلكتروني.",
};

export function applicationUpdatedEmail(
  locale: ProductLocale,
  url: string,
): RenderedEmail {
  const copy =
    locale === "ar"
      ? {
          subject: "تحديث على طلبك",
          heading: "هناك تحديث على طلبك",
          body: ["تغيّرت حالة أحد الطلبات المرتبطة بحسابك."],
          action: "عرض الطلب",
        }
      : {
          subject: "An update on your application",
          heading: "There is an update on your application",
          body: ["The status of an application on your account has changed."],
          action: "View the application",
        };
  return {
    subject: copy.subject,
    ...render({
      locale,
      heading: copy.heading,
      paragraphs: copy.body,
      action: { label: copy.action, url },
      footer: NOTICE_FOOTER[locale],
    }),
  };
}

export function newMessageEmail(
  locale: ProductLocale,
  url: string,
): RenderedEmail {
  const copy =
    locale === "ar"
      ? {
          subject: "رسالة جديدة بشأن طلب",
          heading: "لديك رسالة جديدة",
          body: ["وصلت رسالة جديدة في محادثة أحد الطلبات المرتبطة بحسابك."],
          action: "قراءة الرسالة",
        }
      : {
          subject: "New message about an application",
          heading: "You have a new message",
          body: [
            "A new message arrived in the conversation about an application on your account.",
          ],
          action: "Read the message",
        };
  return {
    subject: copy.subject,
    ...render({
      locale,
      heading: copy.heading,
      paragraphs: copy.body,
      action: { label: copy.action, url },
      footer: NOTICE_FOOTER[locale],
    }),
  };
}
