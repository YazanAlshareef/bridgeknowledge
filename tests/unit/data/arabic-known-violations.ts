/**
 * Arabic strings that break the style rules TODAY, found when the rules were
 * written and recorded here so that the test can pass while they are still in
 * the product. This is a debt list, not an approval: nothing on it is correct.
 *
 * The list may only SHRINK. `arabic-style.test.ts` fails when a string listed
 * here no longer breaks a rule (delete its line) and when any other string
 * starts to (fix the string, do not add it here). The step that rewrites the
 * Arabic copy deletes lines as it goes; when the list is empty, delete the
 * list and the test that reads it.
 *
 * Each entry is [file, text]. `text` is the string as the scanner reads it:
 * whitespace collapsed, and `{}` where a template literal inserts a value.
 * Matching strings in one file count once.
 */
export type KnownViolation = readonly [file: string, text: string];

export const KNOWN_STYLE_VIOLATIONS: readonly KnownViolation[] = [
  [
    "src/app/admin/claims/page.tsx",
    "الحساب ما بيشوف طلبات هذا المعهد، والمطالبة تطلع من هذي القائمة.",
  ],
  [
    "src/app/admin/claims/page.tsx",
    "الموافقة تخلي الحساب يشوف طلبات هذا المعهد ويرد عليها. وافق بس إذا المعهد نفسه أكّد إن الحساب تابع له.",
  ],
  ["src/app/admin/claims/page.tsx", "ترفض هذي المطالبة؟"],
  ["src/app/admin/claims/page.tsx", "تم رفض مطالبة {}."],
  ["src/app/admin/claims/page.tsx", "تمت الموافقة على مطالبة {}."],
  ["src/app/admin/claims/page.tsx", "توافق على هذي المطالبة؟"],
  [
    "src/app/admin/claims/page.tsx",
    "كل حساب هنا يقول إنه يمثّل المعهد المذكور. لا توافق إلا بعد ما تتأكد من المعهد نفسه، عن طريق موقعه أو مكتب القبول فيه، مو عن طريق الحساب. الموافقة تخلي الحساب يشوف طلبات المعهد ويرد عليها.",
  ],
  ["src/app/admin/claims/page.tsx", "ما فيه مطالبات بانتظار قرار."],
  ["src/app/admin/claims/page.tsx", "ما قدرنا نحفظ القرار. حاول مرة ثانية."],
  ["src/app/admin/claims/page.tsx", "مطالبات المعاهد"],
  ["src/app/applications/[id]/page.tsx", "السعر المعروض على المتقدّم"],
  ["src/app/applications/[id]/page.tsx", "رحلتك"],
  [
    "src/app/applications/[id]/page.tsx",
    "هذا السعر اللي انعرض على المتقدّم وقت ما قدّم. أي تغيير بعدها في سعر الدورة ما يغيّر اللي انعرض عليه.",
  ],
  [
    "src/app/applications/[id]/page.tsx",
    "هذا السعر اللي انعرض عليك وقت ما قدّمت. أي تغيير بعدها في أسعار المعهد ما يغيّر اللي انعرض عليك.",
  ],
  [
    "src/app/dev/design-system/overlay-demos.tsx",
    "الأصل يتجاهل الإغلاق. الزر تحت يقفل العنصر بشكل مباشر (نموذج بطريقة النافذة)، والنافذة ترجع تنفتح. الهروب والخلفية ما يسوون شي، وزر إلغاء يشيلها.",
  ],
  ["src/app/dev/design-system/overlay-demos.tsx", "ما انحفظ. جرّب مرة ثانية."],
  ["src/app/dev/design-system/overlay-demos.tsx", "هذي النافذة ترفض الإغلاق"],
  [
    "src/app/dev/design-system/overlay-demos.tsx",
    "يبقى المعهد في الدليل. تقدر تحفظه مرة ثانية.",
  ],
  [
    "src/app/dev/design-system/page.tsx",
    "بريدج نولدج منصة تساعدك تلقى معاهد اللغة الإنجليزية وتقارن بينها. ما نصدر تأشيرات ولا موافقات.",
  ],
  ["src/app/dev/design-system/page.tsx", "جرّب تشيل أحد الفلاتر."],
  ["src/app/dev/design-system/page.tsx", "لا. كل صف ينفتح وينقفل لحاله."],
  ["src/app/dev/design-system/page.tsx", "ما فيه معاهد مطابقة للحين"],
  ["src/app/dev/design-system/page.tsx", "هل تنفتح لحالها؟"],
  ["src/app/dev/design-system/page.tsx", "هل ينفتح صف واحد بس؟"],
  [
    "src/app/school/page.tsx",
    "إذا تشوف إن فيه خطأ، تواصل مع مكتب القبول في المعهد نفسه واطلب منهم يتواصلون مع بريدج نولدج.",
  ],
  ["src/app/school/page.tsx", "انرسل العرض"],
  [
    "src/app/school/page.tsx",
    "حسابات المعاهد تنربط بالمعهد وقت التسجيل. أنشئ حساب جديد، واختر “أنا أمثّل معهد”، وحدد معهدك.",
  ],
  [
    "src/app/school/page.tsx",
    "قبل ما يقدر حساب المعهد يشوف الطلبات أو يرد عليها، بريدج نولدج تتأكد إنه فعلًا تابع للمعهد. بتظهر لك الطلبات هنا أول ما تنقبل مطالبتك.",
  ],
  ["src/app/school/page.tsx", "ما انقبلت"],
  ["src/app/school/page.tsx", "ما فيه طلبات للحين."],
  ["src/app/school/page.tsx", "هذا الحساب مو مربوط بمعهد"],
  ["src/components/admin/agents/agents-copy.ts", "{} تنفيذات"],
  ["src/components/admin/agents/agents-copy.ts", "{} موافقات بانتظار شخص"],
  ["src/components/admin/agents/agents-copy.ts", "{} وكلاء متوقفون مؤقتًا"],
  ["src/components/admin/agents/agents-copy.ts", "آخر تشغيل فشل عند {} وكلاء"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "أدوات التحكم تأثر على الشغل الجديد. الشغل اللي قبله الوكيل من قبل يخلصه بنفسه أو يؤكد إيقافه: ما فيه شي هنا يوقفه من الخارج.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "أعد المحاولة الحين"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "إجراءات حساسة طلب الوكيل ينفذها. ما يصير شي لين يقرر شخص، والخادم يتأكد مرة ثانية لما الوكيل يحاول ينفذ.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "إذا ما بدأ يتلغى الحين. وإذا بدأ فهذا طلب بس: الوكيل لازم يؤكد، وأي إجراء بدأ ما يتراجع عنه.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ابحث في كل تنفيذ بلّغ عنه وكيل. الفلاتر في العنوان، فتقدر تشارك البحث.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "الأحداث تظهر هنا لما الوكيل يبلّغ عنها أو لما مسؤول يغيّر شي في وكيل.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "الأدوات اللي يقدر يستخدمها"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "الأنظمة اللي تعتمد عليها الوكلاء. «إعداداته موجودة» معناها بس إن الإعدادات موجودة. ما نعتبر النظام موثّقًا إلا بعد ما ينجح فحص حقيقي، ولمدة أسبوع بس.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "الأنظمة اللي يحتاجها"],
  ["src/components/admin/agents/agents-copy.ts", "الإلغاء ما انأكّد"],
  ["src/components/admin/agents/agents-copy.ts", "الحين"],
  ["src/components/admin/agents/agents-copy.ts", "الخطوة الجاية"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "المحاولة الفاشلة تبقى كما هي. تنضاف محاولة جديدة ينتظرها الوكيل.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "الوكلاء تحت هم السجل المخطط له. كل وكيل يبقى «مخطط له» لين يتصل نظام تشغيل حقيقي ويبدأ يرسل تقاريره، فلوحة هادية هي الصورة الصحيحة. النشاط يظهر هنا بس إذا الوكيل أبلغ عنه.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "الوكيل بيعرف إن الإجراء انرفض وما بينفذه.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "الوكيل بيقدر ينفذ هذا الإجراء مرة وحدة. راجع وش بيسوي قبل ما توافق.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "انضافت محاولة جديدة."],
  [
    "src/components/admin/agents/agents-copy.ts",
    "تم الإيقاف المؤقت. ما كان عنده شي يشتغل وما يقبل مهام جديدة.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "تم الاستئناف. يقبل مهام مرة ثانية.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "تم التعطيل للمهام الجديدة. الشغل اللي قبله من قبل ما زال يشتغل: هذا ما يوقفه.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "تم التفعيل مرة ثانية."],
  [
    "src/components/admin/agents/agents-copy.ts",
    "تم الرفض. الوكيل ما بينفذ الإجراء.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "تمت الموافقة. الوكيل يقدر ينفذ الإجراء مرة وحدة.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "جرّب مرة ثانية"],
  ["src/components/admin/agents/agents-copy.ts", "خدمة ثانية"],
  ["src/components/admin/agents/agents-copy.ts", "شغّل فحص"],
  ["src/components/admin/agents/agents-copy.ts", "طلب الإلغاء انرسل من قبل."],
  [
    "src/components/admin/agents/agents-copy.ts",
    "طُلب الإلغاء. الوكيل ما أكّده، فممكن يكون ما زال يشتغل.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "طُلب الإلغاء. الوكيل ما وقف للحين، لازم يؤكد.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "طُلب الإيقاف المؤقت ولم يتأكد بعد. الشغل ما زال يشتغل وبيخلص بنفسه. بيظهر الوكيل متوقفًا لما يخلص.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "غير مشغّل. ما فيه نظام تشغيل مربوط.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "قديمة وما تنفع للموافقة. تقدر ترفضها.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "كل إجراء حساس يحتاج موافقة مهما كانت إعدادات الوكيل. هذي اللي يقدر يوصلها هذا الوكيل.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "كل وكيل ذكاء اصطناعي في المنصة، وش يسوي الحين، وايش يحتاج شخص. اللي تشوفه هنا هو اللي أبلغ عنه الوكلاء فعلًا. ما فيه شي تجريبي.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "لا شي"],
  ["src/components/admin/agents/agents-copy.ts", "ما انرسل أي تقرير للحين."],
  ["src/components/admin/agents/agents-copy.ts", "ما انطلبت موافقات."],
  ["src/components/admin/agents/agents-copy.ts", "ما انفحص"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما بلّغ أي وكيل عن تنفيذ للحين.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما بيقبل مهام جديدة لين تفعّله مرة ثانية. الشغل اللي قبله من قبل ما يوقفه هذا.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما بيقبل مهام جديدة. إذا فيه شغل يشتغل الحين، الإيقاف يكون «مطلوب» بس وينأكّد لما يخلص الشغل. ما نقدر نوقفه من هنا.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه إخفاقات مسجّلة."],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه تقرير من فترة"],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه تنبيهات."],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه تنفيذ يطابق."],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه شي يحتاج انتباه."],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه شي يشتغل."],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه للحين"],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه مهمة تشتغل."],
  ["src/components/admin/agents/agents-copy.ts", "ما فيه موافقات بالانتظار."],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما فيه وكيل ذكاء اصطناعي متصل للحين",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما قدرنا نحفظ القرار. ما تغيّر أي شي. حاول مرة ثانية.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "ما قدرنا نحمّل غرفة التحكم"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما قدرنا نشغّل الفحص. ما تغيّر شي. جرّب مرة ثانية.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما قدرنا نقرأ البيانات، فنعرض لك لا شي بدل معلومات قديمة. ما تغيّر أي شي. جرّب بعد شوي.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما قدرنا ننفذ هذا. ما تغيّر أي شي. حاول مرة ثانية.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما يقبل مهام: هو مخطط له أو قيد التطوير وما عنده نظام تشغيل.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "ما ينتظر شي"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "مخطط له أو قيد التطوير أو معطّل: ما فيه شي مربوط",
  ],
  ["src/components/admin/agents/agents-copy.ts", "مطالبات المعاهد"],
  ["src/components/admin/agents/agents-copy.ts", "موافقة وحدة بانتظار شخص"],
  ["src/components/admin/agents/agents-copy.ts", "موثّق، لكن مو حديثًا"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "هذا التنفيذ مسجّل «يشتغل» لكن ما بلّغ من فترة. ممكن توقف بدون ما يقول.",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "هذا تصريح وليس اتصالًا. ما فيه شي هنا متصل إلا إذا الحالة تقول كذا.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "وش يسوي الحين"],
  ["src/components/admin/agents/agents-copy.ts", "يخليه يقبل مهام مرة ثانية."],
  ["src/components/admin/agents/agents-copy.ts", "يرجّع حالته السابقة."],
  ["src/components/admin/agents/agents-copy.ts", "يشتغل"],
  ["src/components/admin/agents/agents-copy.ts", "يشتغل الحين"],
  ["src/components/admin/agents/agents-copy.ts", "يشتغل على"],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "إذا ضاع جوالك، كل رمز من هذي الرموز يخليك تدخل مرة وحدة بدل رمز المصادقة. تظهر لك الحين فقط.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "استخدم هذي الصفحة مرة وحدة، عشان تحوّل حساب سجّلته في الموقع إلى أول مشرف. تتوقف عن العمل أول ما يجهّز هذا المشرف تطبيق المصادقة. إذا انقطع الإعداد، اكتب نفس البيانات مرة ثانية خلال 24 ساعة وكمّل.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "اطبعها أو احفظها في تطبيق لإدارة كلمات المرور. أي أحد عنده رمز وكلمة مرورك يقدر يدخل باسمك.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "اكتب الرمز المكوّن من 6 أرقام اللي يظهره التطبيق لبريدج نولدج، وبعدين اضغط تأكيد.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "الرمز غير صحيح. تأكد من التطبيق وحاول مرة ثانية.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "تم تجهيز المصادقة. انتظر لين يظهر التطبيق رمز جديد (الرمز اللي استخدمته للتو ما يشتغل مرة ثانية)، وبعدين سجّل دخولك بكلمة المرور وهذا الرمز.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "حسابات المشرفين تحتاج خطوة ثانية عند كل دخول. جهّز تطبيق مصادقة على جوالك الحين. ياخذ دقيقتين تقريباً.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "حسابات الوكالات موقوفة مؤقتاً. تواصل مع الدعم لمعرفة المزيد.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "حسابك الحين مشرف. الخطوة الجاية تجهيز تطبيق المصادقة، وبعدها تسجّل دخولك من جديد.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "خلّ هذا المفتاح سرّي. أي أحد يملكه يقدر يصنع رموزك. يظهر في هذه الصفحة فقط.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "دخول المشرفين غير متاح حالياً. تواصل مع صاحب الموقع.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "راجع اللي كتبته وحاول مرة ثانية.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "رمز الإعداد اللي عطاك إياه صاحب الموقع.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "رموز خاطئة كثيرة. انتظر من 10 دقائق إلى ساعة وحاول مرة ثانية.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "شكله مثل \u2066abcde-fghjk-mnpqr-stuvw\u2069",
  ],
  ["src/components/admin/auth/admin-auth-copy.ts", "صار خطأ، حاول مرة ثانية."],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "عشان تجهّز تطبيق المصادقة، اكتب رمز التسجيل اللي انعطاك لما صار حسابك مشرف. ينتهي بعد 24 ساعة ويتوقف أول ما يكتمل الإعداد. إذا انقطعت، نفس الرمز يشتغل مرة ثانية لين ذاك الوقت.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "في التطبيق، أضف حساب واختر إدخال المفتاح يدوياً. اكتب المفتاح اللي تحت، واختر النوع المرتبط بالوقت.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "فيه تطبيق مصادقة مجهّز لهذا الحساب. ادخل برمز منه.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "ما قدرنا ننسخ. حدّد الرموز وانسخها بيدك.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "ما قدرنا نوصل للخادم. تأكد من اتصالك.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "محاولات دخول كثيرة. انتظر من 15 دقيقة إلى ساعة وحاول مرة ثانية.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "محاولات كثيرة. انتظر شوي وحاول مرة ثانية.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "هذا الرمز انستخدم للتو. انتظر لين يظهر التطبيق رمز جديد.",
  ],
  ["src/components/admin/auth/admin-auth-copy.ts", "هذي الصفحة غير متاحة."],
  [
    "src/components/admin/runtime/runtime-copy.ts",
    "استخدام النموذج اليوم (UTC)",
  ],
  ["src/components/admin/runtime/runtime-copy.ts", "شغّل الآن"],
  ["src/components/admin/runtime/runtime-copy.ts", "شوهدت {n} مرة، آخرها"],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "أسئلة اختار العملاء يرسلونها للموظفين. كل طلب يقرأه صاحبه والمشرفون بس.",
  ],
  ["src/components/admin/support/admin-support-copy.ts", "أو من وين جات"],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "اللي قررت Bridge Knowledge إنه صحيح. المقالة تنعرض للعملاء بس إذا وثّقها شخص، ولها مصدر، وعليها «عام». تعديل نص مقالة موثّقة يرجعها مسودة.",
  ],
  ["src/components/admin/support/admin-support-copy.ts", "داخلي (للموظفين بس)"],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "عام (ممكن ينعرض للعملاء)",
  ],
  ["src/components/admin/support/admin-support-copy.ts", "لمن تنعرض"],
  ["src/components/admin/support/admin-support-copy.ts", "ما فيه طلبات دعم."],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "ما فيه مقالات للحين.",
  ],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "ما قدرنا نحفظ. ما تغيّر شي. جرّب مرة ثانية.",
  ],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "ما قدرنا نحفظ. ما تغيّر شي. راجع الحقول وجرّب مرة ثانية.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "{}: دوراته ما تغطي المدة اللي طلبتها.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "{}: عمرك خارج اللي تقبله دوراته.",
  ],
  ["src/components/advisor/advisor-copy.ts", "أعلى مبلغ تبي تدفعه (رقم صحيح)"],
  ["src/components/advisor/advisor-copy.ts", "أي نوع دورة تبي؟"],
  [
    "src/components/advisor/advisor-copy.ts",
    "اختياري. مواعيد البداية مو في الكتالوج، فما نقدر نطابقها.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "اختياري. نقرأه بس عشان نعرف إذا تحتاج شخص يساعدك. ما ينحفظ.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "الاعتمادات اللي يذكرها المعهد (ما نتحقق منها)",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "المستشار ما قدر يجاوب. ما تغيّر شي. جرّب مرة ثانية.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "المستشار مطفي حاليًا. تقدر تبحث في كل المعاهد.",
  ],
  ["src/components/advisor/advisor-copy.ts", "المستشار مو متاح للحين."],
  [
    "src/components/advisor/advisor-copy.ts",
    "المستشار موقّف مؤقتًا. تقدر تبحث في كل المعاهد.",
  ],
  ["src/components/advisor/advisor-copy.ts", "بدون {} برضو ما فيه معهد."],
  ["src/components/advisor/advisor-copy.ts", "بدون {}: {} معاهد."],
  [
    "src/components/advisor/advisor-copy.ts",
    "بعض الإجابات مو صحيحة. راجعها وجرّب مرة ثانية.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "تم إيقاف هذا الطلب. جرّب مرة ثانية.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "جاوب على اللي تقدر عليه. المستشار يشوف بس المعاهد والدورات المنشورة في Bridge Knowledge ويوضح ليش كل واحد يناسبك. ما يقدّم عنك ولا يحجز ولا يوعدك بمقعد.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "جزء مما كتبته يحتاج شخص مو المستشار: التأشيرات والدفع والاسترداد والشكاوى والضمانات وحالة الطلب. تواصل معنا عشان يساعدك شخص.",
  ],
  ["src/components/advisor/advisor-copy.ts", "دوّر على معهد مع المستشار"],
  ["src/components/advisor/advisor-copy.ts", "شوف المعهد"],
  ["src/components/advisor/advisor-copy.ts", "صياغة تجريبية، مو نموذج حقيقي."],
  [
    "src/components/advisor/advisor-copy.ts",
    "طلبات كثيرة. انتظر دقائق وجرّب مرة ثانية.",
  ],
  ["src/components/advisor/advisor-copy.ts", "عنده دورات تغطي {} أسبوع"],
  ["src/components/advisor/advisor-copy.ts", "في أي بلد تبي تدرس؟"],
  [
    "src/components/advisor/advisor-copy.ts",
    "في الأسبوع، بالعملة اللي تختارها. ما نحوّل شي.",
  ],
  ["src/components/advisor/advisor-copy.ts", "في البلد اللي اخترته"],
  ["src/components/advisor/advisor-copy.ts", "فيه شي ثاني لازم نعرفه؟"],
  ["src/components/advisor/advisor-copy.ts", "قل لنا على الأقل وين تبي تدرس."],
  [
    "src/components/advisor/advisor-copy.ts",
    "قل لنا وش تحتاج، ونرشّح لك معاهد",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "كم أعلى مبلغ تبي تدفعه، وبأي عملة؟",
  ],
  ["src/components/advisor/advisor-copy.ts", "للحين مو متأكد"],
  ["src/components/advisor/advisor-copy.ts", "ليش ممكن يناسبك"],
  ["src/components/advisor/advisor-copy.ts", "ما ذكر شي"],
  [
    "src/components/advisor/advisor-copy.ts",
    "ما فيه شي في الكتالوج يطابق كل إجاباتك. هذا اللي يغيّر النتيجة:",
  ],
  ["src/components/advisor/advisor-copy.ts", "ما فيه معهد يناسب كل هذا"],
  [
    "src/components/advisor/advisor-copy.ts",
    "ما فيه نموذج ذكاء اصطناعي متصل، فهذا الملخص مبني مباشرة من الكتالوج.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "ما قدرنا نستخدم نموذج الذكاء الاصطناعي الحين، فنعرض الملخص البسيط.",
  ],
  ["src/components/advisor/advisor-copy.ts", "متى تبي تبدأ؟"],
  ["src/components/advisor/advisor-copy.ts", "مستواك في الإنجليزي الحين"],
  [
    "src/components/advisor/advisor-copy.ts",
    "مواعيد البداية والمقاعد المتبقية مو في الكتالوج. اسأل المعهد قبل ما تقرر.",
  ],
  ["src/components/advisor/advisor-copy.ts", "نحتاج شوي معلومات عشان نبدأ"],
  [
    "src/components/advisor/advisor-copy.ts",
    "نقارن ميزانيتك بس بالمعاهد اللي تحاسب بنفس العملة. ما نحوّل الفلوس.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "هذي معاهد معروضة في Bridge Knowledge. العرض مو توصية من جهة رسمية، وما نتحقق مما تذكره المعاهد عن نفسها.",
  ],
  ["src/components/advisor/advisor-copy.ts", "وش مستواك في الإنجليزي الحين؟"],
  ["src/components/advisor/advisor-copy.ts", "وش يغطي السعر"],
  ["src/components/advisor/advisor-copy.ts", "وين تبي تدرس؟"],
  ["src/components/advisor/advisor-copy.ts", "يقدّم نوع الدورة اللي اخترته"],
  [
    "src/components/agents/AgentLinks.tsx",
    "اطلب من الطالب يسمح لك تمثّله. أول ما يقبل، تقدر تبدأ طلبات باسمه من صفحة أي معهد. وتشوف بس الطلبات اللي بدأتها أنت، مو باقي طلباته.",
  ],
  [
    "src/components/agents/AgentLinks.tsx",
    "المستشار أو الوكالة يقدر يطلب يمثّلك. إذا قبلت، يقدر يبدأ طلبات باسمك ويتابع الطلبات اللي بدأها. وتقدر تشيله متى ما تبي، وما يقدر يشوفها بعدها.",
  ],
  [
    "src/components/agents/AgentLinks.tsx",
    "حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق.",
  ],
  ["src/components/agents/AgentLinks.tsx", "شيل الربط"],
  ["src/components/agents/AgentLinks.tsx", "ما زبطت، حاول مرة ثانية."],
  ["src/components/agents/AgentLinks.tsx", "ما فيه ربط للحين."],
  ["src/components/agents/AgentLinks.tsx", "يبي يمثّلك"],
  [
    "src/components/auth/auth-copy.ts",
    "أنشئ حسابك في بريدج نولدج عشان تحفظ المعاهد وتتابع طلبك.",
  ],
  ["src/components/auth/auth-copy.ts", "اختر المعهد اللي تمثّله."],
  [
    "src/components/auth/auth-copy.ts",
    "المعاهد اللي تحفظها تظل في حسابك، وتقارن بينها بعدين.",
  ],
  ["src/components/auth/auth-copy.ts", "المعاهد اللي حفظتها، جاهزة للمقارنة."],
  [
    "src/components/auth/auth-copy.ts",
    "تحتاج حساب عشان تحفظ المعاهد وتبدأ طلبك. التصفح ما يحتاج حساب.",
  ],
  [
    "src/components/auth/auth-copy.ts",
    "تعذّر إرسال النموذج. حدّث الصفحة وحاول مرة ثانية.",
  ],
  ["src/components/auth/auth-copy.ts", "صار خطأ، حاول مرة ثانية."],
  ["src/components/auth/auth-copy.ts", "طلباتك، ووين وصل كل واحد منها."],
  ["src/components/auth/auth-copy.ts", "عندك حساب؟"],
  [
    "src/components/auth/auth-copy.ts",
    "فيه حساب مسجّل بهذا البريد الإلكتروني.",
  ],
  [
    "src/components/auth/auth-copy.ts",
    "قبل ما تشوف الطلبات، بريدج نولدج تتأكد من المعهد إن هذا الحساب تابع له. وزملاؤك في نفس المعهد يقدرون يسجّلون ويطالبون فيه بعد.",
  ],
  ["src/components/auth/auth-copy.ts", "كيف تشتغل بريدج نولدج"],
  ["src/components/auth/auth-copy.ts", "ليش الحساب؟"],
  ["src/components/auth/auth-copy.ts", "ما عندك حساب؟"],
  ["src/components/auth/auth-copy.ts", "ما قدرنا نوصل للخادم. تأكد من اتصالك."],
  [
    "src/components/auth/auth-copy.ts",
    "محاولات كثيرة. انتظر شوي وحاول مرة ثانية.",
  ],
  ["src/components/auth/auth-copy.ts", "مين اللي يسجّل؟"],
  [
    "src/components/auth/auth-copy.ts",
    "نجمع بس اللي يحتاجه الطلب. بريدج نولدج منصة مستقلة وليست جهة حكومية، فهي لا تمنح التأشيرات ولا تصدر أي موافقات حكومية.",
  ],
  ["src/components/auth/SchoolPicker.tsx", "ما زبط البحث، حاول مرة ثانية."],
  ["src/components/auth/SchoolPicker.tsx", "ما لقينا معهد معروض بهالاسم."],
  ["src/components/dashboard/dashboard-copy.ts", "{} قدّم قبول مشروط"],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "استخدم زر الحفظ في صفحة المعهد عشان يظهر هنا.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "افتح الطلب عشان تشوف الرحلة والرسائل.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "افتح الطلب وراجع العرض، وبعدها اقبله عشان تكمّل.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "افتح الطلب وراسل المعهد عن اللي يحتاجه.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "افتح الطلب وكمّل المراحل الجاية: إرشادات التأشيرة والسكن والرحلة.",
  ],
  ["src/components/dashboard/dashboard-copy.ts", "الطلاب اللي تمثّلهم"],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "المعهد بيأكد القبول لما تكتمل الشروط. شوف الطلب ورسائله عشان تعرف المطلوب.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "المعهد يراجع الطلب. القرار يظهر في الطلب، وما فيه تنبيهات بالإيميل للحين.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "الوكيل يقدّم بس عن طالب وافق عليه. أرسل طلب من القسم اللي تحت.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "تبدأه بدقيقة، وتقدر تخليه مسودة.",
  ],
  ["src/components/dashboard/dashboard-copy.ts", "خطوتك الجاية"],
  ["src/components/dashboard/dashboard-copy.ts", "دوّر على معهد"],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "دوّر على معهد وابدأ الطلب لولدك أو بنتك بعد ما يتربط حسابهم، ما ياخذ إلا دقيقة.",
  ],
  ["src/components/dashboard/dashboard-copy.ts", "دوّر على معهد وابدأ طلبك"],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "دوّر على معهد وابدأ طلبك، ما ياخذ إلا دقيقة.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "دوّر على معهد وقدّم عن طالب مربوط معك",
  ],
  ["src/components/dashboard/dashboard-copy.ts", "شوف الطلب"],
  ["src/components/dashboard/dashboard-copy.ts", "فيه طلب ينتظر ردك"],
  ["src/components/dashboard/dashboard-copy.ts", "كمّل"],
  ["src/components/dashboard/dashboard-copy.ts", "كمّل الرحلة مع {}"],
  ["src/components/dashboard/dashboard-copy.ts", "كمّل رحلتك مع {}"],
  ["src/components/dashboard/dashboard-copy.ts", "ما حفظت شي للحين"],
  ["src/components/dashboard/dashboard-copy.ts", "ما عندك طلبات للحين"],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "مستشار أو وكالة طلب يمثّلك. اقبله أو ارفضه من القسم اللي تحت.",
  ],
  ["src/components/dashboard/dashboard-copy.ts", "مسجّل الدخول {}."],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "ولي أمرك طلب يربط حسابه بحسابك. اقبله أو ارفضه من القسم اللي تحت.",
  ],
  [
    "src/components/discovery/compare-copy.ts",
    "احفظ معهدين على الأقل، وبتلقاهم هنا جنب بعض.",
  ],
  [
    "src/components/discovery/compare-copy.ts",
    "حفظت معهد واحد. احفظ معهد ثاني عشان تقارن بينهم.",
  ],
  ["src/components/discovery/compare-copy.ts", "قارن المعاهد اللي حفظتها"],
  [
    "src/components/discovery/compare-copy.ts",
    "كل سعر معروض بعملة المعهد نفسه وما نحوّله، فقارن الأسعار بس لما تكون العملة نفسها.",
  ],
  ["src/components/discovery/compare-copy.ts", "ما حفظت أي معهد للحين"],
  ["src/components/discovery/compare-copy.ts", "ما فيه حد للعمر"],
  [
    "src/components/discovery/course-copy.ts",
    "اختر عدد أسابيع ضمن المدة اللي فوق عشان يظهر الإجمالي.",
  ],
  [
    "src/components/discovery/course-copy.ts",
    "اكتب عدد أسابيع صحيح عشان تكمل.",
  ],
  [
    "src/components/discovery/course-copy.ts",
    "اكتب عدد الأسابيع عشان يظهر الإجمالي.",
  ],
  ["src/components/discovery/course-copy.ts", "تُدفع مرة وحدة"],
  ["src/components/discovery/course-copy.ts", "دورات ثانية في هذا المعهد"],
  ["src/components/discovery/course-copy.ts", "رسوم التسجيل، تُدفع مرة وحدة"],
  [
    "src/components/discovery/course-copy.ts",
    "شوف خيارات السكن اللي يعرضها المعهد",
  ],
  ["src/components/discovery/course-copy.ts", "قدّم على هذي الدورة"],
  [
    "src/components/discovery/course-copy.ts",
    "ما نقدر نعرض سعر لهذي الدورة حاليًا. اختر دورة ثانية.",
  ],
  ["src/components/discovery/course-copy.ts", "مدة هذي الدورة {}."],
  [
    "src/components/discovery/course-copy.ts",
    "يُدفع للمعهد، وما ينضاف على الإجمالي.",
  ],
  ["src/components/discovery/school-copy.ts", "{} خيار سكن"],
  ["src/components/discovery/school-copy.ts", "{} خيارًا"],
  ["src/components/discovery/school-copy.ts", "{} خيارات"],
  ["src/components/discovery/school-copy.ts", "{} خيارات سكن"],
  [
    "src/components/discovery/school-copy.ts",
    "{}{}. {} بالأسعار اللي ينشرها المعهد.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "الأسعار وتفاصيل الدورات يقدّمها المعهد نفسه وممكن تتغير. بريدج نولدج منصة مستقلة: ما تتحقق من الاعتمادات، وما تصدر تأشيرات ولا موافقات حكومية.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "الإجمالي كبير وما نقدر نسجّله. اختر عدد أسابيع أقل.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "السعر اللي تشوفه ينحفظ وقت تقديم طلبك، وأي تغيير بعدها في الأسعار ما يأثر عليه.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "انتهت جلستك. سجّل دخولك من جديد عشان تبدأ طلبك.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "بدء الطلب متاح لحسابات الطلاب وأولياء الأمور. حسابات المعاهد ما تقدر تقدّم من هنا.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "تغيّر السعر من وقت ما فتحت الصفحة. الإجمالي الجديد ظاهر قدامك، راجعه وقدّم مرة ثانية.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "راجع الدورة وعدد الأسابيع وجرّب مرة ثانية.",
  ],
  ["src/components/discovery/school-copy.ts", "رسوم التسجيل {}، مرة وحدة"],
  ["src/components/discovery/school-copy.ts", "شوف الدورة"],
  [
    "src/components/discovery/school-copy.ts",
    "عشان تقدّم عن طالب، اطلب منه من لوحتك يسمح لك تمثّله، وبعد ما يوافق ارجع هنا.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "لكل دورة صفحتها، فيها السعر حسب عدد الأسابيع اللي تختارها، ومنها تقدّم.",
  ],
  ["src/components/discovery/school-copy.ts", "ما فيه دورات معروضة حاليًا."],
  [
    "src/components/discovery/school-copy.ts",
    "ما فيه دورات معروضة لهذا المعهد للحين.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "ما قدرنا نبدأ الطلب. جرّب مرة ثانية بعد شوي.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "ما قدرنا نوصل للخادم. تأكد من اتصالك بالإنترنت.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "محاولات كثيرة. انتظر شوي وجرّب مرة ثانية.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "مدة هذي الدورة {} أو أكثر. اختر مدة مناسبة.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "مدة هذي الدورة {}. اختر هذي المدة.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "مدة هذي الدورة من {} إلى {}. اختر مدة ضمن هذا النطاق.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "هذا الحساب ما يقدر يقدّم هنا. تأكد من الشخص اللي تقدّم عنه.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "هذي الدورة أو السكن ما عاد معروض. حدّث الصفحة.",
  ],
  ["src/components/discovery/search-copy.ts", "» عشان تشوف {}"],
  ["src/components/discovery/search-copy.ts", "اختر عملة عشان تحدد السعر."],
  [
    "src/components/discovery/search-copy.ts",
    "اختر عملة عشان ترتّب حسب السعر.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "اختر عملة عشان تفلتر حسب السعر.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "ارجع بعد شوي. ما فيه شي مخفي بسبب فلتر.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "الترتيب حسب السعر بـ {}، ويعرض المعاهد اللي تسعّر بـ {} فقط. المبالغ ما تتحوّل بين العملات.",
  ],
  ["src/components/discovery/search-copy.ts", "بالعملة اللي فوق."],
  [
    "src/components/discovery/search-copy.ts",
    "تمت الإزالة من المعاهد المحفوظة، مع الدورات اللي حفظتها فيه",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "جرّب تشيل فلتر، أو أعد ضبطها كلها عشان تشوف كل المعاهد.",
  ],
  ["src/components/discovery/search-copy.ts", "حتى {} سنة"],
  ["src/components/discovery/search-copy.ts", "دوّر على معهد"],
  ["src/components/discovery/search-copy.ts", "سجّل دخولك عشان تحفظ {}"],
  ["src/components/discovery/search-copy.ts", "شوف المعهد"],
  ["src/components/discovery/search-copy.ts", "شيل «"],
  [
    "src/components/discovery/search-copy.ts",
    "كل معهد هنا معروض مع الاعتمادات والأسعار اللي ينشرها. الاعتمادات يذكرها المعهد نفسه، ونحن ما نتحقق منها.",
  ],
  ["src/components/discovery/search-copy.ts", "ما فيه معاهد تطابق هذي الفلاتر"],
  ["src/components/discovery/search-copy.ts", "ما فيه معاهد معروضة للحين"],
  ["src/components/discovery/search-copy.ts", "ما قدرنا ننفذ هذا البحث"],
  ["src/components/discovery/search-copy.ts", "من {} إلى {} سنة"],
  ["src/components/discovery/search-copy.ts", "من {} سنة"],
  [
    "src/components/discovery/search-copy.ts",
    "مو متأكد وش تغيّر؟ اسأل المستشار",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "نوع الدورة هذا مو من الخيارات المتاحة. اختر من القائمة.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "هذا الترتيب مو من الخيارات المتاحة. اختر ترتيب من فوق النتائج.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "هذا المستوى مو من الخيارات المتاحة. اختر من A1 إلى C2.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "يعرض المعاهد اللي تسعّر بهذي العملة. مطلوبة لتحديد السعر أو للترتيب حسب السعر.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "يعرض المعاهد اللي فيها دورة تقدر تلتحق فيها بهذا المستوى.",
  ],
  [
    "src/components/family/FamilyLinks.tsx",
    "اربط حسابك بحساب ولدك أو بنتك كطالب. أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم.",
  ],
  [
    "src/components/family/FamilyLinks.tsx",
    "حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق.",
  ],
  ["src/components/family/FamilyLinks.tsx", "شيل الربط"],
  ["src/components/family/FamilyLinks.tsx", "ما زبطت، حاول مرة ثانية."],
  ["src/components/family/FamilyLinks.tsx", "ما فيه ربط للحين."],
  [
    "src/components/family/FamilyLinks.tsx",
    "ولي أمرك يقدر يطلب يربط حسابه بحسابك. إذا قبلت، يقدر يشوف طلباتك ويقدّم عنك. وتقدر تشيل الربط متى ما تبي.",
  ],
  ["src/components/family/FamilyLinks.tsx", "يبي يربط حسابه بحسابك"],
  [
    "src/components/home/finder-copy.ts",
    "أعلى مبلغ تبي تدفعه لأسبوع دراسة، بالعملة اللي يتعامل فيها المعهد. تقدر تتخطى هالسؤال.",
  ],
  [
    "src/components/home/finder-copy.ts",
    "اختر العملة اللي يتعامل فيها هالمبلغ.",
  ],
  [
    "src/components/home/finder-copy.ts",
    "اكتب رقم بدون كسور، مثل 300، أو خلّه فاضي.",
  ],
  [
    "src/components/home/finder-copy.ts",
    "جاوب على اللي تعرفه وتخطَّ الباقي. إجاباتك تتحول لفلاتر في البحث عن المعاهد. ما ينحفظ منها شي، وما تحتاج حساب.",
  ],
  ["src/components/home/finder-copy.ts", "كم مدة الدراسة اللي تبيها؟"],
  ["src/components/home/finder-copy.ts", "للحين ما قررت"],
  ["src/components/home/finder-copy.ts", "وش تبي تدرس؟"],
  ["src/components/home/finder-copy.ts", "وين تبي تدرس؟"],
  [
    "src/components/home/home-copy.ts",
    "أصعب جزء على أغلب العوائل هو كل اللي بين القبول وأول يوم دراسة. هذي المراحل اللي يتابعها معك بريدج نولدج.",
  ],
  [
    "src/components/home/home-copy.ts",
    "أنشئ حسابك عشان تحفظ المعاهد وتقدّم طلبك. التصفح ما يحتاج حساب.",
  ],
  [
    "src/components/home/home-copy.ts",
    "اختر دولة وشوف بعض معاهدها. كل سعر معروض بالعملة اللي يتعامل فيها المعهد نفسه.",
  ],
  ["src/components/home/home-copy.ts", "اختر نوع الدورة اللي يناسبك"],
  [
    "src/components/home/home-copy.ts",
    "تدريب منظم للوصول لدرجة الآيلتس اللي تستهدفها.",
  ],
  ["src/components/home/home-copy.ts", "جاهز تبدأ؟"],
  [
    "src/components/home/home-copy.ts",
    "ساعات أكثر في الأسبوع عشان تتقدم أسرع.",
  ],
  ["src/components/home/home-copy.ts", "شوف كل معاهد {} ({})"],
  [
    "src/components/home/home-copy.ts",
    "طلبك يوصل مباشرة للوحة المعهد، وهم اللي يراجعوه وينقلوه للخطوة الجاية.",
  ],
  [
    "src/components/home/home-copy.ts",
    "فلتر حسب الوجهة ونوع الدورة، ورتّب حسب السعر، واحفظ المعاهد اللي تعجبك، وبعدها قارن بينها في جدول واحد.",
  ],
  [
    "src/components/home/home-copy.ts",
    "كل اعتماد معروض هو اللي يذكره المعهد عن نفسه. ما نتحقق منه بشكل مستقل، ونوضح هذا في صفحة كل معهد.",
  ],
  [
    "src/components/home/home-copy.ts",
    "كل سعر معروض بالعملة اللي يتعامل فيها المعهد فعلًا، بدون تحويل ولا تقدير.",
  ],
  [
    "src/components/home/home-copy.ts",
    "كل معهد يحدد الدورات اللي يقدمها. اختر النوع وتطلع لك بس المعاهد اللي فعلًا تقدمه.",
  ],
  ["src/components/home/home-copy.ts", "ليش تختار بريدج نولدج؟"],
  ["src/components/home/home-copy.ts", "وين تبي تدرس الإنجليزي؟"],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "أول ما يوافق الطالب، تقدر تبدأ طلبات باسمه من صفحة أي معهد.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "اطلب من الطالب يسمح لك تمثّله، بالبريد الإلكتروني حقه.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "الطالب يقدر يشيل الربط متى ما يبي، وتنقطع صلاحيتك على طلباته فورًا.",
  ],
  ["src/components/how-it-works/how-it-works-copy.ts", "اللي ما نسويه"],
  ["src/components/how-it-works/how-it-works-copy.ts", "اللي نسويه"],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "المراحل اللي نتابعها معك",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "بريدج نولدج تساعدك تقارن بين معاهد اللغة الإنجليزية، وتقدّم طلبك، وتتابع كل مرحلة بعده. هذي الصفحة توضح وش يعني هذا، ووش ما يعنيه.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "تشوف بس الطلبات اللي بدأتها أنت، مو باقي طلباته. ولما يشيلك الطالب، تنقطع صلاحيتك على هذي الطلبات فورًا.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "طلبك يوصل للوحة المعهد نفسه. ولما يراجعه أو يرسل لك عرض أو يطلب مستندات، تتغير حالة الطلب في صفحتك، وكل خطوة تنحفظ بتاريخها.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "كل معهد يسعّر بالعملة اللي يتعامل فيها، وما نحوّل ولا نقدّر أي مبلغ. ولما تقدّم، السعر اللي ينعرض لك ينحفظ مع طلبك، فلو غيّر المعهد أسعاره بعدين ما يتغير اللي قيل لك.",
  ],
  ["src/components/how-it-works/how-it-works-copy.ts", "كيف نشتغل"],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "لا هذا ولا ذاك. هي منصة مستقلة تقارن فيها بين المعاهد المعروضة وتقدّم لها مباشرة، والمعهد اللي تقدّم له هو اللي يراجع طلبك بنفسه.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "لا. التأشيرة تصدرها حكومة البلد اللي بتدرس فيه، وما فيه منصة تقدر تمنحها أو تسرّعها. اللي نسويه إننا نوضح لك المستندات اللي يطلبها الموعد عادةً، ونخليك تتابع موعدك مع طلبك.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "ليش الأسعار بعملات مختلفة؟",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "ما نتحقق من الاعتمادات. كل اعتماد يذكره المعهد عن نفسه، ونكتبه بهالشكل.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "ما نحدد الأسعار ولا نغيّرها. كل سعر هو سعر المعهد نفسه، بالعملة اللي يتعامل فيها، وما نحوّله لعملة ثانية.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "ما يبدأ الربط إلا لما يوافق الطالب. بعدها تشوف طلباته وتقدر تقدّم عنه.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "ما يتربط ولي أمر بحساب طالب إلا إذا وافق الطالب. وقبلها ما يشوف أي شي عنه. وحسابات المستشارين والوكالات موقوفة مؤقتاً.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "منصة تساعدك في قرار بهالحجم لازم تكون واضحة في حدودها.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "مو من طرفنا. كل اعتماد في صفحة المعهد هو اللي يذكره المعهد عن نفسه، ونكتبه بهالشكل. إذا الاعتماد مهم في قرارك، تأكد منه عند الجهة المانحة.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "نحن منصة مستقلة وليست جهة حكومية، ولا معهد ولا وكالة. ما نمنح التأشيرات ولا نصدر أي موافقات حكومية، وما نقدر نسرّع أي واحد منها.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "نعرض المعاهد والدورات بالتفاصيل والأسعار اللي ينشرها كل معهد.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "نعم، ولي الأمر يقدر يسوي حساب ويبدأ الطلب، أو يربط حسابه بحساب الطالب نفسه. بس لازم الطالب يوافق على الربط أول.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "نوصّل طلبك للوحة المعهد نفسه، وهو اللي يراجعه ويقرر.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "نوضح المستندات اللي يطلبها موعد التأشيرة عادةً، وتقدر تسجّل تاريخ موعدك.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "هذي المراحل اللي تسجّلها صفحة طلبك، من اختيار المعهد إلى بداية دراستك. بعضها تسجّله أنت بنفسك، وبعضها يتحرك لما يقرر المعهد.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "هل يقدر بريدج نولدج يطلّع لي التأشيرة؟",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "هل يقدر ولي الأمر يقدّم عن ولده أو بنته؟",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "وتقدر بعد تبدأ طلب من حسابك مباشرة، بدون ربط.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "وش تسوي بريدج نولدج ووش ما تسويه",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "وش تسوي بريدج نولدج ووش ما تسويه، ومراحل الطلب، وكيف يتربط ولي الأمر بحساب الطالب.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "وش يصير بعد ما أرسل طلبي؟",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "{} بيشوف رسائلك بعد ما ترسل الطلب. قبلها تظل عندك بس.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "{} بيشوف رسالتك أول ما يفتح طلبك. ما فيه تنبيهات بالإيميل للحين.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "أرسلت رسائل كثيرة بوقت قصير. انتظر كم دقيقة.",
  ],
  ["src/components/journey/journey-copy.ts", "أكّد هذي الرحلة (تجريبي)"],
  ["src/components/journey/journey-copy.ts", "إيه، كمّل"],
  ["src/components/journey/journey-copy.ts", "المتقدّم"],
  [
    "src/components/journey/journey-copy.ts",
    "المتقدّم بيشوف رسالتك أول ما يفتح طلبه. ما فيه تنبيهات بالإيميل للحين.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "المتقدّم يسجّل هذي الخطوة بنفسه. قراراتك ممكن تفتحها، لكن هو اللي يكملها.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "انرسل العرض، بانتظار موافقة المتقدّم.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "حسابات المعاهد في بريدج نولدج ما تم التحقق منها للحين. لا ترسل أي مبلغ أو بيانات بنكية بسبب رسالة هنا، وتأكد من أي تعليمات دفع مع المعهد عن طريق موقعه الرسمي.",
  ],
  ["src/components/journey/journey-copy.ts", "راسل المتقدّم"],
  ["src/components/journey/journey-copy.ts", "سجّل الطالب كمنتظم"],
  ["src/components/journey/journey-copy.ts", "فيه شي تبي تسجله؟ (اختياري)"],
  ["src/components/journey/journey-copy.ts", "قدّم قبول مشروط"],
  [
    "src/components/journey/journey-copy.ts",
    "قيد المراجعة، ما فيه قرار للحين.",
  ],
  ["src/components/journey/journey-copy.ts", "كل شي جاهز"],
  ["src/components/journey/journey-copy.ts", "كل شي جاهز."],
  ["src/components/journey/journey-copy.ts", "لا، خلّه"],
  [
    "src/components/journey/journey-copy.ts",
    "ما فيه أي شركة طيران مربوطة. الرحلات والمواعيد والأسعار هنا للتوضيح بس. احجز رحلتك الحقيقية مع شركة الطيران أو وكيل سفر، وبعدها سجّلها هنا.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "ما فيه رسائل للحين. اسأل {} عن أي شي يخص هذا الطلب.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "ما فيه رسائل للحين. الرسالة اللي ترسلها هنا توصل للمتقدّم.",
  ],
  ["src/components/journey/journey-copy.ts", "ما قدرنا نرسل الرسالة."],
  [
    "src/components/journey/journey-copy.ts",
    "ما قدرنا نرسل الرسالة. تأكد من اتصالك.",
  ],
  ["src/components/journey/journey-copy.ts", "ما قدرنا نسوي هذا التغيير."],
  [
    "src/components/journey/journey-copy.ts",
    "ما قدرنا نوصل للخادم. تأكد من اتصالك.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "مبلغ كافي بالعملة المحلية لأول كم يوم",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "متأكد تبي ترفض الطلب؟ المتقدّم بيشوف القرار.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "متأكد تبي تسحب الطلب؟ ما تقدر تتراجع بعدها.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "متأكد تبي تسحب العرض؟ المتقدّم بيشوف القرار.",
  ],
  ["src/components/journey/journey-copy.ts", "مسافر من"],
  [
    "src/components/journey/journey-copy.ts",
    "موعد تأشيرة الطالب عادةً يطلب: جوازك، وخطاب القبول من المعهد، وإثبات السكن، وإثبات القدرة المالية. بريدج نولدج ما تحجز الموعد ولا تصدر التأشيرة، هذا شغل القنصلية المختصة.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "هذي المرحلة تنفتح بعد ما تأكد وصولك.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "وصلك قبول مشروط. المعهد بيأكد القبول لما تكتمل الشروط.",
  ],
  [
    "src/components/journey/journey-labels.ts",
    "إرشادات عن المستندات اللي يحتاجها موعد التأشيرة عادةً.",
  ],
  ["src/components/journey/journey-labels.ts", "انرسل"],
  ["src/components/journey/journey-labels.ts", "تم تقديم قبول مشروط"],
  [
    "src/components/journey/journey-labels.ts",
    "دوّر على رحلات توضيحية وسجّل اختيارك.",
  ],
  [
    "src/components/journey/journey-labels.ts",
    "قائمة باللي تحمله وتتأكد منه قبل ما تسافر.",
  ],
  ["src/components/journey/journey-labels.ts", "لقيت المعهد والدورة."],
  ["src/components/journey/journey-labels.ts", "ما انقبل"],
  ["src/components/journey/journey-labels.ts", "مسودة، ما انرسلت"],
  [
    "src/components/journey/journey-stage-copy.ts",
    "أكّد وصولك، واكتب ملاحظة لأي شي تبي تتذكره.",
  ],
  [
    "src/components/journey/journey-stage-copy.ts",
    "إرشادات عن المستندات اللي يحتاجها موعد التأشيرة.",
  ],
  [
    "src/components/journey/journey-stage-copy.ts",
    "اختر من خيارات السكن اللي يوفرها المعهد نفسه.",
  ],
  [
    "src/components/journey/journey-stage-copy.ts",
    "تابع قرار المعهد والخطوة اللي يطلبها منك بعده.",
  ],
  [
    "src/components/journey/journey-stage-copy.ts",
    "سجّل تفاصيل سفرك عشان تتوافق مع موعد وصولك.",
  ],
  [
    "src/components/journey/journey-stage-copy.ts",
    "قائمة بكل شي تحتاج تجهزه وتتأكد منه قبل ما تسافر.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "الكوكيز اللي تضعها بريدج نولدج، وهي اثنتان فقط، ولماذا، ولكم من الوقت. لا توجد كوكيز تتبع أو إعلانات.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "المستخدم المسجّل يقدر يرسل طلب حذف أو نسخة من صفحة طلبات الخصوصية المرتبطة في أسفل الموقع. ويحق لك أيضًا أن تقدّم شكوى إلى الجهة التي تشرف على حماية البيانات في بلدك.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "بريدج نولدج منصة مستقلة تقدر من خلالها تبحث عن معاهد اللغة الإنجليزية وتقارن بينها وتقدّم عليها وتتابع طلبك.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "تقدر تتوقف عن استخدام الموقع في أي وقت وتطلب حذف بياناتك. وطريقة تعاملنا مع بياناتك موضحة في إشعار الخصوصية.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "تقدر تحذف الكوكيز أو تمنعها من إعدادات متصفحك. سيظل الموقع يعمل، لكن سيتم تسجيل خروجك وترجع اللغة إلى الافتراضي في متصفحك.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "تقدر تسجل الخروج من كل الأجهزة من حسابك.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "حسابات الوكالات موقوفة مؤقتاً، فلا يقدر الوكيل أن يسجّل الدخول ولا يرى أي طلب. والرابط الذي أُنشئ قبل الإيقاف يبقى مسجّلاً ولا يمنح أي وصول.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "سجل لكل تسجيل دخول: وصف مختصر لجهازك ووقت آخر استخدام، حتى تقدر تسجل الخروج من كل الأجهزة",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "صفتك في الموقع: طالب، أو والد أو ولي أمر، أو ممثل معهد (حسابات المستشارين والوكالات موقوفة مؤقتاً، والحساب الموجود يحتفظ بما عنده)",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "طلباتك: الدورة والتواريخ والسعر الذي عُرض عليك، وكل تغيير في حالة الطلب، والخطوات التي سجلتها في رحلتك",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "كوكي تسجيل الدخول لا تقدر السكربتات تقرأه، ومحاولات الدخول محدودة.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "لا يقدر ولي الأمر أن يتصرف نيابة عن طالب إلا بعد أن يوافق الطالب على الربط. وللطالب أن يلغيه في أي وقت، وينتهي الوصول فورًا.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "ما الذي تجمعه بريدج نولدج، ولماذا، ومن يقدر يطّلع عليه، وكيف تطلب تصحيح بياناتك أو حذفها.",
  ],
  ["src/components/legal/legal-copy.ts", "من يقدر يطّلع عليها"],
  [
    "src/components/legal/legal-copy.ts",
    "نحن لسنا معهدًا ولا وكالة ولا جهة حكومية. لا نصدر تأشيرات ولا تصاريح إقامة ولا أي موافقة حكومية، ولا نقدر نسرّعها. وكل معهد يقرر في الطلبات المقدمة إليه بنفسه.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "نعمل على إبقاء الموقع شغالًا، لكن لا نقدر نعد بأنه سيكون متاحًا دائمًا أو خاليًا من الأخطاء. المعلومات في الموقع للإرشاد، فتأكد من أي أمر مهم مع المعهد. ولا يوجد في هذه الشروط ما يحدّ من حقوقك بموجب النظام.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "ولحماية الحسابات نعدّ محاولات تسجيل الدخول والتسجيل مقابل بريدك الإلكتروني وعنوان شبكتك لفترة قصيرة. وسجل الأمان عندنا لا يحتفظ إلا برمز قصير مشفّر للحساب أو العنوان، ولا يحتفظ بالعنوان أو البريد نفسه.",
  ],
  ["src/components/privacy/privacy-copy.ts", "استلمناه ولسه ما رددنا عليه"],
  [
    "src/components/privacy/privacy-copy.ts",
    "اطلب نسخة من البيانات اللي نحتفظ بها عنك، أو اطلب منا حذفها. وسيظهر ردنا في هذه الصفحة.",
  ],
  [
    "src/components/privacy/privacy-copy.ts",
    "راح نراجع طلبك ونحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح لك ما بقي ولماذا. ويبقى حسابك شغالًا إلى أن نرد عليك. وبعد تنفيذ الحذف ما نقدر نرجّع بياناتك.",
  ],
  [
    "src/components/privacy/privacy-copy.ts",
    "سنحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح ما بقي ولماذا. ويبقى حسابك شغالًا إلى أن نرد عليك.",
  ],
  ["src/components/privacy/privacy-copy.ts", "صار خطأ. حاول مرة ثانية."],
  ["src/components/privacy/privacy-copy.ts", "عندك طلب مفتوح من هذا النوع."],
  [
    "src/components/privacy/privacy-copy.ts",
    "ما قدرنا نوصل للخادم. تأكد من اتصالك.",
  ],
  [
    "src/components/support/support-copy.ts",
    "Bridge Knowledge مو جهة حكومية، وما نقدر نعتمد تأشيرات ولا نضمن مقعد.",
  ],
  [
    "src/components/support/support-copy.ts",
    "أسئلة كثيرة. انتظر دقائق وجرّب مرة ثانية.",
  ],
  ["src/components/support/support-copy.ts", "إجابات الدعم مطفية حاليًا."],
  ["src/components/support/support-copy.ts", "إجابات الدعم مو متاحة للحين."],
  ["src/components/support/support-copy.ts", "إجابات الدعم موقّفة مؤقتًا."],
  ["src/components/support/support-copy.ts", "اكتب شوي أكثر عشان نقدر نساعدك."],
  ["src/components/support/support-copy.ts", "تبي تقدّم شكوى بدلًا من ذلك؟"],
  [
    "src/components/support/support-copy.ts",
    "تم إيقاف هذا الطلب. جرّب مرة ثانية.",
  ],
  [
    "src/components/support/support-copy.ts",
    "تم الإرسال. رقمك المرجعي {}. بيطّلع عليه شخص.",
  ],
  ["src/components/support/support-copy.ts", "سجّل دخولك عشان تشوف طلبك."],
  [
    "src/components/support/support-copy.ts",
    "عشان ترسل هذا لفريقنا تحتاج حساب.",
  ],
  [
    "src/components/support/support-copy.ts",
    "ما قدرنا نجاوب من المعلومات اللي راجعناها.",
  ],
  [
    "src/components/support/support-copy.ts",
    "ما قدرنا نجاوب. ما تغيّر شي. جرّب مرة ثانية.",
  ],
  [
    "src/components/support/support-copy.ts",
    "ما قدرنا نرسله. ما انحفظ شي. جرّب مرة ثانية.",
  ],
  ["src/components/support/support-copy.ts", "ما لقينا هذا الطلب في حسابك."],
  ["src/components/support/support-copy.ts", "مو عن طلب"],
  [
    "src/components/support/support-copy.ts",
    "نجاوبك من مقالات راجعها فريقنا، ومن طلبك أنت إذا اخترته. إذا ما قدرنا نجاوب نقول لك، وتقدر ترسل السؤال لفريقنا.",
  ],
  [
    "src/components/support/support-copy.ts",
    "هذا يحتاج شخص يشوفه. مواضيع مثل التأشيرات والدفع والاسترداد والشكاوى والضمانات يتولاها فريقنا، مو هذي الصفحة.",
  ],
  [
    "src/components/support/support-copy.ts",
    "هذا يرسل سؤالك، وطلبك إذا اخترته، لموظفينا عشان يساعدونك.",
  ],
  ["src/components/ui/error-notice.tsx", "جرّب مرة ثانية"],
  ["src/components/ui/error-notice.tsx", "صار خلل من عندنا"],
  [
    "src/components/ui/error-notice.tsx",
    "ما قدرنا نفتح هالصفحة، والمشكلة من جهتنا مو منك. جرّب مرة ثانية بعد شوي.",
  ],
  ["src/components/ui/error-state.tsx", "صار خلل"],
  ["src/components/ui/error-state.tsx", "ما قدرنا نحمّل هذا. جرّب مرة ثانية."],
  ["src/components/ui/site-copy.ts", "دوّر على معهد مع المستشار"],
  [
    "src/components/ui/site-copy.ts",
    "قارن بين معاهد اللغة الإنجليزية، وقدّم طلبك، وتابع رحلتك كاملة من أول بحث إلى أول يوم دراسة.",
  ],
  ["src/components/ui/site-copy.ts", "كيف نشتغل"],
  ["src/components/ui/site-copy.ts", "ما لقينا هالصفحة"],
  ["src/components/ui/site-copy.ts", "مطالبات المعاهد"],
  [
    "src/components/ui/site-copy.ts",
    "ممكن الرابط قديم أو فيه خطأ في العنوان. تقدر تبحث عن معهد أو ترجع للصفحة الرئيسية.",
  ],
  ["src/server/domain/ai-agents.ts", "غير مبني. أي شي فيه فلوس يحتاج موافقة."],
  [
    "src/server/domain/ai-agents.ts",
    "مقالات موثّقة يقدر وكيل الدعم يقتبس منها. تحتاج مقالة عامة موثّقة وحدة على الأقل.",
  ],
  [
    "src/server/domain/student-care.ts",
    "مرحباً، لاحظنا أن مرحلة «{}» متوقفة. هل يمكننا مساعدتك في معرفة ما ينقص؟",
  ],
  [
    "src/server/domain/student-care.ts",
    "مرحباً، نتابع معك بخصوص «{}». هل هناك ما يحتاج إلى مساعدة؟",
  ],
  [
    "src/server/services/sales-advisor.service.ts",
    "{} معاهد في الكتالوج تناسب اللي قلته لنا.",
  ],
  ["src/server/services/sales-advisor.service.ts", "عنده دورات تغطي {} أسبوع"],
  ["src/server/services/sales-advisor.service.ts", "في البلد اللي اخترته"],
  ["src/server/services/sales-advisor.service.ts", "ليش ممكن يناسبك"],
  [
    "src/server/services/sales-advisor.service.ts",
    "ما عنده حد أدنى لمستوى الإنجليزي",
  ],
  [
    "src/server/services/sales-advisor.service.ts",
    "معهد واحد في الكتالوج يناسب اللي قلته لنا.",
  ],
  [
    "src/server/services/sales-advisor.service.ts",
    "يقدّم نوع الدورة اللي طلبته",
  ],
];
