import type { Metadata } from "next";
import styles from "../../components/marketing/marketing.module.css";
export const metadata: Metadata = {
  title: "Trayza · Account and enquiry privacy",
  robots: { index: false, follow: true },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const ar = (await searchParams).lang === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  return (
    <div
      className={styles.site}
      lang={ar ? "ar" : "en"}
      dir={ar ? "rtl" : "ltr"}
    >
      <main id="main" tabIndex={-1} className={styles.privacy}>
        <a href={ar ? "/?lang=ar" : "/"}>
          {t("← Back to Trayza", "العودة إلى تريزا ←")}
        </a>
        <h1>{t("Your account, enquiry & privacy", "حسابك وطلبك وخصوصيتك")}</h1>
        <p>
          {t(
            "This notice covers restaurant account signup, subscriptions, and demo enquiries. Restaurant ordering has its own policies.",
            "يشمل هذا الإشعار إنشاء حساب المطعم والاشتراكات وطلبات العرض التوضيحي. لطلبات المطاعم سياسات منفصلة.",
          )}
        </p>
        <h2>{t("What we collect", "البيانات التي نجمعها")}</h2>
        <p>
          {t(
            "Your name, email, business name, location count, selected plan, billing preference, language, consent and submission date, plus the phone number and message if you provide them. Please do not include payment details, passwords or sensitive information in your message.",
            "اسمك وبريدك واسم منشأتك وعدد الفروع والباقة وفترة الفوترة واللغة والموافقة وتاريخ الإرسال، ورقم الهاتف والرسالة إذا قدمتهما. يرجى عدم تضمين بيانات الدفع أو كلمات المرور أو المعلومات الحساسة.",
          )}
        </p>
        <h2>{t("How we use it", "كيف نستخدم البيانات")}</h2>
        <p>
          {t(
            "We save your request so authorised Trayza administrators can review it and contact you about a demo, pricing and setup. Submitting an enquiry does not start a subscription or authorise a payment. This form does not enrol you in a newsletter.",
            "نحفظ طلبك ليراجعه مسؤولو تريزا المخولون ويتواصلوا معك بشأن العرض والأسعار والإعداد. لا يبدأ إرسال الطلب اشتراكاً ولا يجيز أي دفع، ولا يسجلك في نشرة بريدية.",
          )}
        </p>
        <h2>
          {t(
            "Restaurant accounts and subscriptions",
            "حسابات المطاعم والاشتراكات",
          )}
        </h2>
        <p>
          {t(
            "When you sign up, we store your owner name, restaurant name, email, account identifiers, consent record and subscription history. Your password is handled by our authentication service; card details are entered on Stripe. We store Stripe customer and subscription identifiers, payment status and invoice links to manage access, renewals and billing support. Account and billing records are separate from enquiries and are not deleted by the 180-day enquiry cleanup.",
            "عند التسجيل نحفظ اسم المالك والمطعم والبريد الإلكتروني ومعرفات الحساب وسجل الموافقة والاشتراك. تعالج خدمة المصادقة كلمة المرور وتُدخل بيانات البطاقة لدى Stripe. نحفظ معرفات العميل والاشتراك وحالة الدفع وروابط الفواتير لإدارة الصلاحيات والتجديد والدعم. سجلات الحساب والفوترة منفصلة عن طلبات الاستفسار ولا تُحذف بتنظيف الاستفسارات بعد 180 يوماً.",
          )}
        </p>
        <h2>{t("Access and removal", "الوصول والحذف")}</h2>
        <p>
          {t(
            "Enquiries are scheduled for deletion after 180 days. The cleanup runs hourly; backup copies follow the backup retention schedule. To request a correction or earlier deletion, submit an enquiry using the same email with “Privacy request” in the message, or reply to the team when they contact you. We may need to verify your identity before acting.",
            "تُجدول الطلبات للحذف بعد 180 يوماً. تعمل عملية التنظيف كل ساعة، وتتبع النسخ الاحتياطية جدول الاحتفاظ بالنسخ. لطلب التصحيح أو الحذف المبكر، أرسل طلباً بنفس البريد مع عبارة «طلب خصوصية» في الرسالة، أو رد على الفريق عند التواصل معك. قد نحتاج للتحقق من هويتك قبل التنفيذ.",
          )}
        </p>
        <h2>{t("The interactive demo", "التجربة التفاعلية")}</h2>
        <p>
          {t(
            "Demo selections stay in your browser’s current page state. They are not submitted as restaurant orders and disappear when the page is reloaded.",
            "تبقى اختيارات التجربة في حالة الصفحة الحالية داخل متصفحك. لا تُرسل كطلبات مطعم وتختفي عند إعادة تحميل الصفحة.",
          )}
        </p>
        <a href={ar ? "/?lang=ar#contact" : "/#contact"}>
          {t("Contact the team", "تواصل مع الفريق")}
        </a>
      </main>
    </div>
  );
}
