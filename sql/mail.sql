-- Click Book mail notice (already applied to the project).
-- Each new request calls the Resend email API through pg_net.
--
-- Secrets kept in Supabase Vault:
--   clickbook_resend_key  -> Resend API key (starts with re_)
--   clickbook_mail_to     -> address that gets the notice
--
-- To change the address later:
--   select vault.update_secret((select id from vault.secrets where name = 'clickbook_mail_to'),
--                              'new-address@gmail.com');
--
-- To change the key later:
--   select vault.update_secret((select id from vault.secrets where name = 'clickbook_resend_key'),
--                              're_your_key');

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_request_email()
returns trigger
language plpgsql
security definer
as $$
declare
  api_key text;
  mail_to text;
  body jsonb;
begin
  select decrypted_secret into api_key
  from vault.decrypted_secrets where name = 'clickbook_resend_key' limit 1;

  select decrypted_secret into mail_to
  from vault.decrypted_secrets where name = 'clickbook_mail_to' limit 1;
  mail_to := coalesce(mail_to, 'aashutoshmishra2008@gmail.com');

  -- No key: skip mail, keep the request.
  if api_key is null then
    return new;
  end if;

  -- Requests restored from an old backup keep their old time.
  -- Do not mail them again.
  if new.created_at < now() - interval '2 minutes' then
    return new;
  end if;

  body := jsonb_build_object(
    'from', 'Click Book <onboarding@resend.dev>',
    'to', jsonb_build_array(mail_to),
    'subject', 'Click Book: new request from ' || new.name,
    'text', 'Student: ' || new.name || E'\nStandard: ' || new.standard || E'\nPurpose: ' || new.purpose || E'\nBook asked: ' || coalesce(new.book_title, 'not given') || E'\nTime: ' || new.created_at
  );

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || api_key,
      'Content-Type', 'application/json'
    ),
    body := body
  );

  return new;
end;
$$;

drop trigger if exists requests_notify_email on public.requests;
create trigger requests_notify_email
  after insert on public.requests
  for each row
  execute function public.notify_request_email();
