-- Recovered from Supabase migration history on 2026-12-30.
-- The one-time admin bootstrap token hash is redacted where present.
CREATE OR REPLACE FUNCTION private.sync_customer_profile_to_client()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  normalized_phone text;
BEGIN
  normalized_phone := regexp_replace(COALESCE(NEW.phone, ''), '[^0-9]', '', 'g');

  IF length(normalized_phone) >= 10 THEN
    INSERT INTO public.clients (full_name, phone, last_address)
    VALUES (COALESCE(NULLIF(trim(NEW.full_name), ''), 'Customer'), normalized_phone,
            NULLIF(trim(COALESCE(NEW.address, '')), ''))
    ON CONFLICT (phone) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      last_address = COALESCE(EXCLUDED.last_address, public.clients.last_address),
      updated_at = now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS customer_profiles_sync_client ON public.customer_profiles;
CREATE TRIGGER customer_profiles_sync_client
AFTER INSERT OR UPDATE OF full_name, phone, address
ON public.customer_profiles
FOR EACH ROW
EXECUTE FUNCTION private.sync_customer_profile_to_client();

INSERT INTO public.clients (full_name, phone, last_address)
SELECT
  COALESCE(NULLIF(trim(cp.full_name), ''), 'Customer'),
  regexp_replace(COALESCE(cp.phone, ''), '[^0-9]', '', 'g'),
  NULLIF(trim(COALESCE(cp.address, '')), '')
FROM public.customer_profiles cp
WHERE length(regexp_replace(COALESCE(cp.phone, ''), '[^0-9]', '', 'g')) >= 10
ON CONFLICT (phone) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  last_address = COALESCE(EXCLUDED.last_address, public.clients.last_address),
  updated_at = now();
