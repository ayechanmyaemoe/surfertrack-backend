ALTER TABLE "delivery_township_providers"
  ADD COLUMN "fee" DECIMAL(12, 2);

WITH fee_groups ("city_name", "provider_name", "fee", "township_names") AS (
  VALUES
    ('yangon', 'POPI Delivery Service', 3000, ARRAY['Ahlon', 'Bahan', 'Botataung', 'Dagon', 'Dawbon', 'Hlaing', 'Insein', 'Kamayut', 'Kyauktada', 'Kyimyindaing', 'Lanmadaw', 'Latha', 'Mayangon', 'Mingala Taungnyunt', 'Mingaladon', 'North Dagon', 'North Okkalapa', 'Pabedan', 'Pazundaung', 'Sanchaung', 'South Okkalapa', 'Tamwe', 'Thaketa', 'Thingangyun', 'Yankin']::TEXT[]),
    ('yangon', 'POPI Delivery Service', 3500, ARRAY['Dagon Seikkan', 'East Dagon', 'Hlaingthaya East', 'Hlaingthaya West', 'Shwepyitha', 'South Dagon']),
    ('yangon', 'Quick Delivery', 3000, ARRAY['Ahlon', 'Bahan', 'Dagon', 'Hlaing', 'Kamayut', 'Kyimyindaing', 'Mayangon', 'Sanchaung', 'Tamwe', 'Yankin']),
    ('yangon', '1hr Express', 4500, ARRAY['Ahlon', 'Bahan', 'Botataung', 'Dagon', 'Kyauktada', 'Kyimyindaing', 'Lanmadaw', 'Latha', 'Mingala Taungnyunt', 'Pabedan', 'Pazundaung', 'Sanchaung']),
    ('yangon', '1hr Express', 5000, ARRAY['Hlaing', 'Kamayut']),
    ('yangon', 'Trusted Delivery Service', 3000, ARRAY['Ahlon', 'Bahan', 'Botataung', 'Dagon', 'Hlaing', 'Kamayut', 'Kyauktada', 'Kyimyindaing', 'Lanmadaw', 'Latha', 'Mingala Taungnyunt', 'Pabedan', 'Pazundaung', 'Sanchaung', 'Tamwe', 'Yankin']),
    ('yangon', 'Trusted Delivery Service', 3500, ARRAY['Hlaingthaya East', 'Hlaingthaya West', 'Shwepyitha']),
    ('yangon', 'Hello Yangon Delivery Service', 2500, ARRAY['Botataung', 'Kyauktada', 'Mingala Taungnyunt', 'Pabedan']),
    ('yangon', 'CarryGo Delivery Service', 3000, ARRAY['Dawbon', 'Pazundaung', 'Thaketa']),
    ('yangon', 'Arlupost Courier', 3000, ARRAY['Yankin']),
    ('yangon', 'Tee Business Group', 2500, ARRAY['Lanmadaw', 'Latha']),
    ('yangon', '4U Transport & Delivery Service', 3500, ARRAY['Insein', 'Mingaladon', 'Shwepyitha']),
    ('yangon', 'Flybird Express', 3000, ARRAY['Insein', 'Mayangon', 'Mingaladon', 'North Okkalapa']),
    ('yangon', 'Bee Post Logistics & Delivery', 3000, ARRAY['North Okkalapa']),
    ('yangon', 'MGL Express', 3500, ARRAY['Mayangon']),
    ('yangon', 'IDOL Myanmar Service', 3500, ARRAY['Dagon Seikkan']),
    ('yangon', 'IDOL Myanmar Service', 3000, ARRAY['East Dagon', 'North Dagon', 'South Dagon']),
    ('yangon', 'Kyaw Delivery Service', 3500, ARRAY['Dagon Seikkan']),
    ('yangon', 'Kyaw Delivery Service', 3000, ARRAY['East Dagon', 'North Dagon', 'South Dagon', 'South Okkalapa']),
    ('yangon', '2 Leaders Delivery Service', 3000, ARRAY['Dawbon', 'South Okkalapa', 'Tamwe', 'Thaketa', 'Thingangyun']),
    ('yangon', 'O2O Last Mile Delivery', 3000, ARRAY['Thingangyun']),
    ('yangon', 'Local Jetty / Ferry Rider Dispatch', 4000, ARRAY['Dala', 'Seikkyi Kanaungto']),
    ('mandalay', 'Angel in Town', 3000, ARRAY['Amarapura', 'Pyigyidagun']),
    ('mandalay', 'Angel in Town', 2500, ARRAY['Aungmyethazan', 'Chanayethazan', 'Chanmyathazi', 'Maha Aungmye']),
    ('mandalay', 'Angel in Town', 3500, ARRAY['Patheingyi']),
    ('mandalay', 'LYNN Cargo & Delivery Service', 3000, ARRAY['Amarapura', 'Patheingyi', 'Pyigyidagun']),
    ('mandalay', 'LYNN Cargo & Delivery Service', 2500, ARRAY['Aungmyethazan', 'Chanayethazan', 'Chanmyathazi', 'Maha Aungmye']),
    ('mandalay', '1hr Express (Mandalay)', 3500, ARRAY['Aungmyethazan', 'Chanayethazan', 'Chanmyathazi', 'Maha Aungmye']),
    ('mandalay', 'Mandalay GPO Local Courier', 2000, ARRAY['Aungmyethazan', 'Chanayethazan']),
    ('naypyidaw', 'Angel in Town (Nay Pyi Taw)', 3000, ARRAY['Dekkhinathiri', 'Ottarathiri', 'Pobbathiri', 'Zabuthiri', 'Zeyarthiri']),
    ('naypyidaw', 'Safe Delivery NPT', 3000, ARRAY['Dekkhinathiri', 'Ottarathiri', 'Pobbathiri', 'Zabuthiri', 'Zeyarthiri']),
    ('naypyidaw', 'Smart Delivery Service', 3000, ARRAY['Dekkhinathiri', 'Zabuthiri']),
    ('naypyidaw', 'ZM Express', 3000, ARRAY['Dekkhinathiri', 'Zabuthiri']),
    ('naypyidaw', 'First Cosmo Express', 3000, ARRAY['Ottarathiri', 'Pobbathiri', 'Zeyarthiri']),
    ('naypyidaw', 'APG Delivery Service', 3000, ARRAY['Lewe']),
    ('naypyidaw', 'APG Delivery Service', 2500, ARRAY['Pyinmana']),
    ('naypyidaw', 'APG Delivery Service', 4000, ARRAY['Tatkon']),
    ('naypyidaw', 'Friends Delivery Pyinmana', 3000, ARRAY['Lewe']),
    ('naypyidaw', 'Friends Delivery Pyinmana', 2500, ARRAY['Pyinmana']),
    ('naypyidaw', 'Friends Delivery Pyinmana', 4000, ARRAY['Tatkon']),
    ('naypyidaw', 'InfiniX Delivery Service', 3000, ARRAY['Lewe']),
    ('naypyidaw', 'InfiniX Delivery Service', 2500, ARRAY['Pyinmana']),
    ('naypyidaw', 'SAN Delivery Service', 2500, ARRAY['Pyinmana']),
    ('naypyidaw', 'Pyae Phyo Win Delivery', 2500, ARRAY['Pyinmana'])
),
fee_rows AS (
  SELECT township."id" AS "township_id", provider."id" AS "provider_id", fee_group."fee"
  FROM fee_groups AS fee_group
  CROSS JOIN LATERAL UNNEST(fee_group."township_names") AS requested("township_name")
  JOIN "delivery_cities" AS city ON city."name" = fee_group."city_name"
  JOIN "delivery_townships" AS township
    ON township."city_id" = city."id" AND township."name" = requested."township_name"
  JOIN "legacy_delivery_services" AS provider ON provider."name" = fee_group."provider_name"
)
UPDATE "delivery_township_providers" AS coverage
SET "fee" = fee_rows."fee"
FROM fee_rows
WHERE coverage."township_id" = fee_rows."township_id"
  AND coverage."provider_id" = fee_rows."provider_id";
