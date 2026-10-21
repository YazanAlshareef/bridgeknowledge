import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { MetaLine } from "@/components/discovery/meta-line";
import { Accordion } from "@/components/ui/accordion";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import {
  Button,
  buttonClassName,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { CityCard } from "@/components/ui/city-card";
import { Container } from "@/components/ui/container";
import { Divider } from "@/components/ui/divider";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { FactList } from "@/components/ui/fact-list";
import { FilterChip, RemovableChip } from "@/components/ui/filter-chip";
import { Eyebrow, Heading } from "@/components/ui/heading";
import { Icon, DIRECTIONAL } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { ICON_PATHS, type IconName } from "@/components/ui/icon-paths";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { PriceTag } from "@/components/ui/price-tag";
import { Radio } from "@/components/ui/radio";
import { RangeInputs } from "@/components/ui/range-inputs";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Stepper } from "@/components/ui/stepper";
import { AnchorTabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { TextLink } from "@/components/ui/text-link";
import { direction, type Locale } from "@/lib/locale";
import { vercelEnvironment } from "@/lib/env";
import { currentLocale } from "@/lib/locale-server";
import {
  color,
  motion,
  radius,
  shadow,
  type as typeTokens,
} from "@/design/tokens";

import { OverlayDemos, TabsDemo } from "./overlay-demos";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

// Reads the locale cookie, so it cannot be prerendered.
export const dynamic = "force-dynamic";

/**
 * A developer page: every primitive, in both directions, on one screen. It
 * is a reference and a visual regression surface, not product copy, so labels
 * are terse English; the sample content follows the visitor's language. It
 * is hidden from real production (404), and from search engines everywhere.
 */

const SECTIONS = [
  ["colour", "Colour"],
  ["type", "Type"],
  ["shape", "Radius & elevation"],
  ["motion", "Motion"],
  ["icons", "Icons"],
  ["buttons", "Buttons"],
  ["forms", "Form controls"],
  ["badges", "Badges"],
  ["cards", "Cards"],
  ["facts", "Facts"],
  ["price", "Price"],
  ["city", "City cards"],
  ["navigation", "Navigation"],
  ["tabs", "Tabs"],
  ["accordion", "Accordion"],
  ["states", "States"],
  ["overlays", "Overlays"],
  ["bar", "Action bar"],
  ["rtl", "RTL check"],
] as const;

const SAMPLE = {
  en: {
    tagline: "Study English abroad",
    lead: "Compare schools, courses and accommodation, then apply in one place.",
    body: "Bridge Knowledge helps you find and compare English language schools. It does not issue visas or approvals.",
    small: "Accreditations listed by the school.",
    eyebrow: "Sample eyebrow",
    name: "Full name",
    hint: "As it appears on your passport.",
    error: "Enter your full name.",
    message: "Message",
    country: "Country",
    countries: ["United Kingdom", "Ireland", "Australia"],
    agree: "I have read the terms",
    receive: "Send me updates",
    courseLegend: "Course type",
    courseTypes: ["General", "Intensive", "Exam prep"],
    sort: "Sort",
    sortOptions: ["Relevance", "Price", "Name"],
    filters: "Filters",
    chips: ["Central", "Airport pickup", "Evening classes"],
    applied: "London",
    price: "Price",
    weeks: "Weeks",
    weeksSuffix: "wks",
    badge: ["Neutral", "Accent", "Success", "Warning", "Danger"],
    cardTitle: "A school listing",
    cardBody: "A static card is separated by a hairline, not a shadow.",
    cardLink: "An interactive card",
    metaLine: ["London", "United Kingdom", "Est. 1998"],
    facts: [
      ["Course length", "1 to 48 weeks"],
      ["Lessons per week", "20"],
      ["Minimum age", "16"],
      ["Start dates", "Every Monday"],
    ],
    crumbs: ["Home", "Schools", "London", "Sample school"],
    crumbsLabel: "Breadcrumb, sample",
    pagerLabel: "Pagination, sample",
    steps: [
      ["Choose", "Compare schools"],
      ["Apply", "Send your details"],
      ["Confirm", "Wait for the school"],
      ["Arrive", "Start classes"],
    ],
    accordion: [
      ["What is a filter chip?", "A pill that turns one filter on or off."],
      ["Does this open on its own?", "No. Rows open and close independently."],
      ["Can only one be open?", "Yes, when the group has a name."],
    ],
    empty: {
      title: "No schools match yet",
      description: "Try removing a filter.",
      action: "Clear filters",
    },
    loading: "Loading",
    ui: {
      disabled: "Disabled",
      retry: "Retry",
      search: "Search",
      back: "Back",
      continue: "Continue",
      save: "Save",
      close: "Close",
      linkButton: "Link styled as button",
    },
    link: "Read the guide",
    external: "Partner site",
    cities: [
      ["London", "United Kingdom", "london"],
      ["Dublin", "Ireland", "dublin"],
      ["Sydney", "Australia", "sydney"],
    ],
    colourNote: "Each token on paper and on an ink band, with its two values.",
  },
  ar: {
    tagline: "ادرس الإنجليزية في الخارج",
    lead: "قارن بين المعاهد والدورات والسكن، وقدّم طلبك من مكان واحد.",
    body: "بريدج نولدج منصة تساعدك تلقى معاهد اللغة الإنجليزية وتقارن بينها. ما نصدر تأشيرات ولا موافقات.",
    small: "الاعتمادات كما ذكرها المعهد.",
    eyebrow: "عنوان صغير",
    name: "الاسم الكامل",
    hint: "كما يظهر في جواز سفرك.",
    error: "أدخل اسمك الكامل.",
    message: "الرسالة",
    country: "الدولة",
    countries: ["المملكة المتحدة", "أيرلندا", "أستراليا"],
    agree: "قرأت الشروط",
    receive: "أرسلوا لي التحديثات",
    courseLegend: "نوع الدورة",
    courseTypes: ["عامة", "مكثفة", "تحضير للاختبارات"],
    sort: "الترتيب",
    sortOptions: ["الأنسب", "السعر", "الاسم"],
    filters: "الفلاتر",
    chips: ["وسط المدينة", "استقبال في المطار", "دروس مسائية"],
    applied: "لندن",
    price: "السعر",
    weeks: "الأسابيع",
    weeksSuffix: "أسبوع",
    badge: ["عادي", "معلومة", "نجاح", "تنبيه", "خطأ"],
    cardTitle: "بطاقة معهد",
    cardBody: "البطاقة الثابتة يفصلها خط رفيع، بدون ظل.",
    cardLink: "بطاقة تفاعلية",
    metaLine: ["لندن", "المملكة المتحدة", "تأسس عام 1998"],
    facts: [
      ["مدة الدورة", "من أسبوع إلى 48 أسبوعًا"],
      ["الحصص أسبوعيًا", "20"],
      ["الحد الأدنى للعمر", "16"],
      ["مواعيد البدء", "كل يوم اثنين"],
    ],
    crumbs: ["الرئيسية", "المعاهد", "لندن", "معهد تجريبي"],
    crumbsLabel: "مسار التنقل، نموذج",
    pagerLabel: "التنقل بين الصفحات، نموذج",
    steps: [
      ["اختر", "قارن بين المعاهد"],
      ["قدّم", "أرسل بياناتك"],
      ["أكّد", "انتظر ردّ المعهد"],
      ["الوصول", "ابدأ الدراسة"],
    ],
    accordion: [
      ["ما هو زر الفلتر؟", "زر بشكل حبة يشغّل فلتر أو يطفيه."],
      ["هل تنفتح لحالها؟", "لا. كل صف ينفتح وينقفل لحاله."],
      ["هل ينفتح صف واحد بس؟", "نعم، لما يكون للمجموعة اسم."],
    ],
    empty: {
      title: "ما فيه معاهد مطابقة للحين",
      description: "جرّب تشيل أحد الفلاتر.",
      action: "امسح الفلاتر",
    },
    loading: "جارٍ التحميل",
    ui: {
      disabled: "معطّل",
      retry: "إعادة المحاولة",
      search: "بحث",
      back: "رجوع",
      continue: "متابعة",
      save: "حفظ",
      close: "إغلاق",
      linkButton: "رابط بشكل زر",
    },
    link: "اقرأ الدليل",
    external: "موقع الشريك",
    cities: [
      ["لندن", "المملكة المتحدة", "london"],
      ["دبلن", "أيرلندا", "dublin"],
      ["سيدني", "أستراليا", "sydney"],
    ],
    colourNote: "كل رمز على الورق وعلى شريط الحبر، مع قيمتيه.",
  },
} as const;

function Section({
  id,
  title,
  note,
  sample = false,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  /** The section shows invented example content; say so, visibly. */
  sample?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="border-line scroll-mt-32 border-t py-10"
    >
      {/* Developer labels are English; sample content follows the locale. */}
      <div lang="en" dir="ltr">
        <Heading level={2} id={`${id}-heading`}>
          {title}
        </Heading>
        {sample && (
          <p className="text-ink-muted mt-2 text-sm font-medium">
            Sample data: invented for this page, not a real school, price or
            date.
          </p>
        )}
        {note && (
          <p dir="auto" className="text-ink-muted mt-2 max-w-prose text-sm">
            {note}
          </p>
        )}
      </div>
      <div className="mt-6 space-y-8">{children}</div>
    </section>
  );
}

function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p
        lang="en"
        dir="ltr"
        className="text-ink-muted mb-3 text-sm font-medium"
      >
        {title}
      </p>
      {children}
    </div>
  );
}

const VARIANTS: ButtonVariant[] = ["primary", "secondary", "ghost", "link"];
const SIZES: ButtonSize[] = ["sm", "md", "lg"];
const TONES: BadgeTone[] = [
  "neutral",
  "accent",
  "success",
  "warning",
  "danger",
];

export default async function DesignSystemPage() {
  // Hidden on the real production deployment. Previews, local and e2e serve it.
  if (vercelEnvironment() === "production") notFound();

  const locale = await currentLocale();
  const t = SAMPLE[locale];

  return (
    <main id="main" tabIndex={-1}>
      <Container className="pt-8">
        <Breadcrumbs
          locale={locale}
          items={[
            { label: t.crumbs[0], href: "/" },
            { label: "Design system" },
          ]}
        />
        <div lang="en" dir="ltr">
          <Eyebrow className="mt-6">Ink &amp; Paper · D-0030</Eyebrow>
          <Heading level={1} className="mt-2">
            Design system
          </Heading>
          <p className="text-ink-muted mt-2 max-w-prose">
            Every primitive in <code>src/components/ui/</code>, in{" "}
            {locale === "ar" ? "Arabic" : "English"}. Toggle the language in the
            header. The last section renders a right-to-left block on any page.
          </p>
        </div>
      </Container>

      <AnchorTabs
        items={SECTIONS.map(([id, label]) => ({ id, label }))}
        label="Sections"
        offset="top-16"
        className="mt-6"
      />

      <Container className="pb-12">
        <Section id="colour" title="Colour" note={t.colourNote}>
          <ColourSwatches />
        </Section>

        <Section id="type" title="Type scale">
          <div className="space-y-6">
            <Sub title="display">
              <p className="text-display font-semibold text-balance rtl:tracking-normal">
                {t.tagline}
              </p>
            </Sub>
            <Sub title="h1">
              <Heading level={2} size="h1">
                {t.tagline}
              </Heading>
            </Sub>
            <Sub title="h2">
              <Heading level={2} size="h2">
                {t.tagline}
              </Heading>
            </Sub>
            <Sub title="h3">
              <Heading level={3} size="h3">
                {t.tagline}
              </Heading>
            </Sub>
            <Sub title="body">
              <p className="max-w-prose">
                {t.lead} {t.body}
              </p>
            </Sub>
            <Sub title="small">
              <p className="text-ink-muted text-sm">{t.small}</p>
            </Sub>
            <Sub title="eyebrow">
              <Eyebrow>{t.eyebrow}</Eyebrow>
            </Sub>
            <Sub title="link">
              <p>
                <TextLink href="#type">{t.link}</TextLink>
                {" · "}
                <TextLink href="https://example.com" external locale={locale}>
                  {t.external}
                </TextLink>
              </p>
            </Sub>
          </div>
          <TypeTable />
        </Section>

        <Section id="shape" title="Radius & elevation">
          <div className="flex flex-wrap gap-4">
            {(
              [
                ["control", "rounded-control"],
                ["card", "rounded-card"],
                ["panel", "rounded-panel"],
                ["pill", "rounded-full"],
              ] as const
            ).map(([name, cls]) => (
              <div key={name} className="w-32">
                <div
                  className={`border-line-strong bg-surface h-20 border ${cls}`}
                />
                <p className="mt-2 text-sm">{name}</p>
                <p className="text-ink-muted text-xs">{radius[name]}</p>
              </div>
            ))}
          </div>
          <div className="bg-surface-sunken rounded-card flex flex-wrap gap-6 p-6">
            <div className="w-40">
              <div className="bg-surface rounded-card border-line h-20 border" />
              <p className="mt-2 text-sm">none (static card)</p>
            </div>
            <div className="w-40">
              <div className="bg-surface rounded-card shadow-overlay h-20" />
              <p className="mt-2 text-sm">shadow-overlay</p>
            </div>
            <div className="w-40">
              <div className="bg-surface rounded-card shadow-sheet h-20" />
              <p className="mt-2 text-sm">shadow-sheet</p>
            </div>
          </div>
          <p className="text-ink-muted text-xs">
            overlay: {shadow.overlay.light}
          </p>
        </Section>

        <Section
          id="motion"
          title="Motion"
          note="Hover or focus the button to see each duration and easing. Under reduced motion the global rule collapses all of it."
        >
          <div
            lang="en"
            dir="ltr"
            tabIndex={0}
            role="region"
            aria-label="Motion tokens table"
            className="border-line rounded-card overflow-x-auto border"
          >
            <table className="w-full min-w-[28rem] text-start text-sm">
              <thead className="bg-surface-sunken text-ink-muted">
                <tr>
                  <th className="p-3 text-start font-medium">Token</th>
                  <th className="p-3 text-start font-medium">Value</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {Object.entries(motion.duration).map(([name, ms]) => (
                  <tr key={name} className="border-line border-t">
                    <td className="p-3">duration-{ms}</td>
                    <td className="p-3">
                      {name}: {ms} ms
                    </td>
                  </tr>
                ))}
                {Object.entries(motion.easing).map(([name, curve]) => (
                  <tr key={name} className="border-line border-t">
                    <td className="p-3">ease-{name}</td>
                    <td className="p-3">{curve}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MotionDemo />
        </Section>

        <Section id="icons" title="Icons">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {(Object.keys(ICON_PATHS) as IconName[]).map((name) => (
              <div
                key={name}
                className="border-line bg-surface rounded-card flex flex-col items-center gap-2 border p-4"
              >
                <Icon name={name} size={24} />
                <span className="text-ink-muted text-xs break-all">{name}</span>
              </div>
            ))}
          </div>
          <Sub title="Directional icons, forced LTR then RTL (they mirror only in RTL)">
            <div className="grid gap-3 sm:grid-cols-2">
              {(["ltr", "rtl"] as const).map((dir) => (
                <div
                  key={dir}
                  dir={dir}
                  className="border-line bg-surface rounded-card flex flex-wrap items-center gap-x-4 gap-y-3 border p-4"
                >
                  <span className="text-ink-muted w-8 text-xs">{dir}</span>
                  {[...DIRECTIONAL].map((name) => (
                    <span
                      key={name}
                      className="flex flex-col items-center gap-1"
                    >
                      <Icon name={name} size={24} />
                      <span className="text-ink-muted text-xs">{name}</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </Sub>
        </Section>

        <Section id="buttons" title="Buttons">
          <div className="space-y-6">
            {VARIANTS.map((variant) => (
              <Sub key={variant} title={variant}>
                <div className="flex flex-wrap items-center gap-3">
                  {SIZES.map((size) => (
                    <Button key={size} variant={variant} size={size}>
                      {t.link} ({size})
                    </Button>
                  ))}
                  <Button variant={variant} disabled>
                    {t.ui.disabled}
                  </Button>
                  <Button variant={variant} loading>
                    {t.loading}
                  </Button>
                </div>
              </Sub>
            ))}
            <Sub title="With icons (arrow mirrors in RTL)">
              <div className="flex flex-wrap items-center gap-3">
                <Button iconStart="search">{t.ui.search}</Button>
                <Button variant="secondary" iconEnd="arrow-right">
                  {t.ui.continue}
                </Button>
                <Button variant="ghost" iconStart="arrow-left">
                  {t.ui.back}
                </Button>
                <a href="#buttons" className={buttonClassName("secondary")}>
                  {t.ui.linkButton}
                </a>
              </div>
            </Sub>
            <Sub title="Icon buttons">
              <div className="flex flex-wrap items-center gap-3">
                <IconButton icon="heart" label={t.ui.save} />
                <IconButton
                  icon="heart"
                  label={t.ui.save}
                  variant="secondary"
                />
                <IconButton
                  icon="search"
                  label={t.ui.search}
                  variant="primary"
                />
                <IconButton icon="x" label={t.ui.close} size="sm" />
              </div>
            </Sub>
          </div>
        </Section>

        <Section id="forms" title="Form controls">
          <div className="grid gap-6 md:grid-cols-2">
            <Input label={t.name} hint={t.hint} name="ds-name" />
            <Input
              label={t.name}
              error={t.error}
              defaultValue="!"
              name="ds-name-error"
            />
            <Select label={t.country} name="ds-country" defaultValue="1">
              {t.countries.map((name, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </Select>
            <Textarea label={t.message} name="ds-message" />
            <Input label="Date" name="ds-date" type="date" />
            <Input
              label={t.ui.disabled}
              name="ds-disabled-input"
              defaultValue="BK-7F3K9Q"
              disabled
            />
            <Textarea
              label={t.ui.disabled}
              name="ds-disabled-message"
              defaultValue="BK-7F3K9Q"
              disabled
            />
            <Select
              label={t.ui.disabled}
              name="ds-disabled-country"
              defaultValue="1"
              disabled
            >
              {t.countries.map((name, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </Select>
            <fieldset className="min-w-0">
              <legend className="text-ink mb-1 block text-sm font-medium">
                {t.courseLegend}
              </legend>
              <Radio name="ds-course" label={t.courseTypes[0]} defaultChecked />
              <Radio name="ds-course" label={t.courseTypes[1]} />
              <Radio name="ds-course" label={t.courseTypes[2]} />
            </fieldset>
            <div>
              <Checkbox label={t.agree} name="ds-agree" />
              <Checkbox label={t.receive} name="ds-receive" defaultChecked />
              <Checkbox label={t.ui.disabled} name="ds-disabled" disabled />
            </div>
            <SegmentedControl
              name="ds-sort"
              legend={t.sort}
              options={t.sortOptions.map((label, index) => ({
                value: String(index),
                label,
              }))}
            />
            <RangeInputs
              legend={t.price}
              locale={locale}
              minName="ds-min"
              maxName="ds-max"
              defaultMin={100}
              prefix="£"
            />
            <RangeInputs
              legend={t.weeks}
              locale={locale}
              minName="ds-wmin"
              maxName="ds-wmax"
              suffix={t.weeksSuffix}
            />
          </div>
          <Sub title={t.filters}>
            <div className="flex flex-wrap gap-2">
              {t.chips.map((label, index) => (
                <FilterChip
                  key={label}
                  name="ds-chip"
                  defaultChecked={index === 0}
                >
                  {label}
                </FilterChip>
              ))}
            </div>
          </Sub>
          <Sub title="Removable chips">
            <div className="flex flex-wrap gap-2">
              <RemovableChip label={t.applied} locale={locale} />
              <RemovableChip label={t.countries[0]} locale={locale} />
            </div>
          </Sub>
        </Section>

        <Section id="badges" title="Badges">
          <div className="flex flex-wrap gap-2">
            {TONES.map((tone, index) => (
              <Badge key={tone} tone={tone}>
                {t.badge[index]}
              </Badge>
            ))}
          </div>
        </Section>

        <Section id="cards" title="Cards" sample>
          <div className="grid gap-4 md:grid-cols-2">
            <Card as="article" className="p-6">
              <Heading level={3}>{t.cardTitle}</Heading>
              <MetaLine items={[...t.metaLine]} className="mt-2 text-sm" />
              <p className="text-ink-muted mt-3 text-sm">{t.cardBody}</p>
            </Card>
            <Card as="article" interactive className="p-6">
              <Heading level={3}>
                <a
                  href="#cards"
                  className="after:rounded-card after:absolute after:inset-0"
                >
                  {t.cardLink}
                </a>
              </Heading>
              <p className="text-ink-muted mt-3 text-sm">{t.cardBody}</p>
            </Card>
          </div>
          <Divider />
          <div className="flex h-10 items-center gap-4 text-sm">
            <span>Divider</span>
            <Divider orientation="vertical" />
            <span>vertical</span>
          </div>
        </Section>

        <Section id="facts" title="Fact list" sample>
          <FactList
            items={t.facts.map(([label, value]) => ({ label, value }))}
          />
        </Section>

        <Section
          id="price"
          title="Price"
          sample
          note="Integer minor units and an ISO code, formatted by Intl. Never converted."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-ink-muted mb-2 text-xs">GBP · 24000 minor</p>
              <PriceTag
                amountMinor={24000}
                currency="GBP"
                locale={locale}
                from
                unit="week"
              />
            </Card>
            <Card className="p-4">
              <p className="text-ink-muted mb-2 text-xs">EUR · 17300 minor</p>
              <PriceTag
                amountMinor={17300}
                currency="EUR"
                locale={locale}
                from
                unit="week"
              />
            </Card>
            <Card className="p-4">
              <p className="text-ink-muted mb-2 text-xs">AUD · 315000 minor</p>
              <PriceTag
                amountMinor={315000}
                currency="AUD"
                locale={locale}
                unit="total"
              />
            </Card>
            <Card className="p-4">
              <p className="text-ink-muted mb-2 text-xs">
                JPY · 1500 (no minor unit)
              </p>
              <PriceTag amountMinor={1500} currency="JPY" locale={locale} />
            </Card>
          </div>
        </Section>

        <Section
          id="city"
          title="City cards"
          note="Generated, labelled illustrations. The pattern is drawn from the seed, so a city always looks the same."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {t.cities.map(([city, country, seed]) => (
              <CityCard
                key={seed}
                cityName={city}
                countryName={country}
                locale={locale}
                seed={seed}
              />
            ))}
          </div>
          <CityCard
            variant="banner"
            cityName={t.cities[0][0]}
            countryName={t.cities[0][1]}
            locale={locale}
            seed="london-banner"
          />
        </Section>

        <Section
          id="navigation"
          title="Breadcrumbs, pagination, stepper"
          sample
        >
          <Sub title="Breadcrumbs">
            <Breadcrumbs
              locale={locale}
              label={t.crumbsLabel}
              items={[
                { label: t.crumbs[0], href: "/" },
                { label: t.crumbs[1], href: "/schools" },
                { label: t.crumbs[2], href: "/schools?city=london" },
                { label: t.crumbs[3] },
              ]}
            />
          </Sub>
          <Sub title="Pagination (page 5 of 12)">
            <Pagination
              page={5}
              totalPages={12}
              locale={locale}
              label={t.pagerLabel}
              href={(page) => `#page-${page}`}
            />
          </Sub>
          <Sub title="Stepper">
            <Stepper
              locale={locale}
              steps={[
                {
                  label: t.steps[0][0],
                  description: t.steps[0][1],
                  state: "done",
                },
                {
                  label: t.steps[1][0],
                  description: t.steps[1][1],
                  state: "current",
                },
                {
                  label: t.steps[2][0],
                  description: t.steps[2][1],
                  state: "upcoming",
                },
                {
                  label: t.steps[3][0],
                  description: t.steps[3][1],
                  state: "upcoming",
                },
              ]}
            />
          </Sub>
        </Section>

        <Section id="tabs" title="Tabs">
          <TabsDemo locale={locale} />
        </Section>

        <Section id="accordion" title="Accordion">
          <div className="grid gap-8 md:grid-cols-2">
            <Sub title="Independent">
              <Accordion
                items={t.accordion.map(([title, content], index) => ({
                  title,
                  content,
                  defaultOpen: index === 0,
                }))}
              />
            </Sub>
            <Sub title="Exclusive (name)">
              <Accordion
                name="ds-exclusive"
                items={t.accordion.map(([title, content], index) => ({
                  title,
                  content,
                  defaultOpen: index === 0,
                }))}
              />
            </Sub>
          </div>
        </Section>

        <Section id="states" title="Skeleton, empty, error">
          <Sub title="Skeleton">
            <div
              aria-busy="true"
              className="border-line bg-surface rounded-card space-y-4 border p-6"
            >
              <span className="sr-only">{t.loading}</span>
              <Skeleton className="h-6 w-1/3" />
              <SkeletonText lines={3} />
            </div>
          </Sub>
          <EmptyState
            icon="search"
            title={t.empty.title}
            description={t.empty.description}
            headingLevel={3}
            action={<Button variant="secondary">{t.empty.action}</Button>}
          />
          <ErrorState
            locale={locale}
            headingLevel={3}
            action={<Button variant="secondary">{t.ui.retry}</Button>}
          />
        </Section>

        <Section id="overlays" title="Dialog, sheet, menu, toast">
          <OverlayDemos locale={locale} />
        </Section>

        <Section id="bar" title="Sticky action bar">
          <p className="text-ink-muted text-sm">
            Fixed to the bottom edge on phones. Shown here in flow; the fixed
            version is in the overlays demo and in the bar at the bottom of this
            page on a phone.
          </p>
          <div className="border-line rounded-card overflow-hidden border">
            <StickyActionBar fixed={false} mobileOnly={false}>
              <p className="min-w-0 flex-1 text-sm">{t.tagline}</p>
              <Button>{t.empty.action}</Button>
            </StickyActionBar>
          </div>
        </Section>

        <Section
          id="rtl"
          title="RTL check"
          sample
          note="Forced right-to-left with Arabic copy, whatever the page language. Chevrons and arrows must mirror; clocks and ticks must not."
        >
          <RtlBlock />
        </Section>
      </Container>

      <StickyActionBar>
        <p className="min-w-0 flex-1 text-sm">{t.tagline}</p>
        <Button>{t.empty.action}</Button>
      </StickyActionBar>
    </main>
  );
}

function ColourSwatches() {
  const entries = Object.entries(color) as Array<
    [string, { light: string; dark: string }]
  >;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(([name, value]) => (
        <div
          key={name}
          className="border-line bg-surface rounded-card overflow-hidden border"
        >
          <div className="grid grid-cols-2">
            <div className="bg-paper flex h-16 items-center justify-center">
              <span
                className="border-line-strong size-10 rounded-full border"
                style={{ backgroundColor: `var(--bk-${name})` }}
              />
            </div>
            <div className="bg-band flex h-16 items-center justify-center">
              <span
                className="border-band-line size-10 rounded-full border"
                style={{ backgroundColor: `var(--bk-${name})` }}
              />
            </div>
          </div>
          <div className="p-3">
            <p className="text-sm font-medium">{name}</p>
            <p className="text-ink-muted text-xs tabular-nums" dir="ltr">
              {value.light} · {value.dark}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

function TypeTable() {
  return (
    <div
      lang="en"
      dir="ltr"
      tabIndex={0}
      role="region"
      aria-label="Type scale table"
      className="border-line rounded-card overflow-x-auto border"
    >
      <table className="w-full min-w-[28rem] text-sm">
        <thead className="bg-surface-sunken text-ink-muted">
          <tr>
            <th className="p-3 text-start font-medium">Step</th>
            <th className="p-3 text-start font-medium">Size</th>
            <th className="p-3 text-start font-medium">Line height</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {Object.entries(typeTokens.scale).map(([name, step]) => (
            <tr key={name} className="border-line border-t">
              <td className="p-3">{name}</td>
              <td className="p-3">{step.size}</td>
              <td className="p-3">{step.lineHeight}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Each row's box moves on hover or focus with that duration and easing. */
function MotionDemo() {
  const rows = [
    ["120 ms · standard", "duration-120 ease-standard"],
    ["200 ms · standard", "duration-200 ease-standard"],
    ["320 ms · emphasised", "duration-320 ease-emphasised"],
  ] as const;
  return (
    <button
      type="button"
      aria-label="Motion demo: hover or focus to run"
      lang="en"
      className="group border-control-border bg-surface rounded-card block w-full max-w-md space-y-3 border p-4 text-start"
    >
      {rows.map(([label, classes]) => (
        <span key={label} className="block">
          <span className="text-ink-muted mb-1 block text-xs">{label}</span>
          <span className="bg-surface-sunken block h-3 w-full rounded-full">
            <span
              className={`bg-accent block h-3 w-6 rounded-full transition-transform group-hover:translate-x-40 group-focus-visible:translate-x-40 motion-reduce:transition-none rtl:group-hover:-translate-x-40 rtl:group-focus-visible:-translate-x-40 ${classes}`}
            />
          </span>
        </span>
      ))}
    </button>
  );
}

/** Arabic copy, right to left, on any page. Server-rendered with locale "ar". */
function RtlBlock() {
  const ar: Locale = "ar";
  const t = SAMPLE.ar;
  return (
    <div
      dir={direction(ar)}
      lang="ar"
      className="border-line bg-surface rounded-card space-y-8 border p-4 sm:p-6"
    >
      <Breadcrumbs
        locale={ar}
        label="مسار التنقل، كتلة من اليمين لليسار"
        items={[
          { label: t.crumbs[0], href: "/" },
          { label: t.crumbs[1], href: "/schools" },
          { label: t.crumbs[3] },
        ]}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button iconStart="search">بحث</Button>
        <Button variant="secondary" iconEnd="arrow-right">
          متابعة
        </Button>
        <Button variant="ghost" iconStart="arrow-left">
          رجوع
        </Button>
        <IconButton icon="heart" label="حفظ" variant="secondary" />
        <Badge tone="success">{t.badge[2]}</Badge>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Input label={t.name} hint={t.hint} name="rtl-name" />
        <Input label={t.name} error={t.error} defaultValue="!" name="rtl-err" />
        <Select label={t.country} name="rtl-country">
          {t.countries.map((name, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
        </Select>
        <SegmentedControl
          name="rtl-sort"
          legend={t.sort}
          options={t.sortOptions.map((label, index) => ({
            value: String(index),
            label,
          }))}
        />
        <RangeInputs
          legend={t.price}
          locale={ar}
          minName="rtl-min"
          maxName="rtl-max"
          prefix="£"
        />
        <div>
          <Checkbox label={t.agree} name="rtl-agree" />
          <Radio name="rtl-radio" label={t.courseTypes[0]} defaultChecked />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {t.chips.map((label, index) => (
          <FilterChip key={label} name="rtl-chip" defaultChecked={index === 0}>
            {label}
          </FilterChip>
        ))}
        <RemovableChip label={t.applied} locale={ar} />
      </div>
      <Pagination
        page={5}
        totalPages={12}
        locale={ar}
        label="التنقل بين الصفحات، كتلة من اليمين لليسار"
        href={(page) => `#rtl-page-${page}`}
      />
      <Stepper
        locale={ar}
        steps={[
          { label: t.steps[0][0], description: t.steps[0][1], state: "done" },
          {
            label: t.steps[1][0],
            description: t.steps[1][1],
            state: "current",
          },
          {
            label: t.steps[2][0],
            description: t.steps[2][1],
            state: "upcoming",
          },
        ]}
      />
      <FactList items={t.facts.map(([label, value]) => ({ label, value }))} />
      <div className="flex flex-wrap gap-6">
        <PriceTag
          amountMinor={24000}
          currency="GBP"
          locale={ar}
          from
          unit="week"
        />
        <PriceTag
          amountMinor={17300}
          currency="EUR"
          locale={ar}
          from
          unit="week"
        />
        <PriceTag amountMinor={1500} currency="JPY" locale={ar} />
      </div>
      <Accordion
        name="rtl-accordion"
        items={t.accordion.map(([title, content], index) => ({
          title,
          content,
          defaultOpen: index === 0,
        }))}
      />
      <CityCard
        cityName={t.cities[0][0]}
        countryName={t.cities[0][1]}
        locale={ar}
        seed="london"
        variant="banner"
      />
    </div>
  );
}
