create extension if not exists http with schema extensions;

create or replace function test_media.run_book_cleanup() returns bigint
language plpgsql set search_path = '' as $body$
declare response_status integer;
begin
  perform set_config('http.curlopt_timeout_ms','45000',true);
  select response.status into response_status
  from test_media.book_cleanup_scheduler s
  cross join lateral extensions.http(row(
    'POST','https://qrbavxempotptnmflqoq.supabase.co/functions/v1/test-book-cleanup',
    array[extensions.http_header('X-Book-Cleanup-Secret',s.secret)],'application/json','{}'
  )::extensions.http_request) response;
  if response_status is distinct from 200 then
    raise exception 'Test book cleanup returned %',response_status;
  end if;
  return response_status;
end;
$body$;

update test_media.book_cleanup_scheduler set secret=gen_random_uuid()::text || gen_random_uuid()::text;
