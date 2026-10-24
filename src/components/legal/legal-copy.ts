import type { Locale } from "@/lib/locale";
import { LEGAL_VERSION } from "@/server/domain/legal";

/**
 * The privacy notice, the terms and the cookie notice, in both product
 * locales.
 *
 * Every sentence here describes something the code does today, and was checked
 * against it: what registration asks for (`AuthForm`), what the tables hold
 * (`src/server/db/schema/`), which cookies are set (`bk_session`,
 * `bk_locale`), that nothing is uploaded, no payment is taken, and no
 * analytics or third-party script runs. If the product changes, change the
 * words in the same pull request.
 *
 * Not yet written, on purpose: who the business is (legal name, address,
 * contact email, governing law). Those need the owner's details, which have not
 * been given (`docs/TASKS.md`, "Legal pages"). Do not invent them here.
 *
 * Arabic is Gulf-register plain language, no em dashes, and is on the native
 * read list in `docs/TASKS.md`.
 */

export type LegalBlock =
  { p: string } | { ul: string[] } | { dl: { term: string; def: string }[] };

export interface LegalSection {
  id: string;
  heading: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  title: string;
  lead: string;
  sections: LegalSection[];
}

export type LegalSlug = "privacy" | "terms" | "cookies";

export interface LegalCopy {
  updated: (date: string) => string;
  /** Aria label of the on-page contents list. */
  contents: string;
  documents: Record<LegalSlug, LegalDocument>;
}

/** The day all three documents were last changed. ISO date, UTC. */
export const LEGAL_UPDATED = LEGAL_VERSION;

export const LEGAL_COPY = {
  en: {
    updated: (date) => `Last updated ${date}`,
    contents: "On this page",
    documents: {
      privacy: {
        metaTitle: "Privacy notice",
        metaDescription:
          "What Bridge Knowledge collects, why, who can see it, and how to ask for your data to be corrected or deleted.",
        eyebrow: "Legal",
        title: "Privacy notice",
        lead: "We collect only what is needed to run an account and an application, and we say here exactly what that is.",
        sections: [
          {
            id: "collect",
            heading: "What we collect",
            blocks: [
              { p: "When you create an account we ask for:" },
              {
                ul: [
                  "your first and last name",
                  "your email address",
                  "a password, which we store only as a salted one-way hash, never as readable text",
                  "who you are on the site: student, parent or guardian, or school representative (counsellor and agency accounts are paused, and an account that already exists keeps what it had)",
                  "your language, English or Arabic",
                  "for a school representative, the school you say you represent",
                ],
              },
              { p: "As you use the site, we also keep:" },
              {
                ul: [
                  "the schools you save",
                  "your applications: the course, dates and quoted price, each change of status, and the steps you record on your journey",
                  "the messages you send and receive about an application",
                  "links between accounts: a parent linked to a student (and any link an agent made before agency accounts were paused), and whether the student accepted",
                  "a record of each sign-in: a short description of your device and when it was last used, so you can sign out everywhere",
                ],
              },
              {
                p: "To protect accounts, we count sign-in and registration attempts against your email address and network address for a short time. Our security log keeps only a short one-way code for an account or address, never the address or email itself.",
              },
            ],
          },
          {
            id: "not-collect",
            heading: "What we do not collect",
            blocks: [
              {
                ul: [
                  "passports, identity cards, visas or other documents: the site does not take uploads",
                  "payments or card details: Bridge Knowledge does not take payments, and fees are paid to the school",
                  "your location",
                  "analytics, advertising or tracking data: we run none, and no third party's script runs on our pages",
                ],
              },
            ],
          },
          {
            id: "why",
            heading: "Why we use it",
            blocks: [
              {
                ul: [
                  "to run your account and keep you signed in",
                  "to send your application to the school you chose and let you follow it",
                  "to let you message the school about that application",
                  "to keep the site secure and stop misuse",
                ],
              },
              {
                p: "We do not sell your data and we do not use it for advertising.",
              },
            ],
          },
          {
            id: "who",
            heading: "Who can see it",
            blocks: [
              {
                ul: [
                  "A school sees an application only once it has been submitted to that school, and only the schools it was sent to.",
                  "A parent or guardian sees a student's applications only after the student accepts the link, and loses access the moment the student removes it.",
                  "Agency accounts are paused, so an agent cannot sign in and sees no applications. A link made before the pause stays recorded and gives no access.",
                  "Bridge Knowledge administrators can see account details when they review a school's request to manage its listing, and when they handle a privacy request.",
                  "The hosting and database companies we use store the data for us, and they may be outside Saudi Arabia.",
                ],
              },
            ],
          },
          {
            id: "keep",
            heading: "How long we keep it",
            blocks: [
              {
                p: "We keep your account and applications while your account exists. When you ask us to delete your data, we delete or anonymise your personal details. We may have to keep some records, such as an application a school has already received, and we will tell you what we kept and why.",
              },
              {
                p: "Sign-in and registration counters are short-lived and are cleared automatically.",
              },
            ],
          },
          {
            id: "children",
            heading: "Children",
            blocks: [
              {
                p: "Many students are under 18. A child should create an account only with the knowledge of a parent or guardian, who can link to the account from their own, once the student accepts. We ask a child for no more than an adult: a name, an email address and a password.",
              },
            ],
          },
          {
            id: "rights",
            heading: "Your rights",
            blocks: [
              {
                p: "Under the Saudi Personal Data Protection Law, and wherever else the law gives you similar rights, you can ask us to:",
              },
              {
                ul: [
                  "give you a copy of your data",
                  "correct data that is wrong",
                  "delete your data",
                  "stop using it where you have withdrawn your consent",
                ],
              },
              {
                p: "Signed-in users can send a deletion or copy request on the Privacy requests page, linked in the footer. You can also complain to the authority that supervises data protection where you live.",
              },
            ],
          },
          {
            id: "security",
            heading: "How we protect it",
            blocks: [
              {
                ul: [
                  "Passwords are stored as one-way hashes.",
                  "Sign-in cookies cannot be read by scripts, and sign-in attempts are limited.",
                  "Every request is checked on our servers against who is asking. Hiding a button is never the check.",
                  "You can sign out of every device from your account.",
                ],
              },
            ],
          },
          {
            id: "changes",
            heading: "Changes to this notice",
            blocks: [
              {
                p: "When this notice changes, we change the date at the top. If a change affects how we use your data, we will say so on the site before it takes effect.",
              },
            ],
          },
        ],
      },
      terms: {
        metaTitle: "Terms of use",
        metaDescription:
          "The terms for using Bridge Knowledge: what the platform is, what it is not, and what we ask of you.",
        eyebrow: "Legal",
        title: "Terms of use",
        lead: "These terms are the agreement between you and Bridge Knowledge when you use the site. Please read them before you create an account.",
        sections: [
          {
            id: "what",
            heading: "What Bridge Knowledge is",
            blocks: [
              {
                p: "Bridge Knowledge is an independent platform where you can find and compare English language schools, apply to them, and follow your application.",
              },
              {
                p: "We are not a school, an agency or a government authority. We do not issue visas, residence permits or any government approval, and we cannot speed them up. Each school decides on its own applications.",
              },
            ],
          },
          {
            id: "account",
            heading: "Your account",
            blocks: [
              {
                ul: [
                  "Give true details, and keep them up to date.",
                  "Keep your password to yourself. You are responsible for what happens under your account.",
                  "One account is for one person. A parent uses their own account and links to the student's.",
                  "A school account has no access to applications until we have confirmed with the school that the account belongs to it.",
                ],
              },
            ],
          },
          {
            id: "schools",
            heading: "Schools, prices and accreditations",
            blocks: [
              {
                ul: [
                  "Each price is the school's own, in the currency that school bills in. Prices on the site are indicative and are not converted between currencies.",
                  "When you submit an application, we record the price you were quoted, and that is the figure shown for it.",
                  "Accreditations are reported by the schools. We do not verify them.",
                ],
              },
            ],
          },
          {
            id: "applications",
            heading: "Applications and payments",
            blocks: [
              {
                p: "An application is a request to a school. The school may accept it, decline it or ask for more. We do not guarantee an offer, a place or a visa.",
              },
              {
                p: "Bridge Knowledge does not take payments. Any fee is agreed with and paid to the school. The flight search on the site is a demonstration and does not book anything.",
              },
            ],
          },
          {
            id: "links",
            heading: "Parents and guardians",
            blocks: [
              {
                p: "A parent or guardian can act for a student only when the student has accepted the link. The student can remove it at any time, and the access ends at once.",
              },
            ],
          },
          {
            id: "conduct",
            heading: "How to use the site",
            blocks: [
              { p: "Please do not:" },
              {
                ul: [
                  "give false information, or pretend to be someone else",
                  "send messages that are abusive, unlawful or misleading",
                  "try to reach another person's account or data, or to disrupt the site",
                  "collect data from the site by automated means",
                ],
              },
              {
                p: "We may suspend an account that breaks these terms.",
              },
            ],
          },
          {
            id: "availability",
            heading: "Availability",
            blocks: [
              {
                p: "We work to keep the site running, but we cannot promise it will always be available or free of errors. Information on the site is for guidance. Check anything important with the school. Nothing in these terms limits rights you have under the law.",
              },
            ],
          },
          {
            id: "ending",
            heading: "Ending your account",
            blocks: [
              {
                p: "You can stop using the site at any time and ask for your data to be deleted. How we handle your data is described in the privacy notice.",
              },
            ],
          },
          {
            id: "changes",
            heading: "Changes to these terms",
            blocks: [
              {
                p: "When these terms change, we change the date at the top. If you keep using the site after that, the new terms apply.",
              },
            ],
          },
        ],
      },
      cookies: {
        metaTitle: "Cookie notice",
        metaDescription:
          "The two cookies Bridge Knowledge sets, why, and for how long. There are no tracking or advertising cookies.",
        eyebrow: "Legal",
        title: "Cookie notice",
        lead: "Bridge Knowledge sets two cookies. Both are needed for the site to work, so there is nothing to accept or decline.",
        sections: [
          {
            id: "set",
            heading: "The cookies we set",
            blocks: [
              {
                dl: [
                  {
                    term: "bk_session",
                    def: "Keeps you signed in. Set only when you sign in or create an account, readable only by our server, and gone when you sign out or after 30 days.",
                  },
                  {
                    term: "bk_locale",
                    def: "Remembers whether you chose English or Arabic. Kept for a year.",
                  },
                ],
              },
            ],
          },
          {
            id: "not-set",
            heading: "What we do not use",
            blocks: [
              {
                ul: [
                  "no analytics",
                  "no advertising or tracking cookies",
                  "no third-party scripts or embedded content that set their own cookies",
                  "no other browser storage",
                ],
              },
              {
                p: "Because both cookies are strictly necessary, we do not show a cookie banner. If that ever changes, we will ask first and update this page.",
              },
            ],
          },
          {
            id: "control",
            heading: "Controlling them",
            blocks: [
              {
                p: "You can delete or block cookies in your browser settings. The site will still load, but you will be signed out and the language will go back to your browser's default.",
              },
            ],
          },
        ],
      },
    },
  },
  ar: {
    updated: (date) => `آخر تحديث ${date}`,
    contents: "في هذه الصفحة",
    documents: {
      privacy: {
        metaTitle: "إشعار الخصوصية",
        metaDescription:
          "ما الذي تجمعه بريدج نولدج، ولماذا، ومن يقدر يطّلع عليه، وكيف تطلب تصحيح بياناتك أو حذفها.",
        eyebrow: "قانوني",
        title: "إشعار الخصوصية",
        lead: "نجمع فقط ما نحتاجه لتشغيل حسابك وطلبك، ونوضح هنا بالضبط ما هو.",
        sections: [
          {
            id: "collect",
            heading: "ما الذي نجمعه",
            blocks: [
              { p: "عند إنشاء حساب نطلب منك:" },
              {
                ul: [
                  "اسمك الأول واسم العائلة",
                  "بريدك الإلكتروني",
                  "كلمة مرور، ونحفظها فقط في صورة مشفّرة لا يمكن فكّها، ولا نحفظها كنص مقروء أبدًا",
                  "صفتك في الموقع: طالب، أو والد أو ولي أمر، أو ممثل معهد (حسابات المستشارين والوكالات موقوفة مؤقتًا، والحساب الموجود يحتفظ بما عنده)",
                  "لغتك، عربي أو إنجليزي",
                  "وإذا كنت ممثل معهد، المعهد الذي تقول إنك تمثله",
                ],
              },
              { p: "وأثناء استخدامك للموقع نحتفظ أيضًا بـ:" },
              {
                ul: [
                  "المعاهد التي حفظتها",
                  "طلباتك: الدورة والتواريخ والسعر الذي عُرض عليك، وكل تغيير في حالة الطلب، والخطوات التي سجلتها في رحلتك",
                  "الرسائل التي ترسلها وتستقبلها بخصوص طلب",
                  "الروابط بين الحسابات: ولي أمر مرتبط بطالب (وأي رابط أنشأه وكيل قبل إيقاف حسابات الوكالات)، وهل وافق الطالب",
                  "سجل لكل تسجيل دخول: وصف مختصر لجهازك ووقت آخر استخدام، حتى تقدر تسجل الخروج من كل الأجهزة",
                ],
              },
              {
                p: "ولحماية الحسابات نعدّ محاولات تسجيل الدخول والتسجيل مقابل بريدك الإلكتروني وعنوان شبكتك لفترة قصيرة. وسجل الأمان عندنا لا يحتفظ إلا برمز قصير مشفّر للحساب أو العنوان، ولا يحتفظ بالعنوان أو البريد نفسه.",
              },
            ],
          },
          {
            id: "not-collect",
            heading: "ما الذي لا نجمعه",
            blocks: [
              {
                ul: [
                  "جوازات السفر أو بطاقات الهوية أو التأشيرات أو أي مستندات: الموقع لا يستقبل رفع ملفات",
                  "المدفوعات أو بيانات البطاقات: بريدج نولدج لا تستلم مدفوعات، والرسوم تُدفع للمعهد",
                  "موقعك الجغرافي",
                  "بيانات التحليلات أو الإعلانات أو التتبع: لا نستخدم أيًا منها، ولا يعمل على صفحاتنا سكربت من طرف ثالث",
                ],
              },
            ],
          },
          {
            id: "why",
            heading: "لماذا نستخدمها",
            blocks: [
              {
                ul: [
                  "لتشغيل حسابك وإبقائك مسجلًا دخولك",
                  "لإرسال طلبك إلى المعهد الذي اخترته وتمكينك من متابعته",
                  "لتتمكن من مراسلة المعهد بخصوص ذلك الطلب",
                  "لحماية الموقع ومنع إساءة استخدامه",
                ],
              },
              {
                p: "لا نبيع بياناتك ولا نستخدمها في الإعلانات.",
              },
            ],
          },
          {
            id: "who",
            heading: "من يقدر يطّلع عليها",
            blocks: [
              {
                ul: [
                  "المعهد لا يرى الطلب إلا بعد تقديمه له، ولا يراه إلا المعاهد التي أُرسل إليها.",
                  "ولي الأمر لا يرى طلبات الطالب إلا بعد أن يوافق الطالب على الربط، وينقطع وصوله فور أن يلغي الطالب الربط.",
                  "حسابات الوكالات موقوفة مؤقتًا، فلا يقدر الوكيل أن يسجّل الدخول ولا يرى أي طلب. والرابط الذي أُنشئ قبل الإيقاف يبقى مسجّلًا ولا يمنح أي وصول.",
                  "مشرفو بريدج نولدج يقدرون يرون بيانات الحساب عند مراجعة طلب معهد لإدارة صفحته، وعند معالجة طلب خصوصية.",
                  "شركات الاستضافة وقواعد البيانات التي نستخدمها تخزّن البيانات لنا، وقد تكون خارج السعودية.",
                ],
              },
            ],
          },
          {
            id: "keep",
            heading: "كم مدة الاحتفاظ بها",
            blocks: [
              {
                p: "نحتفظ بحسابك وطلباتك ما دام حسابك موجودًا. وعندما تطلب حذف بياناتك نحذف بياناتك الشخصية أو نجعلها مجهولة. وقد نضطر للاحتفاظ ببعض السجلات، مثل طلب وصل المعهد فعلًا، وسنخبرك بما احتفظنا به ولماذا.",
              },
              {
                p: "عدّادات تسجيل الدخول والتسجيل قصيرة العمر وتُمسح تلقائيًا.",
              },
            ],
          },
          {
            id: "children",
            heading: "الأطفال",
            blocks: [
              {
                p: "كثير من الطلاب أعمارهم أقل من 18 سنة. نرجو ألا ينشئ الطفل حسابًا إلا بعلم أحد والديه أو ولي أمره، وبإمكان ولي الأمر أن يربط حسابه بحساب الطالب بعد موافقة الطالب. ولا نطلب من الطفل أكثر مما نطلبه من الكبير: اسم وبريد إلكتروني وكلمة مرور.",
              },
            ],
          },
          {
            id: "rights",
            heading: "حقوقك",
            blocks: [
              {
                p: "بموجب نظام حماية البيانات الشخصية في السعودية، وفي أي مكان آخر يعطيك فيه القانون حقوقًا مشابهة، يحق لك أن تطلب منا:",
              },
              {
                ul: [
                  "أن نعطيك نسخة من بياناتك",
                  "أن نصحح البيانات الخاطئة",
                  "أن نحذف بياناتك",
                  "أن نتوقف عن استخدامها إذا سحبت موافقتك",
                ],
              },
              {
                p: "المستخدم المسجّل يقدر يرسل طلب حذف أو نسخة من صفحة طلبات الخصوصية المرتبطة في أسفل الموقع. ويحق لك أيضًا أن تقدّم شكوى إلى الجهة التي تشرف على حماية البيانات في بلدك.",
              },
            ],
          },
          {
            id: "security",
            heading: "كيف نحميها",
            blocks: [
              {
                ul: [
                  "كلمات المرور تُحفظ في صورة مشفّرة لا يمكن فكّها.",
                  "كوكي تسجيل الدخول لا تقدر السكربتات تقرأه، ومحاولات الدخول محدودة.",
                  "كل طلب نتحقق منه على خوادمنا حسب من يرسله، وإخفاء الزر وحده ما يُعتبر حماية.",
                  "تقدر تسجل الخروج من كل الأجهزة من حسابك.",
                ],
              },
            ],
          },
          {
            id: "changes",
            heading: "تغييرات هذا الإشعار",
            blocks: [
              {
                p: "إذا تغيّر هذا الإشعار نغيّر التاريخ في أعلاه. وإذا كان التغيير يؤثر على طريقة استخدامنا لبياناتك نوضح ذلك في الموقع قبل أن يسري.",
              },
            ],
          },
        ],
      },
      terms: {
        metaTitle: "شروط الاستخدام",
        metaDescription:
          "شروط استخدام بريدج نولدج: ما المنصة وما لا تقدمه، وما الذي نطلبه منك.",
        eyebrow: "قانوني",
        title: "شروط الاستخدام",
        lead: "هذه الشروط هي الاتفاق بينك وبين بريدج نولدج عند استخدامك للموقع. نرجو قراءتها قبل إنشاء حساب.",
        sections: [
          {
            id: "what",
            heading: "ما هي بريدج نولدج",
            blocks: [
              {
                p: "بريدج نولدج منصة مستقلة تقدر من خلالها تبحث عن معاهد اللغة الإنجليزية وتقارن بينها وتقدّم عليها وتتابع طلبك.",
              },
              {
                p: "نحن لسنا معهدًا ولا وكالة ولا جهة حكومية. لا نصدر تأشيرات ولا تصاريح إقامة ولا أي موافقة حكومية، ولا نقدر نسرّعها. وكل معهد يقرر في الطلبات المقدمة إليه بنفسه.",
              },
            ],
          },
          {
            id: "account",
            heading: "حسابك",
            blocks: [
              {
                ul: [
                  "اكتب بيانات صحيحة، وحدّثها عند الحاجة.",
                  "احتفظ بكلمة المرور لنفسك. أنت المسؤول عما يحدث تحت حسابك.",
                  "الحساب الواحد لشخص واحد. ولي الأمر يستخدم حسابه الخاص ويربطه بحساب الطالب.",
                  "حساب المعهد لا يرى أي طلبات إلا بعد أن نتأكد من المعهد أن الحساب يتبعه.",
                ],
              },
            ],
          },
          {
            id: "schools",
            heading: "المعاهد والأسعار والاعتمادات",
            blocks: [
              {
                ul: [
                  "كل سعر هو سعر المعهد نفسه، بالعملة التي يحاسب بها المعهد. والأسعار في الموقع تقريبية ولا تُحوَّل بين العملات.",
                  "عند تقديم طلب نسجّل السعر الذي عُرض عليك، وهو الرقم الذي يظهر لذلك الطلب.",
                  "الاعتمادات يذكرها المعاهد عن نفسها، ونحن لا نتحقق منها.",
                ],
              },
            ],
          },
          {
            id: "applications",
            heading: "الطلبات والمدفوعات",
            blocks: [
              {
                p: "الطلب هو طلب مقدَّم إلى معهد. وللمعهد أن يقبله أو يرفضه أو يطلب المزيد. ولا نضمن عرضًا ولا مقعدًا ولا تأشيرة.",
              },
              {
                p: "بريدج نولدج لا تستلم مدفوعات. أي رسوم يتم الاتفاق عليها مع المعهد وتُدفع له. والبحث عن الرحلات الجوية في الموقع مجرد عرض توضيحي ولا يحجز شيئًا.",
              },
            ],
          },
          {
            id: "links",
            heading: "أولياء الأمور",
            blocks: [
              {
                p: "لا يقدر ولي الأمر أن يتصرف نيابة عن طالب إلا بعد أن يوافق الطالب على الربط. وللطالب أن يلغيه في أي وقت، وينتهي الوصول فورًا.",
              },
            ],
          },
          {
            id: "conduct",
            heading: "كيف تستخدم الموقع",
            blocks: [
              { p: "نرجو ألا:" },
              {
                ul: [
                  "تقدّم معلومات كاذبة أو تنتحل شخصية غيرك",
                  "ترسل رسائل مسيئة أو مخالفة للنظام أو مضللة",
                  "تحاول الوصول إلى حساب شخص آخر أو بياناته، أو تعطّل الموقع",
                  "تجمع بيانات من الموقع بوسائل آلية",
                ],
              },
              {
                p: "قد نوقف أي حساب يخالف هذه الشروط.",
              },
            ],
          },
          {
            id: "availability",
            heading: "توفر الخدمة",
            blocks: [
              {
                p: "نعمل على إبقاء الموقع شغالًا، لكن لا نقدر نعد بأنه سيكون متاحًا دائمًا أو خاليًا من الأخطاء. المعلومات في الموقع للإرشاد، فتأكد من أي أمر مهم مع المعهد. ولا يوجد في هذه الشروط ما يحدّ من حقوقك بموجب النظام.",
              },
            ],
          },
          {
            id: "ending",
            heading: "إنهاء حسابك",
            blocks: [
              {
                p: "تقدر تتوقف عن استخدام الموقع في أي وقت وتطلب حذف بياناتك. وطريقة تعاملنا مع بياناتك موضحة في إشعار الخصوصية.",
              },
            ],
          },
          {
            id: "changes",
            heading: "تغييرات هذه الشروط",
            blocks: [
              {
                p: "إذا تغيّرت هذه الشروط نغيّر التاريخ في أعلاها. ومتابعتك لاستخدام الموقع بعد ذلك تعني قبولك للشروط الجديدة.",
              },
            ],
          },
        ],
      },
      cookies: {
        metaTitle: "إشعار الكوكيز",
        metaDescription:
          "الكوكيز اللي تضعها بريدج نولدج، وهي اثنتان فقط، ولماذا، ولكم من الوقت تبقى. لا توجد كوكيز تتبع أو إعلانات.",
        eyebrow: "قانوني",
        title: "إشعار الكوكيز",
        lead: "تضع بريدج نولدج اثنتين فقط من الكوكيز. كلتاهما ضرورية لعمل الموقع، فما فيه شيء تقبله أو ترفضه.",
        sections: [
          {
            id: "set",
            heading: "الكوكيز التي نضعها",
            blocks: [
              {
                dl: [
                  {
                    term: "bk_session",
                    def: "يُبقيك مسجلًا دخولك. يوضع فقط عند تسجيل الدخول أو إنشاء حساب، ولا يقرؤه إلا خادمنا، ويزول عند تسجيل الخروج أو بعد 30 يومًا.",
                  },
                  {
                    term: "bk_locale",
                    def: "يتذكر هل اخترت العربية أو الإنجليزية. يبقى لمدة سنة.",
                  },
                ],
              },
            ],
          },
          {
            id: "not-set",
            heading: "ما لا نستخدمه",
            blocks: [
              {
                ul: [
                  "لا تحليلات",
                  "لا كوكيز إعلانات أو تتبع",
                  "لا سكربتات أو محتوى مضمّن من طرف ثالث يضع كوكيز خاصة به",
                  "لا أي تخزين آخر في المتصفح",
                ],
              },
              {
                p: "ولأن الكوكيز كلتيهما ضرورية تمامًا، لا نعرض شريط موافقة على الكوكيز. وإذا تغيّر هذا يومًا سنسألك أولًا ونحدّث هذه الصفحة.",
              },
            ],
          },
          {
            id: "control",
            heading: "التحكم بها",
            blocks: [
              {
                p: "تقدر تحذف الكوكيز أو تمنعها من إعدادات متصفحك. سيظل الموقع يعمل، لكن سيتم تسجيل خروجك وترجع اللغة إلى الافتراضي في متصفحك.",
              },
            ],
          },
        ],
      },
    },
  },
} satisfies Record<Locale, LegalCopy>;
