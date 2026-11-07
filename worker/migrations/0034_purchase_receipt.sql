-- DT-202 (Kelvin 7 Nov "ทำปุ่มประวัติการซื้อด้วย"): the receipt number Bisedd gave a PromptPay purchase
-- (ใบกำกับภาษีอย่างย่อ of RREVX), asked once when the history is opened and kept here.
alter table purchases add column receipt_no text;
