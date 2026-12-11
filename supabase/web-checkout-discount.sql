-- Native web checkout. Keep existing Cireng Indi order and payment records.
-- All amounts are integer rupiah; each redeemed point is Rp500.
alter table public.ci_orders
  add column web_request_id uuid,
  add column points_spent integer not null default 0,
  add column points_discount integer not null default 0;
alter table public.ci_orders drop constraint ci_orders_check;
alter table public.ci_orders add constraint ci_orders_check
  check (total >= 0 and points_spent >= 0 and points_discount >= 0
    and points_discount::bigint = points_spent::bigint * 500
    and points_discount <= subtotal
    and total::bigint = subtotal::bigint + shipping_fee - points_discount);
create unique index ci_orders_web_request_uq
  on public.ci_orders(member_id,web_request_id) where web_request_id is not null;

-- Shared reward balance: serialize redemption debits from BOTH programs and
-- check again at the actual ledger insertion, not merely at preview time.
create function cirengindi_private.guard_redemption_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_balance bigint;
begin
  if new.delta < 0 and new.reason = 'redemption' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('member-redemption:'||new.member_id::text,0));
    select coalesce(sum(delta),0) into v_balance from public.point_ledger where member_id=new.member_id;
    if v_balance + new.delta < 0 then raise exception 'INSUFFICIENT_POINTS'; end if;
  end if;
  return new;
end;
$$;
revoke all on function cirengindi_private.guard_redemption_balance() from public,anon,authenticated;
create trigger ci_guard_redemption_balance before insert on public.point_ledger
for each row execute function cirengindi_private.guard_redemption_balance();

create function cirengindi_private.web_checkout_impl(
  p_request_id uuid,p_items jsonb,p_fulfillment text,p_address_id bigint,
  p_scheduled_at timestamptz,p_notes text,p_points integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid:=auth.uid();
  v_order uuid; v_variant uuid; v_cart uuid;
  v_subtotal integer; v_balance bigint; v_spent integer; v_discount integer;
  v_order_row public.ci_orders%rowtype;
  item jsonb; v_legacy bigint; v_qty integer;
  v_mode text:=lower(coalesce(p_fulfillment,''));
  v_local timestamp; v_now timestamp:=timezone('Asia/Makassar',now());
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  if not cirengindi_private.member_can_order(u) then raise exception 'MEMBER_NOT_ELIGIBLE'; end if;
  if p_request_id is null then raise exception 'REQUEST_ID_REQUIRED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ci-web-checkout:'||u::text,0));
  select * into v_order_row from public.ci_orders where member_id=u and web_request_id=p_request_id;
  if found then
    return jsonb_build_object('order',jsonb_build_object('order_number',v_order_row.order_number,'product_total',v_order_row.subtotal,'total',v_order_row.total,'points_spent',v_order_row.points_spent,'points_discount',v_order_row.points_discount,'status',v_order_row.status));
  end if;
  if v_mode not in ('pickup','delivery') then raise exception 'INVALID_FULFILLMENT'; end if;
  if p_points is null or p_points<0 or p_points>1000000 then raise exception 'INVALID_POINTS'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'CART_EMPTY'; end if;
  if jsonb_array_length(p_items) not between 1 and 100 then raise exception 'INVALID_ITEMS'; end if;
  if p_scheduled_at is not null then
    v_local:=timezone('Asia/Makassar',p_scheduled_at);
    if p_scheduled_at<now() or p_scheduled_at>now()+interval '20 days' then raise exception 'INVALID_SCHEDULE'; end if;
    if v_mode='delivery' and (v_local::time<'06:00'::time or v_local::time>'19:00'::time) then raise exception 'INVALID_SCHEDULE'; end if;
    if v_now::time>='20:00'::time and v_local::date=v_now::date then raise exception 'INVALID_SCHEDULE'; end if;
  end if;
  if (select count(distinct x->>'variant_id') from jsonb_array_elements(p_items) x)<>jsonb_array_length(p_items) then raise exception 'INVALID_ITEMS'; end if;
  select id into v_cart from public.ci_carts where member_id=u;
  if v_cart is not null then delete from public.ci_cart_items where cart_id=v_cart; end if;
  for item in select value from jsonb_array_elements(p_items) order by (value->>'variant_id')::bigint loop
    if jsonb_typeof(item->'variant_id') is distinct from 'number' or jsonb_typeof(item->'quantity') is distinct from 'number' then raise exception 'INVALID_ITEMS'; end if;
    v_legacy:=(item->>'variant_id')::bigint; v_qty:=(item->>'quantity')::integer;
    if v_legacy<=0 or v_qty not between 1 and 100 then raise exception 'INVALID_ITEMS'; end if;
    select id into v_variant from public.ci_product_variants where legacy_variant_id=v_legacy and active;
    if v_variant is null then raise exception 'PRODUCT_UNAVAILABLE'; end if;
    perform cirengindi_private.ci_set_cart_item_impl(v_variant,v_qty);
  end loop;
  v_order:=cirengindi_private.ci_checkout_cod_compat_impl(case when v_mode='delivery' then p_address_id else null end,v_mode,p_scheduled_at,left(coalesce(p_notes,''),500));
  select subtotal into v_subtotal from public.ci_orders where id=v_order and member_id=u;
  v_spent:=least(p_points,v_subtotal/500);
  v_discount:=v_spent*500;
  if v_spent>0 then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('member-redemption:'||u::text,0));
    select coalesce(sum(delta),0) into v_balance from public.point_ledger where member_id=u;
    if v_balance<v_spent then raise exception 'INSUFFICIENT_POINTS'; end if;
    insert into public.point_ledger(member_id,delta,qualifying_delta,reason,description,business_code,source_reference)
      values(u,-v_spent,0,'redemption','Potongan poin pesanan Cireng Indi','cireng_indi','ci_web_discount:'||v_order::text);
  end if;
  update public.ci_orders set web_request_id=p_request_id,points_spent=v_spent,points_discount=v_discount,total=subtotal+shipping_fee-v_discount
    where id=v_order and member_id=u returning * into v_order_row;
  update public.ci_payments set amount=v_order_row.total where order_id=v_order and status='pending';
  update public.notifications set data=coalesce(data,'{}'::jsonb)||jsonb_build_object('total',v_order_row.total,'points_discount',v_discount)
    where user_id=u and business_code='cireng_indi' and kind='order_created' and data->>'order_id'=v_order::text;
  return jsonb_build_object('order',jsonb_build_object('order_number',v_order_row.order_number,'product_total',v_subtotal,'total',v_order_row.total,'points_spent',v_spent,'points_discount',v_discount,'status',v_order_row.status));
end;
$$;
revoke all on function cirengindi_private.web_checkout_impl(uuid,jsonb,text,bigint,timestamptz,text,integer) from public,anon;
grant execute on function cirengindi_private.web_checkout_impl(uuid,jsonb,text,bigint,timestamptz,text,integer) to authenticated;
create function public.ci_web_checkout(
  p_request_id uuid,p_items jsonb,p_fulfillment text,p_address_id bigint,
  p_scheduled_at timestamptz,p_notes text,p_points integer)
returns jsonb language sql security invoker set search_path = '' as $$
  select cirengindi_private.web_checkout_impl(p_request_id,p_items,p_fulfillment,p_address_id,p_scheduled_at,p_notes,p_points);
$$;
revoke all on function public.ci_web_checkout(uuid,jsonb,text,bigint,timestamptz,text,integer) from public,anon;
grant execute on function public.ci_web_checkout(uuid,jsonb,text,bigint,timestamptz,text,integer) to authenticated;

-- Restore precisely the debit recorded in the ledger; unique source prevents
-- double restoration if both cancellation and a full refund are recorded.
create function cirengindi_private.restore_web_discount(p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.ci_orders%rowtype; v_spent integer;
begin
  select * into o from public.ci_orders where id=p_order_id;
  if not found or o.web_request_id is null or o.points_spent<=0 then return; end if;
  select coalesce(-sum(delta),0)::integer into v_spent from public.point_ledger
   where member_id=o.member_id and business_code='cireng_indi' and reason='redemption' and source_reference='ci_web_discount:'||o.id::text;
  if v_spent>0 then
    insert into public.point_ledger(member_id,delta,qualifying_delta,reason,description,business_code,source_reference)
      values(o.member_id,v_spent,0,'admin_adjustment','Pengembalian potongan poin pesanan '||o.order_number,'cireng_indi','ci_web_restore:'||o.id::text)
      on conflict do nothing;
  end if;
end;
$$;
revoke all on function cirengindi_private.restore_web_discount(uuid) from public,anon,authenticated;

create function cirengindi_private.web_discount_cancel()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status='cancelled' and old.status<>new.status and new.web_request_id is not null
    and not exists(select 1 from public.ci_payments where order_id=new.id and status='paid') then
    perform cirengindi_private.restore_web_discount(new.id);
  end if;
  return new;
end;
$$;
revoke all on function cirengindi_private.web_discount_cancel() from public,anon,authenticated;
create trigger ci_web_discount_cancel after update of status on public.ci_orders
for each row execute function cirengindi_private.web_discount_cancel();

create function cirengindi_private.web_discount_refund()
returns trigger language plpgsql security definer set search_path = '' as $$
declare o public.ci_orders%rowtype; earned integer;
begin
  if new.status='refunded' and old.status='paid' then
    select * into o from public.ci_orders where id=new.order_id;
    if o.web_request_id is not null then
      perform cirengindi_private.restore_web_discount(o.id);
      select coalesce(sum(delta),0)::integer into earned from public.point_ledger
      where member_id=o.member_id and business_code='cireng_indi' and source_reference='ci_order:'||o.id::text and reason in ('transaction_base','membership_bonus');
      if earned>0 then
        insert into public.point_ledger(member_id,delta,qualifying_delta,reason,description,business_code,source_reference)
        values(o.member_id,-earned,0,'admin_adjustment','Penyesuaian poin refund pesanan '||o.order_number,'cireng_indi','ci_web_refund_earned:'||o.id::text)
        on conflict do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function cirengindi_private.web_discount_refund() from public,anon,authenticated;
create trigger ci_web_discount_refund after update of status on public.ci_payments
for each row execute function cirengindi_private.web_discount_refund();
notify pgrst, 'reload schema';
