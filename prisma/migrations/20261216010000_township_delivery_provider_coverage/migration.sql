CREATE TABLE "delivery_township_providers" (
  "township_id" UUID NOT NULL REFERENCES "delivery_townships"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "provider_id" UUID NOT NULL REFERENCES "legacy_delivery_services"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "delivery_township_providers_pkey" PRIMARY KEY ("township_id", "provider_id")
);
CREATE INDEX "delivery_township_providers_provider_id_idx"
  ON "delivery_township_providers"("provider_id");
ALTER TABLE "delivery_township_providers" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "delivery_township_providers" FROM anon, authenticated;

WITH provider_city ("city_name", "provider_name", "fee") AS (
  VALUES
    ('yangon', 'POPI Delivery Service', 3000),
    ('yangon', 'Quick Delivery', 3000),
    ('yangon', '1hr Express', 4500),
    ('yangon', 'Trusted Delivery Service', 3000),
    ('yangon', 'Hello Yangon Delivery Service', 2500),
    ('yangon', 'IDOL Myanmar Service', 3000),
    ('yangon', 'Kyaw Delivery Service', 3000),
    ('yangon', '2 Leaders Delivery Service', 3000),
    ('yangon', 'CarryGo Delivery Service', 3000),
    ('yangon', '4U Transport & Delivery Service', 3500),
    ('yangon', 'Flybird Express', 3000),
    ('yangon', 'Bee Post Logistics & Delivery', 3000),
    ('yangon', 'MGL Express', 3500),
    ('yangon', 'Tee Business Group', 2500),
    ('yangon', 'O2O Last Mile Delivery', 3000),
    ('yangon', 'Arlupost Courier', 3000),
    ('yangon', 'Local Jetty / Ferry Rider Dispatch', 4000),
    ('mandalay', 'Angel in Town', 2500),
    ('mandalay', 'LYNN Cargo & Delivery Service', 2500),
    ('mandalay', '1hr Express (Mandalay)', 3500),
    ('mandalay', 'Mandalay GPO Local Courier', 2000),
    ('naypyidaw', 'Angel in Town (Nay Pyi Taw)', 3000),
    ('naypyidaw', 'Safe Delivery NPT', 3000),
    ('naypyidaw', 'Smart Delivery Service', 3000),
    ('naypyidaw', 'ZM Express', 3000),
    ('naypyidaw', 'First Cosmo Express', 3000),
    ('naypyidaw', 'APG Delivery Service', 2500),
    ('naypyidaw', 'Friends Delivery Pyinmana', 2500),
    ('naypyidaw', 'InfiniX Delivery Service', 2500),
    ('naypyidaw', 'SAN Delivery Service', 2500),
    ('naypyidaw', 'Pyae Phyo Win Delivery', 2500)
),
providers AS (
  INSERT INTO "legacy_delivery_services" ("id", "name", "is_active", "created_at", "updated_at")
  SELECT gen_random_uuid(), named."provider_name", TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM (SELECT DISTINCT "provider_name" FROM provider_city) AS named
  ON CONFLICT ("name") DO UPDATE
    SET "is_active" = TRUE, "updated_at" = CURRENT_TIMESTAMP
  RETURNING "id", "name"
),
prices AS (
  INSERT INTO "delivery_city_prices" ("id", "provider_id", "city_id", "fee", "is_active", "created_at", "updated_at")
  SELECT gen_random_uuid(), provider."id", city."id", provider_city."fee", TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM provider_city
  JOIN providers AS provider ON provider."name" = provider_city."provider_name"
  JOIN "delivery_cities" AS city ON city."name" = provider_city."city_name"
  ON CONFLICT ("provider_id", "city_id") DO UPDATE
    SET "fee" = EXCLUDED."fee", "is_active" = TRUE, "updated_at" = CURRENT_TIMESTAMP
  RETURNING "id"
),
coverage ("city_name", "township_name", "provider_names") AS (
  VALUES
    ('yangon', 'Ahlon', ARRAY['POPI Delivery Service', 'Quick Delivery', '1hr Express', 'Trusted Delivery Service']::TEXT[]),
    ('yangon', 'Bahan', ARRAY['Quick Delivery', 'POPI Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Botataung', ARRAY['POPI Delivery Service', 'Hello Yangon Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Dagon', ARRAY['POPI Delivery Service', 'Quick Delivery', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Dagon Seikkan', ARRAY['IDOL Myanmar Service', 'Kyaw Delivery Service', 'POPI Delivery Service']),
    ('yangon', 'Dala', ARRAY['Local Jetty / Ferry Rider Dispatch']),
    ('yangon', 'Dawbon', ARRAY['2 Leaders Delivery Service', 'CarryGo Delivery Service', 'POPI Delivery Service']),
    ('yangon', 'East Dagon', ARRAY['IDOL Myanmar Service', 'Kyaw Delivery Service', 'POPI Delivery Service']),
    ('yangon', 'Hlaing', ARRAY['Quick Delivery', 'POPI Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Hlaingthaya East', ARRAY['POPI Delivery Service', 'Trusted Delivery Service']),
    ('yangon', 'Hlaingthaya West', ARRAY['POPI Delivery Service', 'Trusted Delivery Service']),
    ('yangon', 'Insein', ARRAY['4U Transport & Delivery Service', 'Flybird Express', 'POPI Delivery Service']),
    ('yangon', 'Kamayut', ARRAY['Quick Delivery', 'POPI Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Kyauktada', ARRAY['POPI Delivery Service', 'Hello Yangon Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Kyimyindaing', ARRAY['POPI Delivery Service', 'Quick Delivery', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Lanmadaw', ARRAY['Tee Business Group', 'POPI Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Latha', ARRAY['Tee Business Group', 'POPI Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Mayangon', ARRAY['MGL Express', 'Flybird Express', 'Quick Delivery', 'POPI Delivery Service']),
    ('yangon', 'Mingala Taungnyunt', ARRAY['Hello Yangon Delivery Service', 'POPI Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Mingaladon', ARRAY['4U Transport & Delivery Service', 'Flybird Express', 'POPI Delivery Service']),
    ('yangon', 'North Dagon', ARRAY['Kyaw Delivery Service', 'IDOL Myanmar Service', 'POPI Delivery Service']),
    ('yangon', 'North Okkalapa', ARRAY['Flybird Express', 'Bee Post Logistics & Delivery', 'POPI Delivery Service']),
    ('yangon', 'Pabedan', ARRAY['POPI Delivery Service', 'Hello Yangon Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Pazundaung', ARRAY['CarryGo Delivery Service', 'POPI Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Sanchaung', ARRAY['Quick Delivery', 'POPI Delivery Service', '1hr Express', 'Trusted Delivery Service']),
    ('yangon', 'Seikkyi Kanaungto', ARRAY['Local Jetty / Ferry Rider Dispatch']),
    ('yangon', 'Shwepyitha', ARRAY['4U Transport & Delivery Service', 'POPI Delivery Service', 'Trusted Delivery Service']),
    ('yangon', 'South Dagon', ARRAY['IDOL Myanmar Service', 'Kyaw Delivery Service', 'POPI Delivery Service']),
    ('yangon', 'South Okkalapa', ARRAY['2 Leaders Delivery Service', 'Kyaw Delivery Service', 'POPI Delivery Service']),
    ('yangon', 'Tamwe', ARRAY['2 Leaders Delivery Service', 'Quick Delivery', 'POPI Delivery Service', 'Trusted Delivery Service']),
    ('yangon', 'Thaketa', ARRAY['2 Leaders Delivery Service', 'CarryGo Delivery Service', 'POPI Delivery Service']),
    ('yangon', 'Thingangyun', ARRAY['O2O Last Mile Delivery', '2 Leaders Delivery Service', 'POPI Delivery Service']),
    ('yangon', 'Yankin', ARRAY['Arlupost Courier', 'Quick Delivery', 'POPI Delivery Service', 'Trusted Delivery Service']),
    ('mandalay', 'Amarapura', ARRAY['LYNN Cargo & Delivery Service', 'Angel in Town']),
    ('mandalay', 'Aungmyethazan', ARRAY['Angel in Town', 'LYNN Cargo & Delivery Service', '1hr Express (Mandalay)', 'Mandalay GPO Local Courier']),
    ('mandalay', 'Chanayethazan', ARRAY['Angel in Town', 'LYNN Cargo & Delivery Service', '1hr Express (Mandalay)', 'Mandalay GPO Local Courier']),
    ('mandalay', 'Chanmyathazi', ARRAY['Angel in Town', 'LYNN Cargo & Delivery Service', '1hr Express (Mandalay)']),
    ('mandalay', 'Maha Aungmye', ARRAY['Angel in Town', 'LYNN Cargo & Delivery Service', '1hr Express (Mandalay)']),
    ('mandalay', 'Patheingyi', ARRAY['LYNN Cargo & Delivery Service', 'Angel in Town']),
    ('mandalay', 'Pyigyidagun', ARRAY['LYNN Cargo & Delivery Service', 'Angel in Town']),
    ('naypyidaw', 'Dekkhinathiri', ARRAY['Angel in Town (Nay Pyi Taw)', 'Safe Delivery NPT', 'Smart Delivery Service', 'ZM Express']),
    ('naypyidaw', 'Lewe', ARRAY['APG Delivery Service', 'Friends Delivery Pyinmana', 'InfiniX Delivery Service']),
    ('naypyidaw', 'Ottarathiri', ARRAY['Angel in Town (Nay Pyi Taw)', 'Safe Delivery NPT', 'First Cosmo Express']),
    ('naypyidaw', 'Pobbathiri', ARRAY['Angel in Town (Nay Pyi Taw)', 'Safe Delivery NPT', 'First Cosmo Express']),
    ('naypyidaw', 'Pyinmana', ARRAY['APG Delivery Service', 'Friends Delivery Pyinmana', 'InfiniX Delivery Service', 'SAN Delivery Service', 'Pyae Phyo Win Delivery']),
    ('naypyidaw', 'Tatkon', ARRAY['APG Delivery Service', 'Friends Delivery Pyinmana']),
    ('naypyidaw', 'Zabuthiri', ARRAY['Angel in Town (Nay Pyi Taw)', 'Smart Delivery Service', 'ZM Express', 'Safe Delivery NPT']),
    ('naypyidaw', 'Zeyarthiri', ARRAY['Angel in Town (Nay Pyi Taw)', 'Safe Delivery NPT', 'First Cosmo Express'])
),
coverage_rows AS (
  INSERT INTO "delivery_township_providers" ("township_id", "provider_id", "created_at")
  SELECT township."id", provider."id", CURRENT_TIMESTAMP
  FROM coverage
  JOIN "delivery_cities" AS city ON city."name" = coverage."city_name"
  JOIN "delivery_townships" AS township
    ON township."city_id" = city."id" AND township."name" = coverage."township_name"
  CROSS JOIN LATERAL UNNEST(coverage."provider_names") AS requested("provider_name")
  JOIN providers AS provider ON provider."name" = requested."provider_name"
  ON CONFLICT ("township_id", "provider_id") DO NOTHING
  RETURNING "township_id"
)
SELECT (SELECT COUNT(*) FROM prices) AS "seeded_city_prices",
       (SELECT COUNT(*) FROM coverage_rows) AS "seeded_township_coverage";
