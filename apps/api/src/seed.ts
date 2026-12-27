import { db } from "./prisma/db.js";
import { hashPassword } from "./modules/auth/password.js";

const DEMO_PASSWORD = "DemoPass123!";

const countries = [
  { code: "AE", name_en: "United Arab Emirates", name_ar: "الإمارات العربية المتحدة" },
  { code: "AT", name_en: "Austria", name_ar: "النمسا" },
  { code: "AU", name_en: "Australia", name_ar: "أستراليا" },
  { code: "BE", name_en: "Belgium", name_ar: "بلجيكا" },
  { code: "BH", name_en: "Bahrain", name_ar: "البحرين" },
  { code: "CA", name_en: "Canada", name_ar: "كندا" },
  { code: "CH", name_en: "Switzerland", name_ar: "سويسرا" },
  { code: "CN", name_en: "China", name_ar: "الصين" },
  { code: "CY", name_en: "Cyprus", name_ar: "قبرص" },
  { code: "CZ", name_en: "Czechia", name_ar: "التشيك" },
  { code: "DE", name_en: "Germany", name_ar: "ألمانيا" },
  { code: "DK", name_en: "Denmark", name_ar: "الدنمارك" },
  { code: "ES", name_en: "Spain", name_ar: "إسبانيا" },
  { code: "FI", name_en: "Finland", name_ar: "فنلندا" },
  { code: "FR", name_en: "France", name_ar: "فرنسا" },
  { code: "GB", name_en: "United Kingdom", name_ar: "المملكة المتحدة" },
  { code: "GR", name_en: "Greece", name_ar: "اليونان" },
  { code: "HK", name_en: "Hong Kong", name_ar: "هونغ كونغ" },
  { code: "HU", name_en: "Hungary", name_ar: "المجر" },
  { code: "ID", name_en: "Indonesia", name_ar: "إندونيسيا" },
  { code: "IE", name_en: "Ireland", name_ar: "أيرلندا" },
  { code: "IN", name_en: "India", name_ar: "الهند" },
  { code: "IT", name_en: "Italy", name_ar: "إيطاليا" },
  { code: "JO", name_en: "Jordan", name_ar: "الأردن" },
  { code: "JP", name_en: "Japan", name_ar: "اليابان" },
  { code: "KR", name_en: "South Korea", name_ar: "كوريا الجنوبية" },
  { code: "KW", name_en: "Kuwait", name_ar: "الكويت" },
  { code: "LB", name_en: "Lebanon", name_ar: "لبنان" },
  { code: "MY", name_en: "Malaysia", name_ar: "ماليزيا" },
  { code: "NL", name_en: "Netherlands", name_ar: "هولندا" },
  { code: "NO", name_en: "Norway", name_ar: "النرويج" },
  { code: "NZ", name_en: "New Zealand", name_ar: "نيوزيلندا" },
  { code: "OM", name_en: "Oman", name_ar: "عُمان" },
  { code: "PL", name_en: "Poland", name_ar: "بولندا" },
  { code: "PT", name_en: "Portugal", name_ar: "البرتغال" },
  { code: "QA", name_en: "Qatar", name_ar: "قطر" },
  { code: "SA", name_en: "Saudi Arabia", name_ar: "السعودية" },
  { code: "SE", name_en: "Sweden", name_ar: "السويد" },
  { code: "SG", name_en: "Singapore", name_ar: "سنغافورة" },
  { code: "TH", name_en: "Thailand", name_ar: "تايلاند" },
  { code: "TR", name_en: "Turkey", name_ar: "تركيا" },
  { code: "US", name_en: "United States", name_ar: "الولايات المتحدة" },
  { code: "ZA", name_en: "South Africa", name_ar: "جنوب أفريقيا" },
] as const;

async function upsertCountry(country: (typeof countries)[number]): Promise<void> {
  const existing = await db.orm.public.countries.where({ code: country.code }).first();
  if (existing) {
    return;
  }
  await db.orm.public.countries.create(country);
}

async function upsertUser(input: {
  email: string;
  name: string;
  preferred_locale: "en" | "ar";
  is_admin: boolean;
  password_hash: string;
}): Promise<{ id: string }> {
  const existing = await db.orm.public.users.where({ email: input.email }).first();
  if (existing) {
    await db.orm.public.users
      .where({ id: existing.id })
      .updateFirst({ password_hash: input.password_hash });
    return existing;
  }
  return db.orm.public.users.create(input);
}

async function ensureApprovedVerification(userId: string, adminId: string): Promise<void> {
  const existing = await db.orm.public.id_verifications
    .where({ user_id: userId, status: "APPROVED" })
    .first();
  if (existing) {
    return;
  }
  const now = new Date();
  await db.orm.public.id_verifications.create({
    user_id: userId,
    status: "APPROVED",
    consented_at: now,
    reviewed_at: now,
    reviewed_by: adminId,
    files_deleted_at: now,
  });
}

async function ensureRequest(input: {
  customer_id: string;
  product_url: string;
  title: string;
  country_code: string;
  deadline: string;
}): Promise<void> {
  const existing = await db.orm.public.requests
    .where({
      customer_id: input.customer_id,
      title: input.title,
      closed_at: null,
    })
    .first();
  if (existing) {
    return;
  }
  await db.orm.public.requests.create(input);
}

async function seed(): Promise<void> {
  const password_hash = await hashPassword(DEMO_PASSWORD);

  for (const country of countries) {
    await upsertCountry(country);
  }

  const admin = await upsertUser({
    email: "admin@bringit.local",
    name: "BringIt Admin",
    preferred_locale: "en",
    is_admin: true,
    password_hash,
  });

  const customerEn = await upsertUser({
    email: "customer@bringit.local",
    name: "Nour Hassan",
    preferred_locale: "en",
    is_admin: false,
    password_hash,
  });
  const customerAr = await upsertUser({
    email: "customer.ar@bringit.local",
    name: "ليلى محمود",
    preferred_locale: "ar",
    is_admin: false,
    password_hash,
  });
  const travellerEn = await upsertUser({
    email: "traveller@bringit.local",
    name: "Omar Farouk",
    preferred_locale: "en",
    is_admin: false,
    password_hash,
  });
  const travellerAr = await upsertUser({
    email: "traveller.ar@bringit.local",
    name: "يوسف عادل",
    preferred_locale: "ar",
    is_admin: false,
    password_hash,
  });
  const dual = await upsertUser({
    email: "both@bringit.local",
    name: "Mona Saleh",
    preferred_locale: "en",
    is_admin: false,
    password_hash,
  });

  for (const user of [customerEn, customerAr, travellerEn, travellerAr, dual]) {
    await ensureApprovedVerification(user.id, admin.id);
  }

  await ensureRequest({
    customer_id: customerEn.id,
    product_url: "https://www.apple.com/shop/buy-airpods/airpods-pro-3",
    title: "AirPods Pro",
    country_code: "US",
    deadline: "2027-03-15",
  });
  await ensureRequest({
    customer_id: customerAr.id,
    product_url: "https://www.sony.com/electronics/headband-headphones/wh-1000xm5",
    title: "سماعات سوني WH-1000XM5",
    country_code: "JP",
    deadline: "2027-04-01",
  });
  await ensureRequest({
    customer_id: dual.id,
    product_url: "https://www.adidas.com/us/samba-og-shoes",
    title: "Adidas Samba OG",
    country_code: "DE",
    deadline: "2027-03-20",
  });
  await ensureRequest({
    customer_id: customerEn.id,
    product_url: "https://www.dyson.com/hair-care/hair-dryers/supersonic",
    title: "Dyson Supersonic",
    country_code: "GB",
    deadline: "2027-05-10",
  });
  await ensureRequest({
    customer_id: customerEn.id,
    product_url: "https://www.nintendo.com/us/store/products/nintendo-switch-oled-model-white-set-116241/",
    title: "Nintendo Switch OLED",
    country_code: "JP",
    deadline: "2027-04-18",
  });
  await ensureRequest({
    customer_id: dual.id,
    product_url: "https://www.amazon.com/kindle-paperwhite",
    title: "Kindle Paperwhite",
    country_code: "US",
    deadline: "2027-03-28",
  });
  await ensureRequest({
    customer_id: customerAr.id,
    product_url: "https://www.canon.com/en/support/r50",
    title: "كاميرا كانون EOS R50",
    country_code: "JP",
    deadline: "2027-04-22",
  });
  await ensureRequest({
    customer_id: customerEn.id,
    product_url: "https://www.bose.com/p/headphones/bose-quietcomfort-ultra-headphones/QCUH-HEADPHONEARN.html",
    title: "Bose QuietComfort Ultra Headphones",
    country_code: "US",
    deadline: "2027-05-02",
  });

  console.log("Seeded demo accounts (password DemoPass123!):");
  console.log("  admin@bringit.local");
  console.log("  customer@bringit.local");
  console.log("  customer.ar@bringit.local");
  console.log("  traveller@bringit.local");
  console.log("  traveller.ar@bringit.local");
  console.log("  both@bringit.local");
}

try {
  await seed();
} finally {
  await db.close();
}
