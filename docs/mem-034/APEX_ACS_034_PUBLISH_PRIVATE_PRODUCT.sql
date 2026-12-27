\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
  product_count integer;
BEGIN
  SELECT count(*) INTO product_count
  FROM checkride_products
  WHERE certificate_key = 'private_airplane';
  IF product_count <> 1 THEN
    RAISE EXCEPTION 'expected exactly one Private Pilot product, found %', product_count;
  END IF;
END $$;

SELECT certificate_key, is_public
FROM checkride_products
WHERE certificate_key IN ('private_airplane', 'instrument_airplane', 'commercial_asel')
ORDER BY certificate_key;

UPDATE checkride_products
SET is_public = true
WHERE certificate_key = 'private_airplane'
  AND is_public = false;

DO $$
BEGIN
  IF (SELECT is_public FROM checkride_products WHERE certificate_key = 'private_airplane') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Private Pilot product was not published';
  END IF;
  IF EXISTS (SELECT 1 FROM checkride_products WHERE certificate_key IN ('instrument_airplane', 'commercial_asel') AND is_public) THEN
    RAISE EXCEPTION 'Instrument or Commercial product unexpectedly public';
  END IF;
END $$;

SELECT certificate_key, is_public
FROM checkride_products
WHERE certificate_key IN ('private_airplane', 'instrument_airplane', 'commercial_asel')
ORDER BY certificate_key;
COMMIT;
