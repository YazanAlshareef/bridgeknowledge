"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Menu, MenuButton, MenuLink } from "@/components/ui/menu";
import { Sheet } from "@/components/ui/sheet";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/locale";

/**
 * Client-only demos for /dev/design-system: everything that holds state.
 * The site layout mounts the one ToastProvider, so `useToast` works here as it
 * does on any page. The region lifts itself above the StickyActionBar this
 * page renders (see `[data-toast-region]` in globals.css).
 */

const COPY: Record<
  Locale,
  {
    openDialog: string;
    openStubborn: string;
    stubbornTitle: string;
    stubbornBody: string;
    stubbornClose: string;
    dialogTitle: string;
    dialogBody: string;
    cancel: string;
    confirm: string;
    openSheet: string;
    sheetTitle: string;
    sheetBody: string;
    sheetFooter: string;
    menuTrigger: string;
    menuItems: [string, string];
    toasts: { neutral: string; success: string; danger: string };
    toastLabels: { neutral: string; success: string; danger: string };
    tabsLabel: string;
    tabs: [string, string, string];
    tabPanels: [ReactNode, ReactNode, ReactNode];
    selected: string;
    showBar: string;
    hideBar: string;
    barAction: string;
    barNote: string;
    fieldLabel: string;
  }
> = {
  en: {
    openDialog: "Open dialog",
    openStubborn: "Open dialog that declines to close",
    stubbornTitle: "This dialog declines to close",
    stubbornBody:
      "Its parent ignores onClose. Close natively closes the element (a form with method dialog) and the dialog opens again; Escape and the backdrop do nothing. Cancel removes it.",
    stubbornClose: "Close natively",
    dialogTitle: "Remove from saved schools?",
    dialogBody: "The school stays in the catalogue. You can save it again.",
    cancel: "Cancel",
    confirm: "Remove",
    openSheet: "Open sheet",
    sheetTitle: "Filters",
    sheetBody:
      "A sheet holds a longer task: a set of filters or a short form. The body scrolls; the header and the action stay in view.",
    sheetFooter: "Show results",
    menuTrigger: "Menu",
    menuItems: ["Account", "Sign out"],
    toasts: {
      neutral: "Preference saved.",
      success: "School saved.",
      danger: "Could not save. Try again.",
    },
    toastLabels: { neutral: "Neutral", success: "Success", danger: "Danger" },
    tabsLabel: "Sample tabs",
    tabs: ["Overview", "Courses", "Accommodation"],
    tabPanels: [
      "Overview panel. Arrow keys move between tabs.",
      "Courses panel. Home and End jump to the first and last tab.",
      "Accommodation panel. In Arabic the arrows follow the reading direction.",
    ],
    selected: "Selected tab",
    showBar: "Show fixed bar",
    hideBar: "Hide fixed bar",
    barAction: "Start application",
    barNote: "Fixed to the screen bottom on a phone.",
    fieldLabel: "Name",
  },
  ar: {
    openDialog: "افتح النافذة",
    openStubborn: "افتح نافذة ترفض الإغلاق",
    stubbornTitle: "هذي النافذة ترفض الإغلاق",
    stubbornBody:
      "الأصل يتجاهل الإغلاق. الزر تحت يقفل العنصر بشكل مباشر (نموذج بطريقة النافذة)، والنافذة ترجع تنفتح. الهروب والخلفية ما يسوون شي، وزر إلغاء يشيلها.",
    stubbornClose: "أغلق مباشرة",
    dialogTitle: "إزالة من المعاهد المحفوظة؟",
    dialogBody: "يبقى المعهد في الدليل. تقدر تحفظه مرة ثانية.",
    cancel: "إلغاء",
    confirm: "إزالة",
    openSheet: "افتح اللوحة",
    sheetTitle: "الفلاتر",
    sheetBody:
      "اللوحة للمهام الأطول، مثل مجموعة فلاتر أو نموذج قصير. المحتوى يتمرّر ويبقى الرأس والزر ظاهرين.",
    sheetFooter: "اعرض النتائج",
    menuTrigger: "القائمة",
    menuItems: ["الحساب", "تسجيل الخروج"],
    toasts: {
      neutral: "تم حفظ التفضيل.",
      success: "تم حفظ المعهد.",
      danger: "ما انحفظ. جرّب مرة ثانية.",
    },
    toastLabels: { neutral: "محايد", success: "نجاح", danger: "خطأ" },
    tabsLabel: "تبويبات تجريبية",
    tabs: ["نظرة عامة", "الدورات", "السكن"],
    tabPanels: [
      "لوحة النظرة العامة. تنقّل بين التبويبات بالأسهم.",
      <>
        لوحة الدورات. مفتاحا <bdi>Home</bdi> و<bdi>End</bdi> ينقلانك إلى أول
        تبويب وآخره.
      </>,
      "لوحة السكن. في العربية تتبع الأسهم اتجاه القراءة.",
    ],
    selected: "التبويب المحدد",
    showBar: "أظهر الشريط الثابت",
    hideBar: "أخفِ الشريط الثابت",
    barAction: "ابدأ الطلب",
    barNote: "يثبت في أسفل الشاشة على الجوال.",
    fieldLabel: "الاسم",
  },
};

/** Controlled tabs: the parent owns `value`, and shows it. */
export function TabsDemo({ locale }: { locale: Locale }) {
  const copy = COPY[locale];
  const [value, setValue] = useState("tab-0");
  return (
    <div>
      <Tabs
        label={copy.tabsLabel}
        value={value}
        onValueChange={setValue}
        tabs={copy.tabs.map((label, index) => ({
          id: `tab-${index}`,
          label,
          panel: (
            <p className="text-ink-muted text-sm">{copy.tabPanels[index]}</p>
          ),
        }))}
      />
      <p className="text-ink-muted mt-4 text-sm" data-testid="tabs-value">
        {copy.selected}: <bdi>{value}</bdi>
      </p>
    </div>
  );
}

export function OverlayDemos({ locale }: { locale: Locale }) {
  return <OverlayDemosInner locale={locale} />;
}

function OverlayDemosInner({ locale }: { locale: Locale }) {
  const copy = COPY[locale];
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  // Confirming raises a toast, but not while the dialog is still on its way
  // out: it is modal until it has closed, and a toast behind it is inert.
  const [confirmed, setConfirmed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // A dialog whose parent never agrees to close: covers the hook's native-close
  // path (the element closes, the parent declines, the element opens again).
  const [stubbornOpen] = useState(true);
  const [showStubborn, setShowStubborn] = useState(false);
  const [barShown, setBarShown] = useState(false);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          data-testid="open-dialog"
          onClick={() => setDialogOpen(true)}
        >
          {copy.openDialog}
        </Button>
        <Button
          variant="secondary"
          data-testid="open-stubborn"
          onClick={() => setShowStubborn(true)}
        >
          {copy.openStubborn}
        </Button>
        <Button
          variant="secondary"
          data-testid="open-sheet"
          onClick={() => setSheetOpen(true)}
        >
          {copy.openSheet}
        </Button>
        <Menu
          trigger={copy.menuTrigger}
          className="border-control-border rounded-control border"
        >
          <MenuLink href="#overlays">{copy.menuItems[0]}</MenuLink>
          <MenuButton onClick={() => toast({ message: copy.toasts.neutral })}>
            {copy.menuItems[1]}
          </MenuButton>
        </Menu>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {(["neutral", "success", "danger"] as const).map((tone) => (
          <Button
            key={tone}
            variant="secondary"
            onClick={() => toast({ message: copy.toasts[tone], tone })}
          >
            {copy.toastLabels[tone]}
          </Button>
        ))}
      </div>

      <div className="space-y-3">
        <p className="text-ink-muted text-sm">{copy.barNote}</p>
        <Button
          variant="secondary"
          aria-pressed={barShown}
          onClick={() => setBarShown((shown) => !shown)}
        >
          {barShown ? copy.hideBar : copy.showBar}
        </Button>
        {barShown && (
          <StickyActionBar mobileOnly={false}>
            <p className="text-ink-muted min-w-0 flex-1 text-sm">
              {copy.barNote}
            </p>
            <Button>{copy.barAction}</Button>
          </StickyActionBar>
        )}
      </div>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onClosed={() => {
          if (!confirmed) return;
          setConfirmed(false);
          toast({ message: copy.toasts.success, tone: "success" });
        }}
        title={copy.dialogTitle}
        description={copy.dialogBody}
        locale={locale}
      >
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setDialogOpen(false)}>
            {copy.cancel}
          </Button>
          <Button
            onClick={() => {
              setConfirmed(true);
              setDialogOpen(false);
            }}
          >
            {copy.confirm}
          </Button>
        </div>
      </Dialog>

      {showStubborn && (
        <Dialog
          open={stubbornOpen}
          onClose={() => {}}
          title={copy.stubbornTitle}
          description={copy.stubbornBody}
          locale={locale}
        >
          <form method="dialog" className="flex justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              data-testid="stubborn-leave"
              onClick={() => setShowStubborn(false)}
            >
              {copy.cancel}
            </Button>
            <Button type="submit" data-testid="stubborn-close">
              {copy.stubbornClose}
            </Button>
          </form>
        </Dialog>
      )}

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={copy.sheetTitle}
        locale={locale}
        footer={
          <Button className="w-full" onClick={() => setSheetOpen(false)}>
            {copy.sheetFooter}
          </Button>
        }
      >
        <p className="text-ink-muted text-sm">{copy.sheetBody}</p>
        <div className="mt-4 space-y-4">
          <Input label={copy.fieldLabel} name="sheet-demo-1" />
          <Input label={copy.fieldLabel} name="sheet-demo-2" />
          <Input label={copy.fieldLabel} name="sheet-demo-3" />
          <Input label={copy.fieldLabel} name="sheet-demo-4" />
          <Input label={copy.fieldLabel} name="sheet-demo-5" />
        </div>
      </Sheet>
    </div>
  );
}
