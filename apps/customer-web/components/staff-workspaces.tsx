"use client";
import { useEffect, useState } from "react";
import { staffCall } from "../lib/menu-types";
import {
  ArrowRight,
  Banknote,
  ChefHat,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  ReceiptText,
  Route,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import styles from "./staff-workspaces.module.css";

const sections = [
  {
    title: ["Orders and service", "الطلبات والخدمة"],
    description: [
      "Choose where you want to work today.",
      "اختر مساحة العمل التي تحتاجها اليوم.",
    ],
    links: [
      {
        href: "/kitchen",
        icon: ChefHat,
        title: ["View orders", "عرض الطلبات"],
        description: [
          "Kitchen display · See incoming orders and update preparation status.",
          "شاشة المطبخ · تابع الطلبات الواردة وحدّث حالة التحضير.",
        ],
      },
      {
        href: "/cashier",
        icon: Banknote,
        title: ["Cashier", "الكاشير"],
        description: [
          "See unpaid orders and confirm payments collected at the cashier.",
          "اعرض الطلبات غير المدفوعة وأكّد تحصيل المدفوعات لدى الكاشير.",
        ],
      },
      {
        href: "/runner",
        icon: UtensilsCrossed,
        title: ["Floor service", "خدمة الصالة"],
        description: [
          "See ready orders and manage delivery to tables.",
          "تابع الطلبات الجاهزة وأدِر توصيلها إلى الطاولات.",
        ],
      },
    ],
  },
  {
    title: ["Manage your restaurant", "إدارة المطعم"],
    description: [
      "Menu, venue, payments and service tools.",
      "القائمة والقاعة والمدفوعات وأدوات الخدمة.",
    ],
    links: [
      {
        href: "/subscriptions",
        icon: CreditCard,
        title: ["Subscriptions", "الاشتراكات"],
        description: [
          "Manage your plan, payment method and billing invoices.",
          "أدِر باقتك ووسيلة الدفع وفواتير الاشتراك.",
        ],
      },
      {
        href: "/menu-management",
        icon: ClipboardList,
        title: ["Manage kitchen menu", "إدارة قائمة المطبخ"],
        description: [
          "Update dishes, prices and availability.",
          "حدّث الأطباق والأسعار والتوفر.",
        ],
      },
      {
        href: "/venue",
        icon: Store,
        title: ["Venue workspace", "إدارة القاعة"],
        description: [
          "Manage tables, QR codes and venue settings.",
          "أدِر الطاولات ورموز QR وإعدادات القاعة.",
        ],
      },
      {
        href: "/operations",
        icon: LayoutDashboard,
        title: ["Service desk", "مكتب الخدمة"],
        description: [
          "Review service activity and handle order issues.",
          "راجع نشاط الخدمة وتعامل مع مشكلات الطلبات.",
        ],
      },
      {
        href: "/settlements",
        icon: ReceiptText,
        title: ["Settlements and refunds", "التسويات والاستردادات"],
        description: [
          "Review financial reports and manage refunds.",
          "راجع التقارير المالية وأدِر عمليات الاسترداد.",
        ],
      },
      {
        href: "/payments",
        icon: CreditCard,
        title: ["Payment settings", "إعدادات الدفع"],
        description: [
          "Manage payment configuration for your venue.",
          "أدِر إعدادات الدفع في قاعتك.",
        ],
      },
      {
        href: "/routing",
        icon: Route,
        title: ["Kitchen routing monitor", "مراقبة توجيه الطلبات"],
        description: [
          "Check how orders reach each kitchen.",
          "تابع وصول الطلبات إلى كل مطبخ.",
        ],
      },
    ],
  },
];

export default function StaffWorkspaces({ locale }: { locale: "en" | "ar" }) {
  const language = locale === "ar" ? 1 : 0;
  const [restrictions, setRestrictions] = useState<{
    menu: boolean;
    ordering: boolean;
    reporting: boolean;
  } | null>(null);
  useEffect(() => {
    let active = true;
    void staffCall("access")
      .then((data) => {
        if (
          !active ||
          data.platform_verified ||
          !data.vendors?.length ||
          !data.vendors.every((v: any) =>
            Array.isArray(v.subscription_features),
          )
        )
          return;
        const features = data.vendors.flatMap(
          (v: any) => v.subscription_features,
        );
        setRestrictions({
          menu: !features.includes("menu"),
          ordering: !features.includes("ordering"),
          reporting: !features.includes("reporting"),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return (
    <nav
      className={styles.workspaces}
      aria-label={locale === "ar" ? "مساحات عمل الموظفين" : "Staff workspaces"}
    >
      {restrictions &&
        (restrictions.menu ||
          restrictions.ordering ||
          restrictions.reporting) && (
          <div className="ui-banner" role="status">
            <strong>
              {language ? "مزايا اشتراكك" : "Your subscription features"}
            </strong>
            <p>
              {restrictions.menu
                ? language
                  ? "فعّل اشتراكك لإدارة القائمة."
                  : "Activate your subscription to manage your menu."
                : language
                  ? "إدارة القائمة متاحة في باقتك."
                  : "Menu management is included in your plan."}{" "}
              {restrictions.ordering &&
                (language
                  ? "الطلبات الجديدة تتطلب باقة الخدمة."
                  : "New orders require the Service plan.")}{" "}
              {restrictions.reporting &&
                (language
                  ? "تقارير التشغيل تتطلب باقة الخدمة."
                  : "Operational reporting requires the Service plan.")}
            </p>
            <a href="/subscriptions">
              {language
                ? "إدارة الباقة أو ترقيتها"
                : "Manage or upgrade your plan"}
            </a>
            {restrictions.ordering && (
              <p>
                {language
                  ? "يمكنك إكمال الطلبات الحالية ومراجعة سجل المدفوعات."
                  : "You can still complete existing orders and review payment history."}
              </p>
            )}
          </div>
        )}
      {sections.map((section, index) => (
        <section
          key={section.title[0]}
          aria-labelledby={`workspace-section-${index}`}
        >
          <h2 id={`workspace-section-${index}`}>{section.title[language]}</h2>
          <p className={styles.hint}>{section.description[language]}</p>
          <div className={styles.grid}>
            {section.links.map(({ href, icon: Icon, title, description }) => (
              <a
                key={href}
                href={href}
                className={`${styles.link} ${index === 0 ? styles.service : ""} ${href === "/kitchen" ? styles.primary : ""}`}
              >
                <span className={styles.icon}>
                  <Icon size={24} aria-hidden="true" />
                </span>
                <span className={styles.copy}>
                  <span className={styles.title}>{title[language]}</span>
                  <span className={styles.description}>
                    {description[language]}
                  </span>
                </span>
                <ArrowRight
                  className={styles.arrow}
                  size={20}
                  aria-hidden="true"
                />
              </a>
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}
