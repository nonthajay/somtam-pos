/* ของที่ใช้ร่วมกันทั้งหน้าพนักงานและหน้าเจ้าของ: เชื่อมฐานข้อมูล, ต้นทุนจากสูตร (BOM), ข้อมูลทดลอง */
(function(){
const CFG = window.SOMTAM_SUPABASE || {};
const DEMO = new URLSearchParams(location.search).has('demo') || !CFG.url;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => crypto.randomUUID();
const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s||''));
const baht = n => (Math.round(Number(n)||0)).toLocaleString('th-TH');
const baht2 = n => (Number(n)||0).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2});
const qtyf = n => { const v = Number(n)||0; return Number.isInteger(v) ? v.toLocaleString('th-TH') : v.toLocaleString('th-TH',{maximumFractionDigits:2}); };
const pct = n => n == null || !isFinite(n) ? '–' : (n*100).toFixed(1) + '%';
const dayKey = d => { const x = new Date(d); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); };
const thDate = (d, o) => new Date(d).toLocaleDateString('th-TH', o || {day:'numeric', month:'short'});

/* ---------- ต้นทุน (BOM) ----------
   ต้นทุนต่อหน่วยใช้ ของซื้อมา = ราคาต่อหน่วยซื้อ ÷ หน่วยใช้ต่อหน่วยซื้อ ÷ ผลได้
   ของทำเอง (prep) = ต้นทุนของในสูตรทั้งหม้อ ÷ ผลได้ต่อหม้อ
   ต้นทุนต่อจาน = Σ ปริมาณ × ต้นทุนต่อหน่วยใช้ */
function costBook(items, recipes){
  const I = new Map(items.map(i => [i.id, i]));
  const prepLines = {}, menuLines = {};
  recipes.forEach(r => { const k = r.prep_id ? prepLines : menuLines, id = r.prep_id || r.menu_id; (k[id] = k[id] || []).push(r); });
  Object.values(prepLines).concat(Object.values(menuLines)).forEach(a => a.sort((x,y) => (x.sort||0)-(y.sort||0)));
  const memo = new Map();
  function unitCost(id, seen){
    if (memo.has(id)) return memo.get(id);
    const it = I.get(id); let v = null;
    if (!it) v = null;
    else if (it.kind === 'prep'){
      seen = seen || new Set(); if (seen.has(id)) return null; seen.add(id);
      const ls = prepLines[id] || []; let s = 0, ok = ls.length > 0;
      ls.forEach(l => { const c = unitCost(l.item_id, seen); if (c == null) ok = false; else s += c * l.qty; });
      seen.delete(id);
      v = ok && Number(it.batch_yield) > 0 ? s / Number(it.batch_yield) : null;
    } else if (it.cost_per_buy != null && it.cost_per_buy !== '') {
      v = Number(it.cost_per_buy) / Number(it.per_buy || 1) / ((Number(it.yield_pct) || 100) / 100);
    }
    memo.set(id, v); return v;
  }
  function menuCost(menuId){
    const ls = menuLines[menuId] || []; let s = 0, missing = 0;
    ls.forEach(l => { const c = unitCost(l.item_id); if (c == null) missing++; else s += c * l.qty; });
    return {cost: s, missing, lines: ls.length};
  }
  /* ใช้ไปเท่าไหร่ (ทุกชั้น): {item_id: qty in use unit} ต่อ 1 หน่วยของเมนู/ของทำเอง */
  function explode(lines, mult, out, depth){
    if (depth > 6) return out;
    lines.forEach(l => {
      const q = l.qty * mult; out[l.item_id] = (out[l.item_id] || 0) + q;
      const it = I.get(l.item_id);
      if (it && it.kind === 'prep' && Number(it.batch_yield) > 0) explode(prepLines[it.id] || [], q / Number(it.batch_yield), out, depth + 1);
    });
    return out;
  }
  const menuUse = menuId => explode(menuLines[menuId] || [], 1, {}, 0);
  return {I, prepLines, menuLines, unitCost, menuCost, menuUse};
}

/* ใช้ไปตามสูตรจากบิล: ของที่ควรใช้ทั้งหมด */
function theoretical(orders, book){
  const out = {}, cache = {};
  orders.forEach(o => { if (o.status === 'void') return; (o.lines || []).forEach(l => {
    const u = cache[l.menu_id] || (cache[l.menu_id] = book.menuUse(l.menu_id));
    for (const k in u) out[k] = (out[k] || 0) + u[k] * (l.qty || 1);
  }); });
  return out;
}

/* ---------- ข้อมูลทดลอง ---------- */
function demoData(){
  let seed = 7; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const it = (code, name, buy, use, per, price, o) => Object.assign({id: 'i-' + code, code, name, kind: 'raw', buy_unit: buy, use_unit: use, per_buy: per, yield_pct: 100, cost_per_buy: price, batch_yield: null, count_daily: false, active: true, sort: 0}, o || {});
  const items = [
    it('V01','มะละกอ','กก.','กรัม',1000,22,{yield_pct:70}),
    it('V02','มะเขือเทศ','กก.','กรัม',1000,40),
    it('V03','ถั่วฝักยาว','กก.','กรัม',1000,45,{yield_pct:90}),
    it('V04','พริกขี้หนู','กก.','กรัม',1000,120),
    it('V05','กระเทียม','กก.','กรัม',1000,80,{yield_pct:85}),
    it('V06','มะนาว','ถุง','ลูก',30,60),
    it('V07','ผักเคียง (กะหล่ำ แตงกวา)','กก.','กรัม',1000,30,{yield_pct:85}),
    it('S01','กุ้งสด','กก.','ตัว',48,280,{count_daily:true}),
    it('S02','ปูดอง','กอง','ตัว',40,160,{count_daily:true}),
    it('S03','หมูยอ','แท่ง','ชิ้น',20,70),
    it('S04','ขนมจีน','กก.','กรัม',1000,35),
    it('F01','น้ำปลา','ขวด','มล.',700,30),
    it('F02','น้ำตาลปี๊บ','กก.','กรัม',1000,45),
    it('F03','ปลาร้าดิบ','ขวด','มล.',800,65),
    it('F04','ข้าวสารเหนียว','กก.','กรัม',1000,38),
    it('P01','ถุง+ช้อน','แพ็ก','ชุด',100,90,{count_daily:true}),
    it('S07','หมูบด','กก.','กรัม',1000,89), it('V08','หอมแขก','กก.','กรัม',1000,30), it('F08','ข้าวคั่ว','กก.','กรัม',1000,120),
    it('M01','น้ำปลาร้าปรุง','หม้อ','มล.',1,null,{kind:'prep',batch_yield:1500,count_daily:true}),
    it('M02','ข้าวเหนียวนึ่ง','หม้อ','ถุง',1,null,{kind:'prep',batch_yield:10})
  ];
  const mn = (code, name, price, cat) => ({id: 'm-' + code, code, name, price, category: cat, active: true, sort: 0});
  const menus = [mn('T01','ตำไทย',40,'จานหลัก'), mn('T03','ตำปูปลาร้า',40,'จานหลัก'), mn('L01','ลาบหมู',40,'จานหลัก'),
    mn('A01','เพิ่มกุ้ง',15,'เพิ่ม'), mn('A02','เพิ่มปู',10,'เพิ่ม'), mn('A03','เพิ่มหมูยอ',10,'เพิ่ม'), mn('R01','ข้าวเหนียว',10,'ข้าว')];
  let rs = 0; const r = (owner, item, qty, prep) => ({id: 'r' + (rs++), menu_id: prep ? null : 'm-' + owner, prep_id: prep ? 'i-' + owner : null, item_id: 'i-' + item, qty, sort: rs});
  const base = o => [r(o,'V01',120), r(o,'V02',30), r(o,'V03',20), r(o,'V04',4), r(o,'V05',8), r(o,'V06',1), r(o,'V07',60), r(o,'F02',15), r(o,'P01',1)];
  const recipes = [
    ...base('T01'), r('T01','F01',15),
    ...base('T03'), r('T03','S02',0.5), r('T03','M01',30),
    r('L01','S07',100), r('L01','V08',15), r('L01','F08',5), r('L01','V06',1), r('L01','F01',10), r('L01','V07',60), r('L01','P01',1),
    r('A01','S01',2), r('A02','S02',0.5), r('A03','S03',3), r('R01','M02',1),
    r('M01','F03',800,true), r('M01','F01',300,true), r('M01','F02',150,true), r('M01','V06',4,true),
    r('M02','F04',1000,true), r('M02','P01',10,true)
  ];
  const W = {T01:42, T03:33, L01:25};
  const days = [], orders = [], pos = [], moves = [];
  const now = new Date(), start = new Date(now.getFullYear(), now.getMonth() - 2, 1), end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const did = () => 'x' + Math.floor(rnd() * 1e12).toString(36) + Math.floor(rnd() * 1e9).toString(36);
  let left = {'i-S01': 0, 'i-S02': 0, 'i-M01': 0, 'i-P01': 0};
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)){
    if (d.getDay() === 0) continue;
    const open = new Date(d); open.setHours(10, ri(0, 20), 0, 0); const id = did();
    const busy = d.getDay() === 6 ? 0.7 : 1, n = Math.round(ri(55, 85) * busy);
    let t = +open + 15 * 60e3, cash = 0;
    const used = {'i-S01': 0, 'i-S02': 0, 'i-M01': 0, 'i-P01': 0};
    for (let i = 1; i <= n; i++){
      const h = new Date(t).getHours(); t += (h >= 11 && h < 13 ? ri(1, 3) : ri(3, 9)) * 60e3;
      const tot = Object.values(W).reduce((a, b) => a + b, 0); let x = rnd() * tot, code = 'T01';
      for (const k in W){ x -= W[k]; if (x <= 0){ code = k; break; } }
      const m = menus.find(z => z.code === code), lines = [{menu_id: m.id, name: m.name, price: m.price, qty: rnd() < 0.12 ? 2 : 1}];
      if (rnd() < 0.18) lines.push({menu_id: 'm-A01', name: 'เพิ่มกุ้ง', price: 15, qty: 1});
      if (rnd() < 0.15) lines.push({menu_id: 'm-A02', name: 'เพิ่มปู', price: 10, qty: 1});
      if (rnd() < 0.45) lines.push({menu_id: 'm-R01', name: 'ข้าวเหนียว', price: 10, qty: rnd() < 0.3 ? 2 : 1});
      const total = lines.reduce((a, l) => a + l.price * l.qty, 0), pay = rnd() < 0.55 ? 'scan' : 'cash', voided = rnd() < 0.01;
      if (pay === 'cash' && !voided) cash += total;
      orders.push({id: did(), day_id: id, bill_no: i, created_at: new Date(t).toISOString(), total, pay, received: pay === 'cash' ? Math.ceil(total / 100) * 100 : total, status: voided ? 'void' : 'ok', void_reason: voided ? 'กดผิด' : null, lines});
      if (!voided) lines.forEach(l => { if (['m-T01','m-T03','m-L01','m-R01'].includes(l.menu_id)) used['i-P01'] += l.qty; if (l.menu_id === 'm-A01') used['i-S01'] += 2 * l.qty;
        if (['m-T03','m-A02'].includes(l.menu_id)) used['i-S02'] += 0.5 * l.qty; if (l.menu_id === 'm-T03') used['i-M01'] += 30 * l.qty; });
    }
    const p = []; if (rnd() < 0.8) p.push({id: did(), day_id: id, amount: ri(2, 4) * 10, note: 'น้ำแข็ง', created_at: new Date(+open + 600e3).toISOString()});
    pos.push(...p);
    const tIn = new Date(+open - 20 * 60e3).toISOString();
    const buy = (item, qBuy, unitCost, per) => moves.push({id: did(), day_id: id, created_at: tIn, item_id: item, kind: 'in', qty: qBuy, unit: 'buy', qty_use: qBuy * per, cost_baht: Math.round(qBuy * unitCost * (1 + ri(-5, 6) / 100)), note: null});
    const needS = used['i-S01'] * 1.05 - left['i-S01'], kg = Math.max(0, Math.ceil(needS / 48 * 2) / 2); if (kg) buy('i-S01', kg, 280, 48);
    const needC = used['i-S02'] * 1.05 - left['i-S02'], lots = Math.max(0, Math.ceil(needC / 40)); if (lots) buy('i-S02', lots, 160, 40);
    if (left['i-P01'] < 150) buy('i-P01', 2, 90, 100);
    if (rnd() < 0.3){ const q = ri(2, 6); moves.push({id: did(), day_id: id, created_at: new Date(t).toISOString(), item_id: 'i-S01', kind: 'out', qty: q, unit: 'use', qty_use: q, cost_baht: null, note: null}); }
    if (left['i-M01'] < used['i-M01']) moves.push({id: did(), day_id: id, created_at: tIn, item_id: 'i-M01', kind: 'in', qty: 1500, unit: 'use', qty_use: 1500, cost_baht: null, note: 'ทำเพิ่ม 1 หม้อ'});
    ['i-S01','i-S02','i-M01','i-P01'].forEach(k => {
      const inn = moves.filter(m => m.day_id === id && m.item_id === k && (m.kind === 'in' || m.kind === 'out')).reduce((a, m) => a + (m.kind === 'in' ? m.qty_use : -m.qty_use), 0);
      const waste = 1 + ri(0, 6) / 100, l = Math.max(0, Math.round((left[k] + inn - used[k] * waste) * 2) / 2); left[k] = l;
      moves.push({id: did(), day_id: id, created_at: new Date(t + 20 * 60e3).toISOString(), item_id: k, kind: 'count', qty: l, unit: 'use', qty_use: l, cost_baht: null, note: null});
    });
    const paid = p.reduce((a, x) => a + x.amount, 0), expected = 500 + cash - paid, dr = rnd(), diff = dr < 0.1 ? -ri(10, 40) : 0;
    const scanSum = orders.filter(o => o.day_id === id && o.pay === 'scan' && o.status !== 'void').reduce((a, o) => a + o.total, 0);
    days.push({id, opened_at: open.toISOString(), float_baht: 500, closed_at: new Date(t + 30 * 60e3).toISOString(), counted: expected + diff, expected, diff, bank_in: rnd() < 0.85 ? scanSum - (rnd() < 0.08 ? ri(1, 2) * 40 : 0) : null});
  }
  const settings = [{id: 1, data: {shop: 'ร้านส้มตำ (ทดลอง)', rentMonth: 6000, wageDay: 400, floatDefault: 500, payOuts: ['น้ำแข็ง','ผักเพิ่ม','ถุง/กล่อง']}}];
  return {items, menus, recipes, days, orders, paid_outs: pos, stock_moves: moves, settings};
}

/* ฐานข้อมูลจำลองในเครื่อง (หน้าทดลอง) รองรับคำสั่งที่แอปใช้ */
function demoClient(){
  const DB = demoData();
  const user = {email: 'demo@ทดลอง', app_metadata: {role: new URLSearchParams(location.search).get('as') === 'staff' ? 'staff' : 'owner'}};
  function q(table){
    const st = {f: [], ord: null, lim: null, rng: null, op: 'select', payload: null, single: false};
    const rows = () => (DB[table] = DB[table] || []);
    const match = r => st.f.every(([k, op, v]) => op === 'eq' ? r[k] === v : op === 'neq' ? r[k] !== v : op === 'gte' ? r[k] >= v : op === 'lte' ? r[k] <= v : op === 'lt' ? r[k] < v : op === 'gt' ? r[k] > v : op === 'in' ? v.includes(r[k]) : op === 'is' ? r[k] == v : true);
    const run = () => {
      const T = rows();
      if (st.op === 'select'){
        let out = T.filter(match).map(r => JSON.parse(JSON.stringify(r)));
        if (st.ord) out.sort((a, b) => (a[st.ord.k] > b[st.ord.k] ? 1 : a[st.ord.k] < b[st.ord.k] ? -1 : 0) * (st.ord.asc ? 1 : -1));
        if (st.rng) out = out.slice(st.rng[0], st.rng[1] + 1); if (st.lim != null) out = out.slice(0, st.lim);
        return {data: st.single ? (out[0] || null) : out, error: null};
      }
      if (st.op === 'upsert' || st.op === 'insert'){
        const list = Array.isArray(st.payload) ? st.payload : [st.payload];
        list.forEach(p => { const row = Object.assign({}, p); if (!row.id && table !== 'settings') row.id = uid(); const k = table === 'settings' ? 'id' : (st.conflict || 'id'); const i = T.findIndex(r => r[k] === row[k]); if (i >= 0) T[i] = Object.assign(T[i], row); else T.push(row); });
        return {data: list, error: null};
      }
      if (st.op === 'update'){ T.filter(match).forEach(r => Object.assign(r, st.payload)); return {data: null, error: null}; }
      if (st.op === 'delete'){ DB[table] = T.filter(r => !match(r)); return {data: null, error: null}; }
    };
    const api = {
      select(){ return api; }, eq(k, v){ st.f.push([k, 'eq', v]); return api; }, neq(k, v){ st.f.push([k, 'neq', v]); return api; },
      gte(k, v){ st.f.push([k, 'gte', v]); return api; }, lte(k, v){ st.f.push([k, 'lte', v]); return api; }, lt(k, v){ st.f.push([k, 'lt', v]); return api; }, gt(k, v){ st.f.push([k, 'gt', v]); return api; },
      in(k, v){ st.f.push([k, 'in', v]); return api; }, is(k, v){ st.f.push([k, 'is', v]); return api; },
      order(k, o){ st.ord = {k, asc: !o || o.ascending !== false}; return api; }, limit(n){ st.lim = n; return api; }, range(a, b){ st.rng = [a, b]; return api; },
      maybeSingle(){ st.single = true; return api; }, single(){ st.single = true; return api; },
      insert(p){ st.op = 'insert'; st.payload = p; return api; }, upsert(p, o){ st.op = 'upsert'; st.payload = p; st.conflict = o && o.onConflict; return api; },
      update(p){ st.op = 'update'; st.payload = p; return api; }, delete(){ st.op = 'delete'; return api; },
      then(res, rej){ try { res(run()); } catch (e) { rej ? rej(e) : res({data: null, error: e}); } }
    };
    return api;
  }
  return {from: q, demo: true, auth: {
    getSession: async () => ({data: {session: {user}}}), signInWithPassword: async () => ({data: {session: {user}}, error: null}),
    signOut: async () => ({}), refreshSession: async () => ({data: {session: {user}}}), onAuthStateChange(){ return {data: {subscription: {unsubscribe(){}}}}; }
  }, channel(){ const c = {on(){ return c; }, subscribe(){ return c; }}; return c; }, removeChannel(){}};
}

function client(){
  if (DEMO) return demoClient();
  if (!window.supabase || !CFG.url) return null;
  return window.supabase.createClient(CFG.url, CFG.publishableKey, {auth: {persistSession: true, autoRefreshToken: true}});
}

/* ดึงทั้งหมด (Supabase ให้ครั้งละ 1000 แถว) */
async function fetchAll(build){
  const out = []; for (let i = 0; ; i += 1000){ const {data, error} = await build().range(i, i + 999); if (error) throw error; out.push(...(data || [])); if (!data || data.length < 1000) break; } return out;
}

/* เรียงเมนู: หมวดที่มีหลายเมนูก่อน (อาหารหลัก) แล้วตามลำดับ/รหัส */
const TOPCATS = ['เพิ่ม','ท็อปปิ้ง','ของเพิ่ม','ข้าว','เครื่องดื่ม'];
const isTop = m => TOPCATS.includes(m.category);
function sortMenus(ms){
  const n = {}; ms.forEach(m => n[m.category] = (n[m.category] || 0) + 1);
  const cats = Object.keys(n).sort((a, b) => (TOPCATS.includes(a) - TOPCATS.includes(b)) || n[b] - n[a] || a.localeCompare(b, 'th'));
  return ms.slice().sort((a, b) => cats.indexOf(a.category) - cats.indexOf(b.category) || (a.sort || 0) - (b.sort || 0) || a.code.localeCompare(b.code));
}

const isOwner = s => !!(s && s.user && s.user.app_metadata && s.user.app_metadata.role === 'owner');

window.ST = {CFG, DEMO, $, esc, uid, isUuid, baht, baht2, qtyf, pct, dayKey, thDate, costBook, theoretical, demoData, client, fetchAll, isOwner, sortMenus, isTop};
})();
