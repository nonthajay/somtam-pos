-- ข้อมูลตั้งต้น (ตัวอย่าง แก้ได้ในหน้าเจ้าของ): วัตถุดิบ เมนู สูตร — ปริมาณและราคาเป็นตัวเลขสมมุติ
begin;
insert into public.items (code,name,kind,buy_unit,use_unit,per_buy,yield_pct,cost_per_buy,batch_yield,count_daily) values
('V01','มะละกอ','raw','กก.','กรัม',1000,70,22,null,false),('V02','มะเขือเทศ','raw','กก.','กรัม',1000,100,40,null,false),
('V03','ถั่วฝักยาว','raw','กก.','กรัม',1000,90,45,null,false),('V04','พริกขี้หนู','raw','กก.','กรัม',1000,100,120,null,false),
('V05','กระเทียม','raw','กก.','กรัม',1000,85,80,null,false),('V06','มะนาว','raw','ถุง','ลูก',30,100,60,null,false),
('V07','ผักเคียง (กะหล่ำ แตงกวา)','raw','กก.','กรัม',1000,85,30,null,false),('S01','กุ้งสด','raw','กก.','ตัว',48,100,280,null,true),
('S02','ปูดอง','raw','กอง','ตัว',40,100,160,null,true),('S03','หมูยอ','raw','แท่ง','ชิ้น',20,100,70,null,false),
('S04','ขนมจีน','raw','กก.','กรัม',1000,100,35,null,false),('F01','น้ำปลา','raw','ขวด','มล.',700,100,30,null,false),
('F02','น้ำตาลปี๊บ','raw','กก.','กรัม',1000,100,45,null,false),('F03','ปลาร้าดิบ','raw','ขวด','มล.',800,100,65,null,false),
('F04','ข้าวสารเหนียว','raw','กก.','กรัม',1000,100,38,null,false),('P01','ถุง+ช้อน','raw','แพ็ก','ชุด',100,100,90,null,false),
('M01','น้ำปลาร้าปรุง','prep','หม้อ','มล.',1,100,null,1500,true),('M02','ข้าวเหนียวนึ่ง','prep','หม้อ','ถุง',1,100,null,10,false)
on conflict (code) do nothing;
insert into public.menus (code,name,price,category) values ('T01','ตำไทย',40,'ส้มตำ'),('T02','ตำปู',40,'ส้มตำ'),('T03','ตำปูปลาร้า',40,'ส้มตำ'),
('T04','ตำซั่ว',40,'ส้มตำ'),('T05','ตำกุ้งสด',40,'ส้มตำ'),('A01','เพิ่มกุ้ง',15,'เพิ่ม'),('A02','เพิ่มปู',10,'เพิ่ม'),('A03','เพิ่มหมูยอ',10,'เพิ่ม'),('R01','ข้าวเหนียว',10,'ข้าว')
on conflict (code) do nothing;
with base(ic,q) as (values ('V01',120),('V02',30),('V03',20),('V04',4),('V05',8),('V06',1),('V07',60),('F02',15),('P01',1)),
extra(mc,ic,q) as (values ('T01','F01',15),('T02','S02',0.5),('T02','F01',15),('T03','S02',0.5),('T03','M01',30),('T04','S04',60),('T04','S02',0.5),('T04','M01',30),
 ('T05','S01',3),('T05','F01',15),('A01','S01',2),('A02','S02',0.5),('A03','S03',3),('R01','M02',1)),
lines as (select m.code mc, b.ic, b.q from public.menus m cross join base b where m.code like 'T%' union all select mc,ic,q from extra)
insert into public.recipes (menu_id,item_id,qty,sort) select m.id,i.id,l.q,row_number() over () from lines l join public.menus m on m.code=l.mc join public.items i on i.code=l.ic;
with p(pc,ic,q) as (values ('M01','F03',800),('M01','F01',300),('M01','F02',150),('M01','V06',4),('M02','F04',1000),('M02','P01',10))
insert into public.recipes (prep_id,item_id,qty,sort) select a.id,i.id,p.q,row_number() over () from p join public.items a on a.code=p.pc join public.items i on i.code=p.ic;
commit;
