const $ = id => document.getElementById(id);
    const STORAGE_KEY = 'cv3';
    const MAX_JSON_BYTES = 5 * 1024 * 1024;
    const CATS = ['Frescos', 'Despensa', 'Huevos', 'Packs'];
    const UN = { kg: 'kg', un: 'unidad', pack: 'pack', b30: 'bandeja 30', b12: 'bandeja 12' };
    const PAY = { ef: 'Efectivo', tr: 'Transferencia', ta: 'Tarjeta' };
    const DEF = {
      schemaVersion: 3,
      cat: [],
      stock: {},
      orders: [],
      exp: [],
      set: { bank: '', um: 3, s1: 50, s2: 20, s3: 30 }
    };

    function loadInitial() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(DEF);
        const d = JSON.parse(raw);
        if (!d || !Array.isArray(d.cat)) return structuredClone(DEF);
        return {
          ...structuredClone(DEF),
          ...d,
          stock: d.stock && typeof d.stock === 'object' ? d.stock : {},
          orders: Array.isArray(d.orders) ? d.orders : [],
          exp: Array.isArray(d.exp) ? d.exp : [],
          set: { ...structuredClone(DEF.set), ...(d.set && typeof d.set === 'object' ? d.set : {}) }
        };
      } catch (_) {
        showStorageAlert('No se pudo leer el almacenamiento local. Se inició con base limpia.');
        return structuredClone(DEF);
      }
    }

    let D = loadInitial();
    let tab = 'hoy', cf = 'Todos', fp = 'Todos', fe = 'Todos', sf = 'Todos', per = 'hoy';
    let ed = 0, dr = null, sug = 0, calcCost = 0, manualPriceDirty = false;

    const clp = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CL');
    const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
    const fq = n => String(Math.round((Number(n) || 0) * 1000) / 1000).replace('.', ',');
    const today = () => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const sum = a => a.reduce((x, y) => x + (Number(y) || 0), 0);
    const pr = id => D.cat.find(x => String(x.id) === String(id));

    function showStorageAlert(msg) {
      const el = $('storage-alert');
      el.textContent = msg;
      el.hidden = false;
    }

    function save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(D));
        $('storage-alert').hidden = true;
      } catch (_) {
        showStorageAlert('Error al guardar en localStorage (cuota llena o modo privado). Exporta un respaldo JSON.');
      }
    }

    function toast(m) {
      const t = $('toast');
      t.textContent = m;
      t.classList.add('show');
      clearTimeout(toast._t);
      toast._t = setTimeout(() => t.classList.remove('show'), 2400);
    }

    function copy(t, label = 'Copiado') {
      const done = () => toast(`${label} listo`);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(t).then(done).catch(() => fallbackCopy(t, done));
      } else {
        fallbackCopy(t, done);
      }
    }

    function fallbackCopy(t, done) {
      const a = document.createElement('textarea');
      a.value = t;
      document.body.appendChild(a);
      a.select();
      try { document.execCommand('copy'); done(); } catch (_) {}
      a.remove();
    }

    function go(nextTab) {
      tab = nextTab;
      ['hoy', 'ped', 'cat', 'stk', 'inf'].forEach(x => {
        $('v-' + x).hidden = x !== nextTab;
        $('n-' + x).classList.toggle('on', x === nextTab);
      });
      $('fab-new-order').hidden = nextTab === 'inf';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function renderChips(container, items, current, onSelect) {
      container.textContent = '';
      items.forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (item === current ? ' on' : '');
        b.textContent = item;
        b.addEventListener('click', () => onSelect(item));
        container.appendChild(b);
      });
    }

    function fillProductSelect(select, includeCustom = false) {
      select.textContent = '';
      if (includeCustom) {
        const opt = document.createElement('option');
        opt.value = '0';
        opt.textContent = 'Producto fuera del catálogo';
        select.appendChild(opt);
      }
      D.cat.forEach(p => {
        const opt = document.createElement('option');
        opt.value = String(p.id);
        opt.textContent = `${p.e} ${p.n} (${clp(p.p)}/${UN[p.u] || p.u})`;
        select.appendChild(opt);
      });
    }

    function stk(order, sign) {
      order.items.forEach(i => {
        if (i.i) {
          D.stock[i.i] = Math.round(((Number(D.stock[i.i]) || 0) + sign * (Number(i.q) || 0)) * 1000) / 1000;
        }
      });
    }

    function computeMetrics(period) {
      const t = today();
      const match = d => period === 'hoy' ? d === t : String(d || '').slice(0, 7) === t.slice(0, 7);
      const orders = D.orders.filter(o => match(o.d));
      const exps = D.exp.filter(e => match(e.d));
      const byType = k => sum(exps.filter(e => e.t === k).map(e => e.m));
      const sales = sum(orders.map(o => o.tot));
      const collected = sum(orders.filter(o => o.paid).map(o => o.tot));
      const pendingOrders = D.orders.filter(o => !o.paid);
      const pendingAmount = sum(pendingOrders.map(o => o.tot));
      const toDeliverOrders = D.orders.filter(o => !o.done);
      const cmv = sum(orders.flatMap(o => (o.items || []).map(i => i.k || 0)));
      const fuel = byType('Petróleo');
      const maint = byType('Mantención');
      const other = byType('Otros');
      const purchases = byType('Mercadería');
      const net = sales - cmv - fuel - maint - other;
      const stockValue = sum(D.cat.map(p => (Number(D.stock[p.id]) || 0) * (Number(p.k) || 0)));
      return { orders, exps, sales, collected, pendingOrders, pendingAmount, toDeliverOrders, cmv, fuel, maint, other, purchases, net, stockValue };
    }

    /* ==================== HOY ==================== */
    function rHoy() {
      const m = computeMetrics('hoy');
      const kpis = $('hoy-kpis');
      kpis.textContent = '';

      const cards = [
        { label: 'Ventas hoy', val: clp(m.sales), cls: 'ok' },
        { label: 'Costos (CMV + gastos)', val: clp(m.cmv + m.fuel + m.maint + m.other), cls: '' },
        { label: 'Por entregar', val: String(m.toDeliverOrders.length), cls: m.toDeliverOrders.length ? 'warn' : 'ok' },
        { label: 'Cobros pendientes', val: `${m.pendingOrders.length} · ${clp(m.pendingAmount)}`, cls: m.pendingAmount ? 'bad' : 'ok' }
      ];
      cards.forEach(c => {
        const d = document.createElement('div');
        d.className = 'kpi ' + c.cls;
        const sm = document.createElement('small'); sm.textContent = c.label;
        const b = document.createElement('b'); b.textContent = c.val;
        d.append(sm, b); kpis.appendChild(d);
      });

      const pctPaid = m.sales > 0 ? Math.min(100, Math.round((m.collected / m.sales) * 100)) : 0;
      const pctCosts = m.sales > 0 ? Math.min(100, Math.round(((m.cmv + m.fuel + m.maint + m.other) / m.sales) * 100)) : 0;
      $('hoy-chart').innerHTML = `
        <div class="bar-wrap">
          <div class="bar-label"><span>Cobrado vs ventas</span><span>${pctPaid}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${pctPaid}%"></div></div>
        </div>
        <div class="bar-wrap">
          <div class="bar-label"><span>Costos sobre ventas</span><span>${pctCosts}%</span></div>
          <div class="bar-track"><div class="bar-fill sun" style="width:${pctCosts}%"></div></div>
        </div>
      `;

      const pendBox = $('hoy-pending');
      pendBox.textContent = '';
      if (!m.pendingOrders.length) {
        const p = document.createElement('p'); p.className = 'mut'; p.textContent = 'Sin cobros pendientes.'; pendBox.appendChild(p);
      } else {
        m.pendingOrders.slice(0, 8).forEach(o => {
          const row = document.createElement('div'); row.className = 'line';
          const info = document.createElement('span'); info.textContent = `${o.cl} · ${clp(o.tot)}`;
          const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'sm s'; btn.textContent = 'Copiar cobro';
          btn.addEventListener('click', () => copy(`Hola ${o.cl}, recuerda tu saldo pendiente de ${clp(o.tot)}.${D.set.bank ? '\n' + D.set.bank : ''}`, 'Recordatorio'));
          row.append(info, btn); pendBox.appendChild(row);
        });
      }

      const delBox = $('hoy-deliveries');
      delBox.textContent = '';
      if (!m.toDeliverOrders.length) {
        const p = document.createElement('p'); p.className = 'mut'; p.textContent = 'Todo entregado.'; delBox.appendChild(p);
      } else {
        m.toDeliverOrders.slice(0, 8).forEach(o => {
          const row = document.createElement('div'); row.className = 'line';
          const info = document.createElement('span'); info.textContent = `${o.cl} · ${o.items.map(i => i.n).join(', ')}`;
          const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'sm k'; btn.textContent = 'Marcar entregado';
          btn.addEventListener('click', () => { o.done = true; save(); render(); toast('Pedido marcado como entregado'); });
          row.append(info, btn); delBox.appendChild(row);
        });
      }
    }

    /* ==================== PEDIDOS ==================== */
    function rPed() {
      renderChips($('fe'), ['Todos', 'Por entregar', 'Entregado'], fe, v => { fe = v; rPed(); });
      renderChips($('fp'), ['Todos', 'Pagado', 'Pendiente'], fp, v => { fp = v; rPed(); });
      const box = $('pl');
      box.textContent = '';
      const list = D.orders.filter(o => (fe === 'Todos' || (fe === 'Entregado') === o.done) && (fp === 'Todos' || (fp === 'Pagado') === o.paid)).slice(0, 60);

      if (!list.length) {
        const c = document.createElement('div'); c.className = 'card mut'; c.textContent = 'No hay pedidos con este filtro.'; box.appendChild(c); return;
      }

      list.forEach(o => {
        const card = document.createElement('div'); card.className = 'card';
        const top = document.createElement('div'); top.className = 'line';
        const name = document.createElement('b'); name.textContent = o.cl;
        const tot = document.createElement('b'); tot.textContent = clp(o.tot);
        top.append(name, tot);

        const items = document.createElement('div'); items.className = 'mut';
        items.textContent = o.items.map(i => `${i.n}${i.i ? ' ' + fq(i.q) + ' ' + (UN[i.u] || i.u) : ''}`).join(', ');

        const acts = document.createElement('div'); acts.className = 'row'; acts.style.marginTop = '8px';
        const bDone = document.createElement('button'); bDone.type = 'button'; bDone.className = 'sm ' + (o.done ? 'k' : 'c');
        bDone.textContent = o.done ? 'Entregado' : 'Por entregar';
        bDone.addEventListener('click', () => { o.done = !o.done; save(); render(); });

        const bPaid = document.createElement('button'); bPaid.type = 'button'; bPaid.className = 'sm ' + (o.paid ? 'k' : 't');
        bPaid.textContent = o.paid ? 'Pagado' : 'Pendiente';
        bPaid.addEventListener('click', () => { o.paid = !o.paid; save(); render(); });

        const bWa = document.createElement('button'); bWa.type = 'button'; bWa.className = 'sm s'; bWa.textContent = 'WhatsApp';
        bWa.addEventListener('click', () => openWA(o));

        const bEdit = document.createElement('button'); bEdit.type = 'button'; bEdit.className = 'sm g'; bEdit.textContent = 'Editar';
        bEdit.addEventListener('click', () => openO(o.id));

        const bDel = document.createElement('button'); bDel.type = 'button'; bDel.className = 'sm g'; bDel.textContent = 'Borrar';
        bDel.addEventListener('click', () => {
          if (!confirm('¿Borrar este pedido y devolver su stock?')) return;
          stk(o, 1); D.orders = D.orders.filter(x => x.id !== o.id); save(); render(); toast('Pedido borrado');
        });

        acts.append(bDone, bPaid, bWa, bEdit, bDel);
        card.append(top, items, acts);
        box.appendChild(card);
      });
    }

    function openWA(o) {
      const digits = String(o.tel || '').replace(/\D/g, '');
      const phone = digits.length === 9 ? '56' + digits : digits;
      let msg = `Hola ${o.cl}, detalle de tu pedido:\n` +
        o.items.map(i => `• ${i.n}${i.i ? ' ' + fq(i.q) + ' ' + (UN[i.u] || i.u) : ''} — ${clp(i.t)}`).join('\n') +
        `\nTotal: ${clp(o.tot)}\nPago: ${PAY[o.pay] || o.pay} (${o.paid ? 'pagado' : 'pendiente'})`;
      if (o.pay === 'tr' && !o.paid && D.set.bank) msg += `\n\nTransferencia:\n${D.set.bank}`;
      if (!phone) { copy(msg, 'Sin teléfono, mensaje'); return; }
      const a = document.createElement('a');
      a.href = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a); a.click(); a.remove();
    }

    function openO(id) {
      const o = id ? D.orders.find(x => x.id === id) : null;
      dr = { id: id || 0, d: o ? o.d : today(), items: o ? structuredClone(o.items) : [] };
      $('oc').value = o ? o.cl : '';
      $('ot').value = o ? o.tel : '';
      $('op').value = o ? o.pay : 'ef';
      $('opd').value = o && o.paid ? '1' : '0';
      $('oe').value = o && o.done ? '1' : '0';
      $('on').value = o ? o.note : '';
      fillProductSelect($('lp'), true);
      if (D.cat.length) $('lp').value = String(D.cat[0].id);
      syncOrderProductHint();
      rItems();
      $('sh').hidden = false;
    }

    function syncOrderProductHint() {
      const id = $('lp').value;
      const isCustom = id === '0';
      $('lo').hidden = !isCustom;
      const p = pr(id);
      if (!p) { $('lp-stock-hint').textContent = 'Registro libre'; return; }
      const st = Number(D.stock[p.id]) || 0;
      $('lp-stock-hint').textContent = `Stock disponible: ${fq(st)} ${UN[p.u] || p.u}`;
      $('lq').value = ''; $('lt').value = '';
    }

    function rItems() {
      const box = $('li');
      box.textContent = '';
      dr.items.forEach((i, idx) => {
        const row = document.createElement('div'); row.className = 'line';
        const span = document.createElement('span'); span.textContent = `${i.n} ${i.i ? fq(i.q) + ' ' + (UN[i.u] || i.u) : ''}`;
        const right = document.createElement('span'); right.textContent = clp(i.t) + ' ';
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'sm g'; btn.textContent = 'âœ•';
        btn.addEventListener('click', () => { dr.items.splice(idx, 1); rItems(); });
        right.appendChild(btn); row.append(span, right); box.appendChild(row);
      });
      const totRow = document.createElement('div'); totRow.className = 'line';
      totRow.innerHTML = `<b>Total</b><b>${clp(sum(dr.items.map(i => i.t)))}</b>`;
      box.appendChild(totRow);
    }

    function saveO(send) {
      if (!dr.items.length) return toast('Agrega al menos un producto');
      const over = dr.items.filter(i => i.i && (Number(D.stock[i.i]) || 0) < i.q);
      if (over.length) toast(`Aviso: stock menor al pedido en ${over.map(x => x.n).join(', ')}`);
      const o = {
        id: dr.id || Date.now(),
        d: dr.d,
        cl: $('oc').value.trim() || 'Cliente',
        tel: $('ot').value.trim(),
        pay: $('op').value,
        paid: $('opd').value === '1',
        done: $('oe').value === '1',
        note: $('on').value.trim(),
        items: dr.items,
        tot: sum(dr.items.map(i => i.t))
      };
      if (dr.id) {
        const idx = D.orders.findIndex(x => x.id === dr.id);
        if (idx >= 0) { stk(D.orders[idx], 1); D.orders[idx] = o; }
      } else {
        D.orders.unshift(o);
      }
      stk(o, -1);
      save();
      $('sh').hidden = true;
      go('ped');
      if (send) openWA(o); else toast('Pedido registrado');
    }

    /* ==================== CATÁLOGO ==================== */
    function calc(fromManual = false) {
      const c = num($('cc').value), r = Math.max(num($('cr').value), 0.01);
      const m = num($('cm').value) / 100, o = num($('co').value), g = Math.min(90, Math.max(0, num($('cg').value))) / 100;
      const cost = (c / r) * (1 + m) + o;
      const ex = cost / (1 - g);
      const s = $('cx').value === '990' ? Math.ceil((ex - 990) / 1000) * 1000 + 990 : Math.ceil(ex / 500) * 500;
      calcCost = cost;
      sug = cost > 0 ? Math.max(0, s) : 0;
      if (!fromManual && !manualPriceDirty && sug > 0) $('pp').value = String(sug);

      const chosen = num($('pp').value);
      const box = $('res');
      box.className = 'alert ok';
      if (cost <= 0) { box.textContent = 'Escribe el costo para calcular.'; return; }
      const marginReal = chosen > 0 ? ((chosen - cost) / chosen) * 100 : 0;
      if (chosen > 0 && chosen < cost) { box.className = 'alert bad'; box.textContent = `Pérdida: costo ${clp(cost)} vs venta ${clp(chosen)}.`; }
      else if (chosen > 0 && marginReal < num($('cg').value)) { box.className = 'alert warn'; box.textContent = `Costo ${clp(cost)} · Sugerido ${clp(sug)} · Margen actual ${marginReal.toFixed(1)}%.`; }
      else { box.textContent = `Costo ${clp(cost)} · Sugerido ${clp(sug)} · Ganas ${clp(Math.max(0, (chosen || sug) - cost))}.`; }
    }

    function rCat() {
      $('pc').textContent = '';
      CATS.forEach(c => { const op = document.createElement('option'); op.textContent = c; $('pc').appendChild(op); });
      renderChips($('cf'), ['Todos', ...CATS], cf, v => { cf = v; rCat(); });
      const box = $('cl'); box.textContent = '';
      const list = D.cat.filter(p => cf === 'Todos' || p.c === cf);
      if (!list.length) {
        const d = document.createElement('div'); d.className = 'card mut'; d.style.gridColumn = '1/-1'; d.textContent = 'Crea tu primer producto con la calculadora de arriba.'; box.appendChild(d); return;
      }
      const um = Number(D.set.um) || 3;
      list.forEach(p => {
        const st = Number(D.stock[p.id]) || 0;
        const card = document.createElement('div'); card.className = 'prod';
        const stBadge = document.createElement('span');
        stBadge.className = 'st ' + (st <= 0 ? 'off' : (st <= um ? 'low' : 'ok'));
        stBadge.textContent = st <= 0 ? 'Agotado' : (st <= um ? `Quedan ${fq(st)}` : `Stock ${fq(st)}`);
        card.innerHTML = `<div class="e">${p.e}</div><div class="n"></div><div class="p">${clp(p.p)}<small>/${UN[p.u] || p.u}</small></div>`;
        card.querySelector('.n').textContent = p.n;
        card.appendChild(stBadge);
        const row = document.createElement('div'); row.className = 'row';
        const bEdit = document.createElement('button'); bEdit.type = 'button'; bEdit.className = 'sm g'; bEdit.textContent = 'Editar';
        bEdit.addEventListener('click', () => {
          ed = p.id; manualPriceDirty = true; $('pn').value = p.n; $('pe').value = p.e; $('pc').value = p.c; $('pu').value = p.u; $('pp').value = String(p.p); calcCost = p.k || 0;
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        const bDel = document.createElement('button'); bDel.type = 'button'; bDel.className = 'sm g'; bDel.textContent = 'Borrar';
        bDel.addEventListener('click', () => {
          if (!confirm('¿Borrar este producto del catálogo?')) return;
          D.cat = D.cat.filter(x => x.id !== p.id); save(); render();
        });
        row.append(bEdit, bDel); card.appendChild(row); box.appendChild(card);
      });
    }

    function catTxt() {
      let t = `Canasta Vital — Precios (${new Date().toLocaleDateString('es-CL')})\n`;
      CATS.forEach(c => {
        const l = D.cat.filter(p => p.c === c);
        if (l.length) t += `\n${c}\n` + l.map(p => `${p.e} ${p.n}: ${clp(p.p)}/${UN[p.u] || p.u}`).join('\n') + '\n';
      });
      return t.trim();
    }

    function story() {
      if (!D.cat.length) return toast('Primero crea productos');
      const l = D.cat.slice(0, 14), c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
      const x = c.getContext('2d');
      x.fillStyle = '#F3E8CC'; x.fillRect(0, 0, 1080, 1920);
      x.fillStyle = '#19532B'; x.fillRect(0, 0, 1080, 310);
      x.fillStyle = '#F3E8CC'; x.font = 'bold 84px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText('Canasta Vital', 540, 150);
      x.font = '48px system-ui,sans-serif'; x.fillStyle = '#FFCA26'; x.fillText('Precios de hoy', 540, 240);
      const h = Math.min(115, 1440 / l.length);
      l.forEach((p, i) => {
        const y = 370 + i * h;
        x.fillStyle = i % 2 ? '#FFFBF0' : '#efe5ca'; x.fillRect(60, y, 960, h - 10);
        x.fillStyle = '#17301f'; x.textAlign = 'left'; x.font = `${Math.round(h * .46)}px system-ui,sans-serif`; x.fillText(`${p.e} ${p.n}`, 90, y + h * .65);
        x.textAlign = 'right'; x.font = `bold ${Math.round(h * .46)}px system-ui,sans-serif`; x.fillText(`${clp(p.p)}/${UN[p.u] || p.u}`, 990, y + h * .65);
      });
      const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `precios-${today()}.png`; a.click();
      toast('Imagen generada');
    }

    /* ==================== STOCK ==================== */
    function rStk() {
      const um = Number(D.set.um) || 3;
      const q = ($('stk-q').value || '').trim().toLowerCase();
      renderChips($('stk-f'), ['Todos', 'Bajos', 'Agotados'], sf, v => { sf = v; rStk(); });
      const low = D.cat.filter(p => { const s = Number(D.stock[p.id]) || 0; return s > 0 && s <= um; });
      const out = D.cat.filter(p => (Number(D.stock[p.id]) || 0) <= 0);
      $('sa').innerHTML = (out.length || low.length)
        ? `<div class="alert warn">Alertas: ${out.length} agotado(s) · ${low.length} bajo mínimo.</div>`
        : '';
      const box = $('sl'); box.textContent = '';
      const list = D.cat.filter(p => {
        const s = Number(D.stock[p.id]) || 0;
        if (q && !p.n.toLowerCase().includes(q)) return false;
        if (sf === 'Bajos') return s > 0 && s <= um;
        if (sf === 'Agotados') return s <= 0;
        return true;
      });
      list.forEach(p => {
        const card = document.createElement('div'); card.className = 'card row'; card.style.alignItems = 'center';
        const info = document.createElement('div'); info.innerHTML = `<b></b><br><small class="mut">${UN[p.u] || p.u}</small>`;
        info.querySelector('b').textContent = `${p.e} ${p.n}`;
        const ctrls = document.createElement('div'); ctrls.className = 'row'; ctrls.style.maxWidth = '210px';
        const bMinus = document.createElement('button'); bMinus.type = 'button'; bMinus.className = 'sm g'; bMinus.textContent = 'âˆ’';
        const inp = document.createElement('input'); inp.type = 'number'; inp.inputMode = 'decimal'; inp.value = String(D.stock[p.id] || 0);
        const bPlus = document.createElement('button'); bPlus.type = 'button'; bPlus.className = 'sm k'; bPlus.textContent = '+';
        bMinus.addEventListener('click', () => { D.stock[p.id] = (Number(D.stock[p.id]) || 0) - 1; save(); rStk(); });
        bPlus.addEventListener('click', () => { D.stock[p.id] = (Number(D.stock[p.id]) || 0) + 1; save(); rStk(); });
        inp.addEventListener('change', () => { D.stock[p.id] = num(inp.value); save(); rStk(); });
        ctrls.append(bMinus, inp, bPlus); card.append(info, ctrls); box.appendChild(card);
      });
    }

    /* ==================== INFORME & AJUSTES ==================== */
    function checkPctSum() {
      const s1 = num($('s1').value), s2 = num($('s2').value), s3 = num($('s3').value);
      const total = s1 + s2 + s3;
      const el = $('pct-status');
      el.className = 'alert ' + (total === 100 ? 'ok' : 'warn');
      el.textContent = total === 100 ? 'Porcentajes: 100% (válido)' : `Porcentajes: ${total}% (deben sumar 100%)`;
      return total === 100;
    }

    function rInf() {
      $('p-hoy').classList.toggle('on', per === 'hoy');
      $('p-mes').classList.toggle('on', per === 'mes');
      const m = computeMetrics(per);
      const s = D.set;
      const rep = `Informe (${per === 'hoy' ? 'Hoy' : 'Mes'})\nPedidos: ${m.orders.length}\nVentas: ${clp(m.sales)}\nCobrado: ${clp(m.collected)}\nPor cobrar: ${clp(m.pendingAmount)}\nCMV: ${clp(m.cmv)}\nPetróleo: ${clp(m.fuel)}\nMantención: ${clp(m.maint)}\nOtros: ${clp(m.other)}\nGanancia neta: ${clp(m.net)}`;

      $('ib').innerHTML = `
        <div class="card">
          <h2>Informe de caja</h2>
          <div class="grid-2">
            <div class="kpi"><small>Ventas</small><b>${clp(m.sales)}</b></div>
            <div class="kpi"><small>Cobrado</small><b>${clp(m.collected)}</b></div>
            <div class="kpi warn"><small>Por cobrar</small><b>${clp(m.pendingAmount)}</b></div>
            <div class="kpi"><small>Valor stock</small><b>${clp(m.stockValue)}</b></div>
          </div>
          <div class="line"><span>CMV (reposición)</span><b>${clp(m.cmv)}</b></div>
          <div class="line"><span>Petróleo</span><b>${clp(m.fuel)}</b></div>
          <div class="line"><span>Mantención</span><b>${clp(m.maint)}</b></div>
          <div class="line"><span>Otros gastos</span><b>${clp(m.other)}</b></div>
          <div class="line"><b>Ganancia neta</b><b>${clp(m.net)}</b></div>
          ${m.net > 0 ? `
            <div class="line"><span>Sueldo (${s.s1}%)</span><b>${clp(m.net * s.s1 / 100)}</b></div>
            <div class="line"><span>Ahorro (${s.s2}%)</span><b>${clp(m.net * s.s2 / 100)}</b></div>
            <div class="line"><span>Crecer (${s.s3}%)</span><b>${clp(m.net * s.s3 / 100)}</b></div>
          ` : '<div class="alert warn">Ganancia neta no positiva: sin reparto hoy.</div>'}
          <button type="button" class="s" style="width:100%;margin-top:10px;" id="btn-copy-rep">Copiar informe</button>
        </div>
      `;
      $('btn-copy-rep').addEventListener('click', () => copy(rep, 'Informe'));

      fillProductSelect($('gp'), false);
      const optNone = document.createElement('option'); optNone.value = '0'; optNone.textContent = '— ninguno —';
      $('gp').prepend(optNone); $('gp').value = '0';

      const ig = $('ig'); ig.textContent = '';
      if (m.exps.length) {
        const card = document.createElement('div'); card.className = 'card'; card.innerHTML = '<h2>Compras y gastos</h2>';
        m.exps.forEach(e => {
          const row = document.createElement('div'); row.className = 'line';
          const span = document.createElement('span'); span.textContent = `${e.t}${e.n ? ' · ' + e.n : ''}`;
          const right = document.createElement('span'); right.textContent = clp(e.m) + ' ';
          const b = document.createElement('button'); b.type = 'button'; b.className = 'sm g'; b.textContent = 'âœ•';
          b.addEventListener('click', () => {
            if (!confirm('¿Borrar este registro?')) return;
            if (e.i) D.stock[e.i] = (Number(D.stock[e.i]) || 0) - (Number(e.q) || 0);
            D.exp = D.exp.filter(x => x.id !== e.id); save(); render();
          });
          right.appendChild(b); row.append(span, right); card.appendChild(row);
        });
        ig.appendChild(card);
      }

      $('sb').value = s.bank || '';
      $('su').value = String(s.um ?? 3);
      $('s1').value = String(s.s1 ?? 50);
      $('s2').value = String(s.s2 ?? 20);
      $('s3').value = String(s.s3 ?? 30);
      checkPctSum();
    }

    function renderHeaderBadges() {
      const m = computeMetrics('hoy');
      const box = $('header-badges');
      box.textContent = '';
      [
        `Por entregar: ${m.toDeliverOrders.length}`,
        `Por cobrar: ${clp(m.pendingAmount)}`
      ].forEach(txt => {
        const span = document.createElement('span'); span.className = 'h-badge'; span.textContent = txt;
        box.appendChild(span);
      });
    }

    function render() {
      renderHeaderBadges();
      ({ hoy: rHoy, ped: rPed, cat: rCat, stk: rStk, inf: rInf })[tab]();
    }

    /* Eventos (sin inline handlers) */
    document.querySelector('nav').addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (b) go(b.dataset.tab);
    });
    $('btn-top-cfg').addEventListener('click', () => { go('inf'); $('cfg-card').scrollIntoView({ behavior: 'smooth' }); });
    $('btn-hoy-new-order').addEventListener('click', () => openO(0));
    $('btn-hoy-go-inf').addEventListener('click', () => go('inf'));
    $('fab-new-order').addEventListener('click', () => openO(0));
    $('btn-close-sh').addEventListener('click', () => { $('sh').hidden = true; });

    ['cc', 'cr', 'cm', 'co', 'cg'].forEach(id => $(id).addEventListener('input', () => { manualPriceDirty = false; calc(false); }));
    $('cx').addEventListener('change', () => { manualPriceDirty = false; calc(false); });
    $('pp').addEventListener('input', () => { manualPriceDirty = true; calc(true); });
    $('btn-use-sug').addEventListener('click', () => { manualPriceDirty = false; $('pp').value = String(sug || ''); calc(false); });
    $('btn-clear-prod').addEventListener('click', () => { ed = 0; manualPriceDirty = false; ['pn', 'cc', 'pp'].forEach(id => $(id).value = ''); $('cr').value = '1'; $('pe').value = 'ðŸ¥¬'; calc(false); });
    $('btn-save-prod').addEventListener('click', () => {
      const n = $('pn').value.trim(), p = num($('pp').value);
      if (!n || p <= 0) return toast('Falta nombre o precio');
      const obj = { n, e: $('pe').value || 'ðŸ›’', c: $('pc').value, u: $('pu').value, p: Math.round(p), k: calcCost };
      if (ed) Object.assign(pr(ed), obj); else D.cat.push({ id: Date.now(), ...obj });
      save(); $('btn-clear-prod').click(); render(); toast('Guardado en catálogo');
    });
    $('btn-copy-cat').addEventListener('click', () => copy(catTxt(), 'Lista de precios'));
    $('btn-story-cat').addEventListener('click', story);

    $('stk-q').addEventListener('input', rStk);
    $('p-hoy').addEventListener('click', () => { per = 'hoy'; rInf(); });
    $('p-mes').addEventListener('click', () => { per = 'mes'; rInf(); });

    $('btn-add-exp').addEventListener('click', () => {
      const m = Math.round(num($('gm').value));
      if (!m) return toast('Escribe el monto');
      const t = $('gt').value, i = Number($('gp').value) || 0, q = num($('gq').value);
      const e = { id: Date.now(), d: today(), t, m, n: $('gn').value.trim(), i: 0, q: 0 };
      if (t === 'Mercadería' && i && q) { e.i = i; e.q = q; D.stock[i] = (Number(D.stock[i]) || 0) + q; }
      D.exp.unshift(e); save(); ['gm', 'gq', 'gn'].forEach(id => $(id).value = ''); render(); toast('Registro guardado');
    });

    ['sb', 'su', 's1', 's2', 's3'].forEach(id => $(id).addEventListener('change', () => {
      checkPctSum();
      D.set = { bank: $('sb').value, um: Math.max(0, num($('su').value)), s1: num($('s1').value), s2: num($('s2').value), s3: num($('s3').value) };
      save(); toast('Ajustes guardados');
    }));

    $('lp').addEventListener('change', syncOrderProductHint);
    $('lq').addEventListener('input', () => { const p = pr($('lp').value); if (p) $('lt').value = String(Math.round(num($('lq').value) * p.p) || ''); });
    $('lt').addEventListener('input', () => { const p = pr($('lp').value); if (p && p.p) $('lq').value = String(Math.round((num($('lt').value) / p.p) * 1000) / 1000 || ''); });
    $('btn-add-line').addEventListener('click', () => {
      const id = Number($('lp').value), p = pr(id), t = Math.round(num($('lt').value)), q = num($('lq').value) || 1;
      if (!t) return toast('Escribe cantidad o monto');
      if (p) dr.items.push({ i: id, n: p.n, q, u: p.u, t, k: (p.k || 0) * q });
      else { const n = $('lo').value.trim(); if (!n) return toast('Escribe el nombre'); dr.items.push({ i: 0, n, q: 1, u: '', t, k: 0 }); $('lo').value = ''; }
      $('lq').value = ''; $('lt').value = ''; rItems();
    });
    $('btn-save-order').addEventListener('click', () => saveO(false));
    $('btn-save-send').addEventListener('click', () => saveO(true));

    $('btn-export').addEventListener('click', () => {
      const payload = structuredClone(D);
      if (!$('inc-bank').checked) payload.set.bank = '';
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `canastavital-respaldo-${today()}.json`; a.click(); URL.revokeObjectURL(url);
      toast($('inc-bank').checked ? 'Respaldo exportado (incluye banco)' : 'Respaldo exportado (sin banco)');
    });

    $('btn-import').addEventListener('click', () => $('fi').click());
    $('fi').addEventListener('change', e => {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f) return;
      if (f.size > MAX_JSON_BYTES) return toast('Archivo supera 5 MB');
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(String(r.result || ''));
          if (!d || typeof d !== 'object' || !Array.isArray(d.cat) || !Array.isArray(d.orders)) throw new Error();
          if (!confirm('Esto reemplazará tus datos actuales. ¿Continuar?')) return;
          D = { ...structuredClone(DEF), ...d, set: { ...structuredClone(DEF.set), ...(d.set || {}) } };
          save(); render(); toast('Respaldo restaurado');
        } catch (_) { toast('Archivo de respaldo no válido'); }
      };
      r.readAsText(f);
    });

    $('fecha').textContent = new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
    calc(false);
    render();