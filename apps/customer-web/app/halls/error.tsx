"use client";

export default function HallError({ retry }: { retry: () => void }) {
  return (
    <main id="main" className="guest-shell" aria-labelledby="hall-error-title">
      <h1 id="hall-error-title">Menus are temporarily unavailable</h1>
      <p>We could not confirm the latest menus. Your saved basket has not been cleared.</p>
      <p lang="ar" dir="rtl">القوائم غير متاحة مؤقتاً. يرجى المحاولة مرة أخرى.</p>
      <button type="button" onClick={retry}>Retry menus / إعادة المحاولة</button>
      <p><a href="/">Back to halls / العودة إلى الصالات</a></p>
    </main>
  );
}
