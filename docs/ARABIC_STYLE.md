# Arabic style guide

**Status: proposed. Not approved.** No native Saudi reader has read this guide
or any Arabic string it mentions (`docs/TASKS.md`, blocker "native Saudi reader
sign-off"). Everything below is a recommendation by an author who is not a
native reader, to be accepted, changed or rejected by one. A second,
independent reviewer (also not a native reader) checked it against every Arabic
string and its corrections are folded in below; that is a second opinion, not a
sign-off. Step 4 of Wave 3 applied the unambiguous class-1 fixes to the copy;
the rest is listed in `docs/ARABIC_INVENTORY.md`, `docs/ARABIC_LAWYER_REVIEW.md`
and `docs/TASKS.md`, and the **open questions for the owner and the lawyer are
in section 16**.

**What this guide is built from.** `AGENTS.md` (section 10), `CLAUDE.md`,
`.claude/skills/bridge-design/SKILL.md` (section 4, "Arabic and RTL"),
`docs/DESIGN_SYSTEM.md`, D-0019 and D-0030 to D-0035 in `docs/DECISIONS.md`, the
"Arabic native-read list" in `docs/TASKS.md`, and a read of every Arabic string
in `src/` (66 files with Arabic letters; see `docs/ARABIC_INVENTORY.md`). It
is **not** built from any competitor. `masiratna.com`, `edvoy.com` and `lsi.edu`
could not be reached from the sandbox this was written in, so nothing here is
taken or inferred from them, and `AGENTS.md` section 10 forbids copying their
text or design in any case.

**This changes a standing decision.** D-0019 says the Arabic is a "plain, warm
Gulf register". The copy written under it is Gulf and Najdi colloquial
("وش تبي تدرس؟", "ما لقينا", "للحين"). This guide proposes a different voice,
"white Saudi" (next section), which is a visible step away from that. It is the
owner's call. D-0056 records the proposal.

Companion files: `docs/ARABIC_GLOSSARY.md` (one approved term per concept),
`docs/ARABIC_INVENTORY.md` (every place the current copy departs from this
guide), and the checks in `tests/unit/arabic-style.test.ts`.

---

## 1. Voice: "white Saudi"

"White" (بيضاء) Arabic is the plain register every Saudi reads without
noticing a region. For this product it means:

- **Standard grammar, everyday words.** A Modern Standard skeleton with the
  vocabulary people actually use. Short sentences (aim for 12 to 18 words),
  one idea each, the verb early.
- **Warm, not chatty.** Second person, direct, calm. A family deciding where a
  child studies abroad wants to feel looked after and not to be sold to or
  talked down to.
- **No word that belongs to one region or one social register.** Not Najdi
  ("وش", "تبي", "للحين", "لين"), not Hijazi ("ايش", "دحين", "كدا"), not Gulf
  spoken forms ("اللي", "عشان", "شي"), not Levantine or Egyptian ("ولسه",
  "كده", "ازاي"), and not the spoken passive ("انرسل", "انعطاك").
- **Not slang and not a government form.** No "يا هلا", no jokes, no
  exclamation marks; also no "يُرجى التكرم بالاطلاع" where "يرجى" will do.

Three checks before a string ships:

1. Would a reader in Jeddah, Riyadh, Dammam, Abha and Tabuk all read it
   without pausing?
2. Would it be said the same way in a letter from a school?
3. Does the sentence say what happened and what to do, in that order?

| Today (colloquial)                  | Proposed (white Saudi)                            |
| ----------------------------------- | ------------------------------------------------- |
| وين تبي تدرس؟                       | أين تريد أن تدرس؟                                 |
| ما قدرنا نحمّل هذا. جرّب مرة ثانية. | تعذّر التحميل. حاول مرة أخرى.                     |
| استلمناه ولسه ما رددنا عليه         | استلمناه ولم نرد عليه بعد                         |
| رمز التسجيل اللي انعطاك             | رمز التفعيل الذي وصلك                             |
| مو متأكد وش تغيّر؟ اسأل المستشار    | هل تريد مساعدة في تعديل البحث؟ اسأل المساعد الذكي |

These pairs are illustrations of the register. They are proposals, not
approved wording.

## 2. Formality by surface

One voice, two settings: **warm plain** and **formal**. Every surface sits on
one of them, and a surface never switches inside a page.

| Surface                         | Setting          | Rules                                                                                                                                                                                         |
| ------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buttons and links               | warm plain       | Two or three words. A verb in the imperative ("ابحث", "قدّم طلبك") or a noun for an action ("إنشاء حساب", "حفظ"). No full stop, no "من فضلك".                                                 |
| Headings                        | warm plain       | A noun phrase or a short question. No full stop; "؟" only for a real question.                                                                                                                |
| Body, helper text, empty states | warm plain       | Second person singular, present tense, one idea per sentence. Say what the person can do, not what the system cannot.                                                                         |
| Errors and validation           | warm plain       | Order: what happened, what did not change, what to do. Never blame ("أخطأت"), never a code. "تعذّر حفظ التغييرات. لم يتغير شيء. حاول مرة أخرى."                                               |
| Toasts and status words         | warm plain       | One short clause, past or present, no exclamation. "تم حفظ المعهد." not "تم الحفظ بنجاح!"                                                                                                     |
| Legal, privacy, terms, cookies  | formal           | Full standard Arabic, no spoken forms, the platform as «بريدج نولدج» or «نحن» used consistently. The **meaning is frozen**: wording changes go through the lawyer.                            |
| Visa guidance                   | formal           | Plain and exact. "معلومات عامة فقط" up front, the source named, never a promise, never "نستخرج" or "نحصل لك".                                                                                 |
| Payment safety                  | warm plain, firm | Short imperatives about money and bank details. No softening. Nothing that sounds like the platform takes payments (it does not).                                                             |
| Complaints                      | formal-leaning   | Respectful, specific, no defensiveness, no promise of an outcome ("لا نَعِد بنتيجة قبل مراجعة الحالة").                                                                                       |
| Administrator screens           | formal           | Concise standard Arabic for staff. The same words as the glossary. No dialect: staff read the same Arabic as families, and an admin screen is where this product's dialect is thickest today. |
| Dev reference page              | warm plain       | `/dev/design-system` shows the voice, so it follows it. It currently does not (see the inventory).                                                                                            |

**"We".** The platform speaks as «نحن» in plain surfaces. In legal text it
names itself «بريدج نولدج» in the first sentence of each section and «نحن»
after, and does so the same way in all three documents.

## 3. "You": one way

- **Singular, masculine imperative as the default**: «اكتب»، «اختر»، «قارن».
  **This default is an open question for the owner** (section 16): it is the
  usual convention in Arabic interfaces, but the readers include mothers and
  daughters. Until it is decided, the rule below keeps the gender out of
  participles, adjectives and role labels, which is where it shows most. No
  «(ي)» forms, no slashes, no pairs like «الطالب/ة».
- **Prefer a noun or a verb to a gendered participle.** The participle names
  the reader's gender; a noun does not.
  - Buttons: the noun for the action ("تسجيل الدخول", "إرسال الطلب").
  - Instead of «متأكد؟» write «هل تريد المتابعة؟» or «تأكيد سحب الطلب».
  - Instead of «جاهز تبدأ؟» write «ابدأ الآن» or «ابدأ طلبك».
  - Instead of «مسجّل الدخول كطالب» write «تم تسجيل دخولك بحساب طالب».
  - Instead of «مسافر من» write «السفر من».
  - Role pickers name the **account**, not the person: «حساب طالب», «حساب ولي
    أمر», «حساب معهد», not «أنا الطالب».
- **A child and a guardian**: write «ابنك أو ابنتك» (both, always), never the
  masculine alone. «ولدك أو بنتك» names both and is everyday Saudi; the formal
  pair is the safer choice in a trust text (native reader).
- **Say what the English says.** A link request from "a parent or guardian" is
  «أحد الوالدين أو ولي الأمر», not «ولي أمرك»: the second asserts who is asking.
- **Plural «أنتم»** only where the page really speaks to several people at
  once. A family decision is still addressed to one reader: «عائلتك».
- **Use the system's own person**: «نحن» for the platform, never «الموقع يقول»
  or the passive when "we" is the actor.

## 4. The future marker: «سـ», never «سوف», never a dialect future

Choose **«سـ»** (the attached prefix on the verb): «سنراجع طلبك», «ستظهر
النتائج».

- It is shorter, it attaches to the verb, and it is what a short interface
  sentence needs. «سوف» adds a word and a formal ring that the warm setting
  does not want.
- One marker means no drift. The corpus today uses four futures: «بيـ»
  («بيشوف», «بيقدر»), «بتـ» («بتلقاهم»), «راح» («راح نراجع») and «سـ». All but
  the last are errors in the list below. **The choice of «سـ» over «سوف» is an
  open question for the owner** (section 16); the reviewer agreed with «سـ».
- The negative future is «لن» («لن نرسل شيئًا»).
- Prefer the **present** for what a system does: «يظهر ردّنا في هذه الصفحة»
  reads firmer than «سيظهر». Use «سـ» for something that really happens later.

## 5. Grammar traps (reviewed by a person, not by the test)

The test cannot see these; a native reader should.

- **Negation.** «لا» + present, «لم» + jussive, «لن» + subjunctive, «ليس». The
  spoken «ما» + **present** verb («ما نقدر», «ما نتحقق», «ما يتغير») is the
  common pattern in today's copy and is not Standard. «ما» + a **past** verb
  («ما رأيتُ», «ما وجدنا») is valid Standard Arabic and is not a rule breach;
  prefer «لم» + jussive for consistency, but it is a preference. «ما» stays as
  "what" and in «ما دام».
- **The dropped «أن».** «اطلب منه يسمح لك تمثّله» omits «أن» («يسمح لك بتمثيله»
  or «أن يسمح لك بتمثيله»). Always write the «أن» or restructure.
- **Existence.** «يوجد» / «لا يوجد» for "there is", not «فيه» / «ما فيه».
- **Another.** «أخرى» / «آخر», not «ثانية» / «ثاني» ("مرة أخرى", "دورات أخرى").
- **One.** «واحدة» («مرة واحدة»), not «وحدة».
- **«الذي / التي»**, not «اللي».
- **Hamza and the tā' marbūṭa** are written, not dropped: «إلى», «الإنجليزية»,
  «معهد», «دورة», «يأخذ» (not «ياخذ»: a spelling slip, not dialect). No
  tatweel.
- **Spoken shapes that need a standard sibling**: «من» not «مين»; «ضع علامة»
  not «علّم على»; «جاءت» not «جات»; «عندما / فور أن» not «لما / أول ما / وقت
  ما»; «بضع دقائق» not «كم دقيقة» (a question «كم أسبوع؟» is fine);
  «أي شخص» not «أي أحد»; «لا شيء» not «لا شي».
- **The accusative tanween on an imperative's object**: «أنشئ حسابًا»,
  «اكتب رقمًا صحيحًا», «ابدأ طلبًا جديدًا». Also «جارٍ» (not «جاري»), «كافٍ»
  (not «كافي»), «ملغى» (not «ملغي»).
- **The accusative tanween** goes on the letter before the alif: «مؤقتًا»,
  «حاليًا», «تقريبًا», as `arabicCount()` already writes «أسبوعًا». Not
  «مؤقتاً». (The product writes both today.)

## 6. Punctuation and numerals

| Mark          | Rule                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| «،» comma     | Always the Arabic comma between Arabic words. A space after, none before. Never ",".                                        |
| «؟» question  | Always the Arabic mark. Never "?".                                                                                          |
| «؛» semicolon | Always the Arabic mark. Rare; one full stop is usually better.                                                              |
| «.» full stop | As in English. None on buttons, headings, labels or single-clause toasts.                                                   |
| «:» colon     | As in English.                                                                                                              |
| «» quotes     | Guillemets «…» for a quoted word or a name of a screen element. Never “…” or "…".                                           |
| «…» ellipsis  | The single character, only for a wait ("جارٍ التحميل…"). Never "...".                                                       |
| Dash          | **None.** No em dash and no en dash, for a pause or a range. A range is «من 4 إلى 12 أسبوعًا». (Existing rule: no em dash.) |
| Parentheses   | `( )` as usual. Keep Latin inside them to a code in the allow-list.                                                         |
| Middot        | " · " only as the separator of a metadata row (`MetaLine`), `aria-hidden`.                                                  |

**Digits: Western, 0 to 9, in every string.** D-0019 chose this because plain
`ar-SA` put Arabic-Indic digits in prices beside Western digits in counts on
one card. `src/lib/numerals.ts` accepts **٠-٩ and ۰-۹ typed into a form field**
and turns them into 0-9 before anything reads them; nothing renders them. So:
copy never contains ٠-٩, ۰-۹, «٫» or «٬».

## 7. Dates and times

- **Gregorian only. No Hijri, anywhere.** `intlLocale("ar")` is
  `ar-SA-u-ca-gregory-nu-latn`, which gives Gregorian dates in Western digits.
- **Never write a date or a month by hand.** Format it through `Intl` with that
  locale. Real outputs today, for 18 October 2026, 14:05 UTC:
  - long: «18 أكتوبر 2026»
  - numeric: «18‏/10‏/2026»
  - with a time: «18 أكتوبر 2026 في 2:05 م»
- The Gregorian month names come from `Intl` (يناير، فبراير، مارس، أبريل،
  مايو، يونيو، يوليو، أغسطس، سبتمبر، أكتوبر، نوفمبر، ديسمبر). Do not type
  the Levantine names (كانون، تشرين).
- **Time zone: say which.** Staff screens print UTC dates. Write «بالتوقيت
  العالمي» in Arabic text, not "UTC" (today `runtime-copy.ts` prints "(UTC)").
- A start date is «تاريخ البدء». "Starts on a Monday" is «كل يوم اثنين».
  Weekday names are the standard ones (الأحد … السبت).

## 8. Numbers, currency, units

- **Money is never typed into copy.** It goes through `formatMoney()`
  (`src/lib/format-money.ts`), which uses the currency's own decimals and
  `Intl`. Real outputs: 240.00 UK£, 1,250.50 ر.س., 250.000 د.ك. (three decimals for
  the dinar), 3,150.00 AU$. The Latin symbols `UK£`, `AU$`, `US$` come from
  CLDR, not from our copy; whether to show those or the Arabic currency name
  («جنيه إسترليني») is **an open question for the native read**.
- **Never convert** one currency into another, and say so in one sentence
  where prices from two schools sit side by side (the copy already does).
- Thousands separator and decimals come from `Intl`: `1,250.50`.
- **Per-unit labels**: «لكل أسبوع» is correct Arabic, and so are the others.
  The preference is **one set per surface** for consistency: today
  `price-tag.tsx` mixes «/ أسبوع» with «لكل دورة» in one object, and four
  families coexist. Proposed: «في الأسبوع», «للدورة», «في الليلة» in a sentence;
  «/ أسبوع», «/ دورة», «/ ليلة» in a price tag or a chip. Not an error, so it
  is not checked.
- **Ranges**: «من 4 إلى 12 أسبوعًا» (the helper supplies the noun). Never
  «4–12».
- **Percentages**: «٪» is not used; write «30%» only if a percentage must be
  shown at all (the compliance rules mostly ban the claims that need one).
- **CEFR levels** stay Latin («A1» to «C2») with the Arabic label beside them
  («B1 · متوسط»).
- **Ages**: counted nouns like any other («من 6 إلى 10 سنوات», «حتى 18 سنة»):
  through `arabicCount()` with the noun «سنة».

## 9. Counts and plurals: always through `arabicCount()`

Arabic does not have one plural. A noun takes a different form depending on
the number, and `${n} معهد` is broken Arabic for most `n`. Every count in the
product goes through `arabicCount()` and the nouns in `ARABIC_NOUNS`
(`src/lib/arabic-count.ts`).

| Count                                   | Form                                        | Schools    | Weeks       |
| --------------------------------------- | ------------------------------------------- | ---------- | ----------- |
| 1                                       | the whole phrase, no digit                  | معهد واحد  | أسبوع واحد  |
| 2                                       | the dual, no digit                          | معهدان     | أسبوعان     |
| 2 (after a preposition or as an object) | oblique dual (`oblique: true`)              | معهدين     | أسبوعين     |
| 3 to 10                                 | the plural, with the digit                  | 3 معاهد    | 3 أسابيع    |
| 11 to 99                                | the accusative singular, with the digit     | 11 معهدًا  | 11 أسبوعًا  |
| 100, 101, 102                           | the plain singular (last two digits 0 to 2) | 100 معهد   | 100 أسبوع   |
| 103 to 110                              | the plural again (last two digits 3 to 10)  | 103 معاهد  | 103 أسابيع  |
| 111 to 199                              | the accusative singular again               | 111 معهدًا | 111 أسبوعًا |
| 0                                       | the plain singular                          | 0 معهد     | 0 أسبوع     |

The helper decides by the last two digits, which is right for numbers written
as digits. `tests/unit/arabic-count.test.ts` holds this table as a test for
1, 2, 3, 10, 11, 99, 100 and 101.

Every counted noun the product needs is added to `ARABIC_NOUNS` with all its
forms, once. A new noun without `twoOblique` is a bug when it can follow a
preposition ("لمدة أسبوعين").

**Where a count bypassed the helper before Step 4** (all fixed in Step 4 unless
the entry says otherwise): the decimal places in `search-copy.ts` ("بحد أقصى 2
خانتان عشريتان": the digit before a dual, a wrong output); the weeks suffix next
to the duration inputs (`weeksSuffix`: a bare singular beside a number); the
age ranges ("من 6 إلى 10 سنة" needs «سنوات»); the advisor reasons
(`advisor-copy.ts` and `sales-advisor.service.ts`: "عنده دورات تغطي ${weeks}
أسبوع" and "${n} معاهد"); `advisor-copy.ts` "بدون X: ${count} معاهد"; the agents
page counts ("${n} موافقات", "${n} وكلاء", "${total} تنفيذات"); the
accommodation option counts in `school-copy.ts` (hand-written branches);
`runtime-copy.ts` "شوهدت {n} مرة" and "{jobs} مهام"; and the complaints age in
days (`complaints-copy.ts` `days`, a staff screen). **Still hand-written, left
as it is:** `finder-copy.ts` ("حتى 4 أسابيع", "من 5 إلى 12 أسبوعًا" and the
custom `arQuestions` for «سؤال»): correct for the fixed values used, and the
hard-coded strings are band labels, not counts. Nouns added to `ARABIC_NOUNS`
for the fixes: «سنة», «خانة عشرية», «مرة», «موافقة», «وكيل», «تنفيذ», «مهمة»,
«خيار سكن», «يوم».

The test flags a hand-written count next to a counted noun
(`raw-count` below).

## 10. The brand

- **In Arabic text, always «بريدج نولدج».** Never "Bridge Knowledge" in the
  middle of an Arabic sentence. Today it appears in Latin in `support-copy.ts`
  ("Bridge Knowledge مو جهة حكومية"), `advisor-copy.ts` (twice),
  `admin-support-copy.ts`, and in every page title (`layout.tsx`:
  `%s · Bridge Knowledge`), which does not change with the locale.
- **Latin is allowed for the brand in exactly these places**, and only
  these: the logo and wordmark (given an Arabic accessible name), a URL or an
  email address, a code or file where the name is data, and the registered
  legal entity name **if** the lawyer says it is registered in Latin (not known
  to the author of this guide).
- The page `<title>` in Arabic: «... · بريدج نولدج».
- Do not transliterate the name differently anywhere («بريدج نوليدج»,
  «بريدج نولج»): one spelling.
- **Grammatical gender of the brand.** The copy uses both «يتابعها معك بريدج
  نولدج» (masculine) and «بريدج نولدج تساعدك» (feminine), and the compliance
  sentences call it «منصة» (feminine). **One consistent choice: feminine**
  («تتابعها معك بريدج نولدج»), because the platform describes itself as «منصة».
  Whether the brand should be treated as feminine (the platform) or masculine
  (a name, like a company) is **an open question for the owner** (section 16);
  the consistency is what matters, and it can flip in one pass.

## 11. English names inside Arabic sentences

School names are written by the school and are usually English. They are
never translated or transliterated by us.

- **Wrap the name**: `<bdi lang="en">Oak School</bdi>` (add `dir="ltr"`
  when it is a block). `bdi` stops its punctuation and its neighbours' from
  swapping sides; `lang="en"` lets a screen reader switch voice and lets the
  browser pick the right font. D-0019 already wraps school-written text in
  `<bdi>`; the `lang` attribute is the missing half.
- **Where a sentence is built as a plain string** (an `aria-label`, a toast, a
  `<title>`), which cannot hold markup, isolate the name with U+2068 … U+2069,
  as `formatMoney()` does for currency symbols and `CourseApply.tsx` does for
  titles. One shared helper would stop each file inventing its own.
- **Keep the name at an edge of the sentence** where the grammar allows: «احفظ
  Oak School» reads better than a name in the middle of a negation.
- **Places** use the Arabic name from the catalogue (`nameAr`). When it is
  missing, the English name is wrapped as above, never left bare. Three places
  fall back with no wrapping today (`SavedSchools.tsx`, `SchoolPicker.tsx`,
  `applications/[id]/page.tsx`).
- Do not put an English name next to digits or punctuation inside an Arabic
  sentence without isolating it; "Oak School، London" is where the comma goes to
  the wrong side.

## 12. No English left in Arabic

Every Latin letter in an Arabic string is a leftover unless it is on this
allow-list. The list is also what the test enforces. An example shown to the
reader in a bidi isolate (a code format, an email address) is exempt because
the isolate is deliberate.

<!-- allowed:start -->

- `^[ABC][12]$`: CEFR level codes (A1 to C2), the same in every language.
- `^(GBP|USD|EUR|AUD|CAD|NZD|SAR|AED|KWD|QAR|BHD|OMR)$`: ISO 4217 currency codes the catalogue prices in.
- `^(RUH|JED|DXB|KWI|DMM)$`: IATA airport codes in the flight demo.
- `^(BK|ABCD1234)$`: The shape of an application reference (BK-ABCD1234), shown as an example. Only in `src/components/admissions/`.
- `^(name|example|com)$`: The example address name@example.com: an email address is Latin. Only in `src/components/auth/`.
- `^(staff|to|add)$`: The literal placeholder «staff to add» a draft carries; staff must find that exact text. Only in `src/components/admissions/`.
- `^(CRON|SECRET|WORKER|TICK|URL|BLK)$`: Environment-variable names and blocker ids, quoted exactly as configured. Only in `src/components/admin/`, `src/app/admin/`, `src/server/domain/ai-agents.ts`.
- `^API$`: A technical acronym in an administrator-only note. Only in `src/components/admin/`, `src/app/admin/`, `src/server/domain/ai-agents.ts`.

<!-- allowed:end -->

Two kinds of Latin are by design and are not in the list because they are not
copy: ids, URL paths and cookie names in the Arabic half of a copy set, and the
language switch, which is written in the language it switches to ("English" in
Arabic, "عربي" in English). They are listed in `LATIN_BY_DESIGN` in the data
file.

## 13. Words to avoid

This list is what the test runs. It is generated from
`tests/unit/data/arabic-style.ts`; edit the data file, not this block (the test
fails if they disagree). Words are matched as whole words, with a leading و ف
ب ل ك and the article ال allowed on them, with diacritics ignored and the
hamza forms treated as one letter. A short word is matched bare, so «بس» does
not catch «لبس» and the preposition «في» is never caught.

**Dialect classes and what they mean for the reader.**

- **Levantine and Egyptian** (`ولسه`, `كده`, `ازاي`, `برضو`): foreign to a
  Saudi reader. Only two strings in the product use one (`ولسه` in
  `privacy-copy.ts`, `برضو` in `advisor-copy.ts`). «إيه» in `journey-copy.ts`
  ("إيه، كمّل") is **not** Levantine or Egyptian "what": in Najdi and Gulf
  speech it is "yes", and it sits with the Najdi and Gulf words.
- **Hijazi-only** (`ايش`, `ليه`, `دحين`, `كدا`) and **Najdi or Gulf-only**
  (`وش`, `وين`, `ليش`, `تبي`, `للحين`, `لين`, `شوي`, `هذي`, `عندك`): a reader in
  the other region notices. **The two must never share a sentence.** The corpus
  has exactly one such sentence, the lead of the agents page
  (`agents-copy.ts`, "كل وكيل ذكاء اصطناعي في المنصة، وش يسوي الحين، وايش يحتاج
  شخص"): «وش» (Najdi) beside «وايش» (Hijazi). Everything else in the corpus
  leans Najdi and Gulf, which is itself the finding: a reader in Jeddah meets
  Najdi vocabulary throughout. The test fails any string with a marker from each
  side (`dialect-mix`).
- **Odd to most readers** (`انعطاك`, `مطفي`, `مطفية`, `زبطت`, `انرسل`,
  `ينأكّد`, `موقّف`): the three the audit named are `ولسه`, `انعطاك` and
  `مطفي` («مُطفأ» is Standard, so `مطفي` is a register point rather than a
  foreign word). The «ان-» passive ("انحفظ", "ينعرض", "تنربط") is a pattern, not
  a list; the test matches the pattern. **«ياخذ» is not dialect**: it is a
  dropped hamza (`يأخذ`), a spelling item.
- **Shapes the first list missed** (`مين`, `علّم على`, `جات`, `أول ما`,
  `وقت ما`, `لما` as "when", `كم` as "a few", `أي أحد`, `لا شي`): now errors.
- **Gulf-white words: REVIEW, not errors** (`اللي`, `عشان`, `تقدر`, `ممكن`,
  `لازم`, `بس`, `شي`, `مرة ثانية`, `ما فيه`, and the colloquial verbs `يشتغل`,
  `شوف`, `يسوي`): spoken forms common to the whole Gulf, not tied to one region.
  The second reviewer's verdict was partly to disagree with calling them errors:
  each has a costless standard equivalent that stays warm (the complaints and
  visa copy prove it), but nobody has judged how Saudi parents read «اللي» in
  print on an education site. So they are **counted and reported, never
  enforced, and not rewritten**. The default replacement is the standard form;
  the native reader may keep them in warm body copy, and never in legal,
  privacy, visa, payment, complaint, error or admin text. The check lists them
  as REVIEW in the data file; moving a word between the lists is a one-line
  change there.

<!-- banned:start -->

### ERROR: enforced

#### `levantine-egyptian` (levantine-egyptian)

Levantine or Egyptian, not Saudi. The audit named ولسه.

- `لسه` → بعد / حتى الآن
- `ولسه` → ولم ... بعد
- `دلوقتي` → الآن
- `ازاي` → كيف
- `كده` → هكذا
- `عايز` → يريد
- `عاوز` → يريد
- `هلق` → الآن
- `بدي` → أريد
- `بدك` → تريد
- `كتير` → كثير
- `هيك` → هكذا
- `منيح` → جيد
- `بلاش` → بلا / دون
- `علشان` → لأن / حتى
- `ايوه` → نعم
- `برضو` → أيضًا
- `برضه` → أيضًا
- `فين` → أين
- `ده` → هذا
- `دول` → هؤلاء
- `شو` → ماذا
- `مش` → ليس / غير

#### `hijazi-only` (hijazi)

Hijazi-only. Never in the same sentence as a Najdi word (see the mixing rule).

- `ايش` → ماذا
- `ليه` → لماذا
- `دحين` → الآن
- `كدا` → هكذا

#### `najdi-gulf-only` (najdi-gulf)

Najdi or Gulf only. A reader in Jeddah, Abha or Cairo may stop on it. «إيه» is 'yes' in Najdi and Gulf speech (not the Levantine 'what').

- `ليش` → لماذا
- `وين` → أين
- `تبي` → تريد
- `يبي` → يريد
- `ابي` → أريد
- `نبي` → نريد
- `تبون` → تريدون
- `للحين` → بعد / حتى الآن
- `الحين` → الآن
- `شوي` → قليلًا / بعد قليل
- `بعدين` → لاحقًا
- `هذي` → هذه
- `ايه` → نعم
- `الجاية` → التالية
- `الجاي` → التالي
- `جاية` → التالية
- `فاضي` → فارغ
- `فاضية` → فارغة
- `لحالها` → بمفردها
- `لحاله` → بمفرده
- `قدامك` → أمامك
- `راح` → سـ
- `حقه` → الخاص به
- `حقها` → الخاص بها
- `وش` → ماذا
- `لين` → حتى
- `مو` → ليس / غير
- `مين` → من
- `جات` → جاءت
- `هالـ (هالصفحة، بهالشكل)` → هذه / بهذا الشكل

#### `dialect-passive` (foreign-odd)

The ان- passive (انحفظ, ينعرض) is spoken Gulf, not written Arabic, and reads as a typo to many Saudi readers. Use the real passive or an active sentence.

- `انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ...` → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...

#### `foreign-odd` (foreign-odd)

Words a Saudi reader may find foreign or odd. The audit named ولسه, انعطاك and مطفي.

- `مطفي` → معطّل / متوقف
- `مطفية` → معطّلة / متوقفة
- `زبط` → نجح / تعذّر
- `زبطت` → نجحت / تعذّرت
- `لقيت` → وجدت
- `لقينا` → وجدنا
- `تلقى` → تجد
- `تلقاهم` → تجدهم
- `بتلقاهم` → ستجدهم
- `يطلع` → يظهر
- `تطلع` → تظهر
- `يشيل` → يزيل
- `تشيل` → تزيل
- `شيل` → أزل
- `شيله` → أزله
- `تشيله` → تزيله
- `موقّف` → موقوف / متوقف
- `يطلّع` → يستخرج
- `دوّر` → ابحث
- `يرجّع` → يعيد
- `نرجّع` → نعيد

#### `hamza-and-tanween-spelling` (spelling)

Spelling slips, not dialect: a dropped hamza (ياخذ), the passive participle of ألغى, a missing tanween on a predicate or an imperative's object, the tanween kasra of جارٍ and كافٍ, and «لا شي» for «لا شيء».

- `ملغي` → ملغى
- `ياخذ، تاخذ، ناخذ` → يأخذ، تأخذ، نأخذ
- `جاري الحفظ…` → جارٍ الحفظ…
- `مبلغ كافي` → مبلغ كافٍ
- `أنشئ حساب، اكتب رقم، اختر ترتيب، ابدأ طلب` → أنشئ حسابًا، اكتب رقمًا، اختر ترتيبًا، ابدأ طلبًا
- `لا شي` → لا شيء

#### `dialect-future` (najdi-gulf)

The spoken future (بيشوف, بيقدر, بتدرس) beside the standard سـ. One future marker.

- `بيشوف` → سيرى
- `بيقبل` → سيقبل
- `بياكد` → سيؤكد
- `بيقدر` → سيستطيع
- `بيسوي` → سيفعل
- `بيعرف` → سيعرف
- `بينفذ` → سينفذ
- `بينفذه` → سينفذه
- `بيظهر` → سيظهر
- `بيطلع` → سيظهر
- `بتظهر` → ستظهر
- `بتدرس` → ستدرس
- `وبيخلص` → وسينتهي

#### `spoken-shapes` (colloquial)

Spoken shapes with no standard sibling in the same register: مين (who), علّم على (tick), جات, the spoken conjunctions أول ما / وقت ما / لما, «كم» for 'a few', أي أحد.

- `لما` → عندما / حين
- `أول ما، وقت ما` → فور أن، عندما
- `علّم على` → ضع علامة في
- `انتظر كم دقيقة، كم كلمة` → انتظر بضع دقائق، بضع كلمات
- `أي أحد` → من / أي شخص

#### `gendered` (gendered)

A participle that names the reader's gender. Use a noun or a verb (see 'You' in the guide).

- `متاكد` → هل تريد المتابعة؟ / تأكيد
- `مسافر` → السفر من
- `جاهز تبدأ؟، مسجّل الدخول` → ابدأ الآن، تم تسجيل دخولك

#### `term-collision` (term-collision)

Terms the glossary reserves. المتقدّم (the applicant) reads as 'advanced' beside the C1 level; the claim is a request to manage a page, not a demand; the enrolled student is not 'منتظم'; 'قدّم' is what the applicant does, not what a school does with an offer; the journey is not a flight.

- `منتظم` → ملتحق
- `كمنتظم` → ملتحقًا
- `مطالبة` → طلب إدارة الصفحة
- `مطالبات` → طلبات إدارة الصفحات
- `مطالبتك` → طلبك إدارة الصفحة
- `يطالبون` → يطلبون إدارة الصفحة
- `رحلتك` → مسار طلبك
- `المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط` → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط

#### `tanween` (spelling)

One spelling of the accusative ending: the mark goes on the letter before the alif (مؤقتًا), as arabicCount() already writes it (أسبوعًا). Not مؤقتاً.

- `مؤقتاً، حالياً، تقريباً` → مؤقتًا، حاليًا، تقريبًا

#### `punctuation` (punctuation)

Arabic punctuation: ، ؟ ؛ and «». No ASCII comma, question mark or semicolon after Arabic, no curly or straight double quotes, no three dots, no dash standing for a pause or a range.

- `, ; ? بعد حرف عربي، “ ” " ... — –` → ، ؛ ؟ «» … ومن X إلى Y

#### `digits` (punctuation)

Western digits 0-9 only, in every string (D-0019).

- `٠١٢٣ ٫ ٬` → 0123 . ,

#### `raw-count` (raw-count)

A number next to a counted noun, written by hand. Arabic nouns change with the number; counts go through arabicCount() in src/lib/arabic-count.ts.

- `${n} أسبوع، ${n} معاهد، ${n} موافقات ...` → arabicCount(n, ARABIC_NOUNS.week)

### REVIEW: Gulf-white words, counted, never enforced

#### `colloquial-function-words` (colloquial)

Gulf-white connectors and fillers. Not region-only and not errors: the default replacement is the standard word, and the native reader may relax these in warm body copy (never in legal, privacy, visa, payment, complaint, error or admin text).

- `اللي` → الذي / التي / ما
- `عشان` → لـ / حتى / كي
- `ممكن` → يمكن / قد
- `لازم` → يجب
- `شي` → شيء
- `جنب` → بجانب
- `شكله` → صيغته
- `بس` → فقط
- `قبل ما، بعد ما` → قبل أن، بعد أن
- `ما فيه، فيه (بمعنى يوجد)` → لا يوجد / يوجد
- `ما عاد` → لم يعد
- `جنب بعض` → جنبًا إلى جنب
- `صار خلل، صار خطأ` → حدث خطأ
- `مرة ثانية، دورات ثانية` → مرة أخرى، دورات أخرى
- `مرة وحدة، موافقة وحدة` → مرة واحدة، موافقة واحدة

#### `colloquial-modals` (colloquial)

Gulf-white 'can' and 'have'. Default replacement: يمكنك / يمكن, لديك. The native reader may relax these in warm body copy.

- `تقدر` → يمكنك
- `يقدر` → يمكنه
- `نقدر` → نستطيع
- `تقدرون` → يمكنكم
- `قدرنا` → استطعنا / تمكنّا
- `عندك` → لديك
- `عنده` → لديه
- `عندها` → لديها
- `عندنا` → لدينا

#### `colloquial-verbs` (colloquial)

Gulf colloquial verbs (يسوي, يشتغل, شوف, خلّه). Not region-only; default replacement is the standard verb, for the native reader to keep or relax.

- `يسوي` → يفعل
- `تسوي` → تفعل
- `نسوي` → نفعل
- `نسويه` → نفعله
- `تسويه` → تفعله
- `يشتغل` → يعمل
- `تشتغل` → تعمل
- `نشتغل` → نعمل
- `شغال` → يعمل
- `شغالا` → يعمل
- `شغالة` → تعمل
- `شغل` → عمل
- `الشغل` → العمل
- `شوف` → انظر / اعرض
- `تشوف` → ترى / تعرض
- `يشوف` → يرى
- `نشوف` → نرى
- `خله` → اتركه
- `كمل` → أكمل
- `يخلص` → ينتهي
- `تخلص` → تنتهي
- `خلص` → انتهى
- `ايميل` → البريد الإلكتروني
- `تخلي` → تجعل
- `تخليه` → تجعله
- `يخليه` → يجعله
- `يخليك` → يجعلك
- `نخليك` → نجعلك

<!-- banned:end -->

## 14. Terms, claims and compliance

One approved Arabic term per concept, with rejected alternatives, is in
`docs/ARABIC_GLOSSARY.md`. Three rules sit above the glossary:

1. **No claim the platform cannot back.** Not «موثّق», «معتمد», «رسمي»,
   «مضمون», «نضمن», «شريك رسمي», «الأفضل». Accreditation is «ما يذكره المعهد
   عن نفسه», never a statement of fact. See the glossary section on
   compliance-bound terms.
2. **Bridge Knowledge is not a government authority** and never writes as if
   it were one: it does not issue, approve, speed up or promise a visa, a
   permit or a seat.
3. **The legal, privacy, terms, cookies, visa, payment and complaint strings
   keep their meaning.** Wording may be made standard; the meaning does not
   change, and the lawyer reads the result. They are listed apart in the
   inventory.

## 15. How this is checked

- `tests/unit/arabic-style.test.ts` reads every Arabic string in `src/`
  (parsed with the TypeScript compiler, so comments are ignored and template
  literals are read as text) and fails on an **ERROR**: a region-only or odd
  word, a mixed-region sentence, a spelling slip, a hand-written count, a
  gendered participle, a reserved-term collision, a punctuation breach, or a
  Latin run outside the allow-list. **REVIEW** words are counted and printed in
  the test title, never failed on. It also fails if this page and the data file
  disagree.
- The product has known ERROR violations today. They are listed, as
  `[file, text]` pairs, in `tests/unit/data/arabic-known-violations.ts`. REVIEW
  words are not on it. **The list may only shrink**: the test fails when a listed string no longer breaks
  a rule (delete the line) and when any other string starts to (fix the
  string). When the step that rewrites the Arabic copy has emptied the list,
  delete it.
- `tests/unit/copy-parity.test.ts` checks that every English / Arabic copy set
  has the same keys in both languages, including the small sets inside
  components. Known gaps are in `tests/unit/data/copy-parity-known.ts`, shrink
  only.
- **What the checks cannot do.** They cannot tell whether a sentence is good
  Arabic, only whether it contains a word on this list. A string with no
  banned word can still be wrong, and the words matched as dialect here are
  one non-native author's reading. The matcher also skips the vocabulary the
  complaint, knowledge and marketing rules search for (it deliberately holds
  dialect and misspellings): `URGENT` and `CATEGORY_WORDS` in `complaints.ts`,
  `STOP_WORDS` in `knowledge.ts`, and the pattern table in `marketing.ts`.
- **Not verified by the author:** that a native Saudi reader agrees with any
  word choice; how the reference sites (`masiratna.com`, `edvoy.com`,
  `lsi.edu`) write their Arabic; that the Intl outputs quoted above are the
  same in every browser the audience uses (they were produced by Node's ICU).

## 16. Open questions for the owner and the lawyer (not decided)

These are choices this guide did not make. Each has a default in the copy and
in the checks so that work can continue, and each can be changed in one pass.

| #   | Question                                                                                                                                                   | Who decides           | Default in the copy today                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------- |
| 1   | **The voice**: move from the Gulf-colloquial register of D-0019 to "white Saudi"?                                                                          | owner                 | The new copy follows the guide; the Gulf-white REVIEW words are left as they are |
| 2   | **Masculine singular as the default "you"**, given mothers and daughters among the readers.                                                                | owner                 | Masculine imperative; gender kept out of participles and role labels             |
| 3   | **The future marker**: «سـ» or «سوف».                                                                                                                      | owner (native reader) | «سـ»                                                                             |
| 4   | **The brand's grammatical gender**: feminine (the platform, «منصة») or masculine (a name).                                                                 | owner                 | Feminine                                                                         |
| 5   | **«رمز التفعيل» (activation) vs «رمز الإعداد» (setup)** for two different administrator codes: the two words are near-synonyms.                            | owner (native reader) | «رمز التفعيل» for the one-time enrolment code, «رمز الإعداد» for the setup token |
| 6   | **«إشعار الخصوصية» or «سياسة الخصوصية»**, «إشعار الكوكيز» or «ملفات تعريف الارتباط», «شروط الاستخدام».                                                     | lawyer                | «إشعار» (the literal "notice" in the English)                                    |
| 7   | **Whether the Gulf-white REVIEW words may stay** in warm body copy.                                                                                        | owner (native reader) | Kept as they are; default replacement is the standard word                       |
| 8   | **UK£, AU$, US$** (CLDR symbols) or the Arabic currency name.                                                                                              | owner (native reader) | The symbols `Intl` gives                                                         |
| 9   | **«بالتوقيت العالمي» or «بتوقيت غرينتش»** for UTC.                                                                                                         | native reader         | «بالتوقيت العالمي»                                                               |
| 10  | **The English "advisor"** names both the human counsellor and the public AI helper; the Arabic now separates them («المستشار التعليمي» / «المساعد الذكي»). | owner                 | Arabic separated; English untouched                                              |
