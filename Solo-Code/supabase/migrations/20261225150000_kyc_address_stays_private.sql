-- Approving an identity check copied the ID card's address into profiles.profile_address and profiles.location. The view
-- profiles_public shows both to everyone when the person chose "full" for their place in the privacy settings, so a home
-- address could end up on a public profile. The approval now leaves both alone; the private billing fields stay as they were.
-- Only the function changes: no table, no existing row.
CREATE OR REPLACE FUNCTION public.admin_approve_kyc(_request_id uuid, _note text DEFAULT ''::text)
 RETURNS shared.kyc_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public'
AS $function$
DECLARE
  req shared.kyc_requests;
  expires_at timestamptz := now() + interval '2 years';
  addr jsonb;
  full_address text;
  nid text;
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'ไม่มีสิทธิ์';
  END IF;

  UPDATE shared.kyc_requests
     SET status = 'approved',
         admin_note = coalesce(_note, ''),
         reviewed_at = now(),
         reviewed_by = auth.uid(),
         reject_reason_code = NULL,
         reject_reason_label = NULL,
         kyc_expires_at = expires_at
   WHERE id = _request_id AND status = 'pending'
   RETURNING * INTO req;

  IF req.id IS NULL THEN
    RAISE EXCEPTION 'ไม่พบคำขอหรือสถานะไม่ถูกต้อง';
  END IF;

  INSERT INTO shared.payout_profiles (user_id, bank_name, account_number, account_name, verified_at, updated_at)
  VALUES (req.user_id, req.bank_name, req.account_number, req.account_name, now(), now())
  ON CONFLICT (user_id) DO UPDATE
    SET bank_name = EXCLUDED.bank_name,
        account_number = EXCLUDED.account_number,
        account_name = EXCLUDED.account_name,
        verified_at = now(),
        updated_at = now();

  addr := coalesce(req.address_json, '{}'::jsonb);
  full_address := nullif(concat_ws(' ',
    nullif(trim(addr->>'line1'), ''),
    nullif(trim(addr->>'subdistrict'), ''),
    nullif(trim(addr->>'district'), ''),
    nullif(trim(addr->>'province'), ''),
    nullif(regexp_replace(coalesce(addr->>'postalCode', addr->>'postal_code', ''), '\D', '', 'g'), '')
  ), '');
  nid := nullif(regexp_replace(coalesce(req.national_id_number, ''), '\D', '', 'g'), '');

  UPDATE public.profiles
     SET is_verified = true,
         kyc_verified_at = now(),
         kyc_expires_at = expires_at,
         legal_name = coalesce(nullif(trim(req.legal_name), ''), legal_name),
         tax_id = coalesce(nid, tax_id),
         billing_address = coalesce(full_address, billing_address),
         address = coalesce(full_address, address),
         billing_type = coalesce(nullif(billing_type, ''), 'individual'),
         phone = coalesce(nullif(trim(coalesce(req.phone, '')), ''), phone),
         email = coalesce(nullif(trim(coalesce(req.contact_email, '')), ''), email)
   WHERE user_id = req.user_id;

  PERFORM public.log_admin_audit(
    'kyc.approve', 'kyc_request', _request_id::text,
    jsonb_build_object('subject_user_id', req.user_id, 'kyc_expires_at', expires_at)
  );

  PERFORM public.notify_kyc_user(
    req.user_id,
    'kyc_approved',
    'ยืนยันตัวตนสำเร็จ',
    'คำขอยืนยันตัวตนของคุณได้รับการอนุมัติแล้ว — มีผล 2 ปี นับจากวันนี้',
    '/verify'
  );

  RETURN req;
END;
$function$;
