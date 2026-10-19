# Arabic inventory

**Status: a snapshot, not an approval.** Generated from the code at commit
`16fdb5b` plus the style checks in `tests/unit/arabic-style.test.ts`. It lists
where the Arabic in `src/` departs from `docs/ARABIC_STYLE.md` and
`docs/ARABIC_GLOSSARY.md`. **No string was changed**: fixing them is a separate
step that follows a fresh translation review, and a native Saudi reader must
sign off before any of it is applied (blocker in `docs/TASKS.md`).

## How it was read

- `grep -rl "[ء-ي]" src` returned 107 paths in this sandbox: 105 text files
  and 2 images (`favicon.ico`, `apple-icon.png`). In this shell's locale the
  range also matches "…" and "·", so only **66 files contain an Arabic letter**. I read all 2,403 lines the grep returned (105 text files), then
  checked every Arabic string by machine.
- Those 66 files hold 2192 Arabic strings (string literals, template
  literals and JSX text, found with the TypeScript parser, comments excluded).
  **487 distinct (file, text) pairs, 496 occurrences in 34 files, break at least one machine-checked rule**; the machine-checked rules
  are the banned-word list, the mixed-region rule, hand-written counts, spelling
  and punctuation, and Latin letters outside the allow-list.
- Table B lists what the test cannot see: term collisions that depend on meaning,
  English text rendered outside an Arabic string, and spoken grammar.
- Table C is the legal, privacy, terms, cookies, visa, payment and complaint
  strings, apart, for the owner's lawyer.
- The matcher skips the search vocabulary of the complaint, knowledge and
  marketing rules (`complaints.ts` `URGENT` and `CATEGORY_WORDS`,
  `knowledge.ts` `STOP_WORDS`, `marketing.ts` `RULES`): those lists hold dialect and
  misspellings on purpose, so a message written in dialect is still caught.
- Not checked and not claimed: whether any string is good Arabic. The
  dialect labels are one non-native author's reading.

## Counts

| Category         | Occurrences |
| ---------------- | ----------- |
| dialect          | 229         |
| register         | 345         |
| term collision   | 29          |
| English leftover | 5           |
| raw count        | 16          |
| gendered         | 9           |
| spelling         | 9           |
| punctuation      | 1           |

(A string with two problems is counted in both rows. Table B adds 139 rows
that Table A does not have, or that Table A has under another category.)

Files with the most findings: `agents-copy.ts` 76, `advisor-copy.ts` 48, `how-it-works-copy.ts` 33, `journey-copy.ts` 33, `dashboard-copy.ts` 29, `admin-auth-copy.ts` 26, `school-copy.ts` 26, `search-copy.ts` 26.

**Categories.** _dialect_: a word of one region or an odd spoken form
(Style §13). _register_: a spoken Gulf form where the white voice uses the
standard word, or a variant of a label. _term collision_: one word for two
things, or two words for one (Glossary §1). _English leftover_: Latin letters
outside the allow-list. _raw count_: a number written next to a counted noun
without `arabicCount()`. _gendered_: a participle that names the reader's
gender. _spelling_: the tanween. _punctuation_: ASCII marks, curly quotes,
dashes, Arabic-Indic digits.

<!-- prettier-ignore-start -->

## Table A. Strings that break a machine-checked rule

One row per occurrence. "Fix" names the glossary row or the style section that
fixes it, and the replacements the banned-word list proposes. Long strings are
cut at 110 characters; the full text is at the location.

| Location | Current string | Category | Fix |
| --- | --- | --- | --- |
| `src/app/admin/claims/page.tsx:49` | مطالبات المعاهد | term collision | Glossary G-07. Style §13: مطالبات → طلبات إدارة الصفحات |
| `src/app/admin/claims/page.tsx:50` | كل حساب هنا يقول إنه يمثّل المعهد المذكور. لا توافق إلا بعد ما تتأكد من المعهد نفسه، عن طريق موقعه أو مكتب ال… | dialect + register | Style §13: مو → ليس / غير; يشوف → يرى; تخلي → تجعل |
| `src/app/admin/claims/page.tsx:51` | ما فيه مطالبات بانتظار قرار. | register + term collision | Glossary G-07. Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد; مطالبات → طلبات إدارة الصفحات |
| `src/app/admin/claims/page.tsx:57` | ما قدرنا نحفظ القرار. حاول مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/app/admin/claims/page.tsx:59` | توافق على هذي المطالبة؟ | dialect + term collision | Glossary G-07. Style §13: هذي → هذه; مطالبة → طلب إدارة الصفحة |
| `src/app/admin/claims/page.tsx:61` | الموافقة تخلي الحساب يشوف طلبات هذا المعهد ويرد عليها. وافق بس إذا المعهد نفسه أكّد إن الحساب تابع له. | register | Style §13: يشوف → يرى; تخلي → تجعل; بس → فقط |
| `src/app/admin/claims/page.tsx:62` | ترفض هذي المطالبة؟ | dialect + term collision | Glossary G-07. Style §13: هذي → هذه; مطالبة → طلب إدارة الصفحة |
| `src/app/admin/claims/page.tsx:64` | الحساب ما بيشوف طلبات هذا المعهد، والمطالبة تطلع من هذي القائمة. | dialect + register + term collision | Glossary G-07. Style §13: هذي → هذه; تطلع → تظهر; يشوف → يرى; بيشوف → سيرى; … |
| `src/app/admin/claims/page.tsx:67` | تمت الموافقة على مطالبة {}. | term collision | Glossary G-07. Style §13: مطالبة → طلب إدارة الصفحة |
| `src/app/admin/claims/page.tsx:68` | تم رفض مطالبة {}. | term collision | Glossary G-07. Style §13: مطالبة → طلب إدارة الصفحة |
| `src/app/applications/[id]/page.tsx:61` | السعر المعروض على المتقدّم | term collision | Glossary G-11. Style §13: المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/app/applications/[id]/page.tsx:63` | هذا السعر اللي انعرض على المتقدّم وقت ما قدّم. أي تغيير بعدها في سعر الدورة ما يغيّر اللي انعرض عليه. | dialect + register + term collision | Glossary G-11. Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; اللي → الذي / التي / ما; المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/app/applications/[id]/page.tsx:65` | هذا السعر اللي انعرض عليك وقت ما قدّمت. أي تغيير بعدها في أسعار المعهد ما يغيّر اللي انعرض عليك. | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; اللي → الذي / التي / ما |
| `src/app/applications/[id]/page.tsx:67` | رحلتك | term collision | Glossary G-05. Style §13: رحلتك → مسار طلبك |
| `src/app/dev/design-system/overlay-demos.tsx:94` | هذي النافذة ترفض الإغلاق | dialect | Style §13: هذي → هذه |
| `src/app/dev/design-system/overlay-demos.tsx:96` | الأصل يتجاهل الإغلاق. الزر تحت يقفل العنصر بشكل مباشر (نموذج بطريقة النافذة)، والنافذة ترجع تنفتح. الهروب وال… | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; شي → شيء |
| `src/app/dev/design-system/overlay-demos.tsx:99` | يبقى المعهد في الدليل. تقدر تحفظه مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; تقدر → يمكنك |
| `src/app/dev/design-system/overlay-demos.tsx:112` | ما انحفظ. جرّب مرة ثانية. | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/app/dev/design-system/page.tsx:169` | بريدج نولدج منصة تساعدك تلقى معاهد اللغة الإنجليزية وتقارن بينها. ما نصدر تأشيرات ولا موافقات. | dialect | Style §13: تلقى → تجد |
| `src/app/dev/design-system/page.tsx:212` | هل تنفتح لحالها؟ | dialect | Style §13: لحالها → بمفردها; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/app/dev/design-system/page.tsx:212` | لا. كل صف ينفتح وينقفل لحاله. | dialect | Style §13: لحاله → بمفرده; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/app/dev/design-system/page.tsx:213` | هل ينفتح صف واحد بس؟ | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; بس → فقط |
| `src/app/dev/design-system/page.tsx:216` | ما فيه معاهد مطابقة للحين | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/app/dev/design-system/page.tsx:217` | جرّب تشيل أحد الفلاتر. | dialect | Style §13: تشيل → تزيل |
| `src/app/school/page.tsx:64` | قبل ما يقدر حساب المعهد يشوف الطلبات أو يرد عليها، بريدج نولدج تتأكد إنه فعلًا تابع للمعهد. بتظهر لك الطلبات … | dialect + register + term collision | Glossary G-07. Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; يشوف → يرى; بتظهر → ستظهر; يقدر → يمكنه; … |
| `src/app/school/page.tsx:68` | ما انقبلت | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/app/school/page.tsx:71` | إذا تشوف إن فيه خطأ، تواصل مع مكتب القبول في المعهد نفسه واطلب منهم يتواصلون مع بريدج نولدج. | register | Style §13: تشوف → ترى / تعرض |
| `src/app/school/page.tsx:72` | هذا الحساب مو مربوط بمعهد | dialect | Style §13: مو → ليس / غير |
| `src/app/school/page.tsx:74` | حسابات المعاهد تنربط بالمعهد وقت التسجيل. أنشئ حساب جديد، واختر “أنا أمثّل معهد”، وحدد معهدك. | dialect + punctuation | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; , ; ? بعد حرف عربي، “ ” " ... — – → ، ؛ ؟ «» … ومن X إلى Y |
| `src/app/school/page.tsx:75` | ما فيه طلبات للحين. | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/app/school/page.tsx:81` | انرسل العرض | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:428` | مطالبات المعاهد | term collision | Glossary G-07. Style §13: مطالبات → طلبات إدارة الصفحات |
| `src/components/admin/agents/agents-copy.ts:436` | كل وكيل ذكاء اصطناعي في المنصة، وش يسوي الحين، وايش يحتاج شخص. اللي تشوفه هنا هو اللي أبلغ عنه الوكلاء فعلًا.… | dialect + register | Style §13: ايش → ماذا; الحين → الآن; وش → ماذا; يسوي → يفعل; …. Style §13: Hijazi + Najdi in one sentence |
| `src/components/admin/agents/agents-copy.ts:438` | ما قدرنا نحمّل غرفة التحكم | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/admin/agents/agents-copy.ts:439` | ما قدرنا نقرأ البيانات، فنعرض لك لا شي بدل معلومات قديمة. ما تغيّر أي شي. جرّب بعد شوي. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; شي → شيء; قدرنا → استطعنا / تمكنّا |
| `src/components/admin/agents/agents-copy.ts:440` | جرّب مرة ثانية | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/agents/agents-copy.ts:443` | ما فيه وكيل ذكاء اصطناعي متصل للحين | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:444` | الوكلاء تحت هم السجل المخطط له. كل وكيل يبقى «مخطط له» لين يتصل نظام تشغيل حقيقي ويبدأ يرسل تقاريره، فلوحة ها… | dialect + register | Style §13: لين → حتى; بس → فقط |
| `src/components/admin/agents/agents-copy.ts:451` | أعد المحاولة الحين | dialect | Style §13: الحين → الآن |
| `src/components/admin/agents/agents-copy.ts:460` | يشتغل الحين | dialect + register | Style §13: الحين → الآن; يشتغل → يعمل |
| `src/components/admin/agents/agents-copy.ts:465` | مخطط له أو قيد التطوير أو معطّل: ما فيه شي مربوط | register | Style §13: شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:472` | موافقة وحدة بانتظار شخص | register | Style §13: مرة وحدة، موافقة وحدة → مرة واحدة، موافقة واحدة |
| `src/components/admin/agents/agents-copy.ts:472` | {} موافقات بانتظار شخص | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/admin/agents/agents-copy.ts:474` | آخر تشغيل فشل عند {} وكلاء | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/admin/agents/agents-copy.ts:476` | {} وكلاء متوقفون مؤقتًا | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/admin/agents/agents-copy.ts:477` | ما فيه شي يحتاج انتباه. | register | Style §13: شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:481` | إجراءات حساسة طلب الوكيل ينفذها. ما يصير شي لين يقرر شخص، والخادم يتأكد مرة ثانية لما الوكيل يحاول ينفذ. | dialect + register | Style §13: لين → حتى; شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/agents/agents-copy.ts:482` | ما فيه موافقات بالانتظار. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:487` | قديمة وما تنفع للموافقة. تقدر ترفضها. | register | Style §13: تقدر → يمكنك |
| `src/components/admin/agents/agents-copy.ts:495` | ما قدرنا نحفظ القرار. ما تغيّر أي شي. حاول مرة ثانية. | register | Style §13: شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/admin/agents/agents-copy.ts:500` | الوكيل بيقدر ينفذ هذا الإجراء مرة وحدة. راجع وش بيسوي قبل ما توافق. | dialect + register | Style §13: وش → ماذا; يسوي → يفعل; بيقدر → سيستطيع; بيسوي → سيفعل; … |
| `src/components/admin/agents/agents-copy.ts:502` | الوكيل بيعرف إن الإجراء انرفض وما بينفذه. | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; بيعرف → سيعرف; بينفذه → سينفذه |
| `src/components/admin/agents/agents-copy.ts:503` | تمت الموافقة. الوكيل يقدر ينفذ الإجراء مرة وحدة. | register | Style §13: مرة وحدة، موافقة وحدة → مرة واحدة، موافقة واحدة; يقدر → يمكنه |
| `src/components/admin/agents/agents-copy.ts:504` | تم الرفض. الوكيل ما بينفذ الإجراء. | register | Style §13: بينفذ → سينفذ |
| `src/components/admin/agents/agents-copy.ts:516` | الحين | dialect | Style §13: الحين → الآن |
| `src/components/admin/agents/agents-copy.ts:517` | غير مشغّل. ما فيه نظام تشغيل مربوط. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:519` | يشتغل على | register | Style §13: يشتغل → يعمل |
| `src/components/admin/agents/agents-copy.ts:520` | ما فيه شي يشتغل. | register | Style §13: يشتغل → يعمل; شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:523` | ما فيه للحين | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:531` | الأنظمة اللي تعتمد عليها الوكلاء. «إعداداته موجودة» معناها بس إن الإعدادات موجودة. ما نعتبر النظام موثّقًا إل… | register | Style §13: اللي → الذي / التي / ما; بس → فقط |
| `src/components/admin/agents/agents-copy.ts:536` | ما انفحص | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:537` | شغّل فحص | register | Style §13: شغل → عمل |
| `src/components/admin/agents/agents-copy.ts:539` | ما قدرنا نشغّل الفحص. ما تغيّر شي. جرّب مرة ثانية. | register | Style §13: شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/admin/agents/agents-copy.ts:546` | موثّق، لكن مو حديثًا | dialect | Style §13: مو → ليس / غير |
| `src/components/admin/agents/agents-copy.ts:553` | ما انرسل أي تقرير للحين. | dialect | Style §13: للحين → بعد / حتى الآن; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:555` | الأحداث تظهر هنا لما الوكيل يبلّغ عنها أو لما مسؤول يغيّر شي في وكيل. | register | Style §13: شي → شيء |
| `src/components/admin/agents/agents-copy.ts:561` | ابحث في كل تنفيذ بلّغ عنه وكيل. الفلاتر في العنوان، فتقدر تشارك البحث. | register | Style §13: تقدر → يمكنك |
| `src/components/admin/agents/agents-copy.ts:576` | ما فيه تنفيذ يطابق. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:577` | ما بلّغ أي وكيل عن تنفيذ للحين. | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/admin/agents/agents-copy.ts:580` | {} تنفيذات | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/admin/agents/agents-copy.ts:592` | ما فيه تقرير من فترة | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:612` | ما فيه مهمة تشتغل. | register | Style §13: تشتغل → تعمل; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:615` | أدوات التحكم تأثر على الشغل الجديد. الشغل اللي قبله الوكيل من قبل يخلصه بنفسه أو يؤكد إيقافه: ما فيه شي هنا ي… | register | Style §13: شغل → عمل; الشغل → العمل; اللي → الذي / التي / ما; شي → شيء; … |
| `src/components/admin/agents/agents-copy.ts:616` | الأدوات اللي يقدر يستخدمها | register | Style §13: اللي → الذي / التي / ما; يقدر → يمكنه |
| `src/components/admin/agents/agents-copy.ts:618` | هذا تصريح وليس اتصالًا. ما فيه شي هنا متصل إلا إذا الحالة تقول كذا. | register | Style §13: شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:619` | الأنظمة اللي يحتاجها | register | Style §13: اللي → الذي / التي / ما |
| `src/components/admin/agents/agents-copy.ts:622` | كل إجراء حساس يحتاج موافقة مهما كانت إعدادات الوكيل. هذي اللي يقدر يوصلها هذا الوكيل. | dialect + register | Style §13: هذي → هذه; اللي → الذي / التي / ما; يقدر → يمكنه |
| `src/components/admin/agents/agents-copy.ts:623` | لا شي | register | Style §13: شي → شيء |
| `src/components/admin/agents/agents-copy.ts:627` | ما فيه إخفاقات مسجّلة. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:629` | ما فيه تنبيهات. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/agents/agents-copy.ts:633` | ما يقبل مهام: هو مخطط له أو قيد التطوير وما عنده نظام تشغيل. | dialect | Style §13: عنده → لديه |
| `src/components/admin/agents/agents-copy.ts:639` | الإلغاء ما انأكّد | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:652` | ما قدرنا ننفذ هذا. ما تغيّر أي شي. حاول مرة ثانية. | register | Style §13: شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/admin/agents/agents-copy.ts:655` | ما بيقبل مهام جديدة. إذا فيه شغل يشتغل الحين، الإيقاف يكون «مطلوب» بس وينأكّد لما يخلص الشغل. ما نقدر نوقفه م… | dialect + register | Style §13: الحين → الآن; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; يشتغل → يعمل; شغل → عمل; … |
| `src/components/admin/agents/agents-copy.ts:658` | ما بيقبل مهام جديدة لين تفعّله مرة ثانية. الشغل اللي قبله من قبل ما يوقفه هذا. | dialect + register | Style §13: لين → حتى; شغل → عمل; الشغل → العمل; بيقبل → سيقبل; … |
| `src/components/admin/agents/agents-copy.ts:659` | يخليه يقبل مهام مرة ثانية. | register | Style §13: يخليه → يجعله; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/agents/agents-copy.ts:660` | يرجّع حالته السابقة. | dialect | Style §13: يرجّع → يعيد |
| `src/components/admin/agents/agents-copy.ts:662` | تم الإيقاف المؤقت. ما كان عنده شي يشتغل وما يقبل مهام جديدة. | dialect + register | Style §13: عنده → لديه; يشتغل → يعمل; شي → شيء |
| `src/components/admin/agents/agents-copy.ts:664` | طُلب الإيقاف المؤقت ولم يتأكد بعد. الشغل ما زال يشتغل وبيخلص بنفسه. بيظهر الوكيل متوقفًا لما يخلص. | register | Style §13: يشتغل → يعمل; شغل → عمل; الشغل → العمل; يخلص → ينتهي; … |
| `src/components/admin/agents/agents-copy.ts:665` | تم الاستئناف. يقبل مهام مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/agents/agents-copy.ts:668` | تم التعطيل للمهام الجديدة. الشغل اللي قبله من قبل ما زال يشتغل: هذا ما يوقفه. | register | Style §13: يشتغل → يعمل; شغل → عمل; الشغل → العمل; اللي → الذي / التي / ما |
| `src/components/admin/agents/agents-copy.ts:669` | تم التفعيل مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/agents/agents-copy.ts:687` | وش يسوي الحين | dialect + register | Style §13: الحين → الآن; وش → ماذا; يسوي → يفعل |
| `src/components/admin/agents/agents-copy.ts:690` | الخطوة الجاية | dialect | Style §13: الجاية → التالية; جاية → التالية |
| `src/components/admin/agents/agents-copy.ts:696` | ما ينتظر شي | register | Style §13: شي → شيء |
| `src/components/admin/agents/agents-copy.ts:698` | هذا التنفيذ مسجّل «يشتغل» لكن ما بلّغ من فترة. ممكن توقف بدون ما يقول. | register | Style §13: يشتغل → يعمل; ممكن → يمكن / قد |
| `src/components/admin/agents/agents-copy.ts:699` | طُلب الإلغاء. الوكيل ما أكّده، فممكن يكون ما زال يشتغل. | register | Style §13: يشتغل → يعمل; ممكن → يمكن / قد |
| `src/components/admin/agents/agents-copy.ts:715` | ما انطلبت موافقات. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:720` | إذا ما بدأ يتلغى الحين. وإذا بدأ فهذا طلب بس: الوكيل لازم يؤكد، وأي إجراء بدأ ما يتراجع عنه. | dialect + register | Style §13: الحين → الآن; لازم → يجب; بس → فقط |
| `src/components/admin/agents/agents-copy.ts:722` | طُلب الإلغاء. الوكيل ما وقف للحين، لازم يؤكد. | dialect + register | Style §13: للحين → بعد / حتى الآن; لازم → يجب |
| `src/components/admin/agents/agents-copy.ts:723` | طلب الإلغاء انرسل من قبل. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:727` | المحاولة الفاشلة تبقى كما هي. تنضاف محاولة جديدة ينتظرها الوكيل. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:728` | انضافت محاولة جديدة. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/agents/agents-copy.ts:732` | ما قدرنا ننفذ هذا. ما تغيّر أي شي. حاول مرة ثانية. | register | Style §13: شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/admin/agents/agents-copy.ts:754` | يشتغل | register | Style §13: يشتغل → يعمل |
| `src/components/admin/agents/agents-copy.ts:763` | يشتغل | register | Style §13: يشتغل → يعمل |
| `src/components/admin/agents/agents-copy.ts:778` | خدمة ثانية | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/auth/admin-auth-copy.ts:138` | عشان تجهّز تطبيق المصادقة، اكتب رمز التسجيل اللي انعطاك لما صار حسابك مشرف. ينتهي بعد 24 ساعة ويتوقف أول ما ي… | dialect + register | Style §13: لين → حتى; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; يشتغل → يعمل; اللي → الذي / التي / ما; … |
| `src/components/admin/auth/admin-auth-copy.ts:140` | شكله مثل abcde-fghjk-mnpqr-stuvw | register | Style §13: شكله → صيغته |
| `src/components/admin/auth/admin-auth-copy.ts:145` | حسابات المشرفين تحتاج خطوة ثانية عند كل دخول. جهّز تطبيق مصادقة على جوالك الحين. ياخذ دقيقتين تقريباً. | dialect + register + spelling | Style §13: الحين → الآن; ياخذ → يستغرق / يأخذ; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/components/admin/auth/admin-auth-copy.ts:148` | في التطبيق، أضف حساب واختر إدخال المفتاح يدوياً. اكتب المفتاح اللي تحت، واختر النوع المرتبط بالوقت. | register + spelling | Style §13: اللي → الذي / التي / ما; مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/components/admin/auth/admin-auth-copy.ts:149` | اكتب الرمز المكوّن من 6 أرقام اللي يظهره التطبيق لبريدج نولدج، وبعدين اضغط تأكيد. | dialect + register | Style §13: بعدين → لاحقًا; اللي → الذي / التي / ما |
| `src/components/admin/auth/admin-auth-copy.ts:153` | خلّ هذا المفتاح سرّي. أي أحد يملكه يقدر يصنع رموزك. يظهر في هذه الصفحة فقط. | register | Style §13: يقدر → يمكنه |
| `src/components/admin/auth/admin-auth-copy.ts:161` | إذا ضاع جوالك، كل رمز من هذي الرموز يخليك تدخل مرة وحدة بدل رمز المصادقة. تظهر لك الحين فقط. | dialect + register | Style §13: الحين → الآن; هذي → هذه; يخليك → يجعلك; مرة وحدة، موافقة وحدة → مرة واحدة، موافقة واحدة |
| `src/components/admin/auth/admin-auth-copy.ts:163` | اطبعها أو احفظها في تطبيق لإدارة كلمات المرور. أي أحد عنده رمز وكلمة مرورك يقدر يدخل باسمك. | dialect + register | Style §13: عنده → لديه; يقدر → يمكنه |
| `src/components/admin/auth/admin-auth-copy.ts:171` | تم تجهيز المصادقة. انتظر لين يظهر التطبيق رمز جديد (الرمز اللي استخدمته للتو ما يشتغل مرة ثانية)، وبعدين سجّل… | dialect + register | Style §13: بعدين → لاحقًا; لين → حتى; يشتغل → يعمل; اللي → الذي / التي / ما; … |
| `src/components/admin/auth/admin-auth-copy.ts:172` | ما قدرنا ننسخ. حدّد الرموز وانسخها بيدك. | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/admin/auth/admin-auth-copy.ts:176` | استخدم هذي الصفحة مرة وحدة، عشان تحوّل حساب سجّلته في الموقع إلى أول مشرف. تتوقف عن العمل أول ما يجهّز هذا ال… | dialect + register | Style §13: هذي → هذه; كمل → أكمل; عشان → لـ / حتى / كي; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; … |
| `src/components/admin/auth/admin-auth-copy.ts:180` | رمز الإعداد اللي عطاك إياه صاحب الموقع. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/admin/auth/admin-auth-copy.ts:183` | حسابك الحين مشرف. الخطوة الجاية تجهيز تطبيق المصادقة، وبعدها تسجّل دخولك من جديد. | dialect | Style §13: الحين → الآن; الجاية → التالية; جاية → التالية |
| `src/components/admin/auth/admin-auth-copy.ts:190` | صار خطأ، حاول مرة ثانية. | register | Style §13: صار خلل، صار خطأ → حدث خطأ; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/auth/admin-auth-copy.ts:191` | ما قدرنا نوصل للخادم. تأكد من اتصالك. | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/admin/auth/admin-auth-copy.ts:194` | محاولات كثيرة. انتظر شوي وحاول مرة ثانية. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/auth/admin-auth-copy.ts:196` | هذي الصفحة غير متاحة. | dialect | Style §13: هذي → هذه |
| `src/components/admin/auth/admin-auth-copy.ts:197` | راجع اللي كتبته وحاول مرة ثانية. | register | Style §13: اللي → الذي / التي / ما; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/auth/admin-auth-copy.ts:198` | دخول المشرفين غير متاح حالياً. تواصل مع صاحب الموقع. | spelling | Style §13: مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/components/admin/auth/admin-auth-copy.ts:200` | محاولات دخول كثيرة. انتظر من 15 دقيقة إلى ساعة وحاول مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/auth/admin-auth-copy.ts:202` | رموز خاطئة كثيرة. انتظر من 10 دقائق إلى ساعة وحاول مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/auth/admin-auth-copy.ts:203` | محاولات كثيرة. انتظر شوي وحاول مرة ثانية. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/auth/admin-auth-copy.ts:207` | الرمز غير صحيح. تأكد من التطبيق وحاول مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/admin/auth/admin-auth-copy.ts:208` | هذا الرمز انستخدم للتو. انتظر لين يظهر التطبيق رمز جديد. | dialect | Style §13: لين → حتى; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/auth/admin-auth-copy.ts:211` | فيه تطبيق مصادقة مجهّز لهذا الحساب. ادخل برمز منه. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/auth/admin-auth-copy.ts:233` | حسابات الوكالات موقوفة مؤقتاً. تواصل مع الدعم لمعرفة المزيد. | spelling | Style §13: مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/components/admin/runtime/runtime-copy.ts:356` | استخدام النموذج اليوم (UTC) | English leftover | Style §10/§12: Arabic brand or listed code |
| `src/components/admin/runtime/runtime-copy.ts:384` | شوهدت {n} مرة، آخرها | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/admin/runtime/runtime-copy.ts:401` | شغّل الآن | register | Style §13: شغل → عمل |
| `src/components/admin/support/admin-support-copy.ts:79` | اللي قررت Bridge Knowledge إنه صحيح. المقالة تنعرض للعملاء بس إذا وثّقها شخص، ولها مصدر، وعليها «عام». تعديل … | dialect + register + English leftover | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; اللي → الذي / التي / ما; بس → فقط. Style §10/§12: Arabic brand or listed code |
| `src/components/admin/support/admin-support-copy.ts:80` | ما فيه مقالات للحين. | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/support/admin-support-copy.ts:88` | ما قدرنا نحفظ. ما تغيّر شي. راجع الحقول وجرّب مرة ثانية. | register | Style §13: شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/admin/support/admin-support-copy.ts:92` | لمن تنعرض | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/admin/support/admin-support-copy.ts:98` | أو من وين جات | dialect | Style §13: وين → أين |
| `src/components/admin/support/admin-support-copy.ts:103` | عام (ممكن ينعرض للعملاء) | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; ممكن → يمكن / قد |
| `src/components/admin/support/admin-support-copy.ts:104` | داخلي (للموظفين بس) | register | Style §13: بس → فقط |
| `src/components/admin/support/admin-support-copy.ts:114` | أسئلة اختار العملاء يرسلونها للموظفين. كل طلب يقرأه صاحبه والمشرفون بس. | register | Style §13: بس → فقط |
| `src/components/admin/support/admin-support-copy.ts:115` | ما فيه طلبات دعم. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/admin/support/admin-support-copy.ts:123` | ما قدرنا نحفظ. ما تغيّر شي. جرّب مرة ثانية. | register | Style §13: شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/advisor/advisor-copy.ts:139` | دوّر على معهد مع المستشار | dialect | Style §13: دوّر → ابحث |
| `src/components/advisor/advisor-copy.ts:140` | قل لنا وش تحتاج، ونرشّح لك معاهد | dialect | Style §13: وش → ماذا |
| `src/components/advisor/advisor-copy.ts:141` | جاوب على اللي تقدر عليه. المستشار يشوف بس المعاهد والدورات المنشورة في Bridge Knowledge ويوضح ليش كل واحد ينا… | dialect + register + English leftover | Style §13: ليش → لماذا; يشوف → يرى; اللي → الذي / التي / ما; بس → فقط; …. Style §10/§12: Arabic brand or listed code |
| `src/components/advisor/advisor-copy.ts:143` | وين تبي تدرس؟ | dialect | Style §13: وين → أين; تبي → تريد |
| `src/components/advisor/advisor-copy.ts:146` | للحين مو متأكد | dialect + gendered | Style §13: للحين → بعد / حتى الآن; مو → ليس / غير; متاكد → هل تريد المتابعة؟ / تأكيد |
| `src/components/advisor/advisor-copy.ts:147` | مستواك في الإنجليزي الحين | dialect | Style §13: الحين → الآن |
| `src/components/advisor/advisor-copy.ts:148` | للحين مو متأكد | dialect + gendered | Style §13: للحين → بعد / حتى الآن; مو → ليس / غير; متاكد → هل تريد المتابعة؟ / تأكيد |
| `src/components/advisor/advisor-copy.ts:149` | أعلى مبلغ تبي تدفعه (رقم صحيح) | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:150` | في الأسبوع، بالعملة اللي تختارها. ما نحوّل شي. | register | Style §13: اللي → الذي / التي / ما; شي → شيء |
| `src/components/advisor/advisor-copy.ts:157` | متى تبي تبدأ؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:158` | اختياري. مواعيد البداية مو في الكتالوج، فما نقدر نطابقها. | dialect + register | Style §13: مو → ليس / غير; نقدر → نستطيع |
| `src/components/advisor/advisor-copy.ts:159` | فيه شي ثاني لازم نعرفه؟ | register | Style §13: لازم → يجب; شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/advisor/advisor-copy.ts:160` | اختياري. نقرأه بس عشان نعرف إذا تحتاج شخص يساعدك. ما ينحفظ. | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; عشان → لـ / حتى / كي; بس → فقط |
| `src/components/advisor/advisor-copy.ts:168` | نحتاج شوي معلومات عشان نبدأ | dialect + register | Style §13: شوي → قليلًا / بعد قليل; عشان → لـ / حتى / كي |
| `src/components/advisor/advisor-copy.ts:169` | قل لنا على الأقل وين تبي تدرس. | dialect | Style §13: وين → أين; تبي → تريد |
| `src/components/advisor/advisor-copy.ts:170` | ما فيه معهد يناسب كل هذا | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/advisor/advisor-copy.ts:172` | ما فيه شي في الكتالوج يطابق كل إجاباتك. هذا اللي يغيّر النتيجة: | register | Style §13: اللي → الذي / التي / ما; شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/advisor/advisor-copy.ts:175` | بدون {} برضو ما فيه معهد. | dialect + register | Style §13: برضو → أيضًا; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/advisor/advisor-copy.ts:178` | بدون {}: {} معاهد. | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/advisor/advisor-copy.ts:187` | {}: عمرك خارج اللي تقبله دوراته. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/advisor/advisor-copy.ts:188` | {}: دوراته ما تغطي المدة اللي طلبتها. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/advisor/advisor-copy.ts:189` | ليش ممكن يناسبك | dialect + register | Style §13: ليش → لماذا; ممكن → يمكن / قد |
| `src/components/advisor/advisor-copy.ts:191` | الاعتمادات اللي يذكرها المعهد (ما نتحقق منها) | register | Style §13: اللي → الذي / التي / ما |
| `src/components/advisor/advisor-copy.ts:192` | ما ذكر شي | register | Style §13: شي → شيء |
| `src/components/advisor/advisor-copy.ts:194` | شوف المعهد | register | Style §13: شوف → انظر / اعرض |
| `src/components/advisor/advisor-copy.ts:199` | صياغة تجريبية، مو نموذج حقيقي. | dialect | Style §13: مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:201` | المستشار موقّف مؤقتًا. تقدر تبحث في كل المعاهد. | dialect + register | Style §13: موقّف → موقوف / متوقف; تقدر → يمكنك |
| `src/components/advisor/advisor-copy.ts:202` | المستشار مطفي حاليًا. تقدر تبحث في كل المعاهد. | dialect + register | Style §13: مطفي → معطّل / متوقف; تقدر → يمكنك |
| `src/components/advisor/advisor-copy.ts:203` | المستشار مو متاح للحين. | dialect | Style §13: للحين → بعد / حتى الآن; مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:204` | تم إيقاف هذا الطلب. جرّب مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/advisor/advisor-copy.ts:208` | جزء مما كتبته يحتاج شخص مو المستشار: التأشيرات والدفع والاسترداد والشكاوى والضمانات وحالة الطلب. تواصل معنا ع… | dialect + register | Style §13: مو → ليس / غير; عشان → لـ / حتى / كي |
| `src/components/advisor/advisor-copy.ts:210` | بعض الإجابات مو صحيحة. راجعها وجرّب مرة ثانية. | dialect + register | Style §13: مو → ليس / غير; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/advisor/advisor-copy.ts:211` | طلبات كثيرة. انتظر دقائق وجرّب مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/advisor/advisor-copy.ts:212` | المستشار ما قدر يجاوب. ما تغيّر شي. جرّب مرة ثانية. | register | Style §13: شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/advisor/advisor-copy.ts:216` | في أي بلد تبي تدرس؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:217` | أي نوع دورة تبي؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:218` | وش مستواك في الإنجليزي الحين؟ | dialect | Style §13: الحين → الآن; وش → ماذا |
| `src/components/advisor/advisor-copy.ts:219` | كم أعلى مبلغ تبي تدفعه، وبأي عملة؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:220` | متى تبي تبدأ؟ | dialect | Style §13: تبي → تريد |
| `src/components/advisor/advisor-copy.ts:224` | هذي معاهد معروضة في Bridge Knowledge. العرض مو توصية من جهة رسمية، وما نتحقق مما تذكره المعاهد عن نفسها. | dialect + English leftover | Style §13: هذي → هذه; مو → ليس / غير. Style §10/§12: Arabic brand or listed code |
| `src/components/advisor/advisor-copy.ts:226` | مواعيد البداية والمقاعد المتبقية مو في الكتالوج. اسأل المعهد قبل ما تقرر. | dialect | Style §13: مو → ليس / غير |
| `src/components/advisor/advisor-copy.ts:228` | نقارن ميزانيتك بس بالمعاهد اللي تحاسب بنفس العملة. ما نحوّل الفلوس. | register | Style §13: اللي → الذي / التي / ما; بس → فقط |
| `src/components/advisor/advisor-copy.ts:230` | ما فيه نموذج ذكاء اصطناعي متصل، فهذا الملخص مبني مباشرة من الكتالوج. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/advisor/advisor-copy.ts:234` | ما قدرنا نستخدم نموذج الذكاء الاصطناعي الحين، فنعرض الملخص البسيط. | dialect + register | Style §13: الحين → الآن; قدرنا → استطعنا / تمكنّا |
| `src/components/advisor/advisor-copy.ts:239` | وش يغطي السعر | dialect | Style §13: وش → ماذا |
| `src/components/advisor/advisor-copy.ts:242` | في البلد اللي اخترته | register | Style §13: اللي → الذي / التي / ما |
| `src/components/advisor/advisor-copy.ts:243` | يقدّم نوع الدورة اللي اخترته | register | Style §13: اللي → الذي / التي / ما |
| `src/components/advisor/advisor-copy.ts:248` | عنده دورات تغطي {} أسبوع | dialect + raw count | Style §13: عنده → لديه; ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/agents/AgentLinks.tsx:46` | اطلب من الطالب يسمح لك تمثّله. أول ما يقبل، تقدر تبدأ طلبات باسمه من صفحة أي معهد. وتشوف بس الطلبات اللي بدأت… | dialect + register | Style §13: مو → ليس / غير; تشوف → ترى / تعرض; اللي → الذي / التي / ما; بس → فقط; … |
| `src/components/agents/AgentLinks.tsx:48` | المستشار أو الوكالة يقدر يطلب يمثّلك. إذا قبلت، يقدر يبدأ طلبات باسمك ويتابع الطلبات اللي بدأها. وتقدر تشيله … | dialect + register | Style §13: تبي → تريد; تشيله → تزيله; اللي → الذي / التي / ما; تقدر → يمكنك; … |
| `src/components/agents/AgentLinks.tsx:54` | حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق. | register | Style §13: يشوف → يرى; بيشوف → سيرى |
| `src/components/agents/AgentLinks.tsx:55` | ما فيه ربط للحين. | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/agents/AgentLinks.tsx:58` | يبي يمثّلك | dialect | Style §13: يبي → يريد |
| `src/components/agents/AgentLinks.tsx:61` | شيل الربط | dialect | Style §13: شيل → أزل |
| `src/components/agents/AgentLinks.tsx:62` | ما زبطت، حاول مرة ثانية. | dialect + register | Style §13: زبطت → نجحت / تعذّرت; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/auth/auth-copy.ts:94` | تحتاج حساب عشان تحفظ المعاهد وتبدأ طلبك. التصفح ما يحتاج حساب. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/auth/auth-copy.ts:96` | أنشئ حسابك في بريدج نولدج عشان تحفظ المعاهد وتتابع طلبك. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/auth/auth-copy.ts:97` | ما عندك حساب؟ | dialect | Style §13: عندك → لديك |
| `src/components/auth/auth-copy.ts:99` | عندك حساب؟ | dialect | Style §13: عندك → لديك |
| `src/components/auth/auth-copy.ts:102` | نجمع بس اللي يحتاجه الطلب. بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقا… | register | Style §13: اللي → الذي / التي / ما; بس → فقط |
| `src/components/auth/auth-copy.ts:103` | مين اللي يسجّل؟ | register | Style §13: اللي → الذي / التي / ما |
| `src/components/auth/auth-copy.ts:111` | قبل ما تشوف الطلبات، بريدج نولدج تتأكد من المعهد إن هذا الحساب تابع له. وزملاؤك في نفس المعهد يقدرون يسجّلون … | register + term collision | Glossary G-07. Style §13: تشوف → ترى / تعرض; يطالبون → يطلبون إدارة الصفحة |
| `src/components/auth/auth-copy.ts:123` | صار خطأ، حاول مرة ثانية. | register | Style §13: صار خلل، صار خطأ → حدث خطأ; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/auth/auth-copy.ts:124` | ما قدرنا نوصل للخادم. تأكد من اتصالك. | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/auth/auth-copy.ts:130` | فيه حساب مسجّل بهذا البريد الإلكتروني. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/auth/auth-copy.ts:133` | اختر المعهد اللي تمثّله. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/auth/auth-copy.ts:135` | تعذّر إرسال النموذج. حدّث الصفحة وحاول مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/auth/auth-copy.ts:145` | كيف تشتغل بريدج نولدج | register | Style §13: تشتغل → تعمل |
| `src/components/auth/auth-copy.ts:148` | المعاهد اللي حفظتها، جاهزة للمقارنة. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/auth/auth-copy.ts:149` | طلباتك، ووين وصل كل واحد منها. | dialect | Style §13: وين → أين |
| `src/components/auth/auth-copy.ts:152` | ليش الحساب؟ | dialect | Style §13: ليش → لماذا |
| `src/components/auth/auth-copy.ts:154` | المعاهد اللي تحفظها تظل في حسابك، وتقارن بينها بعدين. | dialect + register | Style §13: بعدين → لاحقًا; اللي → الذي / التي / ما |
| `src/components/auth/auth-copy.ts:162` | فيه حساب مسجّل بهذا البريد الإلكتروني. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/auth/auth-copy.ts:163` | محاولات كثيرة. انتظر شوي وحاول مرة ثانية. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/auth/SchoolPicker.tsx:28` | ما لقينا معهد معروض بهالاسم. | dialect | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; لقينا → وجدنا |
| `src/components/auth/SchoolPicker.tsx:29` | ما زبط البحث، حاول مرة ثانية. | dialect + register | Style §13: زبط → نجح / تعذّر; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/dashboard/dashboard-copy.ts:231` | مسجّل الدخول {}. | gendered | Style §13: جاهز تبدأ؟، مسجّل الدخول → ابدأ الآن، تم تسجيل دخولك |
| `src/components/dashboard/dashboard-copy.ts:240` | دوّر على معهد | dialect | Style §13: دوّر → ابحث |
| `src/components/dashboard/dashboard-copy.ts:241` | ما عندك طلبات للحين | dialect | Style §13: للحين → بعد / حتى الآن; عندك → لديك |
| `src/components/dashboard/dashboard-copy.ts:242` | دوّر على معهد وابدأ طلبك، ما ياخذ إلا دقيقة. | dialect | Style §13: ياخذ → يستغرق / يأخذ; دوّر → ابحث |
| `src/components/dashboard/dashboard-copy.ts:244` | دوّر على معهد وابدأ الطلب لولدك أو بنتك بعد ما يتربط حسابهم، ما ياخذ إلا دقيقة. | dialect | Style §13: ياخذ → يستغرق / يأخذ; دوّر → ابحث |
| `src/components/dashboard/dashboard-copy.ts:249` | ما حفظت شي للحين | dialect + register | Style §13: للحين → بعد / حتى الآن; شي → شيء |
| `src/components/dashboard/dashboard-copy.ts:250` | استخدم زر الحفظ في صفحة المعهد عشان يظهر هنا. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/dashboard/dashboard-copy.ts:252` | الطلاب اللي تمثّلهم | register | Style §13: اللي → الذي / التي / ما |
| `src/components/dashboard/dashboard-copy.ts:256` | خطوتك الجاية | dialect | Style §13: الجاية → التالية; جاية → التالية |
| `src/components/dashboard/dashboard-copy.ts:263` | افتح الطلب وراجع العرض، وبعدها اقبله عشان تكمّل. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/dashboard/dashboard-copy.ts:271` | افتح الطلب وراسل المعهد عن اللي يحتاجه. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/dashboard/dashboard-copy.ts:286` | فيه طلب ينتظر ردك | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/dashboard/dashboard-copy.ts:289` | ولي أمرك طلب يربط حسابه بحسابك. اقبله أو ارفضه من القسم اللي تحت. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/dashboard/dashboard-copy.ts:290` | مستشار أو وكالة طلب يمثّلك. اقبله أو ارفضه من القسم اللي تحت. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/dashboard/dashboard-copy.ts:291` | شوف الطلب | register | Style §13: شوف → انظر / اعرض |
| `src/components/dashboard/dashboard-copy.ts:308` | كمّل الرحلة مع {} | register | Style §13: كمل → أكمل |
| `src/components/dashboard/dashboard-copy.ts:309` | كمّل رحلتك مع {} | register + term collision | Glossary G-05. Style §13: كمل → أكمل; رحلتك → مسار طلبك |
| `src/components/dashboard/dashboard-copy.ts:311` | افتح الطلب وكمّل المراحل الجاية: إرشادات التأشيرة والسكن والرحلة. | dialect + register | Style §13: الجاية → التالية; جاية → التالية; كمل → أكمل |
| `src/components/dashboard/dashboard-copy.ts:312` | كمّل | register | Style §13: كمل → أكمل |
| `src/components/dashboard/dashboard-copy.ts:318` | {} قدّم قبول مشروط | term collision | Glossary G-08. Style §13: المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/components/dashboard/dashboard-copy.ts:320` | المعهد بيأكد القبول لما تكتمل الشروط. شوف الطلب ورسائله عشان تعرف المطلوب. | register | Style §13: شوف → انظر / اعرض; بياكد → سيؤكد; عشان → لـ / حتى / كي |
| `src/components/dashboard/dashboard-copy.ts:329` | المعهد يراجع الطلب. القرار يظهر في الطلب، وما فيه تنبيهات بالإيميل للحين. | dialect + register | Style §13: للحين → بعد / حتى الآن; ايميل → البريد الإلكتروني |
| `src/components/dashboard/dashboard-copy.ts:330` | شوف الطلب | register | Style §13: شوف → انظر / اعرض |
| `src/components/dashboard/dashboard-copy.ts:337` | افتح الطلب عشان تشوف الرحلة والرسائل. | register | Style §13: تشوف → ترى / تعرض; عشان → لـ / حتى / كي |
| `src/components/dashboard/dashboard-copy.ts:346` | أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم. | register | Style §13: تشوف → ترى / تعرض; تقدر → يمكنك |
| `src/components/dashboard/dashboard-copy.ts:354` | الوكيل يقدّم بس عن طالب وافق عليه. أرسل طلب من القسم اللي تحت. | register | Style §13: اللي → الذي / التي / ما; بس → فقط |
| `src/components/dashboard/dashboard-copy.ts:362` | دوّر على معهد وقدّم عن طالب مربوط معك | dialect | Style §13: دوّر → ابحث |
| `src/components/dashboard/dashboard-copy.ts:369` | دوّر على معهد وابدأ طلبك | dialect | Style §13: دوّر → ابحث |
| `src/components/dashboard/dashboard-copy.ts:370` | تبدأه بدقيقة، وتقدر تخليه مسودة. | register | Style §13: تخليه → تجعله; تقدر → يمكنك |
| `src/components/discovery/compare-copy.ts:52` | قارن المعاهد اللي حفظتها | register | Style §13: اللي → الذي / التي / ما |
| `src/components/discovery/compare-copy.ts:53` | كل سعر معروض بعملة المعهد نفسه وما نحوّله، فقارن الأسعار بس لما تكون العملة نفسها. | register | Style §13: بس → فقط |
| `src/components/discovery/compare-copy.ts:54` | ما حفظت أي معهد للحين | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/discovery/compare-copy.ts:55` | احفظ معهدين على الأقل، وبتلقاهم هنا جنب بعض. | dialect + register | Style §13: تلقاهم → تجدهم; بتلقاهم → ستجدهم; جنب → بجانب; جنب بعض → جنبًا إلى جنب |
| `src/components/discovery/compare-copy.ts:56` | حفظت معهد واحد. احفظ معهد ثاني عشان تقارن بينهم. | register | Style §13: عشان → لـ / حتى / كي; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/discovery/compare-copy.ts:66` | ما فيه حد للعمر | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/discovery/course-copy.ts:140` | تُدفع مرة وحدة | register | Style §13: مرة وحدة، موافقة وحدة → مرة واحدة، موافقة واحدة |
| `src/components/discovery/course-copy.ts:144` | دورات ثانية في هذا المعهد | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/discovery/course-copy.ts:149` | شوف خيارات السكن اللي يعرضها المعهد | register | Style §13: شوف → انظر / اعرض; اللي → الذي / التي / ما |
| `src/components/discovery/course-copy.ts:152` | قدّم على هذي الدورة | dialect | Style §13: هذي → هذه |
| `src/components/discovery/course-copy.ts:157` | مدة هذي الدورة {}. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/course-copy.ts:164` | اكتب عدد أسابيع صحيح عشان تكمل. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/discovery/course-copy.ts:167` | قدّم على هذي الدورة | dialect | Style §13: هذي → هذه |
| `src/components/discovery/course-copy.ts:175` | رسوم التسجيل، تُدفع مرة وحدة | register | Style §13: مرة وحدة، موافقة وحدة → مرة واحدة، موافقة واحدة |
| `src/components/discovery/course-copy.ts:179` | اكتب عدد الأسابيع عشان يظهر الإجمالي. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/discovery/course-copy.ts:180` | اختر عدد أسابيع ضمن المدة اللي فوق عشان يظهر الإجمالي. | register | Style §13: اللي → الذي / التي / ما; عشان → لـ / حتى / كي |
| `src/components/discovery/course-copy.ts:181` | ما نقدر نعرض سعر لهذي الدورة حاليًا. اختر دورة ثانية. | dialect + register | Style §13: هذي → هذه; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; نقدر → نستطيع |
| `src/components/discovery/course-copy.ts:183` | يُدفع للمعهد، وما ينضاف على الإجمالي. | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/discovery/school-copy.ts:227` | {}{}. {} بالأسعار اللي ينشرها المعهد. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/discovery/school-copy.ts:253` | {} خيارات سكن | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/discovery/school-copy.ts:254` | {} خيار سكن | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/discovery/school-copy.ts:257` | ما فيه دورات معروضة لهذا المعهد للحين. | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/discovery/school-copy.ts:265` | ما فيه دورات معروضة حاليًا. | register | Style §13: ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/discovery/school-copy.ts:271` | رسوم التسجيل {}، مرة وحدة | register | Style §13: مرة وحدة، موافقة وحدة → مرة واحدة، موافقة واحدة |
| `src/components/discovery/school-copy.ts:272` | شوف الدورة | register | Style §13: شوف → انظر / اعرض |
| `src/components/discovery/school-copy.ts:282` | {} خيارات | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/discovery/school-copy.ts:283` | {} خيارًا | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/discovery/school-copy.ts:307` | السعر اللي تشوفه ينحفظ وقت تقديم طلبك، وأي تغيير بعدها في الأسعار ما يأثر عليه. | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; اللي → الذي / التي / ما |
| `src/components/discovery/school-copy.ts:309` | بدء الطلب متاح لحسابات الطلاب وأولياء الأمور. حسابات المعاهد ما تقدر تقدّم من هنا. | register | Style §13: تقدر → يمكنك |
| `src/components/discovery/school-copy.ts:311` | عشان تقدّم عن طالب، اطلب منه من لوحتك يسمح لك تمثّله، وبعد ما يوافق ارجع هنا. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/discovery/school-copy.ts:314` | ما قدرنا نبدأ الطلب. جرّب مرة ثانية بعد شوي. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/discovery/school-copy.ts:315` | ما قدرنا نوصل للخادم. تأكد من اتصالك بالإنترنت. | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/discovery/school-copy.ts:316` | انتهت جلستك. سجّل دخولك من جديد عشان تبدأ طلبك. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/discovery/school-copy.ts:318` | هذا الحساب ما يقدر يقدّم هنا. تأكد من الشخص اللي تقدّم عنه. | register | Style §13: اللي → الذي / التي / ما; يقدر → يمكنه |
| `src/components/discovery/school-copy.ts:319` | راجع الدورة وعدد الأسابيع وجرّب مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/discovery/school-copy.ts:320` | محاولات كثيرة. انتظر شوي وجرّب مرة ثانية. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/discovery/school-copy.ts:321` | هذي الدورة أو السكن ما عاد معروض. حدّث الصفحة. | dialect + register | Style §13: هذي → هذه; ما عاد → لم يعد |
| `src/components/discovery/school-copy.ts:324` | مدة هذي الدورة {} أو أكثر. اختر مدة مناسبة. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/school-copy.ts:326` | مدة هذي الدورة {}. اختر هذي المدة. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/school-copy.ts:327` | مدة هذي الدورة من {} إلى {}. اختر مدة ضمن هذا النطاق. | dialect | Style §13: هذي → هذه |
| `src/components/discovery/school-copy.ts:328` | الإجمالي كبير وما نقدر نسجّله. اختر عدد أسابيع أقل. | register | Style §13: نقدر → نستطيع |
| `src/components/discovery/school-copy.ts:330` | تغيّر السعر من وقت ما فتحت الصفحة. الإجمالي الجديد ظاهر قدامك، راجعه وقدّم مرة ثانية. | dialect + register | Style §13: قدامك → أمامك; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/discovery/school-copy.ts:335` | لكل دورة صفحتها، فيها السعر حسب عدد الأسابيع اللي تختارها، ومنها تقدّم. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/discovery/school-copy.ts:342` | الأسعار وتفاصيل الدورات يقدّمها المعهد نفسه وممكن تتغير. بريدج نولدج منصة مستقلة: ما تتحقق من الاعتمادات، وما… | register | Style §13: ممكن → يمكن / قد |
| `src/components/discovery/search-copy.ts:260` | دوّر على معهد | dialect | Style §13: دوّر → ابحث |
| `src/components/discovery/search-copy.ts:263` | كل معهد هنا معروض مع الاعتمادات والأسعار اللي ينشرها. الاعتمادات يذكرها المعهد نفسه، ونحن ما نتحقق منها. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/discovery/search-copy.ts:264` | ما قدرنا ننفذ هذا البحث | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/discovery/search-copy.ts:279` | يعرض المعاهد اللي فيها دورة تقدر تلتحق فيها بهذا المستوى. | register | Style §13: اللي → الذي / التي / ما; تقدر → يمكنك |
| `src/components/discovery/search-copy.ts:283` | يعرض المعاهد اللي تسعّر بهذي العملة. مطلوبة لتحديد السعر أو للترتيب حسب السعر. | dialect + register | Style §13: هذي → هذه; اللي → الذي / التي / ما |
| `src/components/discovery/search-copy.ts:285` | بالعملة اللي فوق. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/discovery/search-copy.ts:286` | اختر عملة عشان تحدد السعر. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/discovery/search-copy.ts:301` | اختر عملة عشان تفلتر حسب السعر. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/discovery/search-copy.ts:309` | اختر عملة عشان ترتّب حسب السعر. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/discovery/search-copy.ts:311` | هذا الترتيب مو من الخيارات المتاحة. اختر ترتيب من فوق النتائج. | dialect | Style §13: مو → ليس / غير |
| `src/components/discovery/search-copy.ts:312` | هذا المستوى مو من الخيارات المتاحة. اختر من A1 إلى C2. | dialect | Style §13: مو → ليس / غير |
| `src/components/discovery/search-copy.ts:314` | نوع الدورة هذا مو من الخيارات المتاحة. اختر من القائمة. | dialect | Style §13: مو → ليس / غير |
| `src/components/discovery/search-copy.ts:333` | الترتيب حسب السعر بـ {}، ويعرض المعاهد اللي تسعّر بـ {} فقط. المبالغ ما تتحوّل بين العملات. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/discovery/search-copy.ts:351` | من {} إلى {} سنة | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/discovery/search-copy.ts:353` | من {} سنة | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/discovery/search-copy.ts:354` | حتى {} سنة | raw count | Style §13: ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/components/discovery/search-copy.ts:363` | سجّل دخولك عشان تحفظ {} | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/discovery/search-copy.ts:364` | شوف المعهد | register | Style §13: شوف → انظر / اعرض |
| `src/components/discovery/search-copy.ts:371` | تمت الإزالة من المعاهد المحفوظة، مع الدورات اللي حفظتها فيه | register | Style §13: اللي → الذي / التي / ما |
| `src/components/discovery/search-copy.ts:375` | ما فيه معاهد تطابق هذي الفلاتر | dialect + register | Style §13: هذي → هذه; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/discovery/search-copy.ts:376` | جرّب تشيل فلتر، أو أعد ضبطها كلها عشان تشوف كل المعاهد. | dialect + register | Style §13: تشيل → تزيل; تشوف → ترى / تعرض; عشان → لـ / حتى / كي |
| `src/components/discovery/search-copy.ts:380` | شيل « | dialect | Style §13: شيل → أزل |
| `src/components/discovery/search-copy.ts:381` | » عشان تشوف {} | register | Style §13: تشوف → ترى / تعرض; عشان → لـ / حتى / كي |
| `src/components/discovery/search-copy.ts:383` | ما فيه معاهد معروضة للحين | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/discovery/search-copy.ts:384` | ارجع بعد شوي. ما فيه شي مخفي بسبب فلتر. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/discovery/search-copy.ts:385` | مو متأكد وش تغيّر؟ اسأل المستشار | dialect + gendered | Style §13: وش → ماذا; مو → ليس / غير; متاكد → هل تريد المتابعة؟ / تأكيد |
| `src/components/family/FamilyLinks.tsx:57` | اربط حسابك بحساب ولدك أو بنتك كطالب. أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم. | register | Style §13: تشوف → ترى / تعرض; تقدر → يمكنك |
| `src/components/family/FamilyLinks.tsx:59` | ولي أمرك يقدر يطلب يربط حسابه بحسابك. إذا قبلت، يقدر يشوف طلباتك ويقدّم عنك. وتقدر تشيل الربط متى ما تبي. | dialect + register | Style §13: تبي → تريد; تشيل → تزيل; يشوف → يرى; تقدر → يمكنك; … |
| `src/components/family/FamilyLinks.tsx:71` | حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق. | register | Style §13: يشوف → يرى; بيشوف → سيرى |
| `src/components/family/FamilyLinks.tsx:72` | ما فيه ربط للحين. | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/family/FamilyLinks.tsx:76` | يبي يربط حسابه بحسابك | dialect | Style §13: يبي → يريد |
| `src/components/family/FamilyLinks.tsx:79` | شيل الربط | dialect | Style §13: شيل → أزل |
| `src/components/family/FamilyLinks.tsx:80` | ما زبطت، حاول مرة ثانية. | dialect + register | Style §13: زبطت → نجحت / تعذّرت; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/home/finder-copy.ts:82` | جاوب على اللي تعرفه وتخطَّ الباقي. إجاباتك تتحول لفلاتر في البحث عن المعاهد. ما ينحفظ منها شي، وما تحتاج حساب. | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; اللي → الذي / التي / ما; شي → شيء |
| `src/components/home/finder-copy.ts:85` | وش تبي تدرس؟ | dialect | Style §13: تبي → تريد; وش → ماذا |
| `src/components/home/finder-copy.ts:86` | وين تبي تدرس؟ | dialect | Style §13: وين → أين; تبي → تريد |
| `src/components/home/finder-copy.ts:87` | للحين ما قررت | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/home/finder-copy.ts:90` | أعلى مبلغ تبي تدفعه لأسبوع دراسة، بالعملة اللي يتعامل فيها المعهد. تقدر تتخطى هالسؤال. | dialect + register | Style §13: تبي → تريد; هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; اللي → الذي / التي / ما; تقدر → يمكنك |
| `src/components/home/finder-copy.ts:93` | اختر العملة اللي يتعامل فيها هالمبلغ. | dialect + register | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; اللي → الذي / التي / ما |
| `src/components/home/finder-copy.ts:95` | اكتب رقم بدون كسور، مثل 300، أو خلّه فاضي. | dialect + register | Style §13: فاضي → فارغ; خله → اتركه |
| `src/components/home/finder-copy.ts:96` | كم مدة الدراسة اللي تبيها؟ | register | Style §13: اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:159` | وين تبي تدرس الإنجليزي؟ | dialect | Style §13: وين → أين; تبي → تريد |
| `src/components/home/home-copy.ts:178` | اختر نوع الدورة اللي يناسبك | register | Style §13: اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:180` | كل معهد يحدد الدورات اللي يقدمها. اختر النوع وتطلع لك بس المعاهد اللي فعلًا تقدمه. | dialect + register | Style §13: تطلع → تظهر; اللي → الذي / التي / ما; بس → فقط |
| `src/components/home/home-copy.ts:183` | ساعات أكثر في الأسبوع عشان تتقدم أسرع. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/home/home-copy.ts:186` | تدريب منظم للوصول لدرجة الآيلتس اللي تستهدفها. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:194` | اختر دولة وشوف بعض معاهدها. كل سعر معروض بالعملة اللي يتعامل فيها المعهد نفسه. | register | Style §13: شوف → انظر / اعرض; اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:196` | شوف كل معاهد {} ({}) | register | Style §13: شوف → انظر / اعرض |
| `src/components/home/home-copy.ts:201` | ليش تختار بريدج نولدج؟ | dialect | Style §13: ليش → لماذا |
| `src/components/home/home-copy.ts:205` | فلتر حسب الوجهة ونوع الدورة، ورتّب حسب السعر، واحفظ المعاهد اللي تعجبك، وبعدها قارن بينها في جدول واحد. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:209` | كل سعر معروض بالعملة اللي يتعامل فيها المعهد فعلًا، بدون تحويل ولا تقدير. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:213` | طلبك يوصل مباشرة للوحة المعهد، وهم اللي يراجعوه وينقلوه للخطوة الجاية. | dialect + register | Style §13: الجاية → التالية; جاية → التالية; اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:217` | كل اعتماد معروض هو اللي يذكره المعهد عن نفسه. ما نتحقق منه بشكل مستقل، ونوضح هذا في صفحة كل معهد. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:223` | أصعب جزء على أغلب العوائل هو كل اللي بين القبول وأول يوم دراسة. هذي المراحل اللي يتابعها معك بريدج نولدج. | dialect + register | Style §13: هذي → هذه; اللي → الذي / التي / ما |
| `src/components/home/home-copy.ts:226` | جاهز تبدأ؟ | gendered | Style §13: جاهز تبدأ؟، مسجّل الدخول → ابدأ الآن، تم تسجيل دخولك |
| `src/components/home/home-copy.ts:227` | أنشئ حسابك عشان تحفظ المعاهد وتقدّم طلبك. التصفح ما يحتاج حساب. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/how-it-works/how-it-works-copy.ts:132` | كيف نشتغل | register | Style §13: نشتغل → نعمل |
| `src/components/how-it-works/how-it-works-copy.ts:134` | وش تسوي بريدج نولدج ووش ما تسويه، ومراحل الطلب، وكيف يتربط ولي الأمر بحساب الطالب. | dialect + register | Style §13: وش → ماذا; تسوي → تفعل; تسويه → تفعله |
| `src/components/how-it-works/how-it-works-copy.ts:136` | كيف نشتغل | register | Style §13: نشتغل → نعمل |
| `src/components/how-it-works/how-it-works-copy.ts:138` | بريدج نولدج تساعدك تقارن بين معاهد اللغة الإنجليزية، وتقدّم طلبك، وتتابع كل مرحلة بعده. هذي الصفحة توضح وش يع… | dialect | Style §13: هذي → هذه; وش → ماذا |
| `src/components/how-it-works/how-it-works-copy.ts:140` | المراحل اللي نتابعها معك | register | Style §13: اللي → الذي / التي / ما |
| `src/components/how-it-works/how-it-works-copy.ts:142` | هذي المراحل اللي تسجّلها صفحة طلبك، من اختيار المعهد إلى بداية دراستك. بعضها تسجّله أنت بنفسك، وبعضها يتحرك ل… | dialect + register | Style §13: هذي → هذه; اللي → الذي / التي / ما |
| `src/components/how-it-works/how-it-works-copy.ts:144` | وش تسوي بريدج نولدج ووش ما تسويه | dialect + register | Style §13: وش → ماذا; تسوي → تفعل; تسويه → تفعله |
| `src/components/how-it-works/how-it-works-copy.ts:145` | منصة تساعدك في قرار بهالحجم لازم تكون واضحة في حدودها. | dialect + register | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; لازم → يجب |
| `src/components/how-it-works/how-it-works-copy.ts:146` | اللي نسويه | register | Style §13: نسويه → نفعله; اللي → الذي / التي / ما |
| `src/components/how-it-works/how-it-works-copy.ts:148` | نعرض المعاهد والدورات بالتفاصيل والأسعار اللي ينشرها كل معهد. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/how-it-works/how-it-works-copy.ts:149` | نوصّل طلبك للوحة المعهد نفسه، وهو اللي يراجعه ويقرر. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/how-it-works/how-it-works-copy.ts:151` | نوضح المستندات اللي يطلبها موعد التأشيرة عادةً، وتقدر تسجّل تاريخ موعدك. | register | Style §13: اللي → الذي / التي / ما; تقدر → يمكنك |
| `src/components/how-it-works/how-it-works-copy.ts:153` | اللي ما نسويه | register | Style §13: نسويه → نفعله; اللي → الذي / التي / ما |
| `src/components/how-it-works/how-it-works-copy.ts:155` | نحن منصة مستقلة وليست جهة حكومية، ولا معهد ولا وكالة. ما نمنح التأشيرات ولا نصدر أي موافقات حكومية، وما نقدر … | register | Style §13: نقدر → نستطيع |
| `src/components/how-it-works/how-it-works-copy.ts:156` | ما نحدد الأسعار ولا نغيّرها. كل سعر هو سعر المعهد نفسه، بالعملة اللي يتعامل فيها، وما نحوّله لعملة ثانية. | register | Style §13: اللي → الذي / التي / ما; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/how-it-works/how-it-works-copy.ts:157` | ما نتحقق من الاعتمادات. كل اعتماد يذكره المعهد عن نفسه، ونكتبه بهالشكل. | dialect | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل |
| `src/components/how-it-works/how-it-works-copy.ts:163` | ما يتربط ولي أمر بحساب طالب إلا إذا وافق الطالب. وقبلها ما يشوف أي شي عنه. وحسابات المستشارين والوكالات موقوف… | register + spelling | Style §13: يشوف → يرى; شي → شيء; مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/components/how-it-works/how-it-works-copy.ts:168` | ما يبدأ الربط إلا لما يوافق الطالب. بعدها تشوف طلباته وتقدر تقدّم عنه. | register | Style §13: تشوف → ترى / تعرض; تقدر → يمكنك |
| `src/components/how-it-works/how-it-works-copy.ts:169` | الطالب يقدر يشيل الربط متى ما يبي، وتنقطع صلاحيتك على طلباته فورًا. | dialect + register | Style §13: يبي → يريد; يشيل → يزيل; يقدر → يمكنه |
| `src/components/how-it-works/how-it-works-copy.ts:170` | وتقدر بعد تبدأ طلب من حسابك مباشرة، بدون ربط. | register | Style §13: تقدر → يمكنك |
| `src/components/how-it-works/how-it-works-copy.ts:176` | اطلب من الطالب يسمح لك تمثّله، بالبريد الإلكتروني حقه. | dialect | Style §13: حقه → الخاص به |
| `src/components/how-it-works/how-it-works-copy.ts:177` | أول ما يوافق الطالب، تقدر تبدأ طلبات باسمه من صفحة أي معهد. | register | Style §13: تقدر → يمكنك |
| `src/components/how-it-works/how-it-works-copy.ts:178` | تشوف بس الطلبات اللي بدأتها أنت، مو باقي طلباته. ولما يشيلك الطالب، تنقطع صلاحيتك على هذي الطلبات فورًا. | dialect + register | Style §13: هذي → هذه; مو → ليس / غير; تشوف → ترى / تعرض; اللي → الذي / التي / ما; … |
| `src/components/how-it-works/how-it-works-copy.ts:186` | لا هذا ولا ذاك. هي منصة مستقلة تقارن فيها بين المعاهد المعروضة وتقدّم لها مباشرة، والمعهد اللي تقدّم له هو ال… | register | Style §13: اللي → الذي / التي / ما |
| `src/components/how-it-works/how-it-works-copy.ts:189` | هل يقدر بريدج نولدج يطلّع لي التأشيرة؟ | dialect + register | Style §13: يطلع → يظهر; يطلّع → يستخرج; يقدر → يمكنه |
| `src/components/how-it-works/how-it-works-copy.ts:190` | لا. التأشيرة تصدرها حكومة البلد اللي بتدرس فيه، وما فيه منصة تقدر تمنحها أو تسرّعها. اللي نسويه إننا نوضح لك … | register | Style §13: نسويه → نفعله; نخليك → نجعلك; بتدرس → ستدرس; اللي → الذي / التي / ما; … |
| `src/components/how-it-works/how-it-works-copy.ts:194` | مو من طرفنا. كل اعتماد في صفحة المعهد هو اللي يذكره المعهد عن نفسه، ونكتبه بهالشكل. إذا الاعتماد مهم في قرارك… | dialect + register | Style §13: مو → ليس / غير; هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; اللي → الذي / التي / ما |
| `src/components/how-it-works/how-it-works-copy.ts:197` | ليش الأسعار بعملات مختلفة؟ | dialect | Style §13: ليش → لماذا |
| `src/components/how-it-works/how-it-works-copy.ts:198` | كل معهد يسعّر بالعملة اللي يتعامل فيها، وما نحوّل ولا نقدّر أي مبلغ. ولما تقدّم، السعر اللي ينعرض لك ينحفظ مع… | dialect + register | Style §13: بعدين → لاحقًا; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; اللي → الذي / التي / ما; نقدر → نستطيع |
| `src/components/how-it-works/how-it-works-copy.ts:201` | هل يقدر ولي الأمر يقدّم عن ولده أو بنته؟ | register | Style §13: يقدر → يمكنه |
| `src/components/how-it-works/how-it-works-copy.ts:202` | نعم، ولي الأمر يقدر يسوي حساب ويبدأ الطلب، أو يربط حسابه بحساب الطالب نفسه. بس لازم الطالب يوافق على الربط أو… | register | Style §13: يسوي → يفعل; لازم → يجب; بس → فقط; يقدر → يمكنه |
| `src/components/how-it-works/how-it-works-copy.ts:205` | وش يصير بعد ما أرسل طلبي؟ | dialect | Style §13: وش → ماذا |
| `src/components/how-it-works/how-it-works-copy.ts:206` | طلبك يوصل للوحة المعهد نفسه. ولما يراجعه أو يرسل لك عرض أو يطلب مستندات، تتغير حالة الطلب في صفحتك، وكل خطوة … | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/journey/journey-copy.ts:126` | ما قدرنا نسوي هذا التغيير. | register | Style §13: نسوي → نفعل; قدرنا → استطعنا / تمكنّا |
| `src/components/journey/journey-copy.ts:127` | ما قدرنا نوصل للخادم. تأكد من اتصالك. | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/journey/journey-copy.ts:130` | المتقدّم يسجّل هذي الخطوة بنفسه. قراراتك ممكن تفتحها، لكن هو اللي يكملها. | dialect + register + term collision | Glossary G-11. Style §13: هذي → هذه; اللي → الذي / التي / ما; ممكن → يمكن / قد; المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/components/journey/journey-copy.ts:136` | متأكد تبي تسحب الطلب؟ ما تقدر تتراجع بعدها. | dialect + register + gendered | Style §13: تبي → تريد; تقدر → يمكنك; متاكد → هل تريد المتابعة؟ / تأكيد |
| `src/components/journey/journey-copy.ts:142` | وصلك قبول مشروط. المعهد بيأكد القبول لما تكتمل الشروط. | register | Style §13: بياكد → سيؤكد |
| `src/components/journey/journey-copy.ts:149` | قدّم قبول مشروط | term collision | Glossary G-08. Style §13: المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/components/journey/journey-copy.ts:152` | متأكد تبي ترفض الطلب؟ المتقدّم بيشوف القرار. | dialect + register + gendered + term collision | Glossary G-11. Style §13: تبي → تريد; يشوف → يرى; بيشوف → سيرى; متاكد → هل تريد المتابعة؟ / تأكيد; … |
| `src/components/journey/journey-copy.ts:153` | انرسل العرض، بانتظار موافقة المتقدّم. | dialect + term collision | Glossary G-11. Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/components/journey/journey-copy.ts:155` | متأكد تبي تسحب العرض؟ المتقدّم بيشوف القرار. | dialect + register + gendered + term collision | Glossary G-11. Style §13: تبي → تريد; يشوف → يرى; بيشوف → سيرى; متاكد → هل تريد المتابعة؟ / تأكيد; … |
| `src/components/journey/journey-copy.ts:158` | سجّل الطالب كمنتظم | term collision | Glossary G-10. Style §13: منتظم → ملتحق; كمنتظم → ملتحقًا |
| `src/components/journey/journey-copy.ts:160` | قيد المراجعة، ما فيه قرار للحين. | dialect + register | Style §13: للحين → بعد / حتى الآن; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/journey/journey-copy.ts:161` | إيه، كمّل | dialect + register | Style §13: ايه → نعم (أو ماذا); كمل → أكمل |
| `src/components/journey/journey-copy.ts:162` | لا، خلّه | register | Style §13: خله → اتركه |
| `src/components/journey/journey-copy.ts:166` | موعد تأشيرة الطالب عادةً يطلب: جوازك، وخطاب القبول من المعهد، وإثبات السكن، وإثبات القدرة المالية. بريدج نولد… | register | Style §13: شغل → عمل |
| `src/components/journey/journey-copy.ts:180` | مبلغ كافي بالعملة المحلية لأول كم يوم | register | Style §13: انتظر كم دقيقة → انتظر بضع دقائق |
| `src/components/journey/journey-copy.ts:182` | كل شي جاهز. | register | Style §13: شي → شيء |
| `src/components/journey/journey-copy.ts:183` | كل شي جاهز | register | Style §13: شي → شيء |
| `src/components/journey/journey-copy.ts:186` | فيه شي تبي تسجله؟ (اختياري) | dialect + register | Style §13: تبي → تريد; شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/journey/journey-copy.ts:191` | هذي المرحلة تنفتح بعد ما تأكد وصولك. | dialect | Style §13: هذي → هذه; انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/journey/journey-copy.ts:198` | ما فيه أي شركة طيران مربوطة. الرحلات والمواعيد والأسعار هنا للتوضيح بس. احجز رحلتك الحقيقية مع شركة الطيران أ… | register + term collision | Glossary G-05. Style §13: بس → فقط; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد; رحلتك → مسار طلبك |
| `src/components/journey/journey-copy.ts:199` | مسافر من | gendered | Style §13: مسافر → السفر من |
| `src/components/journey/journey-copy.ts:204` | أكّد هذي الرحلة (تجريبي) | dialect | Style §13: هذي → هذه |
| `src/components/journey/journey-copy.ts:207` | المتقدّم | term collision | Glossary G-11. Style §13: المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/components/journey/journey-copy.ts:212` | حسابات المعاهد في بريدج نولدج ما تم التحقق منها للحين. لا ترسل أي مبلغ أو بيانات بنكية بسبب رسالة هنا، وتأكد … | dialect | Style §13: للحين → بعد / حتى الآن |
| `src/components/journey/journey-copy.ts:214` | ما فيه رسائل للحين. الرسالة اللي ترسلها هنا توصل للمتقدّم. | dialect + register | Style §13: للحين → بعد / حتى الآن; اللي → الذي / التي / ما; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/journey/journey-copy.ts:216` | ما فيه رسائل للحين. اسأل {} عن أي شي يخص هذا الطلب. | dialect + register | Style §13: للحين → بعد / حتى الآن; شي → شيء; ما فيه، فيه (بمعنى يوجد) → لا يوجد / يوجد |
| `src/components/journey/journey-copy.ts:217` | راسل المتقدّم | term collision | Glossary G-11. Style §13: المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/components/journey/journey-copy.ts:220` | المتقدّم بيشوف رسالتك أول ما يفتح طلبه. ما فيه تنبيهات بالإيميل للحين. | dialect + register + term collision | Glossary G-11. Style §13: للحين → بعد / حتى الآن; يشوف → يرى; بيشوف → سيرى; ايميل → البريد الإلكتروني; … |
| `src/components/journey/journey-copy.ts:222` | {} بيشوف رسالتك أول ما يفتح طلبك. ما فيه تنبيهات بالإيميل للحين. | dialect + register | Style §13: للحين → بعد / حتى الآن; يشوف → يرى; بيشوف → سيرى; ايميل → البريد الإلكتروني; … |
| `src/components/journey/journey-copy.ts:224` | {} بيشوف رسائلك بعد ما ترسل الطلب. قبلها تظل عندك بس. | dialect + register | Style §13: عندك → لديك; يشوف → يرى; بيشوف → سيرى; بس → فقط |
| `src/components/journey/journey-copy.ts:225` | أرسلت رسائل كثيرة بوقت قصير. انتظر كم دقيقة. | register | Style §13: انتظر كم دقيقة → انتظر بضع دقائق |
| `src/components/journey/journey-copy.ts:226` | ما قدرنا نرسل الرسالة. | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/journey/journey-copy.ts:227` | ما قدرنا نرسل الرسالة. تأكد من اتصالك. | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/journey/journey-labels.ts:58` | لقيت المعهد والدورة. | dialect | Style §13: لقيت → وجدت |
| `src/components/journey/journey-labels.ts:61` | إرشادات عن المستندات اللي يحتاجها موعد التأشيرة عادةً. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/journey/journey-labels.ts:63` | دوّر على رحلات توضيحية وسجّل اختيارك. | dialect | Style §13: دوّر → ابحث |
| `src/components/journey/journey-labels.ts:64` | قائمة باللي تحمله وتتأكد منه قبل ما تسافر. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/journey/journey-labels.ts:148` | مسودة، ما انرسلت | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/journey/journey-labels.ts:149` | انرسل | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/journey/journey-labels.ts:158` | ما انقبل | dialect | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ... |
| `src/components/journey/journey-labels.ts:167` | تم تقديم قبول مشروط | term collision | Glossary G-08. Style §13: المتقدّم، قدّم قبولًا مشروطًا، تم تقديم قبول مشروط → مقدّم الطلب، أصدر عرض قبول مشروط، صدر عرض قبول مشروط |
| `src/components/journey/journey-stage-copy.ts:71` | تابع قرار المعهد والخطوة اللي يطلبها منك بعده. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/journey/journey-stage-copy.ts:75` | إرشادات عن المستندات اللي يحتاجها موعد التأشيرة. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/journey/journey-stage-copy.ts:79` | اختر من خيارات السكن اللي يوفرها المعهد نفسه. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/journey/journey-stage-copy.ts:83` | سجّل تفاصيل سفرك عشان تتوافق مع موعد وصولك. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/journey/journey-stage-copy.ts:87` | قائمة بكل شي تحتاج تجهزه وتتأكد منه قبل ما تسافر. | register | Style §13: شي → شيء |
| `src/components/journey/journey-stage-copy.ts:91` | أكّد وصولك، واكتب ملاحظة لأي شي تبي تتذكره. | dialect + register | Style §13: تبي → تريد; شي → شيء |
| `src/components/legal/legal-copy.ts:386` | ما الذي تجمعه بريدج نولدج، ولماذا، ومن يقدر يطّلع عليه، وكيف تطلب تصحيح بياناتك أو حذفها. | dialect + register | Style §13: يطلع → يظهر; يقدر → يمكنه |
| `src/components/legal/legal-copy.ts:401` | صفتك في الموقع: طالب، أو والد أو ولي أمر، أو ممثل معهد (حسابات المستشارين والوكالات موقوفة مؤقتاً، والحساب ال… | dialect + spelling | Style §13: عنده → لديه; مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/components/legal/legal-copy.ts:410` | طلباتك: الدورة والتواريخ والسعر الذي عُرض عليك، وكل تغيير في حالة الطلب، والخطوات التي سجلتها في رحلتك | term collision | Glossary G-05. Style §13: رحلتك → مسار طلبك |
| `src/components/legal/legal-copy.ts:413` | سجل لكل تسجيل دخول: وصف مختصر لجهازك ووقت آخر استخدام، حتى تقدر تسجل الخروج من كل الأجهزة | register | Style §13: تقدر → يمكنك |
| `src/components/legal/legal-copy.ts:417` | ولحماية الحسابات نعدّ محاولات تسجيل الدخول والتسجيل مقابل بريدك الإلكتروني وعنوان شبكتك لفترة قصيرة. وسجل الأ… | dialect | Style §13: عندنا → لدينا |
| `src/components/legal/legal-copy.ts:454` | من يقدر يطّلع عليها | dialect + register | Style §13: يطلع → يظهر; يقدر → يمكنه |
| `src/components/legal/legal-copy.ts:460` | حسابات الوكالات موقوفة مؤقتاً، فلا يقدر الوكيل أن يسجّل الدخول ولا يرى أي طلب. والرابط الذي أُنشئ قبل الإيقاف… | register + spelling | Style §13: يقدر → يمكنه; مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/components/legal/legal-copy.ts:504` | المستخدم المسجّل يقدر يرسل طلب حذف أو نسخة من صفحة طلبات الخصوصية المرتبطة في أسفل الموقع. ويحق لك أيضًا أن ت… | register | Style §13: يقدر → يمكنه |
| `src/components/legal/legal-copy.ts:515` | كوكي تسجيل الدخول لا تقدر السكربتات تقرأه، ومحاولات الدخول محدودة. | register | Style §13: تقدر → يمكنك |
| `src/components/legal/legal-copy.ts:517` | تقدر تسجل الخروج من كل الأجهزة من حسابك. | register | Style §13: تقدر → يمكنك |
| `src/components/legal/legal-copy.ts:546` | بريدج نولدج منصة مستقلة تقدر من خلالها تبحث عن معاهد اللغة الإنجليزية وتقارن بينها وتقدّم عليها وتتابع طلبك. | register | Style §13: تقدر → يمكنك |
| `src/components/legal/legal-copy.ts:549` | نحن لسنا معهدًا ولا وكالة ولا جهة حكومية. لا نصدر تأشيرات ولا تصاريح إقامة ولا أي موافقة حكومية، ولا نقدر نسر… | register | Style §13: نقدر → نستطيع |
| `src/components/legal/legal-copy.ts:597` | لا يقدر ولي الأمر أن يتصرف نيابة عن طالب إلا بعد أن يوافق الطالب على الربط. وللطالب أن يلغيه في أي وقت، وينته… | register | Style §13: يقدر → يمكنه |
| `src/components/legal/legal-copy.ts:624` | نعمل على إبقاء الموقع شغالًا، لكن لا نقدر نعد بأنه سيكون متاحًا دائمًا أو خاليًا من الأخطاء. المعلومات في الم… | register | Style §13: شغالا → يعمل; نقدر → نستطيع |
| `src/components/legal/legal-copy.ts:633` | تقدر تتوقف عن استخدام الموقع في أي وقت وتطلب حذف بياناتك. وطريقة تعاملنا مع بياناتك موضحة في إشعار الخصوصية. | register | Style §13: تقدر → يمكنك |
| `src/components/legal/legal-copy.ts:651` | الكوكيز اللي تضعها بريدج نولدج، وهي اثنتان فقط، ولماذا، ولكم من الوقت. لا توجد كوكيز تتبع أو إعلانات. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/legal/legal-copy.ts:696` | تقدر تحذف الكوكيز أو تمنعها من إعدادات متصفحك. سيظل الموقع يعمل، لكن سيتم تسجيل خروجك وترجع اللغة إلى الافترا… | register | Style §13: تقدر → يمكنك |
| `src/components/privacy/privacy-copy.ts:47` | اطلب نسخة من البيانات اللي نحتفظ بها عنك، أو اطلب منا حذفها. وسيظهر ردنا في هذه الصفحة. | register | Style §13: اللي → الذي / التي / ما |
| `src/components/privacy/privacy-copy.ts:53` | سنحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح ما بقي… | register | Style §13: شغالا → يعمل |
| `src/components/privacy/privacy-copy.ts:57` | راح نراجع طلبك ونحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا… | dialect + register | Style §13: راح → سـ; نرجّع → نعيد; شغالا → يعمل; نقدر → نستطيع |
| `src/components/privacy/privacy-copy.ts:65` | استلمناه ولسه ما رددنا عليه | dialect | Style §13: لسه → بعد / حتى الآن; ولسه → ولم ... بعد |
| `src/components/privacy/privacy-copy.ts:73` | عندك طلب مفتوح من هذا النوع. | dialect | Style §13: عندك → لديك |
| `src/components/privacy/privacy-copy.ts:74` | صار خطأ. حاول مرة ثانية. | register | Style §13: صار خلل، صار خطأ → حدث خطأ; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/privacy/privacy-copy.ts:75` | ما قدرنا نوصل للخادم. تأكد من اتصالك. | register | Style §13: قدرنا → استطعنا / تمكنّا |
| `src/components/support/support-copy.ts:83` | تبي تقدّم شكوى بدلًا من ذلك؟ | dialect | Style §13: تبي → تريد |
| `src/components/support/support-copy.ts:84` | نجاوبك من مقالات راجعها فريقنا، ومن طلبك أنت إذا اخترته. إذا ما قدرنا نجاوب نقول لك، وتقدر ترسل السؤال لفريقن… | register | Style §13: تقدر → يمكنك; قدرنا → استطعنا / تمكنّا |
| `src/components/support/support-copy.ts:89` | مو عن طلب | dialect | Style §13: مو → ليس / غير |
| `src/components/support/support-copy.ts:92` | اكتب شوي أكثر عشان نقدر نساعدك. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; عشان → لـ / حتى / كي; نقدر → نستطيع |
| `src/components/support/support-copy.ts:105` | سجّل دخولك عشان تشوف طلبك. | register | Style §13: تشوف → ترى / تعرض; عشان → لـ / حتى / كي |
| `src/components/support/support-copy.ts:107` | ما لقينا هذا الطلب في حسابك. | dialect | Style §13: لقينا → وجدنا |
| `src/components/support/support-copy.ts:108` | ما قدرنا نجاوب من المعلومات اللي راجعناها. | register | Style §13: اللي → الذي / التي / ما; قدرنا → استطعنا / تمكنّا |
| `src/components/support/support-copy.ts:110` | هذا يحتاج شخص يشوفه. مواضيع مثل التأشيرات والدفع والاسترداد والشكاوى والضمانات يتولاها فريقنا، مو هذي الصفحة. | dialect | Style §13: هذي → هذه; مو → ليس / غير |
| `src/components/support/support-copy.ts:112` | إجابات الدعم موقّفة مؤقتًا. | dialect | Style §13: موقّف → موقوف / متوقف |
| `src/components/support/support-copy.ts:113` | إجابات الدعم مطفية حاليًا. | dialect | Style §13: مطفية → معطّلة / متوقفة |
| `src/components/support/support-copy.ts:114` | إجابات الدعم مو متاحة للحين. | dialect | Style §13: للحين → بعد / حتى الآن; مو → ليس / غير |
| `src/components/support/support-copy.ts:115` | تم إيقاف هذا الطلب. جرّب مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/support/support-copy.ts:118` | أسئلة كثيرة. انتظر دقائق وجرّب مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/support/support-copy.ts:119` | ما قدرنا نجاوب. ما تغيّر شي. جرّب مرة ثانية. | register | Style §13: شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/support/support-copy.ts:122` | Bridge Knowledge مو جهة حكومية، وما نقدر نعتمد تأشيرات ولا نضمن مقعد. | dialect + register + English leftover | Style §13: مو → ليس / غير; نقدر → نستطيع. Style §10/§12: Arabic brand or listed code |
| `src/components/support/support-copy.ts:128` | تم الإرسال. رقمك المرجعي {}. بيطّلع عليه شخص. | dialect + register | Style §13: يطلع → يظهر; بيطلع → سيظهر |
| `src/components/support/support-copy.ts:129` | ما قدرنا نرسله. ما انحفظ شي. جرّب مرة ثانية. | dialect + register | Style §13: انرسل، انحفظ، ينعرض، تنربط، ينأكّد، انعطاك ... → أُرسل، حُفظ، يُعرض، يُربط، يُؤكَّد، أُعطيت ...; شي → شيء; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/support/support-copy.ts:130` | هذا يرسل سؤالك، وطلبك إذا اخترته، لموظفينا عشان يساعدونك. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/support/support-copy.ts:131` | عشان ترسل هذا لفريقنا تحتاج حساب. | register | Style §13: عشان → لـ / حتى / كي |
| `src/components/ui/error-notice.tsx:21` | صار خلل من عندنا | dialect + register | Style §13: عندنا → لدينا; صار خلل، صار خطأ → حدث خطأ |
| `src/components/ui/error-notice.tsx:22` | ما قدرنا نفتح هالصفحة، والمشكلة من جهتنا مو منك. جرّب مرة ثانية بعد شوي. | dialect + register | Style §13: شوي → قليلًا / بعد قليل; مو → ليس / غير; هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; … |
| `src/components/ui/error-notice.tsx:23` | جرّب مرة ثانية | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى |
| `src/components/ui/error-state.tsx:15` | صار خلل | register | Style §13: صار خلل، صار خطأ → حدث خطأ |
| `src/components/ui/error-state.tsx:16` | ما قدرنا نحمّل هذا. جرّب مرة ثانية. | register | Style §13: مرة ثانية، دورات ثانية → مرة أخرى، دورات أخرى; قدرنا → استطعنا / تمكنّا |
| `src/components/ui/site-copy.ts:128` | كيف نشتغل | register | Style §13: نشتغل → نعمل |
| `src/components/ui/site-copy.ts:130` | مطالبات المعاهد | term collision | Glossary G-07. Style §13: مطالبات → طلبات إدارة الصفحات |
| `src/components/ui/site-copy.ts:146` | دوّر على معهد مع المستشار | dialect | Style §13: دوّر → ابحث |
| `src/components/ui/site-copy.ts:157` | ما لقينا هالصفحة | dialect | Style §13: هالـ (هالصفحة، بهالشكل) → هذه / بهذا الشكل; لقينا → وجدنا |
| `src/components/ui/site-copy.ts:159` | ممكن الرابط قديم أو فيه خطأ في العنوان. تقدر تبحث عن معهد أو ترجع للصفحة الرئيسية. | register | Style §13: ممكن → يمكن / قد; تقدر → يمكنك |
| `src/components/ui/site-copy.ts:166` | قارن بين معاهد اللغة الإنجليزية، وقدّم طلبك، وتابع رحلتك كاملة من أول بحث إلى أول يوم دراسة. | term collision | Glossary G-05. Style §13: رحلتك → مسار طلبك |
| `src/server/domain/ai-agents.ts:580` | مقالات موثّقة يقدر وكيل الدعم يقتبس منها. تحتاج مقالة عامة موثّقة وحدة على الأقل. | register | Style §13: مرة وحدة، موافقة وحدة → مرة واحدة، موافقة واحدة; يقدر → يمكنه |
| `src/server/domain/ai-agents.ts:616` | غير مبني. أي شي فيه فلوس يحتاج موافقة. | register | Style §13: شي → شيء |
| `src/server/domain/student-care.ts:101` | مرحباً، لاحظنا أن مرحلة «{}» متوقفة. هل يمكننا مساعدتك في معرفة ما ينقص؟ | spelling | Style §13: مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/server/domain/student-care.ts:102` | مرحباً، نتابع معك بخصوص «{}». هل هناك ما يحتاج إلى مساعدة؟ | spelling | Style §13: مؤقتاً، حالياً، تقريباً → مؤقتًا، حاليًا، تقريبًا |
| `src/server/services/sales-advisor.service.ts:214` | معهد واحد في الكتالوج يناسب اللي قلته لنا. | register | Style §13: اللي → الذي / التي / ما |
| `src/server/services/sales-advisor.service.ts:215` | {} معاهد في الكتالوج تناسب اللي قلته لنا. | register + raw count | Style §13: اللي → الذي / التي / ما; ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/server/services/sales-advisor.service.ts:216` | يقدّم نوع الدورة اللي طلبته | register | Style §13: اللي → الذي / التي / ما |
| `src/server/services/sales-advisor.service.ts:217` | ما عنده حد أدنى لمستوى الإنجليزي | dialect | Style §13: عنده → لديه |
| `src/server/services/sales-advisor.service.ts:226` | عنده دورات تغطي {} أسبوع | dialect + raw count | Style §13: عنده → لديه; ${n} أسبوع، ${n} معاهد، ${n} موافقات ... → arabicCount(n, ARABIC_NOUNS.week). Style §9: arabicCount() |
| `src/server/services/sales-advisor.service.ts:227` | في البلد اللي اخترته | register | Style §13: اللي → الذي / التي / ما |
| `src/server/services/sales-advisor.service.ts:228` | ليش ممكن يناسبك | dialect + register | Style §13: ليش → لماذا; ممكن → يمكن / قد |

## Table B. Inconsistencies the test cannot see

### B1  A person called «الوكيل» (the AI agent's word)

Category: term collision. Fixed by: G-01, G-03.

| Location | Current text |
| --- | --- |
| `src/components/dashboard/dashboard-copy.ts:354` | الوكيل يقدّم بس عن طالب وافق عليه. أرسل طلب من القسم اللي تحت. |
| `src/components/legal/legal-copy.ts:412` | الروابط بين الحسابات: ولي أمر مرتبط بطالب (وأي رابط أنشأه وكيل قبل إيقاف حسابات الوكالات)، وهل وافق الطالب |
| `src/components/legal/legal-copy.ts:460` | حسابات الوكالات موقوفة مؤقتاً، فلا يقدر الوكيل أن يسجّل الدخول ولا يرى أي طلب. والرابط الذي أُنشئ قبل الإيقاف… |

### B2  The AI agent as a bare «الوكيل» on a staff queue page (say «وكيل الذكاء الاصطناعي» once)

Category: term collision. Fixed by: G-03.

| Location | Current text |
| --- | --- |
| `src/components/complaints/complaints-copy.ts:122` | الشكاوى التي قدّمها العملاء، الأخطر أولًا. يصنّف الوكيل كل شكوى بقواعد ثابتة ويجهّز مسودة رد. لا يُرسل شيء: م… |
| `src/components/complaints/complaints-copy.ts:130` | لم تُجهَّز مسودة (الوكيل متوقف أو فشل). |
| `src/components/admissions/admissions-copy.ts:103` | تعذّر تجهيز المسودة. تحقق من الرقم المرجعي، ومن عدم وجود استفسار مفتوح لهذا الطلب، ومن أن الوكيل يعمل. |

### B3  «المستشار» for the AI helper (the word is also the human counsellor)

Category: term collision. Fixed by: G-04.

| Location | Current text |
| --- | --- |
| `src/components/advisor/advisor-copy.ts:139` | دوّر على معهد مع المستشار |
| `src/components/advisor/advisor-copy.ts:141` | جاوب على اللي تقدر عليه. المستشار يشوف بس المعاهد والدورات المنشورة في Bridge Knowledge ويوضح ليش كل واحد ينا… |
| `src/components/advisor/advisor-copy.ts:201` | المستشار موقّف مؤقتًا. تقدر تبحث في كل المعاهد. |
| `src/components/advisor/advisor-copy.ts:202` | المستشار مطفي حاليًا. تقدر تبحث في كل المعاهد. |
| `src/components/advisor/advisor-copy.ts:203` | المستشار مو متاح للحين. |
| `src/components/advisor/advisor-copy.ts:208` | جزء مما كتبته يحتاج شخص مو المستشار: التأشيرات والدفع والاسترداد والشكاوى والضمانات وحالة الطلب. تواصل معنا ع… |
| `src/components/advisor/advisor-copy.ts:212` | المستشار ما قدر يجاوب. ما تغيّر شي. جرّب مرة ثانية. |
| `src/components/ui/site-copy.ts:146` | دوّر على معهد مع المستشار |
| `src/components/discovery/search-copy.ts:385` | مو متأكد وش تغيّر؟ اسأل المستشار |
| `src/server/domain/ai-agents.ts:359` | وكيل المستشار البيعي |

### B4  «مستشار» for a person, with no qualifier (collides with B3)

Category: term collision. Fixed by: G-01.

| Location | Current text |
| --- | --- |
| `src/components/auth/auth-copy.ts:107` | أنا مستشار أو وكالة |
| `src/components/dashboard/dashboard-copy.ts:235` | كمستشار أو وكالة |
| `src/components/dashboard/dashboard-copy.ts:253` | المستشارين والوكالات |
| `src/components/dashboard/dashboard-copy.ts:290` | مستشار أو وكالة طلب يمثّلك. اقبله أو ارفضه من القسم اللي تحت. |
| `src/components/agents/AgentLinks.tsx:48` | المستشار أو الوكالة يقدر يطلب يمثّلك. إذا قبلت، يقدر يبدأ طلبات باسمك ويتابع الطلبات اللي بدأها. وتقدر تشيله … |
| `src/components/how-it-works/how-it-works-copy.ts:163` | ما يتربط ولي أمر بحساب طالب إلا إذا وافق الطالب. وقبلها ما يشوف أي شي عنه. وحسابات المستشارين والوكالات موقوف… |
| `src/components/how-it-works/how-it-works-copy.ts:174` | للمستشارين والوكالات |
| `src/components/legal/legal-copy.ts:401` | صفتك في الموقع: طالب، أو والد أو ولي أمر، أو ممثل معهد (حسابات المستشارين والوكالات موقوفة مؤقتاً، والحساب ال… |

### B5  «الرحلة» / «رحلتك» for the application path (also the flight stage)

Category: term collision. Fixed by: G-05.

| Location | Current text |
| --- | --- |
| `src/components/dashboard/dashboard-copy.ts:308` | كمّل الرحلة مع {} |
| `src/components/dashboard/dashboard-copy.ts:309` | كمّل رحلتك مع {} |
| `src/components/dashboard/dashboard-copy.ts:311` | افتح الطلب وكمّل المراحل الجاية: إرشادات التأشيرة والسكن والرحلة. |
| `src/components/dashboard/dashboard-copy.ts:337` | افتح الطلب عشان تشوف الرحلة والرسائل. |
| `src/components/admin/student-care/care-copy.ts:77` | عندما تبقى مرحلة من رحلة الطالب متوقفة ثلاثة أيام أو قيد التنفيذ أسبوعًا، تظهر هنا مهمة رعاية مع صياغة يمكنك … |
| `src/components/admin/student-care/care-copy.ts:103` | مراحل رحلة الطلبات من المقدَّمة حتى المؤكَّدة. |
| `src/server/domain/ai-agents.ts:455` | الاطمئنان على الطلاب في كل مرحلة من الرحلة |
| `src/components/ui/site-copy.ts:166` | قارن بين معاهد اللغة الإنجليزية، وقدّم طلبك، وتابع رحلتك كاملة من أول بحث إلى أول يوم دراسة. |
| `src/app/applications/[id]/page.tsx:67` | رحلتك |

### B6  The flight stage is «الرحلة» in two modules and «السفر» in a third

Category: term collision. Fixed by: G-06.

| Location | Current text |
| --- | --- |
| `src/components/journey/journey-labels.ts:38` | الرحلة |
| `src/components/journey/journey-stage-copy.ts:82` | الرحلة |
| `src/server/domain/student-care.ts:82` | السفر |

### B7  One stage, three different labels (journey-labels.ts, journey-stage-copy.ts, student-care.ts), and «مدرسة» where the product says «معهد»

Category: term collision. Fixed by: G-05, G-21.

| Location | Current text |
| --- | --- |
| `src/server/domain/student-care.ts:77` | اختيار المدرسة |
| `src/server/domain/student-care.ts:79` | العرض |
| `src/server/domain/student-care.ts:83` | التجهيز للمغادرة |
| `src/server/domain/student-care.ts:85` | بدء الدراسة |
| `src/components/journey/journey-labels.ts:33` | البحث عن معهد |
| `src/components/journey/journey-labels.ts:34` | الطلب |
| `src/components/journey/journey-labels.ts:35` | القبول |
| `src/components/journey/journey-labels.ts:39` | قبل السفر |
| `src/components/journey/journey-labels.ts:41` | الدراسة |
| `src/components/journey/journey-stage-copy.ts:62` | ابحث عن معهد |
| `src/components/journey/journey-stage-copy.ts:66` | قدّم طلبك |
| `src/components/journey/journey-stage-copy.ts:70` | القبول |
| `src/components/journey/journey-stage-copy.ts:86` | قبل السفر |
| `src/components/journey/journey-stage-copy.ts:94` | الدراسة |

### B8  «اعتماد / معتمد» used for a staff approval (the same word is accreditation, and «بيانات اعتماد» is credentials)

Category: term collision. Fixed by: G-31, G-30.

| Location | Current text |
| --- | --- |
| `src/components/admin/marketing/marketing-copy.ts:157` | معتمدة ولم تُنشر |
| `src/components/admin/marketing/marketing-copy.ts:165` | أصلح قبل الاعتماد |
| `src/components/admin/marketing/marketing-copy.ts:174` | عدّل النص لإصلاح النقاط أعلاه قبل الاعتماد. |
| `src/components/admin/marketing/marketing-copy.ts:178` | اعتماد |
| `src/components/admin/marketing/marketing-copy.ts:186` | تم الاعتماد. لم يُنشر. |
| `src/components/admissions/admissions-copy.ts:109` | النص المعتمد (للقراءة فقط) |
| `src/components/admissions/admissions-copy.ts:110` | سحب الاعتماد للتعديل |
| `src/components/admissions/admissions-copy.ts:112` | لديك تعديلات غير محفوظة. احفظ المسودة قبل اعتمادها. |
| `src/components/admissions/admissions-copy.ts:117` | معتمد |
| `src/components/admissions/admissions-copy.ts:144` | تعديل مسودة معتمدة يسحب الاعتماد. |
| `src/components/admissions/admissions-copy.ts:146` | الاعتماد |
| `src/components/admissions/admissions-copy.ts:148` | اعتماد هذا النص |
| `src/components/admissions/admissions-copy.ts:150` | استبدل كل علامة «staff to add» قبل الاعتماد. لا تضف من البيانات الشخصية أكثر مما يحتاجه المعهد. |
| `src/components/admissions/admissions-copy.ts:162` | اعتُمدت |
| `src/server/domain/ai-agents.ts:316` | كتابة نصوص إعلانية للحملات المعتمدة |
| `src/server/domain/ai-agents.ts:343` | الإجابة عن الأسئلة الشائعة من المعلومات المعتمدة |
| `src/server/domain/ai-agents.ts:502` | يحافظ على الأسعار المعتمدة وبيانات الكتالوج. |
| `src/components/admin/runtime/runtime-copy.ts:443` | بيانات اعتماد |

### B9  «مسجّل» for three things: enrolled, registered account, recorded

Category: term collision. Fixed by: G-10.

| Location | Current text |
| --- | --- |
| `src/app/school/page.tsx:83` | مسجّلين |
| `src/components/journey/journey-labels.ts:157` | مسجّل |
| `src/components/journey/journey-labels.ts:172` | مسجّل |
| `src/components/journey/journey-copy.ts:158` | سجّل الطالب كمنتظم |
| `src/components/journey/journey-copy.ts:159` | مسجّل. |
| `src/components/dashboard/dashboard-copy.ts:336` | مسجّل في {} |

### B10 «الشريك» (the platform has no partners)

Category: term collision. Fixed by: G-33.

| Location | Current text |
| --- | --- |
| `src/app/dev/design-system/page.tsx:232` | موقع الشريك |

### B11 Unit labels in four families: «لكل أسبوع», «/ أسبوع», «في الأسبوع», «للدورة» (price-tag.tsx mixes two in one object)

Category: register. Fixed by: Style §8.

| Location | Current text |
| --- | --- |
| `src/components/ui/price-tag.tsx:23` | / أسبوع |
| `src/components/ui/price-tag.tsx:24` | لكل دورة |
| `src/components/ui/price-tag.tsx:25` | لكل ليلة |
| `src/components/discovery/catalog-labels.ts:56` | لكل أسبوع |
| `src/components/discovery/catalog-labels.ts:57` | لكل دورة |
| `src/components/discovery/catalog-labels.ts:58` | لكل ليلة |
| `src/components/discovery/search-filters.ts:629` | / أسبوع |
| `src/components/discovery/search-filters.ts:630` | / دورة |
| `src/components/discovery/search-filters.ts:631` | / ليلة |
| `src/components/advisor/advisor-copy.ts:251` | في الأسبوع |
| `src/components/advisor/advisor-copy.ts:252` | للدورة |
| `src/components/advisor/advisor-copy.ts:253` | في الليلة |
| `src/server/services/sales-advisor.service.ts:222` | في الأسبوع |
| `src/server/services/sales-advisor.service.ts:223` | للدورة |
| `src/server/services/sales-advisor.service.ts:224` | في الليلة |

### B12 Start dates: «مواعيد البداية», «مواعيد البدء», «تاريخ البدء»

Category: term collision. Fixed by: G-22.

| Location | Current text |
| --- | --- |
| `src/components/advisor/advisor-copy.ts:158` | اختياري. مواعيد البداية مو في الكتالوج، فما نقدر نطابقها. |
| `src/components/advisor/advisor-copy.ts:226` | مواعيد البداية والمقاعد المتبقية مو في الكتالوج. اسأل المعهد قبل ما تقرر. |
| `src/components/advisor/advisor-copy.ts:237` | مواعيد البداية والتوفر |
| `src/app/dev/design-system/page.tsx:199` | مواعيد البدء |
| `src/app/dev/design-system/page.tsx:199` | كل يوم اثنين |
| `src/app/applications/[id]/page.tsx:70` | تاريخ البدء |
| `src/components/admissions/admissions-copy.ts:123` | لا يوجد تاريخ بدء في الطلب. |
| `src/components/admissions/admissions-copy.ts:132` | تاريخ البدء مضى. |

### B13 «التسجيل» for an activation code and for the school's fee, beside «تسجيل الدخول» for sign-in

Category: term collision. Fixed by: G-25, G-37, G-40.

| Location | Current text |
| --- | --- |
| `src/components/admin/auth/admin-auth-copy.ts:136` | اكتب رمز التسجيل |
| `src/components/admin/auth/admin-auth-copy.ts:138` | عشان تجهّز تطبيق المصادقة، اكتب رمز التسجيل اللي انعطاك لما صار حسابك مشرف. ينتهي بعد 24 ساعة ويتوقف أول ما ي… |
| `src/components/admin/auth/admin-auth-copy.ts:139` | رمز التسجيل |
| `src/components/admin/auth/admin-auth-copy.ts:210` | رمز التسجيل غير صحيح، أو انتهت صلاحيته، أو سبق استخدامه لإكمال الإعداد. اطلب من صاحب الموقع رمز جديد. |
| `src/components/discovery/course-copy.ts:138` | رسوم التسجيل |
| `src/components/discovery/course-copy.ts:175` | رسوم التسجيل، تُدفع مرة وحدة |
| `src/components/discovery/school-copy.ts:271` | رسوم التسجيل {}، مرة وحدة |

### B14 «مشرف» vs «مسؤول» vs «صاحب الموقع» for the administrator

Category: term collision. Fixed by: G-38.

| Location | Current text |
| --- | --- |
| `src/components/admin/agents/agents-copy.ts:555` | الأحداث تظهر هنا لما الوكيل يبلّغ عنها أو لما مسؤول يغيّر شي في وكيل. |
| `src/components/admin/agents/agents-copy.ts:557` | من مسؤول |
| `src/components/admin/auth/admin-auth-copy.ts:180` | رمز الإعداد اللي عطاك إياه صاحب الموقع. |
| `src/components/admin/auth/admin-auth-copy.ts:198` | دخول المشرفين غير متاح حالياً. تواصل مع صاحب الموقع. |
| `src/components/admin/auth/admin-auth-copy.ts:210` | رمز التسجيل غير صحيح، أو انتهت صلاحيته، أو سبق استخدامه لإكمال الإعداد. اطلب من صاحب الموقع رمز جديد. |
| `src/components/admin/pricing/pricing-copy.ts:110` | لا يتغير السعر إلا بثلاث خطوات: يقترحه شخص، ثم يوافق عليه مسؤول، ثم يطبّقه مسؤول. التطبيق يغيّر سعر دورة واحد… |
| `src/components/admin/support/admin-support-copy.ts:99` | المسؤول (فريق أو شخص) |

### B15 Loanwords where the product has a term: «الإيميل», «سكربت», «كوكي»

Category: register. Fixed by: G-48 and Style §13.

| Location | Current text |
| --- | --- |
| `src/components/dashboard/dashboard-copy.ts:329` | المعهد يراجع الطلب. القرار يظهر في الطلب، وما فيه تنبيهات بالإيميل للحين. |
| `src/components/journey/journey-copy.ts:220` | المتقدّم بيشوف رسالتك أول ما يفتح طلبه. ما فيه تنبيهات بالإيميل للحين. |
| `src/components/journey/journey-copy.ts:222` | {} بيشوف رسالتك أول ما يفتح طلبك. ما فيه تنبيهات بالإيميل للحين. |
| `src/components/legal/legal-copy.ts:430` | بيانات التحليلات أو الإعلانات أو التتبع: لا نستخدم أيًا منها، ولا يعمل على صفحاتنا سكربت من طرف ثالث |
| `src/components/legal/legal-copy.ts:515` | كوكي تسجيل الدخول لا تقدر السكربتات تقرأه، ومحاولات الدخول محدودة. |
| `src/components/legal/legal-copy.ts:682` | لا سكربتات أو محتوى مضمّن من طرف ثالث يضع كوكيز خاصة به |

### B16 A dropped «أن» before a verb (spoken grammar)

Category: register. Fixed by: Style §5.

| Location | Current text |
| --- | --- |
| `src/components/admin/agents/agents-copy.ts:718` | تطلب من هذا التنفيذ يوقف؟ |
| `src/components/agents/AgentLinks.tsx:46` | اطلب من الطالب يسمح لك تمثّله. أول ما يقبل، تقدر تبدأ طلبات باسمه من صفحة أي معهد. وتشوف بس الطلبات اللي بدأت… |
| `src/components/dashboard/dashboard-copy.ts:352` | اطلب من طالب يوافق إنك تمثّله |
| `src/components/discovery/school-copy.ts:311` | عشان تقدّم عن طالب، اطلب منه من لوحتك يسمح لك تمثّله، وبعد ما يوافق ارجع هنا. |
| `src/components/how-it-works/how-it-works-copy.ts:176` | اطلب من الطالب يسمح لك تمثّله، بالبريد الإلكتروني حقه. |

### B17 Role pickers that name the person's gender («أنا الطالب»)

Category: gendered. Fixed by: Style §3, G-36.

| Location | Current text |
| --- | --- |
| `src/components/auth/auth-copy.ts:105` | أنا الطالب |
| `src/components/auth/auth-copy.ts:107` | أنا مستشار أو وكالة |

### B18 «ولدك أو بنتك» for a child (and a masculine-only «ولده»)

Category: register. Fixed by: G-35.

| Location | Current text |
| --- | --- |
| `src/components/dashboard/dashboard-copy.ts:244` | دوّر على معهد وابدأ الطلب لولدك أو بنتك بعد ما يتربط حسابهم، ما ياخذ إلا دقيقة. |
| `src/components/dashboard/dashboard-copy.ts:345` | اربط حساب ولدك أو بنتك |
| `src/components/family/FamilyLinks.tsx:57` | اربط حسابك بحساب ولدك أو بنتك كطالب. أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم. |
| `src/components/family/FamilyLinks.tsx:60` | البريد الإلكتروني لحساب ولدك أو بنتك |
| `src/components/how-it-works/how-it-works-copy.ts:167` | اطلب الربط بحساب ولدك أو بنتك كطالب من لوحتك، بالبريد الإلكتروني المسجّل فيه. |
| `src/components/how-it-works/how-it-works-copy.ts:201` | هل يقدر ولي الأمر يقدّم عن ولده أو بنته؟ |

### B19 English text rendered inside Arabic pages, outside any Arabic string (so the test cannot see it)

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
| `src/components/advisor/advisor-copy.ts:191` | claims the platform may not make | الاعتمادات اللي يذكرها المعهد (ما نتحقق منها) | register |
| `src/components/advisor/advisor-copy.ts:208` | visa; payment; claims the platform may not make | جزء مما كتبته يحتاج شخص مو المستشار: التأشيرات والدفع والاسترداد والشكاوى والضمانات وحالة الطلب. تواصل معنا عشان يساعدك شخص. | dialect + register |
| `src/components/advisor/advisor-copy.ts:224` | claims the platform may not make | هذي معاهد معروضة في Bridge Knowledge. العرض مو توصية من جهة رسمية، وما نتحقق مما تذكره المعاهد عن نفسها. | dialect + English leftover |
| `src/components/auth/auth-copy.ts:102` | visa; claims the platform may not make | نجمع بس اللي يحتاجه الطلب. بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقات حكومية. | register |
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
| `src/components/dashboard/dashboard-copy.ts:311` | visa | افتح الطلب وكمّل المراحل الجاية: إرشادات التأشيرة والسكن والرحلة. | dialect + register |
| `src/components/discovery/course-copy.ts:140` | payment | تُدفع مرة وحدة | register |
| `src/components/discovery/course-copy.ts:175` | payment | رسوم التسجيل، تُدفع مرة وحدة | register |
| `src/components/discovery/course-copy.ts:183` | payment | يُدفع للمعهد، وما ينضاف على الإجمالي. | dialect |
| `src/components/discovery/school-copy.ts:284` | payment | يُدفع للمعهد، وما يدخل في عرض سعر الدورة. |  |
| `src/components/discovery/school-copy.ts:303` | payment | يُدفع للمعهد، وما يدخل في عرض سعر الدورة. |  |
| `src/components/discovery/school-copy.ts:342` | visa; claims the platform may not make | الأسعار وتفاصيل الدورات يقدّمها المعهد نفسه وممكن تتغير. بريدج نولدج منصة مستقلة: ما تتحقق من الاعتمادات، وما تصدر تأشيرات ولا مو… | register |
| `src/components/discovery/search-copy.ts:263` | claims the platform may not make | كل معهد هنا معروض مع الاعتمادات والأسعار اللي ينشرها. الاعتمادات يذكرها المعهد نفسه، ونحن ما نتحقق منها. | register |
| `src/components/home/home-copy.ts:217` | claims the platform may not make | كل اعتماد معروض هو اللي يذكره المعهد عن نفسه. ما نتحقق منه بشكل مستقل، ونوضح هذا في صفحة كل معهد. | register |
| `src/components/how-it-works/how-it-works-copy.ts:151` | visa | نوضح المستندات اللي يطلبها موعد التأشيرة عادةً، وتقدر تسجّل تاريخ موعدك. | register |
| `src/components/how-it-works/how-it-works-copy.ts:155` | visa; claims the platform may not make | نحن منصة مستقلة وليست جهة حكومية، ولا معهد ولا وكالة. ما نمنح التأشيرات ولا نصدر أي موافقات حكومية، وما نقدر نسرّع أي واحد منها. | register |
| `src/components/how-it-works/how-it-works-copy.ts:157` | claims the platform may not make | ما نتحقق من الاعتمادات. كل اعتماد يذكره المعهد عن نفسه، ونكتبه بهالشكل. | dialect |
| `src/components/how-it-works/how-it-works-copy.ts:158` | payment | ما نحجز رحلات ولا نستلم مدفوعات. بحث الرحلات تجريبي وهو يوضح هذا، والرسوم تدفعها للمعهد مباشرة. |  |
| `src/components/how-it-works/how-it-works-copy.ts:189` | visa | هل يقدر بريدج نولدج يطلّع لي التأشيرة؟ | dialect + register |
| `src/components/how-it-works/how-it-works-copy.ts:190` | visa | لا. التأشيرة تصدرها حكومة البلد اللي بتدرس فيه، وما فيه منصة تقدر تمنحها أو تسرّعها. اللي نسويه إننا نوضح لك المستندات اللي يطلبه… | register |
| `src/components/how-it-works/how-it-works-copy.ts:193` | claims the platform may not make | هل الاعتمادات موثّقة؟ |  |
| `src/components/journey/journey-copy.ts:157` | payment | أكّد استلام الدفعة |  |
| `src/components/journey/journey-copy.ts:166` | visa | موعد تأشيرة الطالب عادةً يطلب: جوازك، وخطاب القبول من المعهد، وإثبات السكن، وإثبات القدرة المالية. بريدج نولدج ما تحجز الموعد ولا… | register |
| `src/components/journey/journey-copy.ts:167` | visa | تاريخ الموعد (بعد ما تحجزه مع القنصلية) |  |
| `src/components/journey/journey-copy.ts:177` | visa | نسخة مطبوعة من خطاب القبول والتأشيرة |  |
| `src/components/journey/journey-copy.ts:212` | payment; claims the platform may not make | حسابات المعاهد في بريدج نولدج ما تم التحقق منها للحين. لا ترسل أي مبلغ أو بيانات بنكية بسبب رسالة هنا، وتأكد من أي تعليمات دفع مع… | dialect |
| `src/components/journey/journey-labels.ts:36` | visa | التأشيرة |  |
| `src/components/journey/journey-labels.ts:61` | visa | إرشادات عن المستندات اللي يحتاجها موعد التأشيرة عادةً. | register |
| `src/components/journey/journey-stage-copy.ts:74` | visa | التأشيرة |  |
| `src/components/journey/journey-stage-copy.ts:75` | visa | إرشادات عن المستندات اللي يحتاجها موعد التأشيرة. | register |
| `src/components/legal/legal-copy.ts:380` | privacy notice | آخر تحديث {} |  |
| `src/components/legal/legal-copy.ts:381` | privacy notice | في هذه الصفحة |  |
| `src/components/legal/legal-copy.ts:384` | privacy notice | إشعار الخصوصية |  |
| `src/components/legal/legal-copy.ts:386` | privacy notice | ما الذي تجمعه بريدج نولدج، ولماذا، ومن يقدر يطّلع عليه، وكيف تطلب تصحيح بياناتك أو حذفها. | dialect + register |
| `src/components/legal/legal-copy.ts:387` | privacy notice | قانوني |  |
| `src/components/legal/legal-copy.ts:388` | privacy notice | إشعار الخصوصية |  |
| `src/components/legal/legal-copy.ts:389` | privacy notice | نجمع فقط ما نحتاجه لتشغيل حسابك وطلبك، ونوضح هنا بالضبط ما هو. |  |
| `src/components/legal/legal-copy.ts:393` | privacy notice | ما الذي نجمعه |  |
| `src/components/legal/legal-copy.ts:395` | privacy notice | عند إنشاء حساب نطلب منك: |  |
| `src/components/legal/legal-copy.ts:398` | privacy notice | اسمك الأول واسم العائلة |  |
| `src/components/legal/legal-copy.ts:399` | privacy notice | بريدك الإلكتروني |  |
| `src/components/legal/legal-copy.ts:400` | privacy notice | كلمة مرور، ونحفظها فقط في صورة مشفّرة لا يمكن فكّها، ولا نحفظها كنص مقروء أبدًا |  |
| `src/components/legal/legal-copy.ts:401` | privacy notice | صفتك في الموقع: طالب، أو والد أو ولي أمر، أو ممثل معهد (حسابات المستشارين والوكالات موقوفة مؤقتاً، والحساب الموجود يحتفظ بما عنده) | dialect + spelling |
| `src/components/legal/legal-copy.ts:402` | privacy notice | لغتك، عربي أو إنجليزي |  |
| `src/components/legal/legal-copy.ts:403` | privacy notice | وإذا كنت ممثل معهد، المعهد الذي تقول إنك تمثله |  |
| `src/components/legal/legal-copy.ts:406` | privacy notice | وأثناء استخدامك للموقع نحتفظ أيضًا بـ: |  |
| `src/components/legal/legal-copy.ts:409` | privacy notice | المعاهد التي حفظتها |  |
| `src/components/legal/legal-copy.ts:410` | privacy notice | طلباتك: الدورة والتواريخ والسعر الذي عُرض عليك، وكل تغيير في حالة الطلب، والخطوات التي سجلتها في رحلتك | term collision |
| `src/components/legal/legal-copy.ts:411` | privacy notice | الرسائل التي ترسلها وتستقبلها بخصوص طلب |  |
| `src/components/legal/legal-copy.ts:412` | privacy notice | الروابط بين الحسابات: ولي أمر مرتبط بطالب (وأي رابط أنشأه وكيل قبل إيقاف حسابات الوكالات)، وهل وافق الطالب |  |
| `src/components/legal/legal-copy.ts:413` | privacy notice | سجل لكل تسجيل دخول: وصف مختصر لجهازك ووقت آخر استخدام، حتى تقدر تسجل الخروج من كل الأجهزة | register |
| `src/components/legal/legal-copy.ts:417` | privacy notice | ولحماية الحسابات نعدّ محاولات تسجيل الدخول والتسجيل مقابل بريدك الإلكتروني وعنوان شبكتك لفترة قصيرة. وسجل الأمان عندنا لا يحتفظ إ… | dialect |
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
| `src/components/legal/legal-copy.ts:454` | privacy notice | من يقدر يطّلع عليها | dialect + register |
| `src/components/legal/legal-copy.ts:458` | privacy notice | المعهد لا يرى الطلب إلا بعد تقديمه له، ولا يراه إلا المعاهد التي أُرسل إليها. |  |
| `src/components/legal/legal-copy.ts:459` | privacy notice | ولي الأمر لا يرى طلبات الطالب إلا بعد أن يوافق الطالب على الربط، وينقطع وصوله فور أن يلغي الطالب الربط. |  |
| `src/components/legal/legal-copy.ts:460` | privacy notice | حسابات الوكالات موقوفة مؤقتاً، فلا يقدر الوكيل أن يسجّل الدخول ولا يرى أي طلب. والرابط الذي أُنشئ قبل الإيقاف يبقى مسجّلاً ولا يم… | register + spelling |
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
| `src/components/legal/legal-copy.ts:504` | privacy notice | المستخدم المسجّل يقدر يرسل طلب حذف أو نسخة من صفحة طلبات الخصوصية المرتبطة في أسفل الموقع. ويحق لك أيضًا أن تقدّم شكوى إلى الجهة … | register |
| `src/components/legal/legal-copy.ts:510` | privacy notice | كيف نحميها |  |
| `src/components/legal/legal-copy.ts:514` | privacy notice | كلمات المرور تُحفظ في صورة مشفّرة لا يمكن فكّها. |  |
| `src/components/legal/legal-copy.ts:515` | privacy notice | كوكي تسجيل الدخول لا تقدر السكربتات تقرأه، ومحاولات الدخول محدودة. | register |
| `src/components/legal/legal-copy.ts:516` | privacy notice; claims the platform may not make | كل طلب نتحقق منه على خوادمنا حسب من يرسله، وإخفاء الزر وحده ما يُعتبر حماية. |  |
| `src/components/legal/legal-copy.ts:517` | privacy notice | تقدر تسجل الخروج من كل الأجهزة من حسابك. | register |
| `src/components/legal/legal-copy.ts:524` | privacy notice | تغييرات هذا الإشعار |  |
| `src/components/legal/legal-copy.ts:527` | privacy notice | إذا تغيّر هذا الإشعار نغيّر التاريخ في أعلاه. وإذا كان التغيير يؤثر على طريقة استخدامنا لبياناتك نوضح ذلك في الموقع قبل أن يسري. |  |
| `src/components/legal/legal-copy.ts:534` | terms of use | شروط الاستخدام |  |
| `src/components/legal/legal-copy.ts:536` | terms of use | شروط استخدام بريدج نولدج: ما هي المنصة وما ليست عليه، وما الذي نطلبه منك. |  |
| `src/components/legal/legal-copy.ts:537` | terms of use | قانوني |  |
| `src/components/legal/legal-copy.ts:538` | terms of use | شروط الاستخدام |  |
| `src/components/legal/legal-copy.ts:539` | terms of use | هذه الشروط هي الاتفاق بينك وبين بريدج نولدج عند استخدامك للموقع. نرجو قراءتها قبل إنشاء حساب. |  |
| `src/components/legal/legal-copy.ts:543` | terms of use | ما هي بريدج نولدج |  |
| `src/components/legal/legal-copy.ts:546` | terms of use | بريدج نولدج منصة مستقلة تقدر من خلالها تبحث عن معاهد اللغة الإنجليزية وتقارن بينها وتقدّم عليها وتتابع طلبك. | register |
| `src/components/legal/legal-copy.ts:549` | terms of use; visa; claims the platform may not make | نحن لسنا معهدًا ولا وكالة ولا جهة حكومية. لا نصدر تأشيرات ولا تصاريح إقامة ولا أي موافقة حكومية، ولا نقدر نسرّعها. وكل معهد يقرر … | register |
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
| `src/components/legal/legal-copy.ts:597` | terms of use | لا يقدر ولي الأمر أن يتصرف نيابة عن طالب إلا بعد أن يوافق الطالب على الربط. وللطالب أن يلغيه في أي وقت، وينتهي الوصول فورًا. | register |
| `src/components/legal/legal-copy.ts:603` | terms of use | كيف تستخدم الموقع |  |
| `src/components/legal/legal-copy.ts:605` | terms of use | نرجو ألا: |  |
| `src/components/legal/legal-copy.ts:608` | terms of use | تقدّم معلومات كاذبة أو تنتحل شخصية غيرك |  |
| `src/components/legal/legal-copy.ts:609` | terms of use | ترسل رسائل مسيئة أو مخالفة للنظام أو مضللة |  |
| `src/components/legal/legal-copy.ts:610` | terms of use | تحاول الوصول إلى حساب شخص آخر أو بياناته، أو تعطّل الموقع |  |
| `src/components/legal/legal-copy.ts:611` | terms of use | تجمع بيانات من الموقع بوسائل آلية |  |
| `src/components/legal/legal-copy.ts:615` | terms of use | قد نوقف أي حساب يخالف هذه الشروط. |  |
| `src/components/legal/legal-copy.ts:621` | terms of use | توفر الخدمة |  |
| `src/components/legal/legal-copy.ts:624` | terms of use | نعمل على إبقاء الموقع شغالًا، لكن لا نقدر نعد بأنه سيكون متاحًا دائمًا أو خاليًا من الأخطاء. المعلومات في الموقع للإرشاد، فتأكد م… | register |
| `src/components/legal/legal-copy.ts:630` | terms of use | إنهاء حسابك |  |
| `src/components/legal/legal-copy.ts:633` | terms of use | تقدر تتوقف عن استخدام الموقع في أي وقت وتطلب حذف بياناتك. وطريقة تعاملنا مع بياناتك موضحة في إشعار الخصوصية. | register |
| `src/components/legal/legal-copy.ts:639` | terms of use | تغييرات هذه الشروط |  |
| `src/components/legal/legal-copy.ts:642` | terms of use | إذا تغيّرت هذه الشروط نغيّر التاريخ في أعلاها. ومتابعتك لاستخدام الموقع بعد ذلك تعني قبولك للشروط الجديدة. |  |
| `src/components/legal/legal-copy.ts:649` | cookie notice | إشعار الكوكيز |  |
| `src/components/legal/legal-copy.ts:651` | cookie notice | الكوكيز اللي تضعها بريدج نولدج، وهي اثنتان فقط، ولماذا، ولكم من الوقت. لا توجد كوكيز تتبع أو إعلانات. | register |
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
| `src/components/legal/legal-copy.ts:696` | cookie notice | تقدر تحذف الكوكيز أو تمنعها من إعدادات متصفحك. سيظل الموقع يعمل، لكن سيتم تسجيل خروجك وترجع اللغة إلى الافتراضي في متصفحك. | register |
| `src/components/privacy/privacy-copy.ts:45` | privacy requests | طلبات الخصوصية |  |
| `src/components/privacy/privacy-copy.ts:46` | privacy requests | طلبات الخصوصية |  |
| `src/components/privacy/privacy-copy.ts:47` | privacy requests | اطلب نسخة من البيانات اللي نحتفظ بها عنك، أو اطلب منا حذفها. وسيظهر ردنا في هذه الصفحة. | register |
| `src/components/privacy/privacy-copy.ts:48` | privacy requests | نسخة من بياناتي |  |
| `src/components/privacy/privacy-copy.ts:49` | privacy requests | سنجهّز لك ما نحتفظ به عن حسابك وطلباتك. |  |
| `src/components/privacy/privacy-copy.ts:50` | privacy requests | اطلب نسخة |  |
| `src/components/privacy/privacy-copy.ts:51` | privacy requests | حذف بياناتي |  |
| `src/components/privacy/privacy-copy.ts:53` | privacy requests | سنحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح ما بقي ولماذا. ويبقى حسابك… | register |
| `src/components/privacy/privacy-copy.ts:54` | privacy requests | اطلب الحذف |  |
| `src/components/privacy/privacy-copy.ts:55` | privacy requests | حذف بياناتك؟ |  |
| `src/components/privacy/privacy-copy.ts:57` | privacy requests | راح نراجع طلبك ونحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح لك ما بقي و… | dialect + register |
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
| `src/components/privacy/privacy-copy.ts:73` | privacy requests | عندك طلب مفتوح من هذا النوع. | dialect |
| `src/components/privacy/privacy-copy.ts:74` | privacy requests | صار خطأ. حاول مرة ثانية. | register |
| `src/components/privacy/privacy-copy.ts:75` | privacy requests | ما قدرنا نوصل للخادم. تأكد من اتصالك. | register |
| `src/components/privacy/privacy-copy.ts:76` | privacy requests | اقرأ كيف نستخدم بياناتك |  |
| `src/components/support/support-copy.ts:110` | visa; payment; claims the platform may not make | هذا يحتاج شخص يشوفه. مواضيع مثل التأشيرات والدفع والاسترداد والشكاوى والضمانات يتولاها فريقنا، مو هذي الصفحة. | dialect |
| `src/components/support/support-copy.ts:122` | visa; claims the platform may not make | Bridge Knowledge مو جهة حكومية، وما نقدر نعتمد تأشيرات ولا نضمن مقعد. | dialect + register + English leftover |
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

<!-- prettier-ignore-end -->
