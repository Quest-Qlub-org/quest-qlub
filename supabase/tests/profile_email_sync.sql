-- Run with psql -v ON_ERROR_STOP=1 after applying migrations to a disposable database.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('e7000000-0000-0000-0000-000000000001', 'email-sync-before@example.test');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = 'e7000000-0000-0000-0000-000000000001'
      AND email = 'email-sync-before@example.test'
  ) THEN
    RAISE EXCEPTION 'Signup did not seed public.profiles.email';
  END IF;
END;
$$;

UPDATE auth.users
SET email = 'email-sync-after@example.test'
WHERE id = 'e7000000-0000-0000-0000-000000000001';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = 'e7000000-0000-0000-0000-000000000001'
      AND email = 'email-sync-after@example.test'
  ) THEN
    RAISE EXCEPTION 'Updating auth.users.email did not sync public.profiles.email';
  END IF;
END;
$$;

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.sync_profile_email()', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.sync_profile_email()', 'EXECUTE')
    OR has_function_privilege('service_role', 'public.sync_profile_email()', 'EXECUTE')
  THEN
    RAISE EXCEPTION 'API roles must not have EXECUTE privilege on public.sync_profile_email()';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;

DO $$
BEGIN
  BEGIN
    UPDATE public.profiles
    SET email = 'email-sync-hijacked@example.test'
    WHERE id = 'e7000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'authenticated can update public.profiles.email directly';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;

RESET ROLE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = 'e7000000-0000-0000-0000-000000000001'
      AND email <> 'email-sync-after@example.test'
  ) THEN
    RAISE EXCEPTION 'public.profiles.email changed outside the sync trigger';
  END IF;
END;
$$;

ROLLBACK;