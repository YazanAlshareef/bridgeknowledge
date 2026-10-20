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
  ["src/app/admin/claims/page.tsx", "ترفض هذي المطالبة؟"],
  ["src/app/admin/claims/page.tsx", "تم رفض مطالبة {}."],
  ["src/app/admin/claims/page.tsx", "تمت الموافقة على مطالبة {}."],
  ["src/app/admin/claims/page.tsx", "توافق على هذي المطالبة؟"],
  ["src/app/admin/claims/page.tsx", "جاري الحفظ…"],
  [
    "src/app/admin/claims/page.tsx",
    "كل حساب هنا يقول إنه يمثّل المعهد المذكور. لا توافق إلا بعد ما تتأكد من المعهد نفسه، عن طريق موقعه أو مكتب القبول فيه، مو عن طريق الحساب. الموافقة تخلي الحساب يشوف طلبات المعهد ويرد عليها.",
  ],
  ["src/app/admin/claims/page.tsx", "ما فيه مطالبات بانتظار قرار."],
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
    "src/app/dev/design-system/page.tsx",
    "بريدج نولدج منصة تساعدك تلقى معاهد اللغة الإنجليزية وتقارن بينها. ما نصدر تأشيرات ولا موافقات.",
  ],
  ["src/app/dev/design-system/page.tsx", "جرّب تشيل أحد الفلاتر."],
  ["src/app/dev/design-system/page.tsx", "لا. كل صف ينفتح وينقفل لحاله."],
  ["src/app/dev/design-system/page.tsx", "ما فيه معاهد مطابقة للحين"],
  ["src/app/dev/design-system/page.tsx", "نعم، لما يكون للمجموعة اسم."],
  ["src/app/dev/design-system/page.tsx", "هل تنفتح لحالها؟"],
  ["src/app/dev/design-system/page.tsx", "هل ينفتح صف واحد بس؟"],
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
    "الأحداث تظهر هنا لما الوكيل يبلّغ عنها أو لما مسؤول يغيّر شي في وكيل.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "الإلغاء ما انأكّد"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "التنفيذات تظهر هنا لما وكيل متصل يسجّل مهمة.",
  ],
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
    "تم الرفض. الوكيل ما بينفذ الإجراء.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "جاري التحديث…"],
  ["src/components/admin/agents/agents-copy.ts", "جاري الحفظ…"],
  ["src/components/admin/agents/agents-copy.ts", "جاري الفحص…"],
  ["src/components/admin/agents/agents-copy.ts", "طلب الإلغاء انرسل من قبل."],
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
  ["src/components/admin/agents/agents-copy.ts", "ما فيه للحين"],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما فيه وكيل ذكاء اصطناعي متصل للحين",
  ],
  [
    "src/components/admin/agents/agents-copy.ts",
    "ما قدرنا نقرأ البيانات، فنعرض لك لا شي بدل معلومات قديمة. ما تغيّر أي شي. جرّب بعد شوي.",
  ],
  ["src/components/admin/agents/agents-copy.ts", "مطالبات المعاهد"],
  ["src/components/admin/agents/agents-copy.ts", "موثّق، لكن مو حديثًا"],
  ["src/components/admin/agents/agents-copy.ts", "وش يسوي الحين"],
  ["src/components/admin/agents/agents-copy.ts", "يرجّع حالته السابقة."],
  ["src/components/admin/agents/agents-copy.ts", "يشتغل الحين"],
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
    "عشان تجهّز تطبيق المصادقة، اكتب رمز التسجيل اللي انعطاك لما صار حسابك مشرف. ينتهي بعد 24 ساعة ويتوقف أول ما يكتمل الإعداد. إذا انقطعت، نفس الرمز يشتغل مرة ثانية لين ذاك الوقت.",
  ],
  [
    "src/components/admin/auth/admin-auth-copy.ts",
    "في التطبيق، أضف حساب واختر إدخال المفتاح يدوياً. اكتب المفتاح اللي تحت، واختر النوع المرتبط بالوقت.",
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
  ["src/components/admin/runtime/runtime-copy.ts", "شوهدت {n} مرة، آخرها"],
  ["src/components/admin/support/admin-support-copy.ts", "أو من وين جات"],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "اللي قررت Bridge Knowledge إنه صحيح. المقالة تنعرض للعملاء بس إذا وثّقها شخص، ولها مصدر، وعليها «عام». تعديل نص مقالة موثّقة يرجعها مسودة.",
  ],
  ["src/components/admin/support/admin-support-copy.ts", "جاري الحفظ…"],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "عام (ممكن ينعرض للعملاء)",
  ],
  ["src/components/admin/support/admin-support-copy.ts", "لمن تنعرض"],
  [
    "src/components/admin/support/admin-support-copy.ts",
    "ما فيه مقالات للحين.",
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
  ["src/components/advisor/advisor-copy.ts", "اكتب رقم صحيح واختر العملة."],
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
  ["src/components/advisor/advisor-copy.ts", "جاري البحث…"],
  [
    "src/components/advisor/advisor-copy.ts",
    "جاوب على اللي تقدر عليه. المستشار يشوف بس المعاهد والدورات المنشورة في Bridge Knowledge ويوضح ليش كل واحد يناسبك. ما يقدّم عنك ولا يحجز ولا يوعدك بمقعد.",
  ],
  [
    "src/components/advisor/advisor-copy.ts",
    "جزء مما كتبته يحتاج شخص مو المستشار: التأشيرات والدفع والاسترداد والشكاوى والضمانات وحالة الطلب. تواصل معنا عشان يساعدك شخص.",
  ],
  ["src/components/advisor/advisor-copy.ts", "دوّر على معهد مع المستشار"],
  ["src/components/advisor/advisor-copy.ts", "صياغة تجريبية، مو نموذج حقيقي."],
  ["src/components/advisor/advisor-copy.ts", "عنده دورات تغطي {} أسبوع"],
  ["src/components/advisor/advisor-copy.ts", "في أي بلد تبي تدرس؟"],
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
    "هذي معاهد معروضة في Bridge Knowledge. العرض مو توصية من جهة رسمية، وما نتحقق مما تذكره المعاهد عن نفسها.",
  ],
  ["src/components/advisor/advisor-copy.ts", "وش مستواك في الإنجليزي الحين؟"],
  ["src/components/advisor/advisor-copy.ts", "وش يغطي السعر"],
  ["src/components/advisor/advisor-copy.ts", "وين تبي تدرس؟"],
  [
    "src/components/agents/AgentLinks.tsx",
    "اطلب من الطالب يسمح لك تمثّله. أول ما يقبل، تقدر تبدأ طلبات باسمه من صفحة أي معهد. وتشوف بس الطلبات اللي بدأتها أنت، مو باقي طلباته.",
  ],
  [
    "src/components/agents/AgentLinks.tsx",
    "المستشار أو الوكالة يقدر يطلب يمثّلك. إذا قبلت، يقدر يبدأ طلبات باسمك ويتابع الطلبات اللي بدأها. وتقدر تشيله متى ما تبي، وما يقدر يشوفها بعدها.",
  ],
  ["src/components/agents/AgentLinks.tsx", "جاري الإرسال…"],
  [
    "src/components/agents/AgentLinks.tsx",
    "حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق.",
  ],
  ["src/components/agents/AgentLinks.tsx", "شيل الربط"],
  ["src/components/agents/AgentLinks.tsx", "ما زبطت، حاول مرة ثانية."],
  ["src/components/agents/AgentLinks.tsx", "ما فيه ربط للحين."],
  ["src/components/agents/AgentLinks.tsx", "يبي يمثّلك"],
  [
    "src/components/application/application-copy.ts",
    "الإجمالي وقت ما بدأت الطلب",
  ],
  ["src/components/auth/auth-copy.ts", "أنشئ حساب"],
  [
    "src/components/auth/auth-copy.ts",
    "المعاهد اللي تحفظها تظل في حسابك، وتقارن بينها بعدين.",
  ],
  ["src/components/auth/auth-copy.ts", "طلباتك، ووين وصل كل واحد منها."],
  [
    "src/components/auth/auth-copy.ts",
    "علّم على المربع للموافقة قبل إنشاء الحساب.",
  ],
  [
    "src/components/auth/auth-copy.ts",
    "على الأقل 10 أحرف. كم كلمة عادية تتذكرها أفضل من كلمة قصيرة فيها رموز.",
  ],
  [
    "src/components/auth/auth-copy.ts",
    "قبل ما تشوف الطلبات، بريدج نولدج تتأكد من المعهد إن هذا الحساب تابع له. وزملاؤك في نفس المعهد يقدرون يسجّلون ويطالبون فيه بعد.",
  ],
  ["src/components/auth/auth-copy.ts", "ليش الحساب؟"],
  [
    "src/components/auth/auth-copy.ts",
    "محاولات كثيرة. انتظر شوي وحاول مرة ثانية.",
  ],
  ["src/components/auth/auth-copy.ts", "مين اللي يسجّل؟"],
  ["src/components/auth/SchoolPicker.tsx", "جاري البحث…"],
  ["src/components/auth/SchoolPicker.tsx", "ما زبط البحث، حاول مرة ثانية."],
  ["src/components/auth/SchoolPicker.tsx", "ما لقينا معهد معروض بهالاسم."],
  ["src/components/dashboard/dashboard-copy.ts", "{} قدّم قبول مشروط"],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "أول ما يوافق الطالب إنك تمثّله، افتح صفحة أي معهد واختاره من «التقديم عن».",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "افتح الطلب وكمّل المراحل الجاية: إرشادات التأشيرة والسكن والرحلة.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "المسودة محفوظة هنا، والمعهد ما يشوفها إلا لما ترسلها.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "المعهد بيأكد القبول لما تكتمل الشروط. شوف الطلب ورسائله عشان تعرف المطلوب.",
  ],
  [
    "src/components/dashboard/dashboard-copy.ts",
    "المعهد يراجع الطلب. القرار يظهر في الطلب، وما فيه تنبيهات بالإيميل للحين.",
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
  ["src/components/dashboard/dashboard-copy.ts", "كمّل رحلتك مع {}"],
  ["src/components/dashboard/dashboard-copy.ts", "ما حفظت شي للحين"],
  ["src/components/dashboard/dashboard-copy.ts", "ما عندك طلبات للحين"],
  ["src/components/dashboard/dashboard-copy.ts", "مسجّل الدخول {}."],
  [
    "src/components/discovery/compare-copy.ts",
    "احفظ معهدين على الأقل، وبتلقاهم هنا جنب بعض.",
  ],
  [
    "src/components/discovery/compare-copy.ts",
    "كل سعر معروض بعملة المعهد نفسه وما نحوّله، فقارن الأسعار بس لما تكون العملة نفسها.",
  ],
  ["src/components/discovery/compare-copy.ts", "ما حفظت أي معهد للحين"],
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
    "السعر اللي تشوفه ينحفظ وقت تقديم طلبك، وأي تغيير بعدها في الأسعار ما يأثر عليه.",
  ],
  [
    "src/components/discovery/school-copy.ts",
    "تغيّر السعر من وقت ما فتحت الصفحة. الإجمالي الجديد ظاهر قدامك، راجعه وقدّم مرة ثانية.",
  ],
  ["src/components/discovery/school-copy.ts", "جاري الإرسال…"],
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
    "هذي الدورة أو السكن ما عاد معروض. حدّث الصفحة.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "ارجع بعد شوي. ما فيه شي مخفي بسبب فلتر.",
  ],
  ["src/components/discovery/search-copy.ts", "اكتب رقم صحيح من 1 إلى {}."],
  [
    "src/components/discovery/search-copy.ts",
    "اكتب مبلغ من 1 إلى {}، بحد أقصى {} {}.",
  ],
  [
    "src/components/discovery/search-copy.ts",
    "جرّب تشيل فلتر، أو أعد ضبطها كلها عشان تشوف كل المعاهد.",
  ],
  ["src/components/discovery/search-copy.ts", "حتى {} سنة"],
  ["src/components/discovery/search-copy.ts", "دوّر على معهد"],
  ["src/components/discovery/search-copy.ts", "شيل «"],
  ["src/components/discovery/search-copy.ts", "ما فيه معاهد تطابق هذي الفلاتر"],
  ["src/components/discovery/search-copy.ts", "ما فيه معاهد معروضة للحين"],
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
    "src/components/family/FamilyLinks.tsx",
    "اربط حسابك بحساب ولدك أو بنتك كطالب. أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم.",
  ],
  ["src/components/family/FamilyLinks.tsx", "جاري الإرسال…"],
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
  ["src/components/home/finder-copy.ts", "للحين ما قررت"],
  ["src/components/home/finder-copy.ts", "وش تبي تدرس؟"],
  ["src/components/home/finder-copy.ts", "وين تبي تدرس؟"],
  [
    "src/components/home/home-copy.ts",
    "أصعب جزء على أغلب العوائل هو كل اللي بين القبول وأول يوم دراسة. هذي المراحل اللي يتابعها معك بريدج نولدج.",
  ],
  ["src/components/home/home-copy.ts", "جاهز تبدأ؟"],
  [
    "src/components/home/home-copy.ts",
    "طلبك يوصل مباشرة للوحة المعهد، وهم اللي يراجعوه وينقلوه للخطوة الجاية.",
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
    "هذي المراحل اللي تسجّلها صفحة طلبك، من اختيار المعهد إلى بداية دراستك. بعضها تسجّله أنت بنفسك، وبعضها يتحرك لما يقرر المعهد.",
  ],
  [
    "src/components/how-it-works/how-it-works-copy.ts",
    "هل يقدر بريدج نولدج يطلّع لي التأشيرة؟",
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
  ["src/components/journey/journey-copy.ts", "جاري الإرسال…"],
  ["src/components/journey/journey-copy.ts", "جاري الحفظ…"],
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
  [
    "src/components/journey/journey-copy.ts",
    "ما اخترت سكن لما بدأت هذا الطلب. تواصل مع المعهد مباشرة، أو ابدأ طلب جديد واختر فيه السكن.",
  ],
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
    "هذي المرحلة تنفتح بعد ما تأكد وصولك.",
  ],
  [
    "src/components/journey/journey-copy.ts",
    "وصلك قبول مشروط. المعهد بيأكد القبول لما تكتمل الشروط.",
  ],
  ["src/components/journey/journey-labels.ts", "انرسل"],
  ["src/components/journey/journey-labels.ts", "تم تقديم قبول مشروط"],
  [
    "src/components/journey/journey-labels.ts",
    "دوّر على رحلات توضيحية وسجّل اختيارك.",
  ],
  ["src/components/journey/journey-labels.ts", "لقيت المعهد والدورة."],
  ["src/components/journey/journey-labels.ts", "ما انقبل"],
  ["src/components/journey/journey-labels.ts", "مسودة، ما انرسلت"],
  ["src/components/journey/journey-labels.ts", "ملغي"],
  [
    "src/components/journey/journey-stage-copy.ts",
    "أكّد وصولك، واكتب ملاحظة لأي شي تبي تتذكره.",
  ],
  [
    "src/components/legal/legal-copy.ts",
    "حسابات الوكالات موقوفة مؤقتاً، فلا يقدر الوكيل أن يسجّل الدخول ولا يرى أي طلب. والرابط الذي أُنشئ قبل الإيقاف يبقى مسجّلاً ولا يمنح أي وصول.",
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
    "ما الذي تجمعه بريدج نولدج، ولماذا، ومن يقدر يطّلع عليه، وكيف تطلب تصحيح بياناتك أو حذفها.",
  ],
  ["src/components/legal/legal-copy.ts", "من يقدر يطّلع عليها"],
  ["src/components/privacy/privacy-copy.ts", "استلمناه ولسه ما رددنا عليه"],
  [
    "src/components/privacy/privacy-copy.ts",
    "راح نراجع طلبك ونحذف بياناتك الشخصية أو نجعلها مجهولة. وقد يلزم أن تبقى بعض السجلات، مثل طلب وصل المعهد فعلًا، وسنوضح لك ما بقي ولماذا. ويبقى حسابك شغالًا إلى أن نرد عليك. وبعد تنفيذ الحذف ما نقدر نرجّع بياناتك.",
  ],
  [
    "src/components/support/support-copy.ts",
    "Bridge Knowledge مو جهة حكومية، وما نقدر نعتمد تأشيرات ولا نضمن مقعد.",
  ],
  ["src/components/support/support-copy.ts", "أنشئ حساب"],
  ["src/components/support/support-copy.ts", "إجابات الدعم مطفية حاليًا."],
  ["src/components/support/support-copy.ts", "إجابات الدعم مو متاحة للحين."],
  ["src/components/support/support-copy.ts", "إجابات الدعم موقّفة مؤقتًا."],
  ["src/components/support/support-copy.ts", "اكتب شوي أكثر عشان نقدر نساعدك."],
  ["src/components/support/support-copy.ts", "تبي تقدّم شكوى بدلًا من ذلك؟"],
  [
    "src/components/support/support-copy.ts",
    "تم الإرسال. رقمك المرجعي {}. بيطّلع عليه شخص.",
  ],
  ["src/components/support/support-copy.ts", "جاري الإرسال…"],
  ["src/components/support/support-copy.ts", "جاري البحث…"],
  [
    "src/components/support/support-copy.ts",
    "ما قدرنا نرسله. ما انحفظ شي. جرّب مرة ثانية.",
  ],
  ["src/components/support/support-copy.ts", "ما لقينا هذا الطلب في حسابك."],
  ["src/components/support/support-copy.ts", "مو عن طلب"],
  [
    "src/components/support/support-copy.ts",
    "هذا يحتاج شخص يشوفه. مواضيع مثل التأشيرات والدفع والاسترداد والشكاوى والضمانات يتولاها فريقنا، مو هذي الصفحة.",
  ],
  [
    "src/components/ui/error-notice.tsx",
    "ما قدرنا نفتح هالصفحة، والمشكلة من جهتنا مو منك. جرّب مرة ثانية بعد شوي.",
  ],
  ["src/components/ui/site-copy.ts", "دوّر على معهد مع المستشار"],
  [
    "src/components/ui/site-copy.ts",
    "قارن بين معاهد اللغة الإنجليزية، وقدّم طلبك، وتابع رحلتك كاملة من أول بحث إلى أول يوم دراسة.",
  ],
  ["src/components/ui/site-copy.ts", "ما لقينا هالصفحة"],
  ["src/components/ui/site-copy.ts", "مطالبات المعاهد"],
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
  ["src/server/services/sales-advisor.service.ts", "ليش ممكن يناسبك"],
];
