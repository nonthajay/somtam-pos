-- ลบข้อมูลทดลอง (ยอดขาย บิล จ่ายเงิน ของเข้าออก) ก่อนเริ่มขายจริง — ข้อมูลจริงไม่ถูกแตะ
begin;
delete from public.orders where demo;
delete from public.paid_outs where demo;
delete from public.stock_moves where demo;
delete from public.days where demo;
commit;
