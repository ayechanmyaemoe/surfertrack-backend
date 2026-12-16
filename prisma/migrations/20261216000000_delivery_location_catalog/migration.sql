CREATE TABLE "delivery_cities" (
  "id" UUID NOT NULL PRIMARY KEY,
  "name" VARCHAR(120) NOT NULL UNIQUE,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "delivery_cities_name_normalized" CHECK ("name" = lower(btrim("name")) AND length("name") > 0)
);

CREATE TABLE "delivery_townships" (
  "id" UUID NOT NULL PRIMARY KEY,
  "city_id" UUID NOT NULL REFERENCES "delivery_cities"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" VARCHAR(120) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "delivery_townships_city_id_name_key" UNIQUE ("city_id", "name"),
  CONSTRAINT "delivery_townships_name_nonempty" CHECK (length(btrim("name")) > 0)
);

ALTER TABLE "delivery_cities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "delivery_townships" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "delivery_cities" FROM anon, authenticated;
REVOKE ALL ON TABLE "delivery_townships" FROM anon, authenticated;

ALTER TABLE "delivery_city_prices" ADD COLUMN "city_id" UUID;

INSERT INTO "delivery_cities" ("id", "name", "created_at", "updated_at")
SELECT gen_random_uuid(), lower(btrim("city")), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "delivery_city_prices"
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "delivery_cities" ("id", "name", "created_at", "updated_at")
VALUES
  (gen_random_uuid(), 'yangon', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'mandalay', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'naypyidaw', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;

UPDATE "delivery_city_prices" AS price
SET "city_id" = city."id"
FROM "delivery_cities" AS city
WHERE city."name" = lower(btrim(price."city"));

ALTER TABLE "delivery_city_prices" ALTER COLUMN "city_id" SET NOT NULL;
DROP INDEX "delivery_city_prices_provider_id_city_key";
DROP INDEX "delivery_city_prices_city_is_active_idx";
ALTER TABLE "delivery_city_prices" DROP CONSTRAINT "delivery_city_prices_city_normalized";
ALTER TABLE "delivery_city_prices" DROP COLUMN "city";
ALTER TABLE "delivery_city_prices"
  ADD CONSTRAINT "delivery_city_prices_city_id_fkey"
  FOREIGN KEY ("city_id") REFERENCES "delivery_cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "delivery_city_prices_provider_id_city_id_key"
  ON "delivery_city_prices"("provider_id", "city_id");
CREATE INDEX "delivery_city_prices_city_id_is_active_idx"
  ON "delivery_city_prices"("city_id", "is_active");

WITH location ("city_name", "township_name") AS (
  VALUES
    ('yangon', 'Ahlon'),
    ('yangon', 'Bahan'),
    ('yangon', 'Botataung'),
    ('yangon', 'Dagon'),
    ('yangon', 'Dagon Seikkan'),
    ('yangon', 'Dala'),
    ('yangon', 'Dawbon'),
    ('yangon', 'East Dagon'),
    ('yangon', 'Hlaing'),
    ('yangon', 'Hlaingthaya East'),
    ('yangon', 'Hlaingthaya West'),
    ('yangon', 'Insein'),
    ('yangon', 'Kamayut'),
    ('yangon', 'Kyauktada'),
    ('yangon', 'Kyimyindaing'),
    ('yangon', 'Lanmadaw'),
    ('yangon', 'Latha'),
    ('yangon', 'Mayangon'),
    ('yangon', 'Mingala Taungnyunt'),
    ('yangon', 'Mingaladon'),
    ('yangon', 'North Dagon'),
    ('yangon', 'North Okkalapa'),
    ('yangon', 'Pabedan'),
    ('yangon', 'Pazundaung'),
    ('yangon', 'Sanchaung'),
    ('yangon', 'Seikkyi Kanaungto'),
    ('yangon', 'Shwepyitha'),
    ('yangon', 'South Dagon'),
    ('yangon', 'South Okkalapa'),
    ('yangon', 'Tamwe'),
    ('yangon', 'Thaketa'),
    ('yangon', 'Thingangyun'),
    ('yangon', 'Yankin'),
    ('mandalay', 'Amarapura'),
    ('mandalay', 'Aungmyethazan'),
    ('mandalay', 'Chanayethazan'),
    ('mandalay', 'Chanmyathazi'),
    ('mandalay', 'Maha Aungmye'),
    ('mandalay', 'Patheingyi'),
    ('mandalay', 'Pyigyidagun'),
    ('naypyidaw', 'Dekkhinathiri'),
    ('naypyidaw', 'Lewe'),
    ('naypyidaw', 'Ottarathiri'),
    ('naypyidaw', 'Pobbathiri'),
    ('naypyidaw', 'Pyinmana'),
    ('naypyidaw', 'Tatkon'),
    ('naypyidaw', 'Zabuthiri'),
    ('naypyidaw', 'Zeyarthiri')
)
INSERT INTO "delivery_townships" ("id", "city_id", "name", "created_at", "updated_at")
SELECT gen_random_uuid(), city."id", location."township_name", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM location
JOIN "delivery_cities" AS city ON city."name" = location."city_name"
ON CONFLICT ("city_id", "name") DO NOTHING;
