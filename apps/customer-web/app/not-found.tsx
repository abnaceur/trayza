export default function NotFound() {
  return (
    <main id="main" tabIndex={-1} className="scan-arrival">
      <section className="guest-content">
        <h1>This page is unavailable.</h1>
        <p>Scan your table QR or ask venue staff for help.</p>
        <section lang="ar" dir="rtl">
          <h2>هذه الصفحة غير متاحة.</h2>
          <p>امسح رمز الطاولة أو اطلب المساعدة من موظفي القاعة.</p>
        </section>
        <a href="/">Back to the food hall · العودة إلى القاعة</a>
      </section>
    </main>
  );
}
