CREATE OR REPLACE FUNCTION public.ci_cancel_my_order(p_order_id uuid)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
RETURN cirengindi_private.ci_cancel_my_order_impl(p_order_id);

CREATE OR REPLACE FUNCTION public.ci_checkout_cod(p_address_id uuid, p_courier_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
RETURN cirengindi_private.ci_checkout_cod_impl(p_address_id,p_courier_id,p_notes);

CREATE OR REPLACE FUNCTION public.ci_checkout_cod_compat(p_address_legacy_id bigint, p_fulfillment text, p_scheduled_at timestamp with time zone, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
RETURN cirengindi_private.ci_checkout_cod_compat_impl(
    p_address_legacy_id,p_fulfillment,p_scheduled_at,p_notes
  );

CREATE OR REPLACE FUNCTION public.ci_redeem_reward(p_reward_id uuid)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
RETURN cirengindi_private.ci_redeem_reward_impl(p_reward_id);

CREATE OR REPLACE FUNCTION public.ci_set_cart_item(p_variant_id uuid, p_quantity integer)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
RETURN cirengindi_private.ci_set_cart_item_impl(p_variant_id,p_quantity);

CREATE OR REPLACE FUNCTION public.ci_set_default_address(p_address_id uuid)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
RETURN cirengindi_private.ci_set_default_address_impl(p_address_id);

CREATE OR REPLACE FUNCTION public.ci_staff_update_order_status(p_order_id uuid, p_status text)
 RETURNS ci_orders
 LANGUAGE sql
 SET search_path TO ''
RETURN cirengindi_private.ci_staff_update_order_status_impl(p_order_id,p_status);

CREATE OR REPLACE FUNCTION public.ci_web_checkout(p_request_id uuid, p_items jsonb, p_fulfillment text, p_address_id bigint, p_scheduled_at timestamp with time zone, p_notes text, p_points integer)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
RETURN cirengindi_private.web_checkout_impl(p_request_id,p_items,p_fulfillment,p_address_id,p_scheduled_at,p_notes,p_points);
notify pgrst, 'reload schema';
