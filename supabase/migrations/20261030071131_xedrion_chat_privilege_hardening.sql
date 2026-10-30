-- Keep chat data inaccessible to anonymous clients and service-role API calls.
-- The browser accesses these tables only with the signed-in user's JWT.
revoke all on table public.xedrion_chats, public.xedrion_chat_messages
  from public, anon, service_role;
grant select, insert, update, delete on table public.xedrion_chats, public.xedrion_chat_messages
  to authenticated;
