export const plans = [
  {
    id: "menu",
    name: ["Menu", "القائمة"],
    monthly: 99,
    annual: 990,
    description: ["A menu that feels like you.", "قائمة تعكس هوية مطعمك."],
    features: [
      ["One restaurant location", "فرع واحد"],
      ["English & Arabic digital menu", "قائمة رقمية بالعربية والإنجليزية"],
      ["Your logo, colours & menu photos", "شعارك وألوانك وصور الأطباق"],
      ["Modifiers & availability updates", "خيارات الأطباق وتحديث التوفر"],
      ["Printable QR artwork", "تصاميم QR جاهزة للطباعة"],
    ],
  },
  {
    id: "service",
    name: ["Service", "الخدمة"],
    monthly: 299,
    annual: 2990,
    description: [
      "Connect your tables to your team.",
      "اربط طاولاتك بفريق العمل.",
    ],
    features: [
      ["Everything in Menu", "كل مزايا باقة القائمة"],
      ["QR table ordering", "الطلب من الطاولة عبر QR"],
      ["Kitchen display & runner workflow", "شاشة المطبخ ومتابعة خدمة الصالة"],
      ["Cashier payment workflow", "متابعة الدفع لدى الكاشير"],
      ["Staff roles & order reporting", "صلاحيات الموظفين وتقارير الطلبات"],
    ],
  },
  {
    id: "groups",
    name: ["Food Halls & Groups", "قاعات الطعام والمجموعات"],
    monthly: null,
    annual: null,
    description: ["Built around your operation.", "حل يناسب احتياجات منشأتك."],
    features: [
      ["Multiple restaurants or locations", "مطاعم أو فروع متعددة"],
      ["Venue administration", "إدارة القاعة"],
      ["Scoped access for every team", "صلاحيات محددة لكل فريق"],
      ["Operational reporting", "تقارير تشغيلية"],
      ["Assisted setup & rollout", "مساعدة في الإعداد والإطلاق"],
    ],
  },
] as const;
export type PlanId = (typeof plans)[number]["id"];

export const featureDetails: Record<
  string,
  readonly (readonly [string, string])[]
> = {
  menu: [
    ["English & Arabic digital menu", "قائمة رقمية بالعربية والإنجليزية"],
    [
      "Your logo, colours, dish photos and menu descriptions",
      "شعارك وألوانك وصور الأطباق وأوصافها",
    ],
    [
      "Categories, sizes, modifiers, allergens and dietary labels",
      "تصنيفات وأحجام وإضافات ومسببات الحساسية والخيارات الغذائية",
    ],
    ["Update prices and item availability", "تحديث الأسعار وتوفر الأصناف"],
    [
      "Table QR codes and printable QR artwork",
      "رموز QR للطاولات وتصاميم جاهزة للطباعة",
    ],
  ],
  ordering: [
    ["QR table ordering and pickup", "الطلب من الطاولة عبر QR والاستلام"],
    [
      "Kitchen display and order status updates",
      "شاشة المطبخ وتحديث حالة الطلب",
    ],
    [
      "Runner assignments and table delivery",
      "توزيع المهام وتوصيل الطلبات للطاولات",
    ],
    [
      "Cashier collection and order corrections",
      "التحصيل لدى الكاشير وتصحيح الطلبات",
    ],
    [
      "Online guest payments after merchant activation",
      "دفع الضيوف إلكترونياً بعد تفعيل حساب التاجر",
    ],
  ],
  reporting: [
    [
      "Order volumes, sales and hourly trends",
      "أعداد الطلبات والمبيعات والمؤشرات حسب الساعة",
    ],
    [
      "Preparation times, late orders and top dishes",
      "أوقات التحضير والطلبات المتأخرة والأطباق الأكثر طلباً",
    ],
    [
      "Restaurant operational performance reports",
      "تقارير الأداء التشغيلي للمطعم",
    ],
  ],
};
export function detailedFeatures(features: readonly string[]) {
  return features.flatMap((feature) => featureDetails[feature] || []);
}
