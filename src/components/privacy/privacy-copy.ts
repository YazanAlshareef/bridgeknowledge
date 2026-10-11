import type { Locale } from "@/lib/locale";

/**
 * Words for the Privacy requests page, in both product locales. The Arabic is
 * Gulf-register plain language with no em dashes, and is on the native read
 * list in `docs/TASKS.md`.
 */
export const PRIVACY_COPY = {
  en: {
    metaTitle: "Privacy requests",
    title: "Privacy requests",
    lead: "Ask for a copy of the data we hold about you, or ask us to delete it. Our answer appears on this page.",
    exportTitle: "A copy of my data",
    exportBody:
      "We will prepare what we hold about your account and your applications.",
    exportButton: "Ask for a copy",
    deletionTitle: "Delete my data",
    deletionBody:
      "We will delete or anonymise your personal details. Some records, such as an application a school has already received, may have to stay, and we will say what we kept and why. Your account stays usable until we have answered.",
    deletionButton: "Ask for deletion",
    confirmTitle: "Delete your data?",
    confirmBody:
      "We will review your request and delete or anonymise your personal details. Some records, such as an application a school has already received, may have to stay, and we will say what we kept and why. Your account stays usable until we answer. Once the deletion is done it cannot be undone.",
    confirmNo: "Cancel",
    confirmYes: "Yes, request deletion",
    working: "Sending…",
    yourRequests: "Your requests",
    none: "You have not made a request.",
    type: { export: "Copy of my data", deletion: "Deletion" },
    status: {
      open: "Received, waiting for our answer",
      completed: "Done",
      declined: "Not done",
    },
    sent: (date: string) => `Sent ${date}`,
    answered: (date: string) => `Answered ${date}`,
    ourAnswer: "Our answer",
    requestSent: "Request sent. Our answer will appear on this page.",
    alreadyOpen: "You already have an open request of this kind.",
    genericError: "Something went wrong. Please try again.",
    networkError: "Could not reach the server. Check your connection.",
    readNotice: "Read how we use your data",
  },
  ar: {
    metaTitle: "طلبات الخصوصية",
    title: "طلبات الخصوصية",
    lead: "اطلب نسخة من البيانات اللي نحتفظ بها عنك، أو اطلب منا حذفها. وسيظهر ردنا في هذه الصفحة.",
    exportTitle: "نسخة من بياناتي",
    exportBody: "سنجهّز لك ما نحتفظ به عن حسابك وطلباتك.",
    exportButton: "اطلب نسخة",
    deletionTitle: "حذف بياناتي",
    deletionBody:
      "سنحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح ما بقي ولماذا. ويبقى حسابك شغالًا إلى أن نرد عليك.",
    deletionButton: "اطلب الحذف",
    confirmTitle: "حذف بياناتك؟",
    confirmBody:
      "راح نراجع طلبك ونحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح لك ما بقي ولماذا. ويبقى حسابك شغالًا إلى أن نرد عليك. وبعد تنفيذ الحذف ما نقدر نرجّع بياناتك.",
    confirmNo: "إلغاء",
    confirmYes: "نعم، اطلب الحذف",
    working: "جارٍ الإرسال…",
    yourRequests: "طلباتك",
    none: "ما قدّمت أي طلب.",
    type: { export: "نسخة من بياناتي", deletion: "حذف" },
    status: {
      open: "استلمناه ولسه ما رددنا عليه",
      completed: "تم",
      declined: "لم يتم",
    },
    sent: (date: string) => `أُرسل في ${date}`,
    answered: (date: string) => `تم الرد في ${date}`,
    ourAnswer: "ردنا",
    requestSent: "أُرسل طلبك. سيظهر ردنا في هذه الصفحة.",
    alreadyOpen: "عندك طلب مفتوح من هذا النوع.",
    genericError: "صار خطأ. حاول مرة ثانية.",
    networkError: "ما قدرنا نوصل للخادم. تأكد من اتصالك.",
    readNotice: "اقرأ كيف نستخدم بياناتك",
  },
} satisfies Record<Locale, unknown>;

export type PrivacyCopy = (typeof PRIVACY_COPY)[Locale];
