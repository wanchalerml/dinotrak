-- DT-193 (Kelvin 5 พ.ย. 2569 "รับบัตรผ่าน stripe รับ qr payment ผ่าน promptpay บริษัท ออกบิลผ่าน bisedd.com"):
-- a purchase is paid by 💳 card (Stripe, as before) or 📱 PromptPay QR (Bisedd Pay API of the org RREVX = บจก. แฮชบีเอ็กซ์ โกลบอล).
-- id stays the checkout session (Stripe cs_test_/cs_live_…, Bisedd cs_<32 hex>) · payment_intent = Stripe pi_… or Bisedd py_…
alter table purchases add column provider text not null default 'stripe';
alter table purchases add column livemode integer;
create index if not exists purchases_payment on purchases (payment_intent);
