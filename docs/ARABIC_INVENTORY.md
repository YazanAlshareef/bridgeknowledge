# Arabic inventory

**Status: a snapshot, not an approval.** First generated at commit `16fdb5b`
(487 strings broke a rule; nothing had been changed), regenerated after Wave 3
step 4, which applied the unambiguous class-1 fixes of an independent review
(about 240 strings, all proposed Arabic, none approved: `docs/TASKS.md`). It
lists where the Arabic in `src/` still departs from `docs/ARABIC_STYLE.md` and
`docs/ARABIC_GLOSSARY.md`. A native Saudi reader must sign off before any of it
is treated as approved (blocker in `docs/TASKS.md`).

## How it was read

- `grep -rl "[ء-ي]" src` returned 107 paths in this sandbox: 105 text files
  and 2 images (`favicon.ico`, `apple-icon.png`). In this shell's locale the
  range also matches "…" and "·", so only **66 files contain an Arabic letter**. I read all 2,403 lines the grep returned (105 text files), then
  checked every Arabic string by machine.
- Those 66 files hold 2235 Arabic strings (string literals, template
  literals and JSX text, found with the TypeScript parser, comments excluded).
  **177 distinct (file, text) pairs, 180 occurrences in 30 files, still break an ERROR rule** (it was 487 pairs before Step 4); a further 309 occurrences use a Gulf-white REVIEW word (Table D) and are not errors; the machine-checked rules
  are the banned-word list, the mixed-region rule, hand-written counts, spelling
  and punctuation, and Latin letters outside the allow-list.
- Table B lists what the test cannot see (a group with no row is resolved): term collisions that depend on meaning,
  English text rendered outside an Arabic string, and spoken grammar.
- Table C is the legal, privacy, terms, cookies, visa, payment and complaint
  strings, apart, for the owner's lawyer; `docs/ARABIC_LAWYER_REVIEW.md` lists
  what was edited in them and where Arabic and English differ.
- Table D lists the strings that use a Gulf-white REVIEW word (`اللي`, `عشان`,
  `تقدر`, `ممكن`, `لازم`, `بس`, `شي`, `مرة ثانية`, `ما فيه`, and the colloquial verbs):
  counted, not errors, not rewritten, for the native reader to keep or relax.
- The matcher skips the search vocabulary of the complaint, knowledge and
  marketing rules (`complaints.ts` `URGENT` and `CATEGORY_WORDS`,
  `knowledge.ts` `STOP_WORDS`, `marketing.ts` `RULES`): those lists hold dialect and
  misspellings on purpose, so a message written in dialect is still caught.
- Not checked and not claimed: whether any string is good Arabic. The
  dialect labels are one non-native author's reading.

## Counts

| Category                       | Before Step 4 | Now (ERROR rules) |
| ------------------------------ | ------------- | ----------------- |
| dialect                        | 229           | 179               |
| register (now REVIEW: Table D) | 345           | 0                 |
| term collision                 | 29            | 1                 |
| English leftover               | 5             | 0                 |
| raw count                      | 16            | 0                 |
| gendered                       | 9             | 0                 |
| spelling                       | 9             | 0                 |
| punctuation                    | 1             | 0                 |

(A string with two problems is counted in both rows. Table B adds 64 rows
that Table A does not have, or that Table A has under another category.)

Files with the most findings: `agents-copy.ts` 30, `advisor-copy.ts` 25, `how-it-works-copy.ts` 18, `school-copy.ts` 9, `support-copy.ts` 9, `admin-auth-copy.ts` 8, `search-copy.ts` 8, `page.tsx` 7.

(Gulf-white REVIEW words are not in this table: see Table D.)

**Categories.** _dialect_: a word of one region or an odd spoken form
(Style §13). _register_: a spoken Gulf form where the white voice uses the
standard word, or a variant of a label. _term collision_: one word for two
things, or two words for one (Glossary §1). _English leftover_: Latin letters
outside the allow-list. _raw count_: a number written next to a counted noun
without `arabicCount()`. _gendered_: a participle that names the reader's
gender. _spelling_: the tanween. _punctuation_: ASCII marks, curly quotes,
dashes, Arabic-Indic digits.

<!-- prettier-ignore-start -->

## Table A. Strings that still break an ERROR rule (the known-violations list)

One row per occurrence. "Fix" names the glossary row or the style section that
fixes it, and the replacements the banned-word list proposes. Long strings are
cut at 110 characters; the full text is at the location.

| Location | Current string | Category | Fix |
| --- | --- | --- | --- |
| `src/app/admin/claims/page.tsx:50` | كل حساب هنا يقول إنه يمثّل المعهد المذكور. لا توافق إلا بعد ما تتأكد من المعهد نفسه، عن طريق موقعه أو مكتب ال… | dialect | Style §13: مو → ليس / غير |
| `src/app/dev/design-system/overlay-demos.tsx:94` | هذي النافذة ترفض الإغلاق | dialect | Style §13: هذي → هذه |
| `src/app/dev/design-system/overlay-demos.tsx:96` | الأصل يتجاهل الإغلاق. الزر تحت يقفل العنصر بشكل مباشر (نموذج بطريقة النافذة)، والنافذة ترجع تنفتح. الهروب وال… | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/app/dev/design-system/overlay-demos.tsx:112` | ما انحفظ. جرّب مرة ثانية. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/app/dev/design-system/page.tsx:169` | بريدج نولدج منصة تساعدك تلقى معاهد اللغة الإنجليزية وتقارن بينها. ما نصدر تأشيرات ولا موافقات. | dialect | Style §13: تلقى → تجد |
| `src/app/dev/design-system/page.tsx:212` | هل تنفتح لحالها؟ | dialect | Style §13: لحالها → بمفردها; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/app/dev/design-system/page.tsx:212` | لا. كل صف ينفتح وينقفل لحاله. | dialect | Style §13: لحاله → بمفرده; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/app/dev/design-system/page.tsx:213` | هل ينفتح صف واحد بس؟ | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/app/dev/design-system/page.tsx:213` | نعم، لما يكون للمجموعة اسم. | dialect | Style §13: لما → عندما / حين |
| `src/app/dev/design-system/page.tsx:216` | ما فيه معاهد مطابقة للحين | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/app/dev/design-system/page.tsx:217` | جرّب تشيل أحد الفلاتر. | dialect | Style §13: تشيل → تزيل |
| `src/app/school/page.tsx:72` | هذا الحساب مو مربوط بمعهد | dialect | Style §13: مو → ليس / غير |
| `src/app/school/page.tsx:75` | ما فيه طلبات للحين. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/admin/agents/agents-copy.ts:440` | ما قدرنا نقرأ البيانات، فلا نعرض لك شيئًا بدل معلومات قديمة. ما تغيّر أي شي. جرّب بعد شوي. | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/admin/agents/agents-copy.ts:444` | ما فيه وكيل ذكاء اصطناعي متصل للحين | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/admin/agents/agents-copy.ts:445` | الوكلاء تحت هم السجل المخطط له. كل وكيل يبقى «مخطط له» لين يتصل نظام تشغيل حقيقي ويبدأ يرسل تقاريره، فلوحة ها… | dialect | Style §13: لين → حتى |
| `src/components/admin/agents/agents-copy.ts:452` | أعد المحاولة الحين | dialect | Style §13: الحين → الآن |
| `src/components/admin/agents/agents-copy.ts:461` | يشتغل الحين | dialect | Style §13: الحين → الآن |
| `src/components/admin/agents/agents-copy.ts:483` | إجراءات حساسة طلب الوكيل ينفذها. ما يصير شي لين يقرر شخص، والخادم يتأكد مرة ثانية لما الوكيل يحاول ينفذ. | dialect | Style §13: لين → حتى; لما → عندما / حين |
| `src/components/admin/agents/agents-copy.ts:502` | الوكيل بيقدر ينفذ هذا الإجراء مرة وحدة. راجع وش بيسوي قبل ما توافق. | dialect | Style §13: وش → ماذا; بيقدر → سيستطيع; بيسوي → سيفعل |
| `src/components/admin/agents/agents-copy.ts:504` | الوكيل بيعرف إن الإجراء انرفض وما بينفذه. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; بيعرف → سيعرف; بينفذه → سينفذه |
| `src/components/admin/agents/agents-copy.ts:506` | تم الرفض. الوكيل ما بينفذ الإجراء. | dialect | Style §13: بينفذ → سينفذ |
| `src/components/admin/agents/agents-copy.ts:518` | الحين | dialect | Style §13: الحين → الآن |
| `src/components/admin/agents/agents-copy.ts:525` | ما فيه للحين | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/admin/agents/agents-copy.ts:538` | ما انفحص | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:548` | موثّق، لكن مو حديثًا | dialect | Style §13: مو → ليس / غير |
| `src/components/admin/agents/agents-copy.ts:555` | ما انرسل أي تقرير للحين. | dialect | Style §13: للحين → بعد / حتى الآن; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:557` | الأحداث تظهر هنا لما الوكيل يبلّغ عنها أو لما مشرف يغيّر شي في وكيل. | dialect | Style §13: لما → عندما / حين |
| `src/components/admin/agents/agents-copy.ts:579` | ما بلّغ أي وكيل عن تنفيذ للحين. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/admin/agents/agents-copy.ts:580` | التنفيذات تظهر هنا لما وكيل متصل يسجّل مهمة. | dialect | Style §13: لما → عندما / حين |
| `src/components/admin/agents/agents-copy.ts:623` | كل إجراء حساس يحتاج موافقة مهما كانت إعدادات الوكيل. هذي اللي يقدر يوصلها هذا الوكيل. | dialect | Style §13: هذي → هذه |
| `src/components/admin/agents/agents-copy.ts:656` | ما بيقبل مهام جديدة. إذا فيه شغل يشتغل الحين، الإيقاف يكون «مطلوب» بس وينأكّد لما يخلص الشغل. ما نقدر نوقفه م… | dialect | Style §13: الحين → الآن; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; بيقبل → سيقبل; لما → عندما / حين |
| `src/components/admin/agents/agents-copy.ts:659` | ما بيقبل مهام جديدة لين تفعّله مرة ثانية. الشغل اللي قبله من قبل ما يوقفه هذا. | dialect | Style §13: لين → حتى; بيقبل → سيقبل |
| `src/components/admin/agents/agents-copy.ts:661` | يرجّع حالته السابقة. | dialect | Style §13: يرجّع → يعيد |
| `src/components/admin/agents/agents-copy.ts:665` | طُلب الإيقاف المؤقت ولم يتأكد بعد. الشغل ما زال يشتغل وبيخلص بنفسه. بيظهر الوكيل متوقفًا لما يخلص. | dialect | Style §13: بيظهر → سيظهر; وبيخلص → وسينتهي; لما → عندما / حين |
| `src/components/admin/agents/agents-copy.ts:688` | وش يسوي الحين | dialect | Style §13: الحين → الآن; وش → ماذا |
| `src/components/admin/agents/agents-copy.ts:691` | الخطوة الجاية | dialect | Style §13: الجاية → التالية; جاية → التالية |
| `src/components/admin/agents/agents-copy.ts:716` | ما انطلبت موافقات. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:721` | إذا ما بدأ يتلغى الحين. وإذا بدأ فهذا طلب بس: الوكيل لازم يؤكد، وأي إجراء بدأ ما يتراجع عنه. | dialect | Style §13: الحين → الآن |
| `src/components/admin/agents/agents-copy.ts:723` | طُلب الإلغاء. الوكيل ما وقف للحين، لازم يؤكد. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/admin/agents/agents-copy.ts:724` | طلب الإلغاء انرسل من قبل. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:728` | المحاولة الفاشلة تبقى كما هي. تنضاف محاولة جديدة ينتظرها الوكيل. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:729` | انضافت محاولة جديدة. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/auth/admin-auth-copy.ts:149` | اكتب الرمز المكوّن من 6 أرقام اللي يظهره التطبيق لبريدج نولدج، وبعدين اضغط تأكيد. | dialect | Style §13: بعدين → لاحقًا |
| `src/components/admin/auth/admin-auth-copy.ts:161` | إذا ضاع جوالك، كل رمز من هذي الرموز يخليك تدخل مرة وحدة بدل رمز المصادقة. تظهر لك الحين فقط. | dialect | Style §13: الحين → الآن; هذي → هذه |
| `src/components/admin/auth/admin-auth-copy.ts:163` | اطبعها أو احفظها في تطبيق لإدارة كلمات المرور. أي أحد عنده رمز وكلمة مرورك يقدر يدخل باسمك. | dialect | Style §13: أي أحد → من / أي شخص |
| `src/components/admin/auth/admin-auth-copy.ts:176` | استخدم هذي الصفحة مرة وحدة، عشان تحوّل حساب سجّلته في الموقع إلى أول مشرف. تتوقف عن العمل أول ما يجهّز هذا ال… | dialect | Style §13: هذي → هذه; أول ما، وقت ما → فور أن، عندما |
| `src/components/admin/auth/admin-auth-copy.ts:183` | حسابك الحين مشرف. الخطوة الجاية تجهيز تطبيق المصادقة، وبعدها تسجّل دخولك من جديد. | dialect | Style §13: الحين → الآن; الجاية → التالية; جاية → التالية |
| `src/components/admin/auth/admin-auth-copy.ts:194` | محاولات كثيرة. انتظر شوي وحاول مرة ثانية. | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/admin/auth/admin-auth-copy.ts:196` | هذي الصفحة غير متاحة. | dialect | Style §13: هذي → هذه |
| `src/components/admin/auth/admin-auth-copy.ts:203` | محاولات كثيرة. انتظر شوي وحاول مرة ثانية. | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/admin/support/admin-support-copy.ts:80` | ما فيه مقالات للحين. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/admin/support/admin-support-copy.ts:92` | لمن تنعرض | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/support/admin-support-copy.ts:103` | عام (ممكن ينعرض للعملاء) | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/advisor/advisor-copy.ts:140` | دوّر على معهد مع المستشار | dialect | Style §13: دوّر → ابحث |
| `src/components/advisor/advisor-copy.ts:141` | قل لنا وش تحتاج، ونرشّح لك معاهد | dialect | Style §13: وش → ماذا |
| `src/components/advisor/advisor-copy.ts:142` | جاوب على اللي تقدر عليه. المساعد الذكي يشوف بس المعاهد والدورات المنشورة في بريدج نولدج ويوضح ليش كل واحد ينا… | dialect | Style §13: ليش → لماذا |
| `src/components/advisor/advisor-copy.ts:144` | وين تبي تدرس؟ | dialect | Style §13: وين → أين; تبي → تريد |
| `src/components/advisor/advisor-copy.ts:148` | مستواك في الإنجليزي الحين | dialect | Style §13: الحين → الآن |
| `src/components/advisor/advisor-copy.ts:150` | أعلى مبلغ تبي تدفعه (رقم صحيح) | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:158` | متى تبي تبدأ؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:159` | اختياري. مواعيد البدء مو في الكتالوج، فما نقدر نطابقها. | dialect | Style §13: مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:161` | اختياري. نقرأه بس عشان نعرف إذا تحتاج شخص يساعدك. ما ينحفظ. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/advisor/advisor-copy.ts:169` | نحتاج شوي معلومات عشان نبدأ | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/advisor/advisor-copy.ts:170` | قل لنا على الأقل وين تبي تدرس. | dialect | Style §13: وين → أين; تبي → تريد |
| `src/components/advisor/advisor-copy.ts:188` | ليش ممكن يناسبك | dialect | Style §13: ليش → لماذا |
| `src/components/advisor/advisor-copy.ts:198` | صياغة تجريبية، مو نموذج حقيقي. | dialect | Style §13: مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:202` | المساعد الذكي مو متاح للحين. | dialect | Style §13: للحين → بعد / حتى الآن; مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:207` | جزء مما كتبته يحتاج شخص مو المساعد الذكي: التأشيرات والدفع والاسترداد والشكاوى والضمانات وحالة الطلب. تواصل م… | dialect | Style §13: مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:209` | بعض الإجابات مو صحيحة. راجعها وجرّب مرة ثانية. | dialect | Style §13: مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:215` | في أي بلد تبي تدرس؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:216` | أي نوع دورة تبي؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:217` | وش مستواك في الإنجليزي الحين؟ | dialect | Style §13: الحين → الآن; وش → ماذا |
| `src/components/advisor/advisor-copy.ts:218` | كم أعلى مبلغ تبي تدفعه، وبأي عملة؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:219` | متى تبي تبدأ؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:223` | هذي معاهد معروضة في بريدج نولدج. العرض مو توصية من جهة رسمية، وما نتحقق مما تذكره المعاهد عن نفسها. | dialect | Style §13: هذي → هذه; مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:225` | مواعيد البدء والمقاعد المتبقية مو في الكتالوج. اسأل المعهد قبل ما تقرر. | dialect | Style §13: مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:233` | ما قدرنا نستخدم نموذج الذكاء الاصطناعي الحين، فنعرض الملخص البسيط. | dialect | Style §13: الحين → الآن |
| `src/components/advisor/advisor-copy.ts:238` | وش يغطي السعر | dialect | Style §13: وش → ماذا |
| `src/components/agents/AgentLinks.tsx:46` | اطلب من الطالب يسمح لك تمثّله. أول ما يقبل، تقدر تبدأ طلبات باسمه من صفحة أي معهد. وتشوف بس الطلبات اللي بدأت… | dialect | Style §13: مو → ليس / غير; أول ما، وقت ما → فور أن، عندما |
| `src/components/agents/AgentLinks.tsx:48` | المستشار التعليمي أو الوكالة يمكنه أن يطلب تمثيلك. إذا قبلت، يقدر يبدأ طلبات باسمك ويتابع الطلبات اللي بدأها.… | dialect | Style §13: تبي → تريد; تشيله → تزيله |
| `src/components/agents/AgentLinks.tsx:54` | حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق. | dialect | Style §13: بيشوف → سيرى; أول ما، وقت ما → فور أن، عندما |
| `src/components/agents/AgentLinks.tsx:55` | ما فيه ربط للحين. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/agents/AgentLinks.tsx:58` | يبي يمثّلك | dialect | Style §13: يبي → يريد |
| `src/components/agents/AgentLinks.tsx:61` | شيل الربط | dialect | Style §13: شيل → أزل |
| `src/components/application/application-copy.ts:45` | الإجمالي وقت ما بدأت الطلب | dialect | Style §13: أول ما، وقت ما → فور أن، عندما |
| `src/components/auth/auth-copy.ts:149` | طلباتك، ووين وصل كل واحد منها. | dialect | Style §13: وين → أين |
| `src/components/auth/auth-copy.ts:152` | ليش الحساب؟ | dialect | Style §13: ليش → لماذا |
| `src/components/auth/auth-copy.ts:154` | المعاهد اللي تحفظها تظل في حسابك، وتقارن بينها بعدين. | dialect | Style §13: بعدين → لاحقًا |
| `src/components/auth/auth-copy.ts:163` | محاولات كثيرة. انتظر شوي وحاول مرة ثانية. | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/auth/SchoolPicker.tsx:28` | ما لقينا معهد معروض بهالاسم. | dialect | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; لقينا → وجدنا |
| `src/components/dashboard/dashboard-copy.ts:241` | ما عندك طلبات للحين | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/dashboard/dashboard-copy.ts:246` | أول ما يوافق الطالب إنك تمثّله، افتح صفحة أي معهد واختاره من «التقديم عن». | dialect | Style §13: أول ما، وقت ما → فور أن، عندما |
| `src/components/dashboard/dashboard-copy.ts:249` | ما حفظت شي للحين | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/dashboard/dashboard-copy.ts:300` | المسودة محفوظة هنا، والمعهد ما يشوفها إلا لما ترسلها. | dialect | Style §13: لما → عندما / حين |
| `src/components/dashboard/dashboard-copy.ts:346` | أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم. | dialect | Style §13: أول ما، وقت ما → فور أن، عندما |
| `src/components/discovery/compare-copy.ts:53` | كل سعر معروض بعملة المعهد نفسه وما نحوّله، فقارن الأسعار بس لما تكون العملة نفسها. | dialect | Style §13: لما → عندما / حين |
| `src/components/discovery/compare-copy.ts:54` | ما حفظت أي معهد للحين | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/discovery/compare-copy.ts:55` | احفظ معهدين على الأقل، وبتلقاهم هنا جنب بعض. | dialect | Style §13: تلقاهم → تجدهم; بتلقاهم → ستجدهم |
| `src/components/discovery/course-copy.ts:152` | قدّم على هذي الدورة | dialect | Style §13: هذي → هذه |
| `src/components/discovery/course-copy.ts:157` | مدة هذي الدورة {}. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/course-copy.ts:167` | قدّم على هذي الدورة | dialect | Style §13: هذي → هذه |
| `src/components/discovery/course-copy.ts:181` | ما نقدر نعرض سعر لهذي الدورة حاليًا. اختر دورة ثانية. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/course-copy.ts:183` | يُدفع للمعهد، وما ينضاف على الإجمالي. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/discovery/school-copy.ts:250` | ما فيه دورات معروضة لهذا المعهد للحين. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/discovery/school-copy.ts:293` | السعر اللي تشوفه ينحفظ وقت تقديم طلبك، وأي تغيير بعدها في الأسعار ما يأثر عليه. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/discovery/school-copy.ts:300` | ما قدرنا نبدأ الطلب. جرّب مرة ثانية بعد شوي. | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/discovery/school-copy.ts:306` | محاولات كثيرة. انتظر شوي وجرّب مرة ثانية. | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/discovery/school-copy.ts:307` | هذي الدورة أو السكن ما عاد معروض. حدّث الصفحة. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/school-copy.ts:310` | مدة هذي الدورة {} أو أكثر. اختر مدة مناسبة. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/school-copy.ts:312` | مدة هذي الدورة {}. اختر هذي المدة. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/school-copy.ts:313` | مدة هذي الدورة من {} إلى {}. اختر مدة ضمن هذا النطاق. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/school-copy.ts:316` | تغيّر السعر من وقت ما فتحت الصفحة. الإجمالي الجديد ظاهر قدامك، راجعه وقدّم مرة ثانية. | dialect | Style §13: قدامك → أمامك; أول ما، وقت ما → فور أن، عندما |
| `src/components/discovery/search-copy.ts:283` | يعرض المعاهد اللي تسعّر بهذي العملة. مطلوبة لتحديد السعر أو للترتيب حسب السعر. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/search-copy.ts:312` | هذا المستوى مو من الخيارات المتاحة. اختر من A1 إلى C2. | dialect | Style §13: مو → ليس / غير |
| `src/components/discovery/search-copy.ts:314` | نوع الدورة هذا مو من الخيارات المتاحة. اختر من القائمة. | dialect | Style §13: مو → ليس / غير |
| `src/components/discovery/search-copy.ts:375` | ما فيه معاهد تطابق هذي الفلاتر | dialect | Style §13: هذي → هذه |
| `src/components/discovery/search-copy.ts:376` | جرّب تشيل فلتر، أو أعد ضبطها كلها عشان تشوف كل المعاهد. | dialect | Style §13: تشيل → تزيل |
| `src/components/discovery/search-copy.ts:380` | شيل « | dialect | Style §13: شيل → أزل |
| `src/components/discovery/search-copy.ts:383` | ما فيه معاهد معروضة للحين | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/discovery/search-copy.ts:384` | ارجع بعد شوي. ما فيه شي مخفي بسبب فلتر. | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/family/FamilyLinks.tsx:57` | اربط حسابك بحساب ولدك أو بنتك كطالب. أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم. | dialect | Style §13: أول ما، وقت ما → فور أن، عندما |
| `src/components/family/FamilyLinks.tsx:71` | حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق. | dialect | Style §13: بيشوف → سيرى; أول ما، وقت ما → فور أن، عندما |
| `src/components/family/FamilyLinks.tsx:72` | ما فيه ربط للحين. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/family/FamilyLinks.tsx:76` | يبي يربط حسابه بحسابك | dialect | Style §13: يبي → يريد |
| `src/components/family/FamilyLinks.tsx:79` | شيل الربط | dialect | Style §13: شيل → أزل |
| `src/components/home/finder-copy.ts:82` | جاوب على اللي تعرفه وتخطَّ الباقي. إجاباتك تتحول لفلاتر في البحث عن المعاهد. ما ينحفظ منها شي، وما تحتاج حساب. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/home/finder-copy.ts:85` | وش تبي تدرس؟ | dialect | Style §13: تبي → تريد; وش → ماذا |
| `src/components/home/finder-copy.ts:86` | وين تبي تدرس؟ | dialect | Style §13: وين → أين; تبي → تريد |
| `src/components/home/finder-copy.ts:87` | للحين ما قررت | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/home/finder-copy.ts:90` | أعلى مبلغ تبي تدفعه لأسبوع دراسة، بالعملة اللي يتعامل فيها المعهد. تقدر تتخطى هالسؤال. | dialect | Style §13: تبي → تريد; هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل |
| `src/components/home/finder-copy.ts:93` | اختر العملة اللي يتعامل فيها هالمبلغ. | dialect | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل |
| `src/components/home/home-copy.ts:159` | وين تبي تدرس الإنجليزي؟ | dialect | Style §13: وين → أين; تبي → تريد |
| `src/components/home/home-copy.ts:180` | كل معهد يحدد الدورات اللي يقدمها. اختر النوع وتطلع لك بس المعاهد اللي فعلًا تقدمه. | dialect | Style §13: تطلع → تظهر |
| `src/components/home/home-copy.ts:201` | ليش تختار بريدج نولدج؟ | dialect | Style §13: ليش → لماذا |
| `src/components/home/home-copy.ts:213` | طلبك يوصل مباشرة للوحة المعهد، وهم اللي يراجعوه وينقلوه للخطوة الجاية. | dialect | Style §13: الجاية → التالية; جاية → التالية |
| `src/components/how-it-works/how-it-works-copy.ts:134` | وش تسوي بريدج نولدج ووش ما تسويه، ومراحل الطلب، وكيف يتربط ولي الأمر بحساب الطالب. | dialect | Style §13: وش → ماذا |
| `src/components/how-it-works/how-it-works-copy.ts:138` | بريدج نولدج تساعدك تقارن بين معاهد اللغة الإنجليزية، وتقدّم طلبك، وتتابع كل مرحلة بعده. هذي الصفحة توضح وش يع… | dialect | Style §13: هذي → هذه; وش → ماذا |
| `src/components/how-it-works/how-it-works-copy.ts:142` | هذي المراحل اللي تسجّلها صفحة طلبك، من اختيار المعهد إلى بداية دراستك. بعضها تسجّله أنت بنفسك، وبعضها يتحرك ل… | dialect | Style §13: هذي → هذه; لما → عندما / حين |
| `src/components/how-it-works/how-it-works-copy.ts:144` | وش تسوي بريدج نولدج ووش ما تسويه | dialect | Style §13: وش → ماذا |
| `src/components/how-it-works/how-it-works-copy.ts:145` | منصة تساعدك في قرار بهالحجم لازم تكون واضحة في حدودها. | dialect | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل |
| `src/components/how-it-works/how-it-works-copy.ts:157` | ما نتحقق من الاعتمادات. كل اعتماد يذكره المعهد عن نفسه، ونكتبه بهالشكل. | dialect | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل |
| `src/components/how-it-works/how-it-works-copy.ts:168` | ما يبدأ الربط إلا لما يوافق الطالب. بعدها تشوف طلباته وتقدر تقدّم عنه. | dialect | Style §13: لما → عندما / حين |
| `src/components/how-it-works/how-it-works-copy.ts:169` | الطالب يقدر يشيل الربط متى ما يبي، وتنقطع صلاحيتك على طلباته فورًا. | dialect | Style §13: يبي → يريد; يشيل → يزيل |
| `src/components/how-it-works/how-it-works-copy.ts:176` | اطلب من الطالب يسمح لك تمثّله، بالبريد الإلكتروني حقه. | dialect | Style §13: حقه → الخاص به |
| `src/components/how-it-works/how-it-works-copy.ts:177` | أول ما يوافق الطالب، تقدر تبدأ طلبات باسمه من صفحة أي معهد. | dialect | Style §13: أول ما، وقت ما → فور أن، عندما |
| `src/components/how-it-works/how-it-works-copy.ts:178` | تشوف بس الطلبات اللي بدأتها أنت، مو باقي طلباته. ولما يشيلك الطالب، تنقطع صلاحيتك على هذي الطلبات فورًا. | dialect | Style §13: هذي → هذه; مو → ليس / غير |
| `src/components/how-it-works/how-it-works-copy.ts:189` | هل يقدر بريدج نولدج يطلّع لي التأشيرة؟ | dialect | Style §13: يطلع → يظهر; يطلّع → يستخرج |
| `src/components/how-it-works/how-it-works-copy.ts:190` | لا. التأشيرة تصدرها حكومة البلد اللي بتدرس فيه، وما فيه منصة تقدر تمنحها أو تسرّعها. اللي نسويه إننا نوضح لك … | dialect | Style §13: بتدرس → ستدرس |
| `src/components/how-it-works/how-it-works-copy.ts:194` | مو من طرفنا. كل اعتماد في صفحة المعهد هو اللي يذكره المعهد عن نفسه، ونكتبه بهالشكل. إذا الاعتماد مهم في قرارك… | dialect | Style §13: مو → ليس / غير; هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل |
| `src/components/how-it-works/how-it-works-copy.ts:197` | ليش الأسعار بعملات مختلفة؟ | dialect | Style §13: ليش → لماذا |
| `src/components/how-it-works/how-it-works-copy.ts:198` | كل معهد يسعّر بالعملة اللي يتعامل فيها، وما نحوّل ولا نقدّر أي مبلغ. ولما تقدّم، السعر اللي ينعرض لك ينحفظ مع… | dialect | Style §13: بعدين → لاحقًا; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/how-it-works/how-it-works-copy.ts:205` | وش يصير بعد ما أرسل طلبي؟ | dialect | Style §13: وش → ماذا |
| `src/components/how-it-works/how-it-works-copy.ts:206` | طلبك يوصل للوحة المعهد نفسه. ولما يراجعه أو يصدر لك عرض قبول أو يطلب مستندات، تتغير حالة الطلب في صفحتك، وكل … | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/journey/journey-copy.ts:160` | قيد المراجعة، ما فيه قرار للحين. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/journey/journey-copy.ts:186` | فيه شي تبي تسجله؟ (اختياري) | dialect | Style §13: تبي → تريد |
| `src/components/journey/journey-copy.ts:191` | هذي المرحلة تنفتح بعد ما تأكد وصولك. | dialect | Style §13: هذي → هذه; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/journey/journey-copy.ts:204` | أكّد هذي الرحلة (تجريبي) | dialect | Style §13: هذي → هذه |
| `src/components/journey/journey-copy.ts:212` | حسابات المعاهد في بريدج نولدج ما تم التحقق منها للحين. لا ترسل أي مبلغ أو بيانات بنكية بسبب رسالة هنا، وتأكد … | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/journey/journey-copy.ts:216` | ما فيه رسائل للحين. اسأل {} عن أي شي يخص هذا الطلب. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/journey/journey-labels.ts:58` | لقيت المعهد والدورة. | dialect | Style §13: لقيت → وجدت |
| `src/components/journey/journey-labels.ts:63` | دوّر على رحلات توضيحية وسجّل اختيارك. | dialect | Style §13: دوّر → ابحث |
| `src/components/journey/journey-stage-copy.ts:91` | أكّد وصولك، واكتب ملاحظة لأي شي تبي تتذكره. | dialect | Style §13: تبي → تريد |
| `src/components/legal/legal-copy.ts:386` | ما الذي تجمعه بريدج نولدج، ولماذا، ومن يقدر يطّلع عليه، وكيف تطلب تصحيح بياناتك أو حذفها. | dialect | Style §13: يطلع → يظهر |
| `src/components/legal/legal-copy.ts:410` | طلباتك: الدورة والتواريخ والسعر الذي عُرض عليك، وكل تغيير في حالة الطلب، والخطوات التي سجلتها في رحلتك | term collision | Glossary G-05. Style §13: رحلتك → مسار طلبك |
| `src/components/legal/legal-copy.ts:454` | من يقدر يطّلع عليها | dialect | Style §13: يطلع → يظهر |
| `src/components/privacy/privacy-copy.ts:57` | راح نراجع طلبك ونحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا… | dialect | Style §13: راح → سـ; نرجّع → نعيد |
| `src/components/privacy/privacy-copy.ts:65` | استلمناه ولسه ما رددنا عليه | dialect | Style §13: لسه → بعد / حتى الآن; ولسه → ولم ... بعد |
| `src/components/support/support-copy.ts:83` | تبي تقدّم شكوى بدلًا من ذلك؟ | dialect | Style §13: تبي → تريد |
| `src/components/support/support-copy.ts:89` | مو عن طلب | dialect | Style §13: مو → ليس / غير |
| `src/components/support/support-copy.ts:92` | اكتب شوي أكثر عشان نقدر نساعدك. | dialect | Style §13: شوي → قليلًا / بعد قليل |
| `src/components/support/support-copy.ts:107` | ما لقينا هذا الطلب في حسابك. | dialect | Style §13: لقينا → وجدنا |
| `src/components/support/support-copy.ts:110` | هذا يحتاج شخص يشوفه. مواضيع مثل التأشيرات والدفع والاسترداد والشكاوى والضمانات يتولاها فريقنا، مو هذي الصفحة. | dialect | Style §13: هذي → هذه; مو → ليس / غير |
| `src/components/support/support-copy.ts:114` | إجابات الدعم مو متاحة للحين. | dialect | Style §13: للحين → بعد / حتى الآن; مو → ليس / غير |
| `src/components/support/support-copy.ts:122` | بريدج نولدج مو جهة حكومية، وما نقدر نعتمد تأشيرات ولا نضمن مقعدًا. | dialect | Style §13: مو → ليس / غير |
| `src/components/support/support-copy.ts:128` | تم الإرسال. رقمك المرجعي {}. بيطّلع عليه شخص. | dialect | Style §13: يطلع → يظهر; بيطلع → سيظهر |
| `src/components/support/support-copy.ts:129` | ما قدرنا نرسله. ما انحفظ شي. جرّب مرة ثانية. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/ui/error-notice.tsx:22` | ما قدرنا نفتح هالصفحة، والمشكلة من جهتنا مو منك. جرّب مرة ثانية بعد شوي. | dialect | Style §13: شوي → قليلًا / بعد قليل; مو → ليس / غير; هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل |
| `src/components/ui/site-copy.ts:157` | ما لقينا هالصفحة | dialect | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; لقينا → وجدنا |
| `src/server/services/sales-advisor.service.ts:228` | ليش ممكن يناسبك | dialect | Style §13: ليش → لماذا |

## Table B. Inconsistencies the test cannot see

### B1  A person called «الوكيل» (the AI agent's word)

Category: term collision. Fixed by: G-01, G-03.

| Location | Current text |
| --- | --- |
| `src/components/legal/legal-copy.ts:412` | الروابط بين الحسابات: ولي أمر مرتبط بطالب (وأي رابط أنشأه وكيل قبل إيقاف حسابات الوكالات)، وهل وافق الطالب |
| `src/components/legal/legal-copy.ts:460` | حسابات الوكالات موقوفة مؤقتًا، فلا يقدر الوكيل أن يسجّل الدخول ولا يرى أي طلب. والرابط الذي أُنشئ قبل الإيقاف… |

### B2  The AI agent as a bare «الوكيل» on a staff queue page (say «وكيل الذكاء الاصطناعي» once)

Category: term collision. Fixed by: G-03.

| Location | Current text |
| --- | --- |
| `src/components/admissions/admissions-copy.ts:103` | تعذّر تجهيز المسودة. تحقق من الرقم المرجعي، ومن عدم وجود استفسار مفتوح لهذا الطلب، ومن أن الوكيل يعمل. |
| `src/components/complaints/complaints-copy.ts:122` | الشكاوى التي قدّمها العملاء، الأخطر أولًا. يصنّف الوكيل كل شكوى بقواعد ثابتة ويجهّز مسودة رد. لا يُرسل شيء: م… |
| `src/components/complaints/complaints-copy.ts:130` | لم تُجهَّز مسودة (الوكيل متوقف أو فشل). |

### B3  «المستشار» for the AI helper (the word is also the human counsellor)

Category: term collision. Fixed by: G-04.

| Location | Current text |
| --- | --- |
| `src/components/advisor/advisor-copy.ts:140` | دوّر على معهد مع المستشار |

### B4  «مستشار» for a person with no qualifier (collides with B3)

Category: term collision. Fixed by: G-01.

| Location | Current text |
| --- | --- |
| `src/components/agents/AgentLinks.tsx:48` | المستشار التعليمي أو الوكالة يمكنه أن يطلب تمثيلك. إذا قبلت، يقدر يبدأ طلبات باسمك ويتابع الطلبات اللي بدأها.… |
| `src/components/dashboard/dashboard-copy.ts:253` | المستشارون التعليميون والوكالات |
| `src/components/dashboard/dashboard-copy.ts:354` | يقدّم المستشار التعليمي طلبًا عن طالب وافق عليه فقط. أرسل طلبًا من القسم أدناه. |
| `src/components/how-it-works/how-it-works-copy.ts:163` | ما يتربط ولي أمر بحساب طالب إلا إذا وافق الطالب. وقبلها ما يشوف أي شي عنه. وحسابات المستشارين التعليميين والو… |
| `src/components/how-it-works/how-it-works-copy.ts:174` | للمستشارين التعليميين والوكالات |
| `src/components/legal/legal-copy.ts:401` | صفتك في الموقع: طالب، أو والد أو ولي أمر، أو ممثل معهد (حسابات المستشارين والوكالات موقوفة مؤقتًا، والحساب ال… |

### B5  «الرحلة» / «رحلتك» for the application path (also the flight stage)

Category: term collision. Fixed by: G-05.

| Location | Current text |
| --- | --- |
| `src/components/legal/legal-copy.ts:410` | طلباتك: الدورة والتواريخ والسعر الذي عُرض عليك، وكل تغيير في حالة الطلب، والخطوات التي سجلتها في رحلتك |

### B6  Stage names: one set across journey-labels.ts, journey-stage-copy.ts and student-care.ts (resolved in Step 4 when no row is listed)

Category: term collision. Fixed by: G-05, G-06, G-21.

| Location | Current text |
| --- | --- |


### B7  «اعتماد / معتمد» used for a staff approval (the same word is accreditation; «بيانات اعتماد» is credentials, a third sense)

Category: term collision. Fixed by: G-31, G-30.

| Location | Current text |
| --- | --- |
| `src/components/admin/marketing/marketing-copy.ts:170` | يدّعي توثيقًا أو اعتمادًا أو شراكة من بريدج نولدج |
| `src/components/admin/runtime/runtime-copy.ts:443` | بيانات اعتماد |

### B8  «مسجّل» for three things: enrolled, registered account, recorded

Category: term collision. Fixed by: G-10.

| Location | Current text |
| --- | --- |


### B9  «الشريك» (the platform has no partners)

Category: term collision. Fixed by: G-33.

| Location | Current text |
| --- | --- |
| `src/app/dev/design-system/page.tsx:232` | موقع الشريك |

### B10 Unit labels in more than one family: «لكل أسبوع», «/ أسبوع», «في الأسبوع», «للدورة» (a consistency preference, not an error)

Category: register. Fixed by: Style §8.

| Location | Current text |
| --- | --- |
| `src/components/advisor/advisor-copy.ts:251` | في الأسبوع |
| `src/components/advisor/advisor-copy.ts:252` | للدورة |
| `src/components/advisor/advisor-copy.ts:253` | في الليلة |
| `src/components/discovery/catalog-labels.ts:56` | لكل أسبوع |
| `src/components/discovery/catalog-labels.ts:57` | لكل دورة |
| `src/components/discovery/catalog-labels.ts:58` | لكل ليلة |
| `src/components/discovery/search-filters.ts:629` | / أسبوع |
| `src/components/discovery/search-filters.ts:630` | / دورة |
| `src/components/discovery/search-filters.ts:631` | / ليلة |
| `src/components/ui/price-tag.tsx:23` | / أسبوع |
| `src/components/ui/price-tag.tsx:24` | / دورة |
| `src/components/ui/price-tag.tsx:25` | / ليلة |
| `src/server/services/sales-advisor.service.ts:221` | في الأسبوع |
| `src/server/services/sales-advisor.service.ts:222` | للدورة |
| `src/server/services/sales-advisor.service.ts:223` | في الليلة |

### B11 Start dates: «مواعيد البداية», «مواعيد البدء», «تاريخ البدء»

Category: term collision. Fixed by: G-22.

| Location | Current text |
| --- | --- |
| `src/app/dev/design-system/page.tsx:199` | مواعيد البدء |
| `src/components/advisor/advisor-copy.ts:159` | اختياري. مواعيد البدء مو في الكتالوج، فما نقدر نطابقها. |
| `src/components/advisor/advisor-copy.ts:225` | مواعيد البدء والمقاعد المتبقية مو في الكتالوج. اسأل المعهد قبل ما تقرر. |
| `src/components/advisor/advisor-copy.ts:236` | مواعيد البدء والتوفر |

### B12 «التسجيل» for an activation code and for the school's fee, beside «تسجيل الدخول» for sign-in

Category: term collision. Fixed by: G-25, G-37, G-40.

| Location | Current text |
| --- | --- |
| `src/components/discovery/course-copy.ts:138` | رسوم التسجيل |
| `src/components/discovery/course-copy.ts:175` | رسوم التسجيل، تُدفع مرة وحدة |
| `src/components/discovery/school-copy.ts:264` | رسوم التسجيل {}، مرة وحدة |

### B13 «مشرف» vs «مسؤول» vs «صاحب الموقع» for the administrator (the site owner is G-55)

Category: term collision. Fixed by: G-38, G-55.

| Location | Current text |
| --- | --- |
| `src/components/admin/auth/admin-auth-copy.ts:180` | رمز الإعداد اللي عطاك إياه صاحب الموقع. |
| `src/components/admin/auth/admin-auth-copy.ts:198` | دخول المشرفين غير متاح حاليًا. تواصل مع صاحب الموقع. |
| `src/components/admin/auth/admin-auth-copy.ts:211` | رمز التفعيل غير صحيح، أو انتهت صلاحيته، أو سبق استخدامه لإكمال الإعداد. اطلب من صاحب الموقع رمزًا جديدًا. |
| `src/components/admin/support/admin-support-copy.ts:99` | المسؤول (فريق أو شخص) |

### B14 Loanwords where the product has a term: «الإيميل», «سكربت», «كوكي»

Category: register. Fixed by: G-48 and Style §13.

| Location | Current text |
| --- | --- |
| `src/components/legal/legal-copy.ts:430` | بيانات التحليلات أو الإعلانات أو التتبع: لا نستخدم أيًا منها، ولا يعمل على صفحاتنا سكربت من طرف ثالث |
| `src/components/legal/legal-copy.ts:515` | كوكي تسجيل الدخول لا تقدر السكربتات تقرأه، ومحاولات الدخول محدودة. |
| `src/components/legal/legal-copy.ts:682` | لا سكربتات أو محتوى مضمّن من طرف ثالث يضع كوكيز خاصة به |

### B15 A dropped «أن» before a verb (spoken grammar)

Category: register. Fixed by: Style §5.

| Location | Current text |
| --- | --- |
| `src/components/admin/agents/agents-copy.ts:483` | إجراءات حساسة طلب الوكيل ينفذها. ما يصير شي لين يقرر شخص، والخادم يتأكد مرة ثانية لما الوكيل يحاول ينفذ. |
| `src/components/admin/agents/agents-copy.ts:719` | تطلب من هذا التنفيذ يوقف؟ |
| `src/components/agents/AgentLinks.tsx:46` | اطلب من الطالب يسمح لك تمثّله. أول ما يقبل، تقدر تبدأ طلبات باسمه من صفحة أي معهد. وتشوف بس الطلبات اللي بدأت… |
| `src/components/discovery/school-copy.ts:297` | عشان تقدّم عن طالب، اطلب منه من لوحتك يسمح لك تمثّله، وبعد ما يوافق ارجع هنا. |
| `src/components/how-it-works/how-it-works-copy.ts:176` | اطلب من الطالب يسمح لك تمثّله، بالبريد الإلكتروني حقه. |

### B16 «ولدك أو بنتك» for a child (left for the native reader: it names both)

Category: register. Fixed by: G-35.

| Location | Current text |
| --- | --- |
| `src/components/dashboard/dashboard-copy.ts:244` | ابحث عن معهد وابدأ الطلب لولدك أو بنتك بعد ما يتربط حسابهم، فهذا لا يستغرق إلا دقيقة. |
| `src/components/dashboard/dashboard-copy.ts:345` | اربط حساب ولدك أو بنتك |
| `src/components/family/FamilyLinks.tsx:57` | اربط حسابك بحساب ولدك أو بنتك كطالب. أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم. |
| `src/components/family/FamilyLinks.tsx:60` | البريد الإلكتروني لحساب ولدك أو بنتك |
| `src/components/how-it-works/how-it-works-copy.ts:167` | اطلب الربط بحساب ولدك أو بنتك كطالب من لوحتك، بالبريد الإلكتروني المسجّل فيه. |
| `src/components/how-it-works/how-it-works-copy.ts:201` | هل يقدر ولي الأمر يقدّم عن ولده أو بنته؟ |

### B17 English text rendered inside Arabic pages, outside any Arabic string (so the test cannot see it)

Category: English leftover. Fixed by: Style §7, §10, §11.

| Location | Current text |
| --- | --- |
| `src/app/layout.tsx:23` | template: "%s · Bridge Knowledge", |
| `src/app/admin/admissions/page.tsx:124` | {date.format(e.createdAt)} UTC |
| `src/app/admin/admissions/page.tsx:160` | {copy.approvedBy} {date.format(e.approvedAt)} UTC |
| `src/app/admin/admissions/page.tsx:171` | {copy.sentLabel} {date.format(e.sentAt)} UTC ·{" "} |
| `src/app/admin/runtime/page.tsx:66` | ? value.slice(0, 10).join(", ") + (value.length > 10 ? ", …" : "") |
| `src/components/dashboard/SavedSchools.tsx:69` | ? `${entry.school.cityNameAr ?? entry.school.cityNameEn}، ${entry.school.countryNameAr ?? entry.school.countr… |
| `src/components/auth/SchoolPicker.tsx:100` | ? `${match.city.nameAr ?? match.city.nameEn ?? ""}، ${match.country.nameAr ?? match.country.nameEn}` |
| `src/app/applications/[id]/page.tsx:154` | : `${application.course.name} · ${(isAr ? application.city.nameAr : null) ?? application.city.nameEn}${isAr ?… |

## Table C. Legal, privacy, terms, cookies, visa, payment and complaint strings

**For the owner's lawyer.** These must stay clear, formal Arabic and **their
meaning must not change**. A native reader may standardise the wording; the
lawyer reads the result. A row is listed under every area it touches. The
"Also in Table A" column marks the ones that also fail the style check (spoken
forms inside legal text, for example), so the register fix and the legal review
can be done once.

| Location | Area | Current string | Also in Table A |
| --- | --- | --- | --- |
| `src/components/advisor/advisor-copy.ts:190` | claims the platform may not make | الاعتمادات اللي يذكرها المعهد (ما نتحقق منها) |  |
| `src/components/advisor/advisor-copy.ts:207` | visa; payment; claims the platform may not make | جزء مما كتبته يحتاج شخص مو المساعد الذكي: التأشيرات والدفع والاسترداد والشكاوى والضمانات وحالة الطلب. تواصل معنا عشان يساعدك شخص. | dialect |
| `src/components/advisor/advisor-copy.ts:223` | claims the platform may not make | هذي معاهد معروضة في بريدج نولدج. العرض مو توصية من جهة رسمية، وما نتحقق مما تذكره المعاهد عن نفسها. | dialect |
| `src/components/auth/auth-copy.ts:102` | visa; claims the platform may not make | نجمع بس اللي يحتاجه الطلب. بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقات حكومية. |  |
| `src/components/complaints/complaints-copy.ts:87` | complaints | تقديم شكوى |  |
| `src/components/complaints/complaints-copy.ts:88` | complaints | تقديم شكوى |  |
| `src/components/complaints/complaints-copy.ts:89` | complaints | أخبرنا بما حدث. يقرأ أحد أعضاء فريقنا كل شكوى ويقرر ما يلزم. هذه الصفحة تسجّل شكواك فقط؛ لا ترسل ردًا تلقائيًا ولا تقرر شيئًا. |  |
| `src/components/complaints/complaints-copy.ts:91` | complaints | لا تكتب أرقام البطاقات أو كلمات المرور. وإذا كان أحد في خطر فتواصل أولًا مع خدمات الطوارئ المحلية. |  |
| `src/components/complaints/complaints-copy.ts:93` | complaints | ماذا حدث؟ |  |
| `src/components/complaints/complaints-copy.ts:94` | complaints | بين 10 و2000 حرف. |  |
| `src/components/complaints/complaints-copy.ts:95` | complaints | اكتب 10 أحرف على الأقل. |  |
| `src/components/complaints/complaints-copy.ts:96` | complaints | هل الشكوى عن أحد طلباتك؟ (اختياري) |  |
| `src/components/complaints/complaints-copy.ts:97` | complaints | ليست عن طلب |  |
| `src/components/complaints/complaints-copy.ts:98` | complaints | إرسال الشكوى |  |
| `src/components/complaints/complaints-copy.ts:99` | complaints | جارٍ الإرسال… |  |
| `src/components/complaints/complaints-copy.ts:101` | complaints | تم تسجيل شكواك. رقمها المرجعي |  |
| `src/components/complaints/complaints-copy.ts:102` | complaints | سيراجعها أحد أعضاء فريقنا. |  |
| `src/components/complaints/complaints-copy.ts:104` | complaints | أرسلت عدة شكاوى متتالية. انتظر بضع دقائق ثم حاول مرة أخرى. |  |
| `src/components/complaints/complaints-copy.ts:105` | complaints | تعذّر الإرسال. لم يُسجَّل شيء. حاول مرة أخرى. |  |
| `src/components/complaints/complaints-copy.ts:108` | complaints | شكاواك |  |
| `src/components/complaints/complaints-copy.ts:109` | complaints | لم تقدّم أي شكوى. |  |
| `src/components/complaints/complaints-copy.ts:110` | complaints | ردّنا |  |
| `src/components/complaints/complaints-copy.ts:111` | complaints | بانتظار مراجعة أحد أعضاء الفريق. |  |
| `src/components/complaints/complaints-copy.ts:113` | complaints | تم الاستلام |  |
| `src/components/complaints/complaints-copy.ts:114` | complaints | قيد المراجعة |  |
| `src/components/complaints/complaints-copy.ts:115` | complaints | قيد المعالجة |  |
| `src/components/complaints/complaints-copy.ts:116` | complaints | تمت المعالجة |  |
| `src/components/complaints/complaints-copy.ts:117` | complaints | مغلقة |  |
| `src/components/complaints/complaints-copy.ts:156` | visa | التأشيرة |  |
| `src/components/dashboard/dashboard-copy.ts:311` | visa | افتح الطلب وتابع المراحل التالية: إرشادات التأشيرة والسكن والرحلة الجوية. |  |
| `src/components/discovery/course-copy.ts:140` | payment | تُدفع مرة وحدة |  |
| `src/components/discovery/course-copy.ts:175` | payment | رسوم التسجيل، تُدفع مرة وحدة |  |
| `src/components/discovery/course-copy.ts:183` | payment | يُدفع للمعهد، وما ينضاف على الإجمالي. | dialect |
| `src/components/discovery/school-copy.ts:270` | payment | يُدفع للمعهد، ولا يدخل في السعر المعروض للدورة. |  |
| `src/components/discovery/school-copy.ts:289` | payment | يُدفع للمعهد، ولا يدخل في السعر المعروض للدورة. |  |
| `src/components/discovery/school-copy.ts:328` | visa; claims the platform may not make | الأسعار وتفاصيل الدورات يقدّمها المعهد نفسه وممكن تتغير. بريدج نولدج منصة مستقلة: ما تتحقق من الاعتمادات، وما تصدر تأشيرات ولا مو… |  |
| `src/components/discovery/search-copy.ts:263` | claims the platform may not make | كل معهد هنا معروض مع الاعتمادات والأسعار اللي ينشرها. الاعتمادات يذكرها المعهد نفسه، ونحن ما نتحقق منها. |  |
| `src/components/home/home-copy.ts:217` | claims the platform may not make | كل اعتماد معروض هو اللي يذكره المعهد عن نفسه. ما نتحقق منه بشكل مستقل، ونوضح هذا في صفحة كل معهد. |  |
| `src/components/how-it-works/how-it-works-copy.ts:151` | visa | نوضح المستندات اللي يطلبها موعد التأشيرة عادةً، وتقدر تسجّل تاريخ موعدك. |  |
| `src/components/how-it-works/how-it-works-copy.ts:155` | visa; claims the platform may not make | نحن منصة مستقلة وليست جهة حكومية، ولا معهد ولا وكالة. ما نمنح التأشيرات ولا نصدر أي موافقات حكومية، وما نقدر نسرّع أي واحد منها. |  |
| `src/components/how-it-works/how-it-works-copy.ts:157` | claims the platform may not make | ما نتحقق من الاعتمادات. كل اعتماد يذكره المعهد عن نفسه، ونكتبه بهالشكل. | dialect |
| `src/components/how-it-works/how-it-works-copy.ts:158` | payment | ما نحجز رحلات ولا نستلم مدفوعات. بحث الرحلات تجريبي وهو يوضح هذا، والرسوم تدفعها للمعهد مباشرة. |  |
| `src/components/how-it-works/how-it-works-copy.ts:189` | visa | هل يقدر بريدج نولدج يطلّع لي التأشيرة؟ | dialect |
| `src/components/how-it-works/how-it-works-copy.ts:190` | visa | لا. التأشيرة تصدرها حكومة البلد اللي بتدرس فيه، وما فيه منصة تقدر تمنحها أو تسرّعها. اللي نسويه إننا نوضح لك المستندات اللي يطلبه… | dialect |
| `src/components/how-it-works/how-it-works-copy.ts:193` | claims the platform may not make | هل الاعتمادات موثّقة؟ |  |
| `src/components/journey/journey-copy.ts:157` | payment | أكّد استلام الدفعة |  |
| `src/components/journey/journey-copy.ts:166` | visa | موعد تأشيرة الطالب عادةً يطلب: جوازك، وخطاب القبول من المعهد، وإثبات السكن، وإثبات القدرة المالية. بريدج نولدج ما تحجز الموعد ولا… |  |
| `src/components/journey/journey-copy.ts:167` | visa | تاريخ الموعد (بعد ما تحجزه مع القنصلية) |  |
| `src/components/journey/journey-copy.ts:177` | visa | نسخة مطبوعة من خطاب القبول والتأشيرة |  |
| `src/components/journey/journey-copy.ts:212` | payment; claims the platform may not make | حسابات المعاهد في بريدج نولدج ما تم التحقق منها للحين. لا ترسل أي مبلغ أو بيانات بنكية بسبب رسالة هنا، وتأكد من أي تعليمات دفع مع… | dialect |
| `src/components/journey/journey-labels.ts:36` | visa | التأشيرة |  |
| `src/components/journey/journey-labels.ts:61` | visa | إرشادات عن المستندات اللي يحتاجها موعد التأشيرة عادةً. |  |
| `src/components/journey/journey-stage-copy.ts:74` | visa | التأشيرة |  |
| `src/components/journey/journey-stage-copy.ts:75` | visa | إرشادات عن المستندات اللي يحتاجها موعد التأشيرة. |  |
| `src/components/legal/legal-copy.ts:380` | privacy notice | آخر تحديث {} |  |
| `src/components/legal/legal-copy.ts:381` | privacy notice | في هذه الصفحة |  |
| `src/components/legal/legal-copy.ts:384` | privacy notice | إشعار الخصوصية |  |
| `src/components/legal/legal-copy.ts:386` | privacy notice | ما الذي تجمعه بريدج نولدج، ولماذا، ومن يقدر يطّلع عليه، وكيف تطلب تصحيح بياناتك أو حذفها. | dialect |
| `src/components/legal/legal-copy.ts:387` | privacy notice | قانوني |  |
| `src/components/legal/legal-copy.ts:388` | privacy notice | إشعار الخصوصية |  |
| `src/components/legal/legal-copy.ts:389` | privacy notice | نجمع فقط ما نحتاجه لتشغيل حسابك وطلبك، ونوضح هنا بالضبط ما هو. |  |
| `src/components/legal/legal-copy.ts:393` | privacy notice | ما الذي نجمعه |  |
| `src/components/legal/legal-copy.ts:395` | privacy notice | عند إنشاء حساب نطلب منك: |  |
| `src/components/legal/legal-copy.ts:398` | privacy notice | اسمك الأول واسم العائلة |  |
| `src/components/legal/legal-copy.ts:399` | privacy notice | بريدك الإلكتروني |  |
| `src/components/legal/legal-copy.ts:400` | privacy notice | كلمة مرور، ونحفظها فقط في صورة مشفّرة لا يمكن فكّها، ولا نحفظها كنص مقروء أبدًا |  |
| `src/components/legal/legal-copy.ts:401` | privacy notice | صفتك في الموقع: طالب، أو والد أو ولي أمر، أو ممثل معهد (حسابات المستشارين والوكالات موقوفة مؤقتًا، والحساب الموجود يحتفظ بما عنده) |  |
| `src/components/legal/legal-copy.ts:402` | privacy notice | لغتك، عربي أو إنجليزي |  |
| `src/components/legal/legal-copy.ts:403` | privacy notice | وإذا كنت ممثل معهد، المعهد الذي تقول إنك تمثله |  |
| `src/components/legal/legal-copy.ts:406` | privacy notice | وأثناء استخدامك للموقع نحتفظ أيضًا بـ: |  |
| `src/components/legal/legal-copy.ts:409` | privacy notice | المعاهد التي حفظتها |  |
| `src/components/legal/legal-copy.ts:410` | privacy notice | طلباتك: الدورة والتواريخ والسعر الذي عُرض عليك، وكل تغيير في حالة الطلب، والخطوات التي سجلتها في رحلتك | term collision |
| `src/components/legal/legal-copy.ts:411` | privacy notice | الرسائل التي ترسلها وتستقبلها بخصوص طلب |  |
| `src/components/legal/legal-copy.ts:412` | privacy notice | الروابط بين الحسابات: ولي أمر مرتبط بطالب (وأي رابط أنشأه وكيل قبل إيقاف حسابات الوكالات)، وهل وافق الطالب |  |
| `src/components/legal/legal-copy.ts:413` | privacy notice | سجل لكل تسجيل دخول: وصف مختصر لجهازك ووقت آخر استخدام، حتى تقدر تسجل الخروج من كل الأجهزة |  |
| `src/components/legal/legal-copy.ts:417` | privacy notice | ولحماية الحسابات نعدّ محاولات تسجيل الدخول والتسجيل مقابل بريدك الإلكتروني وعنوان شبكتك لفترة قصيرة. وسجل الأمان عندنا لا يحتفظ إ… |  |
| `src/components/legal/legal-copy.ts:423` | privacy notice | ما الذي لا نجمعه |  |
| `src/components/legal/legal-copy.ts:427` | privacy notice; visa | جوازات السفر أو بطاقات الهوية أو التأشيرات أو أي مستندات: الموقع لا يستقبل رفع ملفات |  |
| `src/components/legal/legal-copy.ts:428` | privacy notice; payment | المدفوعات أو بيانات البطاقات: بريدج نولدج لا تستلم مدفوعات، والرسوم تُدفع للمعهد |  |
| `src/components/legal/legal-copy.ts:429` | privacy notice | موقعك الجغرافي |  |
| `src/components/legal/legal-copy.ts:430` | privacy notice | بيانات التحليلات أو الإعلانات أو التتبع: لا نستخدم أيًا منها، ولا يعمل على صفحاتنا سكربت من طرف ثالث |  |
| `src/components/legal/legal-copy.ts:437` | privacy notice | لماذا نستخدمها |  |
| `src/components/legal/legal-copy.ts:441` | privacy notice | لتشغيل حسابك وإبقائك مسجلًا دخولك |  |
| `src/components/legal/legal-copy.ts:442` | privacy notice | لإرسال طلبك إلى المعهد الذي اخترته وتمكينك من متابعته |  |
| `src/components/legal/legal-copy.ts:443` | privacy notice | لتتمكن من مراسلة المعهد بخصوص ذلك الطلب |  |
| `src/components/legal/legal-copy.ts:444` | privacy notice | لحماية الموقع ومنع إساءة استخدامه |  |
| `src/components/legal/legal-copy.ts:448` | privacy notice | لا نبيع بياناتك ولا نستخدمها في الإعلانات. |  |
| `src/components/legal/legal-copy.ts:454` | privacy notice | من يقدر يطّلع عليها | dialect |
| `src/components/legal/legal-copy.ts:458` | privacy notice | المعهد لا يرى الطلب إلا بعد تقديمه له، ولا يراه إلا المعاهد التي أُرسل إليها. |  |
| `src/components/legal/legal-copy.ts:459` | privacy notice | ولي الأمر لا يرى طلبات الطالب إلا بعد أن يوافق الطالب على الربط، وينقطع وصوله فور أن يلغي الطالب الربط. |  |
| `src/components/legal/legal-copy.ts:460` | privacy notice | حسابات الوكالات موقوفة مؤقتًا، فلا يقدر الوكيل أن يسجّل الدخول ولا يرى أي طلب. والرابط الذي أُنشئ قبل الإيقاف يبقى مسجّلًا ولا يم… |  |
| `src/components/legal/legal-copy.ts:461` | privacy notice | مشرفو بريدج نولدج يقدرون يرون بيانات الحساب عند مراجعة طلب معهد لإدارة صفحته، وعند معالجة طلب خصوصية. |  |
| `src/components/legal/legal-copy.ts:462` | privacy notice | شركات الاستضافة وقواعد البيانات التي نستخدمها تخزّن البيانات لنا، وقد تكون خارج السعودية. |  |
| `src/components/legal/legal-copy.ts:469` | privacy notice | كم مدة الاحتفاظ بها |  |
| `src/components/legal/legal-copy.ts:472` | privacy notice | نحتفظ بحسابك وطلباتك ما دام حسابك موجودًا. وعندما تطلب حذف بياناتك نحذف بياناتك الشخصية أو نجعلها مجهولة. وقد نضطر للاحتفاظ ببعض … |  |
| `src/components/legal/legal-copy.ts:475` | privacy notice | عدّادات تسجيل الدخول والتسجيل قصيرة العمر وتُمسح تلقائيًا. |  |
| `src/components/legal/legal-copy.ts:481` | privacy notice | الأطفال |  |
| `src/components/legal/legal-copy.ts:484` | privacy notice | كثير من الطلاب أعمارهم أقل من 18 سنة. نرجو ألا ينشئ الطفل حسابًا إلا بعلم أحد والديه أو ولي أمره، وبإمكان ولي الأمر أن يربط حسابه… |  |
| `src/components/legal/legal-copy.ts:490` | privacy notice | حقوقك |  |
| `src/components/legal/legal-copy.ts:493` | privacy notice | بموجب نظام حماية البيانات الشخصية في السعودية، وفي أي مكان آخر يعطيك فيه القانون حقوقًا مشابهة، يحق لك أن تطلب منا: |  |
| `src/components/legal/legal-copy.ts:497` | privacy notice | أن نعطيك نسخة من بياناتك |  |
| `src/components/legal/legal-copy.ts:498` | privacy notice | أن نصحح البيانات الخاطئة |  |
| `src/components/legal/legal-copy.ts:499` | privacy notice | أن نحذف بياناتك |  |
| `src/components/legal/legal-copy.ts:500` | privacy notice | أن نتوقف عن استخدامها إذا سحبت موافقتك |  |
| `src/components/legal/legal-copy.ts:504` | privacy notice | المستخدم المسجّل يقدر يرسل طلب حذف أو نسخة من صفحة طلبات الخصوصية المرتبطة في أسفل الموقع. ويحق لك أيضًا أن تقدّم شكوى إلى الجهة … |  |
| `src/components/legal/legal-copy.ts:510` | privacy notice | كيف نحميها |  |
| `src/components/legal/legal-copy.ts:514` | privacy notice | كلمات المرور تُحفظ في صورة مشفّرة لا يمكن فكّها. |  |
| `src/components/legal/legal-copy.ts:515` | privacy notice | كوكي تسجيل الدخول لا تقدر السكربتات تقرأه، ومحاولات الدخول محدودة. |  |
| `src/components/legal/legal-copy.ts:516` | privacy notice; claims the platform may not make | كل طلب نتحقق منه على خوادمنا حسب من يرسله، وإخفاء الزر وحده ما يُعتبر حماية. |  |
| `src/components/legal/legal-copy.ts:517` | privacy notice | تقدر تسجل الخروج من كل الأجهزة من حسابك. |  |
| `src/components/legal/legal-copy.ts:524` | privacy notice | تغييرات هذا الإشعار |  |
| `src/components/legal/legal-copy.ts:527` | privacy notice | إذا تغيّر هذا الإشعار نغيّر التاريخ في أعلاه. وإذا كان التغيير يؤثر على طريقة استخدامنا لبياناتك نوضح ذلك في الموقع قبل أن يسري. |  |
| `src/components/legal/legal-copy.ts:534` | terms of use | شروط الاستخدام |  |
| `src/components/legal/legal-copy.ts:536` | terms of use | شروط استخدام بريدج نولدج: ما هي المنصة وما ليست عليه، وما الذي نطلبه منك. |  |
| `src/components/legal/legal-copy.ts:537` | terms of use | قانوني |  |
| `src/components/legal/legal-copy.ts:538` | terms of use | شروط الاستخدام |  |
| `src/components/legal/legal-copy.ts:539` | terms of use | هذه الشروط هي الاتفاق بينك وبين بريدج نولدج عند استخدامك للموقع. نرجو قراءتها قبل إنشاء حساب. |  |
| `src/components/legal/legal-copy.ts:543` | terms of use | ما هي بريدج نولدج |  |
| `src/components/legal/legal-copy.ts:546` | terms of use | بريدج نولدج منصة مستقلة تقدر من خلالها تبحث عن معاهد اللغة الإنجليزية وتقارن بينها وتقدّم عليها وتتابع طلبك. |  |
| `src/components/legal/legal-copy.ts:549` | terms of use; visa; claims the platform may not make | نحن لسنا معهدًا ولا وكالة ولا جهة حكومية. لا نصدر تأشيرات ولا تصاريح إقامة ولا أي موافقة حكومية، ولا نقدر نسرّعها. وكل معهد يقرر … |  |
| `src/components/legal/legal-copy.ts:555` | terms of use | حسابك |  |
| `src/components/legal/legal-copy.ts:559` | terms of use | اكتب بيانات صحيحة، وحدّثها عند الحاجة. |  |
| `src/components/legal/legal-copy.ts:560` | terms of use | احتفظ بكلمة المرور لنفسك. أنت المسؤول عما يحدث تحت حسابك. |  |
| `src/components/legal/legal-copy.ts:561` | terms of use | الحساب الواحد لشخص واحد. ولي الأمر يستخدم حسابه الخاص ويربطه بحساب الطالب. |  |
| `src/components/legal/legal-copy.ts:562` | terms of use | حساب المعهد لا يرى أي طلبات إلا بعد أن نتأكد من المعهد أن الحساب يتبعه. |  |
| `src/components/legal/legal-copy.ts:569` | terms of use | المعاهد والأسعار والاعتمادات |  |
| `src/components/legal/legal-copy.ts:573` | terms of use | كل سعر هو سعر المعهد نفسه، بالعملة التي يحاسب بها المعهد. والأسعار في الموقع تقريبية ولا تُحوَّل بين العملات. |  |
| `src/components/legal/legal-copy.ts:574` | terms of use | عند تقديم طلب نسجّل السعر الذي عُرض عليك، وهو الرقم الذي يظهر لذلك الطلب. |  |
| `src/components/legal/legal-copy.ts:575` | terms of use; claims the platform may not make | الاعتمادات يذكرها المعاهد عن نفسها، ونحن لا نتحقق منها. |  |
| `src/components/legal/legal-copy.ts:582` | terms of use; payment | الطلبات والمدفوعات |  |
| `src/components/legal/legal-copy.ts:585` | terms of use; visa; claims the platform may not make | الطلب هو طلب مقدَّم إلى معهد. وللمعهد أن يقبله أو يرفضه أو يطلب المزيد. ولا نضمن عرضًا ولا مقعدًا ولا تأشيرة. |  |
| `src/components/legal/legal-copy.ts:588` | terms of use; payment | بريدج نولدج لا تستلم مدفوعات. أي رسوم يتم الاتفاق عليها مع المعهد وتُدفع له. والبحث عن الرحلات الجوية في الموقع مجرد عرض توضيحي و… |  |
| `src/components/legal/legal-copy.ts:594` | terms of use | أولياء الأمور |  |
| `src/components/legal/legal-copy.ts:597` | terms of use | لا يقدر ولي الأمر أن يتصرف نيابة عن طالب إلا بعد أن يوافق الطالب على الربط. وللطالب أن يلغيه في أي وقت، وينتهي الوصول فورًا. |  |
| `src/components/legal/legal-copy.ts:603` | terms of use | كيف تستخدم الموقع |  |
| `src/components/legal/legal-copy.ts:605` | terms of use | نرجو ألا: |  |
| `src/components/legal/legal-copy.ts:608` | terms of use | تقدّم معلومات كاذبة أو تنتحل شخصية غيرك |  |
| `src/components/legal/legal-copy.ts:609` | terms of use | ترسل رسائل مسيئة أو مخالفة للنظام أو مضللة |  |
| `src/components/legal/legal-copy.ts:610` | terms of use | تحاول الوصول إلى حساب شخص آخر أو بياناته، أو تعطّل الموقع |  |
| `src/components/legal/legal-copy.ts:611` | terms of use | تجمع بيانات من الموقع بوسائل آلية |  |
| `src/components/legal/legal-copy.ts:615` | terms of use | قد نوقف أي حساب يخالف هذه الشروط. |  |
| `src/components/legal/legal-copy.ts:621` | terms of use | توفر الخدمة |  |
| `src/components/legal/legal-copy.ts:624` | terms of use | نعمل على إبقاء الموقع شغالًا، لكن لا نقدر نعد بأنه سيكون متاحًا دائمًا أو خاليًا من الأخطاء. المعلومات في الموقع للإرشاد، فتأكد م… |  |
| `src/components/legal/legal-copy.ts:630` | terms of use | إنهاء حسابك |  |
| `src/components/legal/legal-copy.ts:633` | terms of use | تقدر تتوقف عن استخدام الموقع في أي وقت وتطلب حذف بياناتك. وطريقة تعاملنا مع بياناتك موضحة في إشعار الخصوصية. |  |
| `src/components/legal/legal-copy.ts:639` | terms of use | تغييرات هذه الشروط |  |
| `src/components/legal/legal-copy.ts:642` | terms of use | إذا تغيّرت هذه الشروط نغيّر التاريخ في أعلاها. ومتابعتك لاستخدام الموقع بعد ذلك تعني قبولك للشروط الجديدة. |  |
| `src/components/legal/legal-copy.ts:649` | cookie notice | إشعار الكوكيز |  |
| `src/components/legal/legal-copy.ts:651` | cookie notice | الكوكيز اللي تضعها بريدج نولدج، وهي اثنتان فقط، ولماذا، ولكم من الوقت. لا توجد كوكيز تتبع أو إعلانات. |  |
| `src/components/legal/legal-copy.ts:652` | cookie notice | قانوني |  |
| `src/components/legal/legal-copy.ts:653` | cookie notice | إشعار الكوكيز |  |
| `src/components/legal/legal-copy.ts:654` | cookie notice | تضع بريدج نولدج اثنتين فقط من الكوكيز. كلتاهما ضرورية لعمل الموقع، فما فيه شيء تقبله أو ترفضه. |  |
| `src/components/legal/legal-copy.ts:658` | cookie notice | الكوكيز التي نضعها |  |
| `src/components/legal/legal-copy.ts:664` | cookie notice | يُبقيك مسجلًا دخولك. يوضع فقط عند تسجيل الدخول أو إنشاء حساب، ولا يقرؤه إلا خادمنا، ويزول عند تسجيل الخروج أو بعد 30 يومًا. |  |
| `src/components/legal/legal-copy.ts:668` | cookie notice | يتذكر هل اخترت العربية أو الإنجليزية. يبقى لمدة سنة. |  |
| `src/components/legal/legal-copy.ts:676` | cookie notice | ما لا نستخدمه |  |
| `src/components/legal/legal-copy.ts:680` | cookie notice | لا تحليلات |  |
| `src/components/legal/legal-copy.ts:681` | cookie notice | لا كوكيز إعلانات أو تتبع |  |
| `src/components/legal/legal-copy.ts:682` | cookie notice | لا سكربتات أو محتوى مضمّن من طرف ثالث يضع كوكيز خاصة به |  |
| `src/components/legal/legal-copy.ts:683` | cookie notice | لا أي تخزين آخر في المتصفح |  |
| `src/components/legal/legal-copy.ts:687` | cookie notice | ولأن الكوكيز كلتيهما ضرورية تمامًا، لا نعرض شريط موافقة على الكوكيز. وإذا تغيّر هذا يومًا سنسألك أولًا ونحدّث هذه الصفحة. |  |
| `src/components/legal/legal-copy.ts:693` | cookie notice | التحكم بها |  |
| `src/components/legal/legal-copy.ts:696` | cookie notice | تقدر تحذف الكوكيز أو تمنعها من إعدادات متصفحك. سيظل الموقع يعمل، لكن سيتم تسجيل خروجك وترجع اللغة إلى الافتراضي في متصفحك. |  |
| `src/components/privacy/privacy-copy.ts:45` | privacy requests | طلبات الخصوصية |  |
| `src/components/privacy/privacy-copy.ts:46` | privacy requests | طلبات الخصوصية |  |
| `src/components/privacy/privacy-copy.ts:47` | privacy requests | اطلب نسخة من البيانات اللي نحتفظ بها عنك، أو اطلب منا حذفها. وسيظهر ردنا في هذه الصفحة. |  |
| `src/components/privacy/privacy-copy.ts:48` | privacy requests | نسخة من بياناتي |  |
| `src/components/privacy/privacy-copy.ts:49` | privacy requests | سنجهّز لك ما نحتفظ به عن حسابك وطلباتك. |  |
| `src/components/privacy/privacy-copy.ts:50` | privacy requests | اطلب نسخة |  |
| `src/components/privacy/privacy-copy.ts:51` | privacy requests | حذف بياناتي |  |
| `src/components/privacy/privacy-copy.ts:53` | privacy requests | سنحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح ما بقي ولماذا. ويبقى حسابك… |  |
| `src/components/privacy/privacy-copy.ts:54` | privacy requests | اطلب الحذف |  |
| `src/components/privacy/privacy-copy.ts:55` | privacy requests | حذف بياناتك؟ |  |
| `src/components/privacy/privacy-copy.ts:57` | privacy requests | راح نراجع طلبك ونحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح لك ما بقي و… | dialect |
| `src/components/privacy/privacy-copy.ts:58` | privacy requests | إلغاء |  |
| `src/components/privacy/privacy-copy.ts:59` | privacy requests | نعم، اطلب الحذف |  |
| `src/components/privacy/privacy-copy.ts:60` | privacy requests | جارٍ الإرسال… |  |
| `src/components/privacy/privacy-copy.ts:61` | privacy requests | طلباتك |  |
| `src/components/privacy/privacy-copy.ts:62` | privacy requests | ما قدّمت أي طلب. |  |
| `src/components/privacy/privacy-copy.ts:63` | privacy requests | نسخة من بياناتي |  |
| `src/components/privacy/privacy-copy.ts:63` | privacy requests | حذف |  |
| `src/components/privacy/privacy-copy.ts:65` | privacy requests | استلمناه ولسه ما رددنا عليه | dialect |
| `src/components/privacy/privacy-copy.ts:66` | privacy requests | تم |  |
| `src/components/privacy/privacy-copy.ts:67` | privacy requests | لم يتم |  |
| `src/components/privacy/privacy-copy.ts:69` | privacy requests | أُرسل في {} |  |
| `src/components/privacy/privacy-copy.ts:70` | privacy requests | تم الرد في {} |  |
| `src/components/privacy/privacy-copy.ts:71` | privacy requests | ردنا |  |
| `src/components/privacy/privacy-copy.ts:72` | privacy requests | أُرسل طلبك. سيظهر ردنا في هذه الصفحة. |  |
| `src/components/privacy/privacy-copy.ts:73` | privacy requests | عندك طلب مفتوح من هذا النوع. |  |
| `src/components/privacy/privacy-copy.ts:74` | privacy requests | صار خطأ. حاول مرة ثانية. |  |
| `src/components/privacy/privacy-copy.ts:75` | privacy requests | ما قدرنا نوصل للخادم. تأكد من اتصالك. |  |
| `src/components/privacy/privacy-copy.ts:76` | privacy requests | اقرأ كيف نستخدم بياناتك |  |
| `src/components/support/support-copy.ts:110` | visa; payment; claims the platform may not make | هذا يحتاج شخص يشوفه. مواضيع مثل التأشيرات والدفع والاسترداد والشكاوى والضمانات يتولاها فريقنا، مو هذي الصفحة. | dialect |
| `src/components/support/support-copy.ts:122` | visa; claims the platform may not make | بريدج نولدج مو جهة حكومية، وما نقدر نعتمد تأشيرات ولا نضمن مقعدًا. | dialect |
| `src/components/ui/site-copy.ts:145` | visa | إرشادات التأشيرة |  |
| `src/components/ui/site-copy.ts:151` | legal links | معلومات قانونية |  |
| `src/components/ui/site-copy.ts:152` | legal links | إشعار الخصوصية |  |
| `src/components/ui/site-copy.ts:153` | legal links | شروط الاستخدام |  |
| `src/components/ui/site-copy.ts:154` | legal links | إشعار الكوكيز |  |
| `src/components/ui/site-copy.ts:155` | legal links | طلبات الخصوصية |  |
| `src/components/ui/site-copy.ts:169` | visa; claims the platform may not make | بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقات حكومية. والاعتمادات الظاهرة لكل معهد هي ما يذ… |  |
| `src/components/visa/visa-copy.ts:44` | visa | إرشادات التأشيرة |  |
| `src/components/visa/visa-copy.ts:45` | visa | إرشادات التأشيرة |  |
| `src/components/visa/visa-copy.ts:46` | visa; claims the platform may not make | نشارك ما تحقق منه فريقنا مقابل مصدر رسمي، ونذكر المصدر. وإذا لم يكن لدينا مصدر متحقق منه لسؤالك فسنقول ذلك. |  |
| `src/components/visa/visa-copy.ts:48` | visa | سؤالك |  |
| `src/components/visa/visa-copy.ts:50` | visa | أسئلة عامة فقط. من فضلك لا تكتب أرقام جوازات السفر ولا تفاصيل حالة شخصية. |  |
| `src/components/visa/visa-copy.ts:51` | visa | اسأل |  |
| `src/components/visa/visa-copy.ts:52` | visa | جارٍ البحث… |  |
| `src/components/visa/visa-copy.ts:53` | visa | اكتب قليلًا أكثر لنتمكن من مساعدتك. |  |
| `src/components/visa/visa-copy.ts:56` | visa | ما وجدناه |  |
| `src/components/visa/visa-copy.ts:57` | visa | تم التحقق في {} |  |
| `src/components/visa/visa-copy.ts:58` | visa; claims the platform may not make | المصدر الرسمي |  |
| `src/components/visa/visa-copy.ts:60` | visa; claims the platform may not make | ليس لدينا مصدر متحقق منه لهذا السؤال بعد، لذلك لن نخمّن. يرجى سؤال جهة الهجرة الرسمية في البلد الذي تنوي الدراسة فيه. |  |
| `src/components/visa/visa-copy.ts:62` | visa; claims the platform may not make | يبدو هذا أمرًا يحتاج إلى شخص، مثل رفض التأشيرة أو استشارة قانونية. لا يمكننا تقديم المشورة فيه هنا. يرجى التواصل مع الجهة الرسمية… |  |
| `src/components/visa/visa-copy.ts:63` | visa | اسأل فريقنا سؤالًا آخر |  |
| `src/components/visa/visa-copy.ts:65` | visa | هذه الخدمة متوقفة حاليًا. |  |
| `src/components/visa/visa-copy.ts:66` | visa | هذه الخدمة موقوفة مؤقتًا حاليًا. |  |
| `src/components/visa/visa-copy.ts:67` | visa | هذه الخدمة غير متاحة بعد. |  |
| `src/components/visa/visa-copy.ts:68` | visa | تم إلغاء هذا الطلب. |  |
| `src/components/visa/visa-copy.ts:71` | visa | عدد الأسئلة كبير الآن. يرجى المحاولة بعد بضع دقائق. |  |
| `src/components/visa/visa-copy.ts:72` | visa | حدث خطأ ولم تتم الإجابة. يرجى المحاولة مرة أخرى. |  |
| `src/server/domain/complaints.ts:261` | complaints | ي |  |
| `src/server/domain/complaints.ts:262` | complaints | ه |  |
| `src/server/domain/complaints.ts:263` | complaints | ك |  |
| `src/server/domain/complaints.ts:264` | complaints | ا |  |
| `src/server/domain/complaints.ts:347` | complaints | شكرًا لتواصلك معنا. استلمنا شكواك وسيراجعها أحد أعضاء فريقنا. |  |
| `src/server/domain/complaints.ts:349` | complaints | سنعود إليك بعد المراجعة. |  |
| `src/server/domain/complaints.ts:350` | complaints | قد يفيدك أيضًا الاطلاع على: {}. |  |
| `src/server/domain/complaints.ts:351` | complaints | هذه مسودة ولم تُرسل. لا نَعِد بنتيجة قبل مراجعة الحالة. |  |
| `src/server/domain/student-care.ts:80` | visa | التأشيرة |  |
| `src/server/domain/visa-guidance.ts:22` | visa; claims the platform may not make | معلومات عامة فقط وليست استشارة قانونية أو هجرية. بريدج نولدج ليست جهة حكومية ولا تبتّ في التأشيرات. القواعد تتغير: تأكد دائمًا من… |  |
| `src/server/domain/visa-guidance.ts:28` | visa; claims the platform may not make | معلومات عامة فقط وليست استشارة قانونية أو هجرية. بريدج نولدج ليست جهة حكومية ولا تبتّ في التأشيرات. القواعد تتغير: تأكد دائمًا من… |  |

## Table D. Strings with a Gulf-white REVIEW word (303 (file, text) pairs, 309 occurrences)

Not errors. The default replacement is the standard form in the "Words" column;
the native reader may keep any of these in warm body copy, and never in legal,
privacy, visa, payment, complaint, error or admin text.

| Location | Current string | Words |
| --- | --- | --- |
${R.map((r) => `| \`${r.loc}\` | ${esc(cut(r.text, 100))} | ${esc(r.words)} |`).join("\n")}

<!-- prettier-ignore-end -->
