let productos = [];
let config = {};
let clientes = [];
let presupuestos = [];
let pedidos = [];
let turnos = [];

let modo = 'contado';
let filtroTexto = '';
let filtroTipo = '';

let carrito = []; // { p, cant }
let presupuestoActualId = null; // para saber si estamos editando
let carritoDescuento = 0; // Porcentaje de descuento
let perfilClienteId = null; // ID del cliente actual en el perfil

const fmt = n => '$' + Math.round(n).toLocaleString('es-AR');
const pct = n => n.toFixed(1) + '%';
const formatDate = d => new Date(d).toLocaleDateString('es-AR') + ' ' + new Date(d).toLocaleTimeString('es-AR', {hour: '2-digit', minute:'2-digit'});

async function init() {
  try {
    const data = await Promise.all([
      window.api.getConfig(),
      window.api.getProductos(),
      window.api.getClientes(),
      window.api.getPresupuestos(),
      window.api.getPedidos(),
      window.api.getTurnos()
    ]);
    config = data[0];
    productos = data[1];
    clientes = data[2];
    presupuestos = data[3];
    pedidos = data[4];
    turnos = data[5] || [];

    cargarConfig();
    renderizarTodo();
    initWaFrontend();
    
    if (config.darkTheme) {
      document.body.classList.add('dark-theme');
      document.getElementById('btn-theme').textContent = '☀️';
    }
    
    setTimeout(() => {
      const splash = document.getElementById('splash-screen');
      if (splash) {
        splash.style.opacity = '0';
        setTimeout(() => splash.remove(), 500);
      }
    }, 3000);
  } catch (err) {
    console.error(err);
    toast('No se pudieron cargar los datos iniciales', true);
  }
}

function showTab(tab) {
  document.querySelectorAll('.tab-panel').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  
  document.getElementById('tab-' + tab).classList.add('active');
  const navBtn = document.querySelector(`.nav-item[onclick="showTab('${tab}')"]`);
  if(navBtn) navBtn.classList.add('active');
  
  const titles = { 
    dashboard: '📊 Dashboard y Resumen',
    calculadora: '🧮 Calculadora de Rentabilidad', 
    productos: '🗂️ Gestión de Productos', 
    config: '⚙️ Configuración', 
    crm: '👥 Gestión de Clientes (CRM)',
    presupuestos: '🛒 Presupuestos',
    pedidos: '📦 Pedidos',
    agenda: '📅 Agenda / Turnos',
    taller: '🛠️ Tablero Taller',
    'perfil-cliente': '👤 Perfil de Cliente',
    whatsapp: '💬 WhatsApp Bot'
  };
  document.getElementById('topbar-title').textContent = titles[tab] || '';
  
  const isCalc = tab === 'calculadora';
  document.getElementById('modo-precio').style.display = isCalc ? 'flex' : 'none';
  document.getElementById('btn-export-csv').style.display = isCalc ? 'inline-block' : 'none';
  
  if (tab === 'dashboard') renderizarDashboard();
  if (tab === 'presupuestos') {
    cargarSelectClientesPresupuesto();
    renderizarListaPresupuestos();
  }
  if (tab === 'pedidos') renderizarPedidos();
  if (tab === 'agenda') renderizarAgenda();
  if (tab === 'taller') renderizarTablero();
}

function renderizarTodo() {
  renderizarCards();
  renderizarTabla();
  renderizarProductos();
  renderizarClientes();
  renderizarDashboard();
  cargarSelectClientesPresupuesto();
  renderizarListaPresupuestos();
  renderizarPedidos();
}

// ---------------- DASHBOARD ----------------
function renderizarDashboard() {
  const activos = clientes.filter(c => c.estado === 'Activo').length;
  const presPendientes = presupuestos.filter(p => p.estado === 'Pendiente').length;
  
  const pedEntregados = pedidos.filter(p => p.estado === 'Entregado');
  const ventasTotal = pedEntregados.reduce((acc, p) => acc + p.total, 0);
  
  let cubiertasVendidas = 0;
  let gananciaEstimada = 0;
  
  pedEntregados.forEach(ped => {
    ped.productos.forEach(item => {
      cubiertasVendidas += item.cant;
      const prodEnDB = productos.find(x => x.id === item.idProducto);
      if (prodEnDB) {
        // Asumimos venta al contado para margen en dashboard simplificado
        const c = calcular(prodEnDB);
        // Ganancia unitaria * cantidad
        // Si hay descuento en el pedido, la ganancia real es menor, pero esto es estimado
        gananciaEstimada += (c.ganancia * item.cant); 
      }
    });
  });

  document.getElementById('dash-cards').innerHTML = `
    <div class="card"><div class="card-label">Clientes Totales</div><div class="card-value blue">${clientes.length}</div><div class="card-sub">${activos} activos</div></div>
    <div class="card"><div class="card-label">Presup. Pendientes</div><div class="card-value yellow">${presPendientes}</div><div class="card-sub">Esperando aprobación</div></div>
    <div class="card"><div class="card-label">Ventas Concretadas</div><div class="card-value green">${fmt(ventasTotal)}</div><div class="card-sub">${pedEntregados.length} pedidos entregados</div></div>
    <div class="card"><div class="card-label">Servicios Realizados</div><div class="card-value blue">${cubiertasVendidas}</div><div class="card-sub">Trabajos entregados</div></div>
    <div class="card"><div class="card-label">Ganancia Estimada</div><div class="card-value green">${fmt(gananciaEstimada)}</div><div class="card-sub">Sobre ventas entregadas</div></div>
  `;

  // Actividad Reciente
  const actividad = [];
  presupuestos.forEach(p => actividad.push({ type: 'Presupuesto', date: p.fecha, item: p }));
  pedidos.forEach(p => actividad.push({ type: 'Pedido', date: p.fecha, item: p }));
  
  actividad.sort((a,b) => new Date(b.date) - new Date(a.date));
  
  const tbody = document.getElementById('dash-activity-tbody');
  tbody.innerHTML = actividad.slice(0, 10).map(a => {
    const c = clientes.find(x => x.id === a.item.idCliente);
    const cName = c ? c.nombreGomeria : 'Desconocido';
    return `
      <tr>
        <td>${new Date(a.date).toLocaleDateString('es-AR')}</td>
        <td><strong>${a.type} #${a.item.id}</strong></td>
        <td>${cName}</td>
        <td>${fmt(a.item.total)}</td>
        <td><span class="status-badge status-${a.item.estado.toLowerCase()}">${a.item.estado}</span></td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="5" class="empty-state">No hay actividad reciente</td></tr>';
}

// ---------------- CALCULADORA ----------------
function calcular(p) {
  const pv = modo === 'contado' ? p.contado : p.credito;
  const com = pv * config.comision / 100;
  const iva = com * config.iva / 100;
  const iibb = pv * config.iibb / 100;
  const cuotas = pv * config.cuotas / 100;
  const fijo = config.costoFijo || 0;
  const totalDesc = com + iva + iibb + cuotas + fijo;
  const neto = pv - totalDesc;
  const ganancia = neto - (p.costo || 0);
  const margen = pv > 0 ? (ganancia / pv) * 100 : 0;
  return { pv, com, iva, iibb, cuotas, fijo, totalDesc, neto, ganancia, margen };
}

function getBadge(tipo) {
  const map = { 'Auto':'badge-auto', 'Auto Deportivo':'badge-sport', 'SUV/Camioneta':'badge-suv', 'Pickup/LT':'badge-lt' };
  return `<span class="badge ${map[tipo]||'badge-auto'}">${tipo}</span>`;
}

function setModo(m) {
  modo = m;
  document.querySelectorAll('.precio-mode button').forEach((b,i) => b.classList.toggle('active', (i===0&&m==='contado')||(i===1&&m==='credito')));
  renderizarCards();
  renderizarTabla();
}

function filtrar(v) { filtroTexto = v; renderizarCards(); renderizarTabla(); }
function filtrarTipo(v) { filtroTipo = v; renderizarCards(); renderizarTabla(); }

function productosFiltrados() {
  return productos.filter(p => {
    const txt = (p.desc + ' ' + p.linea).toLowerCase();
    return txt.includes(filtroTexto.toLowerCase()) && (!filtroTipo || p.tipo === filtroTipo);
  });
}

function renderizarCards() {
  const lista = productosFiltrados();
  const ganTotal = lista.reduce((a,p) => a + calcular(p).ganancia, 0);
  const netoTotal = lista.reduce((a,p) => a + calcular(p).neto, 0);
  const descTotal = lista.reduce((a,p) => a + calcular(p).totalDesc, 0);
  const avgMargen = lista.length ? lista.reduce((a,p) => a + calcular(p).margen, 0) / lista.length : 0;

  document.getElementById('resumen-cards').innerHTML = `
    <div class="card"><div class="card-label">Productos</div><div class="card-value blue">${lista.length}</div><div class="card-sub">en lista filtrada</div></div>
    <div class="card"><div class="card-label">Neto total (precio lista)</div><div class="card-value green">${fmt(netoTotal)}</div><div class="card-sub">después de comisiones</div></div>
    <div class="card"><div class="card-label">Ganancia total</div><div class="card-value green">${fmt(ganTotal)}</div><div class="card-sub">neto − costo compra</div></div>
    <div class="card"><div class="card-label">Descuentos totales ML</div><div class="card-value red">${fmt(descTotal)}</div><div class="card-sub">comisión + IVA + IIBB</div></div>
    <div class="card"><div class="card-label">Margen promedio</div><div class="card-value ${avgMargen>=15?'green':avgMargen>=5?'yellow':'red'}">${pct(avgMargen)}</div><div class="card-sub">sobre precio de venta</div></div>`;
}

function renderizarTabla() {
  const lista = productosFiltrados();
  const tbody = document.getElementById('tbody-calc');
  const tfoot = document.getElementById('tfoot-calc');

  let html = '';
  let totDesc = 0, totNeto = 0, totGan = 0, totPv = 0;

  lista.forEach(p => {
    const c = calcular(p);
    totDesc += c.totalDesc; totNeto += c.neto; totGan += c.ganancia; totPv += c.pv;
    html += `
      <tr>
        <td><div style="font-family:'Courier New',monospace;font-weight:600">${p.desc}</div></td>
        <td><div style="font-size:11px;color:var(--text3)">${p.linea}</div></td>
        <td>${getBadge(p.tipo)}</td>
        <td style="font-weight:600;text-align:right">${fmt(c.pv)}</td>
        <td><input type="number" class="costo-input" value="${p.costo||''}" onchange="actualizarCosto(${p.id}, this.value)" placeholder="Costo..."></td>
        <td style="color:var(--red);text-align:right">${fmt(c.com)}</td>
        <td style="color:var(--red);text-align:right">${fmt(c.iva)}</td>
        <td style="color:var(--red);text-align:right">${fmt(c.iibb)}</td>
        <td style="color:var(--red);text-align:right">${fmt(c.cuotas)}</td>
        <td style="color:var(--red);text-align:right;font-weight:700">${fmt(c.totalDesc)}</td>
        <td style="color:var(--green);text-align:right;font-weight:700">${fmt(c.neto)}</td>
        <td style="color:var(--green);text-align:right;font-weight:700">${fmt(c.ganancia)}</td>
        <td style="text-align:center"><span class="margen-badge ${c.margen>=20?'margen-high':c.margen>=10?'margen-mid':'margen-low'}">${pct(c.margen)}</span></td>
      </tr>`;
  });
  tbody.innerHTML = html;

  const avgMargen = lista.length ? lista.reduce((a,p) => a + calcular(p).margen, 0) / lista.length : 0;
  tfoot.innerHTML = `
    <tr style="background:var(--surface3); font-weight:700; border-top:2px solid var(--orange)">
      <td colspan="3" style="font-size:11px;color:var(--text3)">TOTALES (${lista.length} productos)</td>
      <td style="text-align:right">${fmt(totPv)}</td>
      <td></td>
      <td style="color:var(--red);text-align:right">${fmt(totDesc)}</td>
      <td></td><td></td><td></td>
      <td style="color:var(--red);text-align:right">${fmt(totDesc)}</td>
      <td style="color:var(--green);text-align:right">${fmt(totNeto)}</td>
      <td style="color:var(--green);text-align:right">${fmt(totGan)}</td>
      <td style="text-align:center"><span class="margen-badge ${avgMargen>=20?'margen-high':avgMargen>=10?'margen-mid':'margen-low'}">${pct(avgMargen)}</span></td>
    </tr>`;
}

async function actualizarCosto(id, val) {
  const p = productos.find(x => x.id === id);
  if (!p) return;
  p.costo = parseFloat(val) || 0;
  await window.api.updateProducto(id, p);
  renderizarCards();
  renderizarProductos();
  renderizarDashboard();
}

// ---------------- CRM CLIENTES ----------------

function renderizarClientes() {
  const tbody = document.getElementById('tbody-clientes');
  const q = document.getElementById('search-cliente').value.toLowerCase();
  
  const filtrados = clientes.filter(c => 
    c.nombreGomeria.toLowerCase().includes(q) || 
    (c.ciudad && c.ciudad.toLowerCase().includes(q)) ||
    (c.propietario && c.propietario.toLowerCase().includes(q))
  );

  tbody.innerHTML = filtrados.map(c => `
    <tr>
      <td>#${c.id}</td>
      <td><strong>${c.nombreGomeria}</strong><br><span style="font-size:11px;color:var(--text3)">${c.propietario||'-'}</span></td>
      <td>${c.telefono||'-'}<br><span style="font-size:11px;color:var(--text3)">${c.email||'-'}</span></td>
      <td>${c.ciudad||'-'}<br><span style="font-size:11px;color:var(--text3)">${c.provincia||'-'}</span></td>
      <td><span class="status-badge status-${c.estado.toLowerCase()}">${c.estado}</span></td>
      <td style="text-align:center">
        <button class="btn-icon" onclick="verPerfilCliente(${c.id})" title="Ver Perfil">👁️</button>
        <button class="btn-icon" onclick="editarCliente(${c.id})" title="Editar">✏️</button>
      </td>
    </tr>
  `).join('') || `<tr><td colspan="6" class="empty-state">No se encontraron clientes</td></tr>`;
}

function abrirModalCliente(id = null) {
  const c = id ? clientes.find(x => x.id === id) : null;
  document.getElementById('modal-cliente-titulo').textContent = c ? 'Editar Cliente' : 'Nuevo Cliente';
  document.getElementById('cli-id').value = c ? c.id : '';
  document.getElementById('cli-nombre').value = c ? c.nombreGomeria : '';
  document.getElementById('cli-propietario').value = c ? c.propietario : '';
  document.getElementById('cli-telefono').value = c ? c.telefono : '';
  document.getElementById('cli-whatsapp').value = c ? c.whatsapp : '';
  document.getElementById('cli-email').value = c ? c.email : '';
  document.getElementById('cli-direccion').value = c ? c.direccion : '';
  document.getElementById('cli-ciudad').value = c ? c.ciudad : '';
  document.getElementById('cli-provincia').value = c ? c.provincia : '';
  document.getElementById('cli-obs').value = c ? c.observaciones : '';
  document.getElementById('cli-estado').value = c ? c.estado : 'Activo';
  
  document.getElementById('modal-cliente').classList.add('open');
}

function editarCliente(id) {
  abrirModalCliente(id);
}

async function guardarCliente() {
  const id = document.getElementById('cli-id').value;
  const data = {
    nombreGomeria: document.getElementById('cli-nombre').value.trim(),
    propietario: document.getElementById('cli-propietario').value.trim(),
    telefono: document.getElementById('cli-telefono').value.trim(),
    whatsapp: document.getElementById('cli-whatsapp').value.trim(),
    email: document.getElementById('cli-email').value.trim(),
    direccion: document.getElementById('cli-direccion').value.trim(),
    ciudad: document.getElementById('cli-ciudad').value.trim(),
    provincia: document.getElementById('cli-provincia').value.trim(),
    observaciones: document.getElementById('cli-obs').value.trim(),
    estado: document.getElementById('cli-estado').value
  };
  
  if (!data.nombreGomeria) { toast('El nombre es obligatorio', true); return; }

  if (id) {
    const updated = await window.api.updateCliente(parseInt(id), data);
    const idx = clientes.findIndex(x => x.id === parseInt(id));
    clientes[idx] = updated;
    toast('✅ Cliente actualizado');
  } else {
    data.fechaAlta = new Date().toISOString();
    const nuevo = await window.api.addCliente(data);
    clientes.push(nuevo);
    toast('✅ Cliente creado');
  }
  
  cerrarModal('modal-cliente');
  renderizarClientes();
  renderizarDashboard();
  cargarSelectClientesPresupuesto();
}

function verPerfilCliente(id) {
  perfilClienteId = id;
  const c = clientes.find(x => x.id === id);
  if(!c) return;
  
  document.getElementById('perfil-nombre').textContent = c.nombreGomeria;
  document.getElementById('btn-edit-perfil').onclick = () => editarCliente(id);
  
  document.getElementById('perfil-propietario').textContent = c.propietario || '-';
  document.getElementById('perfil-telefono').textContent = c.telefono || '-';
  document.getElementById('perfil-whatsapp').textContent = c.whatsapp || '-';
  document.getElementById('perfil-email').textContent = c.email || '-';
  document.getElementById('perfil-direccion').textContent = c.direccion || '-';
  document.getElementById('perfil-ubicacion').textContent = (c.ciudad||'') + ' ' + (c.provincia||'');
  document.getElementById('perfil-alta').textContent = c.fechaAlta ? new Date(c.fechaAlta).toLocaleDateString('es-AR') : '-';
  document.getElementById('perfil-obs').textContent = c.observaciones || '-';
  
  // Stats
  const pedCliente = pedidos.filter(p => p.idCliente === id);
  const presCliente = presupuestos.filter(p => p.idCliente === id);
  const pedEntregados = pedCliente.filter(p => p.estado === 'Entregado');
  
  const totalComprado = pedEntregados.reduce((a, p) => a + p.total, 0);
  const totalCubiertas = pedEntregados.reduce((a, p) => {
    return a + p.productos.reduce((sum, i) => sum + i.cant, 0);
  }, 0);
  
  let ultimaCompra = '-';
  if(pedEntregados.length > 0) {
    pedEntregados.sort((a,b) => new Date(b.fecha) - new Date(a.fecha));
    ultimaCompra = new Date(pedEntregados[0].fecha).toLocaleDateString('es-AR');
  }

  document.getElementById('perfil-stats').innerHTML = `
    <div class="card"><div class="card-label">Monto Comprado</div><div class="card-value green">${fmt(totalComprado)}</div></div>
    <div class="card"><div class="card-label">Servicios</div><div class="card-value blue">${totalCubiertas}</div></div>
    <div class="card"><div class="card-label">Pedidos</div><div class="card-value">${pedCliente.length}</div></div>
    <div class="card"><div class="card-label">Presupuestos</div><div class="card-value">${presCliente.length}</div></div>
    <div class="card"><div class="card-label">Última Compra</div><div class="card-value" style="font-size:16px">${ultimaCompra}</div></div>
  `;
  
  // Historial
  const hist = [];
  pedCliente.forEach(p => hist.push({type:'Pedido', item:p}));
  presCliente.forEach(p => hist.push({type:'Presupuesto', item:p}));
  hist.sort((a,b) => new Date(b.item.fecha) - new Date(a.item.fecha));
  
  document.getElementById('perfil-historial').innerHTML = hist.map(h => `
    <tr>
      <td>${new Date(h.item.fecha).toLocaleDateString('es-AR')}</td>
      <td><strong>${h.type} #${h.item.id}</strong></td>
      <td>${fmt(h.item.total)}</td>
      <td><span class="status-badge status-${h.item.estado.toLowerCase()}">${h.item.estado}</span></td>
    </tr>
  `).join('') || '<tr><td colspan="4" class="empty-state">No hay historial</td></tr>';
  
  renderizarVehiculosCliente(id);
  showTab('perfil-cliente');
}

function renderizarVehiculosCliente(id) {
  const c = clientes.find(x => x.id === id);
  const tbody = document.getElementById('perfil-vehiculos');
  if (!c || !c.vehiculos || c.vehiculos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No hay vehículos registrados para este cliente</td></tr>';
    return;
  }
  
  tbody.innerHTML = c.vehiculos.map(v => `
    <tr>
      <td><span class="badge badge-auto" style="font-size:12px">${v.patente}</span></td>
      <td><strong>${v.marca}</strong> <span style="color:var(--text3)">${v.modelo}</span></td>
      <td>${v.color || '-'} / ${v.anio || '-'}</td>
      <td style="font-size:11px; color:var(--text2)">${v.observaciones || '-'}</td>
      <td style="text-align:center">
        <button class="btn-icon" onclick="abrirModalVehiculo('${v.id}')" title="Editar">✏️</button>
        <button class="btn-icon" onclick="eliminarVehiculo('${v.id}')" title="Eliminar" style="color:var(--red)">🗑️</button>
      </td>
    </tr>
  `).join('');
}

function abrirModalVehiculo(idVehiculo = null) {
  if (!perfilClienteId) return;
  const c = clientes.find(x => x.id === perfilClienteId);
  if (!c) return;
  
  let v = null;
  if (idVehiculo && c.vehiculos) {
    v = c.vehiculos.find(x => x.id === idVehiculo);
  }
  
  document.getElementById('modal-vehiculo-titulo').textContent = v ? 'Editar Vehículo' : 'Nuevo Vehículo';
  document.getElementById('veh-id').value = v ? v.id : '';
  document.getElementById('veh-patente').value = v ? v.patente : '';
  document.getElementById('veh-marca').value = v ? v.marca : '';
  document.getElementById('veh-modelo').value = v ? v.modelo : '';
  document.getElementById('veh-anio').value = v ? v.anio : '';
  document.getElementById('veh-color').value = v ? v.color : '';
  document.getElementById('veh-obs').value = v ? v.observaciones : '';
  
  document.getElementById('modal-vehiculo').classList.add('open');
}

async function guardarVehiculo() {
  if (!perfilClienteId) return;
  const c = clientes.find(x => x.id === perfilClienteId);
  if (!c) return;
  
  const idVehiculo = document.getElementById('veh-id').value;
  const vehData = {
    patente: document.getElementById('veh-patente').value.trim().toUpperCase(),
    marca: document.getElementById('veh-marca').value.trim(),
    modelo: document.getElementById('veh-modelo').value.trim(),
    anio: document.getElementById('veh-anio').value.trim(),
    color: document.getElementById('veh-color').value.trim(),
    observaciones: document.getElementById('veh-obs').value.trim()
  };
  
  if (!vehData.patente || !vehData.marca || !vehData.modelo) {
    toast('Patente, Marca y Modelo son obligatorios', true);
    return;
  }
  
  if (!c.vehiculos) c.vehiculos = [];
  
  if (idVehiculo) {
    const idx = c.vehiculos.findIndex(x => x.id === idVehiculo);
    if (idx !== -1) c.vehiculos[idx] = { ...c.vehiculos[idx], ...vehData };
  } else {
    vehData.id = Date.now().toString(); // Generar ID único simple
    c.vehiculos.push(vehData);
  }
  
  await window.api.updateCliente(c.id, c);
  toast(idVehiculo ? '✅ Vehículo actualizado' : '✅ Vehículo guardado');
  cerrarModal('modal-vehiculo');
  renderizarVehiculosCliente(c.id);
}

async function eliminarVehiculo(idVehiculo) {
  if (!confirm('¿Eliminar este vehículo?')) return;
  if (!perfilClienteId) return;
  const c = clientes.find(x => x.id === perfilClienteId);
  if (!c || !c.vehiculos) return;
  
  c.vehiculos = c.vehiculos.filter(x => x.id !== idVehiculo);
  await window.api.updateCliente(c.id, c);
  toast('🗑️ Vehículo eliminado');
  renderizarVehiculosCliente(c.id);
}

// ---------------- PRESUPUESTOS ----------------
function cargarSelectClientesPresupuesto() {
  const sel = document.getElementById('presupuesto-cliente-sel');
  sel.innerHTML = '<option value="">Seleccionar Cliente...</option>' + 
    clientes.filter(c => c.estado === 'Activo').map(c => `<option value="${c.id}">${c.nombreGomeria}</option>`).join('');
}

function abrirModalProductoPresupuesto() {
  document.getElementById('search-prod-pres').value = '';
  renderizarSearchProdPresupuesto();
  document.getElementById('modal-add-prod-presupuesto').classList.add('open');
}

function renderizarSearchProdPresupuesto() {
  const q = document.getElementById('search-prod-pres').value.toLowerCase();
  const tbody = document.getElementById('tbody-search-prod-pres');
  const filtrados = productos.filter(p => (p.desc+' '+p.linea).toLowerCase().includes(q)).slice(0, 50);
  
  tbody.innerHTML = filtrados.map(p => {
    // Para presupuestos usamos precio contado base
    return `
    <tr>
      <td><strong>${p.desc}</strong> (${p.linea})</td>
      <td style="text-align:right">${fmt(p.contado)}</td>
      <td style="text-align:center"><button class="btn btn-sm btn-primary" onclick="agregarAlPresupuesto(${p.id})">Agregar</button></td>
    </tr>
  `}).join('') || '<tr><td colspan="3" class="empty-state">No se encontraron productos</td></tr>';
}

function agregarAlPresupuesto(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;
  const item = carrito.find(x => x.p.id === id);
  if (item) item.cant++;
  else carrito.push({ p, cant: 1, precioOverride: p.contado });
  toast('Agregado al presupuesto');
  renderizarCarrito();
}

function quitarDelCarrito(id) {
  carrito = carrito.filter(x => x.p.id !== id);
  renderizarCarrito();
}

function cambiarCantidad(id, val) {
  const item = carrito.find(x => x.p.id === id);
  if (item) {
    const cant = parseInt(val) || 1;
    item.cant = cant > 0 ? cant : 1;
    renderizarCarrito();
  }
}

function renderizarCarrito() {
  const tbody = document.getElementById('tbody-carrito');
  let html = '';
  let subtotal = 0;
  
  carrito.forEach(item => {
    const sub = item.precioOverride * item.cant;
    subtotal += sub;
    html += `
      <tr>
        <td style="text-align:center"><input type="number" class="cant-input" value="${item.cant}" min="1" onchange="cambiarCantidad(${item.p.id}, this.value)"></td>
        <td><strong>${item.p.desc}</strong> <span style="color:var(--text3)">(${item.p.linea})</span></td>
        <td style="text-align:right">${fmt(item.precioOverride)}</td>
        <td style="text-align:right; font-weight:700;">${fmt(sub)}</td>
        <td style="text-align:center"><button class="btn btn-icon" style="color:var(--red)" onclick="quitarDelCarrito(${item.p.id})">❌</button></td>
      </tr>
    `;
  });
  
  if (carrito.length === 0) {
    html = `<tr><td colspan="5" class="empty-state">No hay servicios agregados. Usá el botón superior.</td></tr>`;
  }
  tbody.innerHTML = html;
  
  const descPorc = parseFloat(document.getElementById('carrito-descuento-input').value) || 0;
  const descVal = subtotal * (descPorc / 100);
  const total = subtotal - descVal;
  
  document.getElementById('carrito-subtotal-ui').textContent = fmt(subtotal);
  document.getElementById('carrito-desc-val-ui').textContent = `-${fmt(descVal)}`;
  document.getElementById('carrito-total-ui').textContent = fmt(total);
}

async function guardarPresupuesto() {
  if(carrito.length === 0) { toast('El presupuesto está vacío', true); return; }
  const idCliente = document.getElementById('presupuesto-cliente-sel').value;
  if(!idCliente) { toast('Seleccioná un cliente', true); return; }
  
  let subtotal = 0;
  const prods = carrito.map(item => {
    subtotal += item.precioOverride * item.cant;
    return { idProducto: item.p.id, cant: item.cant, precioUnitario: item.precioOverride };
  });
  
  const descPorc = parseFloat(document.getElementById('carrito-descuento-input').value) || 0;
  const descuento = subtotal * (descPorc / 100);
  const total = subtotal - descuento;

  const data = {
    idCliente: parseInt(idCliente),
    fecha: new Date().toISOString(),
    productos: prods,
    subtotal,
    descuento,
    total,
    estado: 'Pendiente'
  };

  if(presupuestoActualId) {
    // Update no está en los requerimientos explicitos de la UI de guardado (se guardan nuevos o se sobreescribe?)
    // Lo guardamos como nuevo siempre para historial, o actualizamos si ya existía. Hagamos que siempre cree nuevo para simplificar, 
    // a menos que sea un "editar" explicito. Por ahora, creamos.
  }

  const nuevo = await window.api.addPresupuesto(data);
  presupuestos.push(nuevo);
  
  // Reset
  carrito = [];
  document.getElementById('carrito-descuento-input').value = 0;
  document.getElementById('presupuesto-cliente-sel').value = '';
  presupuestoActualId = null;
  renderizarCarrito();
  renderizarListaPresupuestos();
  renderizarDashboard();
  toast('✅ Presupuesto guardado');
}

function renderizarListaPresupuestos() {
  const tbody = document.getElementById('tbody-lista-presupuestos');
  const lista = [...presupuestos].sort((a,b) => new Date(b.fecha) - new Date(a.fecha));
  
  tbody.innerHTML = lista.map(p => {
    const c = clientes.find(x => x.id === p.idCliente);
    return `
    <tr style="cursor:pointer" onclick="abrirAccionesPresupuesto(${p.id})">
      <td>#${p.id}</td>
      <td>${new Date(p.fecha).toLocaleDateString('es-AR')}</td>
      <td><strong>${c?c.nombreGomeria:'-'}</strong></td>
      <td style="text-align:right">${fmt(p.total)}</td>
      <td><span class="status-badge status-${p.estado.toLowerCase()}">${p.estado}</span></td>
    </tr>
  `}).join('') || '<tr><td colspan="5" class="empty-state">No hay presupuestos</td></tr>';
}

function abrirAccionesPresupuesto(id) {
  document.getElementById('modal-pres-id').textContent = id;
  document.getElementById('modal-pres-id-hidden').value = id;
  document.getElementById('modal-presupuesto-acc').classList.add('open');
}

async function cambiarEstadoPresupuesto(estado) {
  const id = parseInt(document.getElementById('modal-pres-id-hidden').value);
  const p = presupuestos.find(x => x.id === id);
  if(!p) return;
  p.estado = estado;
  await window.api.updatePresupuesto(id, p);
  cerrarModal('modal-presupuesto-acc');
  renderizarListaPresupuestos();
  renderizarDashboard();
  toast(`Presupuesto marcado como ${estado}`);
}

async function convertirAPedido() {
  const id = parseInt(document.getElementById('modal-pres-id-hidden').value);
  const pres = presupuestos.find(x => x.id === id);
  if(!pres) return;
  
  if(pres.estado !== 'Aprobado') {
    // Lo auto-aprobamos
    pres.estado = 'Aprobado';
    await window.api.updatePresupuesto(id, pres);
  }
  
  const pedData = {
    idPresupuesto: pres.id,
    fecha: new Date().toISOString(),
    idCliente: pres.idCliente,
    productos: pres.productos,
    total: pres.total,
    estado: 'Pendiente'
  };
  
  const ped = await window.api.addPedido(pedData);
  pedidos.push(ped);
  
  cerrarModal('modal-presupuesto-acc');
  renderizarListaPresupuestos();
  renderizarPedidos();
  renderizarDashboard();
  toast('📦 Convertido en Pedido exitosamente');
}

function enviarWhatsAppPresupuesto() {
  const id = parseInt(document.getElementById('modal-pres-id-hidden').value);
  const pres = presupuestos.find(x => x.id === id);
  const c = clientes.find(x => x.id === pres.idCliente);
  
  let saludo = config.waSaludo || '¡Hola! Te envío el presupuesto:';
  let txt = `${saludo}\n\n*Presupuesto #${pres.id}*\n\n`;
  
  pres.productos.forEach(item => {
    const pDB = productos.find(x => x.id === item.idProducto);
    const sub = item.precioUnitario * item.cant;
    if(pDB) {
      txt += `✨ *${pDB.desc}*\n   Cant: ${item.cant} | P.U.: ${fmt(item.precioUnitario)}\n   Subtotal: ${fmt(sub)}\n\n`;
    }
  });
  
  if (pres.descuento > 0) {
    txt += `Subtotal: ${fmt(pres.subtotal)}\nDescuento: -${fmt(pres.descuento)}\n`;
  }
  txt += `*Total final:* ${fmt(pres.total)}\n\n`;
  txt += config.waDespedida || `Saludos!`;
  
  let phone = c && c.whatsapp ? c.whatsapp.replace(/\D/g,'') : '';
  let url = `https://api.whatsapp.com/send?text=${encodeURIComponent(txt)}`;
  if(phone) url = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(txt)}`;
  
  window.api.openExternal(url);
  cerrarModal('modal-presupuesto-acc');
}

function imprimirPresupuesto() {
  const id = parseInt(document.getElementById('modal-pres-id-hidden').value);
  const pres = presupuestos.find(x => x.id === id);
  generarImpresion(pres, 'PRESUPUESTO');
  cerrarModal('modal-presupuesto-acc');
}

// ---------------- PEDIDOS ----------------
function renderizarPedidos() {
  const tbody = document.getElementById('tbody-pedidos');
  const lista = [...pedidos].sort((a,b) => new Date(b.fecha) - new Date(a.fecha));
  
  tbody.innerHTML = lista.map(p => {
    const c = clientes.find(x => x.id === p.idCliente);
    return `
    <tr style="cursor:pointer" onclick="abrirAccionesPedido(${p.id})">
      <td><strong>#${p.id}</strong></td>
      <td>${new Date(p.fecha).toLocaleDateString('es-AR')}</td>
      <td><strong>${c?c.nombreGomeria:'-'}</strong></td>
      <td style="text-align:right; font-weight:bold;">${fmt(p.total)}</td>
      <td><span class="status-badge status-${p.estado.toLowerCase()}">${p.estado}</span></td>
      <td style="text-align:center"><button class="btn btn-sm btn-ghost">Gestionar</button></td>
    </tr>
  `}).join('') || '<tr><td colspan="6" class="empty-state">No hay pedidos</td></tr>';
}

function abrirAccionesPedido(id) {
  document.getElementById('modal-ped-id').textContent = id;
  document.getElementById('modal-ped-id-hidden').value = id;
  document.getElementById('modal-pedido-acc').classList.add('open');
}

async function cambiarEstadoPedido(estado) {
  const id = parseInt(document.getElementById('modal-ped-id-hidden').value);
  const p = pedidos.find(x => x.id === id);
  if(!p) return;
  p.estado = estado;
  await window.api.updatePedido(id, p);
  cerrarModal('modal-pedido-acc');
  renderizarPedidos();
  renderizarDashboard();
  toast(`Pedido marcado como ${estado}`);
}

function imprimirPedido() {
  const id = parseInt(document.getElementById('modal-ped-id-hidden').value);
  const ped = pedidos.find(x => x.id === id);
  generarImpresion(ped, 'COMPROBANTE DE PEDIDO');
  cerrarModal('modal-pedido-acc');
}

// ---------------- AGENDA DE TURNOS ----------------
function renderizarAgenda() {
  const container = document.getElementById('agenda-dias-container');
  if (!turnos || turnos.length === 0) {
    container.innerHTML = '<div class="empty-state" style="margin-top:40px;">No hay turnos registrados en la agenda.</div>';
    return;
  }
  
  const turnosPorFecha = {};
  turnos.forEach(t => {
    if (!turnosPorFecha[t.fecha]) turnosPorFecha[t.fecha] = [];
    turnosPorFecha[t.fecha].push(t);
  });
  
  const fechasOrdenadas = Object.keys(turnosPorFecha).sort((a,b) => new Date(a) - new Date(b));
  const opcionesFecha = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  
  let html = '';
  fechasOrdenadas.forEach(fechaStr => {
    const arr = turnosPorFecha[fechaStr];
    arr.sort((a,b) => a.hora.localeCompare(b.hora));
    
    const [y, m, d] = fechaStr.split('-');
    const fechaObj = new Date(y, m - 1, d);
    const fechaFormat = fechaObj.toLocaleDateString('es-AR', opcionesFecha);
    const fechaCapitalizada = fechaFormat.charAt(0).toUpperCase() + fechaFormat.slice(1);
    
    let tarjetasHtml = arr.map(t => {
      const c = clientes.find(x => x.id === parseInt(t.idCliente));
      const v = c && c.vehiculos ? c.vehiculos.find(x => x.id === t.idVehiculo) : null;
      const vehiculoStr = v && v.patente !== 'S/D' ? v.patente : 'Sin patente';
      const modeloStr = v && v.modelo !== 'S/D' ? v.modelo : '';
      const marcaStr = v ? v.marca : 'Vehículo';
      const vehiculoDisplay = v ? `${marcaStr} ${modeloStr} (${vehiculoStr})`.trim() : 'Vehículo Desconocido';
      
      const cName = c ? c.nombreGomeria : 'Desconocido';
      
      const badgeClase = `status-${t.estado.toLowerCase().replace(' ', '-')}`;
      
      return `
        <div class="turno-card ${badgeClase}" onclick="abrirModalTurno(${t.id})">
          <div class="turno-time">${t.hora}</div>
          <div class="turno-info">
            <div class="turno-info-title">${cName} <span style="font-weight:normal; color:var(--text3)">- ${vehiculoDisplay}</span></div>
            <div class="turno-info-sub"><strong>${t.servicio}</strong> ${t.notas ? '— ' + t.notas : ''}</div>
          </div>
          <div><span class="status-badge ${badgeClase}">${t.estado}</span></div>
        </div>
      `;
    }).join('');
    
    html += `
      <div class="agenda-day">
        <div class="agenda-date">📅 ${fechaCapitalizada}</div>
        ${tarjetasHtml}
      </div>
    `;
  });
  
  container.innerHTML = html;
}

function abrirModalTurno(id = null) {
  const t = id ? turnos.find(x => x.id === id) : null;
  
  document.getElementById('modal-turno-titulo').textContent = t ? 'Editar Turno' : 'Nuevo Turno';
  document.getElementById('turno-id').value = t ? t.id : '';
  
  const selCliente = document.getElementById('turno-cliente');
  selCliente.innerHTML = '<option value="">Seleccionar Cliente...</option>' + 
    clientes.filter(c => c.estado === 'Activo').map(c => `<option value="${c.id}">${c.nombreGomeria}</option>`).join('');
    
  if (t) selCliente.value = t.idCliente;
  else selCliente.value = '';
  
  cargarVehiculosTurno();
  
  if (t && t.idVehiculo) document.getElementById('turno-vehiculo').value = t.idVehiculo;
  
  const hoy = new Date();
  const yyyy = hoy.getFullYear();
  const mm = String(hoy.getMonth() + 1).padStart(2, '0');
  const dd = String(hoy.getDate()).padStart(2, '0');
  
  document.getElementById('turno-fecha').value = t ? t.fecha : `${yyyy}-${mm}-${dd}`;
  
  // Si t.hora no tiene formato HH:MM (ej. texto de WA), forzamos un valor por defecto para el input time
  const esHoraValida = t && /^([01]\d|2[0-3]):?([0-5]\d)$/.test(t.hora);
  document.getElementById('turno-hora').value = esHoraValida ? t.hora : '09:00';
  
  const containerWA = document.getElementById('turno-wa-horario-container');
  if (t && !esHoraValida) {
    containerWA.style.display = 'block';
    document.getElementById('turno-wa-horario-texto').textContent = t.hora;
  } else {
    containerWA.style.display = 'none';
  }
  document.getElementById('turno-servicio').value = t ? t.servicio : '';
  document.getElementById('turno-estado').value = t ? t.estado : 'Pendiente';
  document.getElementById('turno-notas').value = t ? t.notas : '';
  
  if (t) document.getElementById('btn-eliminar-turno').style.display = 'inline-flex';
  else document.getElementById('btn-eliminar-turno').style.display = 'none';
  
  document.getElementById('modal-turno').classList.add('open');
}

function cargarVehiculosTurno() {
  const idCli = parseInt(document.getElementById('turno-cliente').value);
  const selVehiculo = document.getElementById('turno-vehiculo');
  selVehiculo.innerHTML = '';
  
  if (!idCli) {
    selVehiculo.innerHTML = '<option value="">Selecciona un cliente primero</option>';
    return;
  }
  
  const c = clientes.find(x => x.id === idCli);
  if (!c || !c.vehiculos || c.vehiculos.length === 0) {
    selVehiculo.innerHTML = '<option value="">El cliente no tiene vehículos registrados</option>';
    return;
  }
  
  selVehiculo.innerHTML = c.vehiculos.map(v => `<option value="${v.id}">${v.marca} ${v.modelo} (${v.patente})</option>`).join('');
}

async function guardarTurno() {
  const id = document.getElementById('turno-id').value;
  const idCliente = document.getElementById('turno-cliente').value;
  const idVehiculo = document.getElementById('turno-vehiculo').value;
  const fecha = document.getElementById('turno-fecha').value;
  const hora = document.getElementById('turno-hora').value;
  const servicio = document.getElementById('turno-servicio').value.trim();
  
  if (!idCliente || !fecha || !hora || !servicio) {
    toast('Cliente, fecha, hora y servicio son obligatorios', true);
    return;
  }
  
  const data = {
    idCliente: parseInt(idCliente),
    idVehiculo: idVehiculo,
    fecha,
    hora,
    servicio,
    estado: document.getElementById('turno-estado').value,
    notas: document.getElementById('turno-notas').value.trim()
  };
  
  if (id) {
    const updated = await window.api.updateTurno(parseInt(id), data);
    const idx = turnos.findIndex(x => x.id === parseInt(id));
    turnos[idx] = updated;
    toast('✅ Turno actualizado');
  } else {
    const nuevo = await window.api.addTurno(data);
    turnos.push(nuevo);
    toast('✅ Turno creado');
  }
  
  cerrarModal('modal-turno');
  renderizarAgenda();
}

async function eliminarTurno() {
  const id = document.getElementById('turno-id').value;
  if (!id) return;
  if (!confirm('¿Seguro que deseas eliminar este turno?')) return;
  
  await window.api.deleteTurno(parseInt(id));
  turnos = turnos.filter(x => x.id !== parseInt(id));
  toast('🗑️ Turno eliminado');
  cerrarModal('modal-turno');
  renderizarAgenda();
}

// ---------------- TABLERO KANBAN ----------------
function renderizarTablero() {
  const cols = {
    'Pendiente': document.getElementById('cards-pendiente'),
    'En Taller': document.getElementById('cards-en-taller'),
    'Finalizado': document.getElementById('cards-finalizado')
  };
  
  Object.values(cols).forEach(col => col.innerHTML = '');
  
  const turnosTablero = turnos.filter(t => t.estado !== 'Cancelado');
  
  turnosTablero.forEach(t => {
    const col = cols[t.estado];
    if (!col) return;
    
    const c = clientes.find(x => x.id === parseInt(t.idCliente));
    const vehiculoStr = c && c.vehiculos ? (c.vehiculos.find(v => v.id === t.idVehiculo)?.patente || '') : '';
    const modeloStr = c && c.vehiculos ? (c.vehiculos.find(v => v.id === t.idVehiculo)?.modelo || '') : '';
    const marcaStr = c && c.vehiculos ? (c.vehiculos.find(v => v.id === t.idVehiculo)?.marca || '') : '';
    const cName = c ? c.nombreGomeria : 'Desconocido';
    
    const cardHtml = `
      <div class="kanban-card" draggable="true" ondragstart="drag(event, ${t.id})" id="kb-card-${t.id}">
        <div class="kanban-card-title">${cName}</div>
        <div class="kanban-card-vehiculo">${marcaStr} ${modeloStr} - ${vehiculoStr}</div>
        <div class="kanban-card-servicio">${t.servicio}</div>
        <div style="font-size:11px; color:var(--text3); margin-top:8px;">📅 ${t.fecha} ⏰ ${t.hora}</div>
      </div>
    `;
    col.innerHTML += cardHtml;
  });
}

function drag(ev, idTurno) {
  ev.dataTransfer.setData("text/plain", idTurno);
  ev.target.classList.add('dragging');
}

document.addEventListener('dragend', function(ev) {
  if (ev.target && ev.target.classList && ev.target.classList.contains('kanban-card')) {
    ev.target.classList.remove('dragging');
  }
});

function allowDrop(ev) {
  ev.preventDefault();
}

async function drop(ev, nuevoEstado) {
  ev.preventDefault();
  const idTurnoStr = ev.dataTransfer.getData("text/plain");
  if (!idTurnoStr) return;
  const idTurno = parseInt(idTurnoStr);
  
  const turno = turnos.find(t => t.id === idTurno);
  if (!turno || turno.estado === nuevoEstado) return;
  
  turno.estado = nuevoEstado;
  renderizarTablero();
  
  await window.api.updateTurno(idTurno, turno);
  toast('✅ Turno movido a ' + nuevoEstado);
}

// ---------------- IMPRESIÓN COMÚN ----------------
function generarImpresion(doc, tipoStr) {
  const c = clientes.find(x => x.id === doc.idCliente);
  
  document.getElementById('print-doc-type').textContent = tipoStr;
  document.getElementById('print-number').textContent = String(doc.id).padStart(6, '0');
  document.getElementById('print-date').textContent = new Date(doc.fecha).toLocaleDateString('es-AR');
  document.getElementById('print-business-name').textContent = config.negocio || 'Mi Negocio';
  
  const contacto = [];
  if (config.direccion) contacto.push(config.direccion);
  if (config.telefono) contacto.push(`Tel: ${config.telefono}`);
  document.getElementById('print-contact').innerHTML = contacto.join('<br>');
  
  document.getElementById('print-client-name').textContent = c ? c.nombreGomeria : 'Consumidor Final';
  let cdet = [];
  if(c && c.propietario) cdet.push('Contacto: '+c.propietario);
  if(c && c.telefono) cdet.push('Tel: '+c.telefono);
  if(c && c.ciudad) cdet.push(c.ciudad + (c.provincia ? ', '+c.provincia : ''));
  document.getElementById('print-client-details').innerHTML = cdet.join(' | ');

  const tbody = document.getElementById('print-tbody');
  let html = '';
  doc.productos.forEach(item => {
    const pDB = productos.find(x => x.id === item.idProducto);
    const sub = item.precioUnitario * item.cant;
    const desc = pDB ? `${pDB.desc} (${pDB.linea})` : 'Producto eliminado';
    html += `
      <tr>
        <td style="text-align:center">${item.cant}</td>
        <td><strong>${desc}</strong></td>
        <td style="text-align:right">${fmt(item.precioUnitario)}</td>
        <td style="text-align:right; font-weight:bold">${fmt(sub)}</td>
      </tr>
    `;
  });
  
  if (doc.descuento > 0) {
    html += `<tr><td colspan="3" style="text-align:right">Subtotal:</td><td style="text-align:right">${fmt(doc.subtotal)}</td></tr>`;
    html += `<tr><td colspan="3" style="text-align:right">Descuento:</td><td style="text-align:right">-${fmt(doc.descuento)}</td></tr>`;
  }
  
  tbody.innerHTML = html;
  document.getElementById('print-total-val').textContent = fmt(doc.total);
  document.getElementById('print-footer-text').innerText = config.legal || 'Gracias por confiar en nosotros.';
  
  window.print();
}

// ---------------- PRODUCTOS & CONFIG ----------------
function renderizarProductos() {
  const list = document.getElementById('prod-list');
  if (!productos.length) { list.innerHTML = '<div class="empty-state">No hay productos. Agregá uno.</div>'; return; }
  list.innerHTML = productos.map(p => `
    <div class="prod-card">
      <div style="display:flex; justify-content:space-between;">
        <div><strong>${p.desc}</strong><br><span style="font-size:11px;color:var(--text3)">${p.linea} · ${getBadge(p.tipo)}</span></div>
        <div style="display:flex; gap:4px;">
          <button class="btn-icon" onclick="abrirModalProducto(${p.id})" title="Editar">✏️</button>
          <button class="btn-icon" onclick="eliminarProducto(${p.id})" title="Eliminar" style="color:var(--red)">🗑️</button>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:10px;">
        <div style="background:var(--surface2); padding:8px; border-radius:4px;"><div style="font-size:10px; color:var(--text3)">Contado</div><div style="font-weight:bold">${fmt(p.contado)}</div></div>
        <div style="background:var(--surface2); padding:8px; border-radius:4px;"><div style="font-size:10px; color:var(--text3)">Credito</div><div style="font-weight:bold">${fmt(p.credito)}</div></div>
      </div>
      <div style="background:var(--orange-l); padding:8px; border-radius:4px; margin-top:8px;">
        <div style="font-size:10px; color:var(--yellow)">Costo</div>
        <div style="font-weight:bold; color:var(--yellow)">${p.costo ? fmt(p.costo) : '-'}</div>
      </div>
    </div>`).join('');
}

function abrirModalProducto(id = null) {
  const p = id ? productos.find(x => x.id === id) : null;
  document.getElementById('modal-titulo').textContent = p ? 'Editar Producto' : 'Agregar Producto';
  document.getElementById('prod-id').value = p ? p.id : '';
  document.getElementById('prod-desc').value = p ? p.desc : '';
  document.getElementById('prod-linea').value = p ? p.linea : '';
  document.getElementById('prod-tipo').value = p ? p.tipo : 'Auto';
  document.getElementById('prod-contado').value = p ? p.contado : '';
  document.getElementById('prod-credito').value = p ? p.credito : '';
  document.getElementById('prod-costo').value = p ? (p.costo||0) : '';
  document.getElementById('modal-producto').classList.add('open');
}

async function guardarProducto() {
  const id = document.getElementById('prod-id').value;
  const data = {
    desc: document.getElementById('prod-desc').value.trim(),
    linea: document.getElementById('prod-linea').value.trim(),
    tipo: document.getElementById('prod-tipo').value,
    contado: parseFloat(document.getElementById('prod-contado').value) || 0,
    credito: parseFloat(document.getElementById('prod-credito').value) || 0,
    costo: parseFloat(document.getElementById('prod-costo').value) || 0,
  };
  if (!data.desc) { toast('Completá la descripción', true); return; }

  if (id) {
    const updated = await window.api.updateProducto(parseInt(id), data);
    const idx = productos.findIndex(p => p.id === parseInt(id));
    productos[idx] = updated;
    toast('✅ Producto actualizado');
  } else {
    const nuevo = await window.api.addProducto(data);
    productos.push(nuevo);
    toast('✅ Producto agregado');
  }
  cerrarModal('modal-producto');
  renderizarTodo();
}

async function eliminarProducto(id) {
  if (!confirm('¿Eliminar este producto?')) return;
  productos = await window.api.deleteProducto(id);
  renderizarTodo();
  toast('🗑️ Producto eliminado');
}

async function importarLista() {
  try {
    const res = await window.api.importProductos();
    if (res.canceled) return;
    productos = res.productos;
    renderizarTodo();
    toast(`⬆ Importados ${res.total}: ${res.created} nuevos, ${res.updated} actualizados`);
  } catch (err) {
    toast('Error al importar', true);
  }
}

function exportarCSV() {
  const lista = productosFiltrados();
  if(!lista.length) return;
  
  let csv = "ID,Descripcion,Linea,Tipo,Precio Contado,Precio Credito,Costo,Ganancia Contado,Margen Contado %\n";
  lista.forEach(p => {
    const c = calcular(p); // asume q esta en el modo seleccionado, igual usamos p.contado directo
    const netoContado = p.contado - (p.contado * config.comision/100) - ((p.contado * config.comision/100) * config.iva/100) - (p.contado * config.iibb/100) - (config.costoFijo||0);
    const ganancia = netoContado - p.costo;
    const margen = p.contado > 0 ? (ganancia/p.contado)*100 : 0;
    
    csv += `"${p.id}","${p.desc}","${p.linea}","${p.tipo}",${p.contado},${p.credito},${p.costo},${ganancia.toFixed(2)},${margen.toFixed(2)}\n`;
  });
  
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "lista_precios.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function cargarConfig() {
  if (config.negocio) {
    document.getElementById('nombre-negocio').textContent = config.negocio;
  }
  if (config.marca) document.getElementById('nombre-marca').textContent = config.marca;
  
  document.getElementById('cfg-negocio').value = config.negocio || '';
  document.getElementById('cfg-marca').value = config.marca || '';
  document.getElementById('cfg-comision').value = config.comision || 11.5;
  document.getElementById('cfg-iva').value = config.iva || 21;
  document.getElementById('cfg-iibb').value = config.iibb || 3;
  document.getElementById('cfg-cuotas').value = config.cuotas || 0;
  document.getElementById('cfg-costoFijo').value = config.costoFijo || 0;
  
  document.getElementById('cfg-telefono').value = config.telefono || '';
  document.getElementById('cfg-direccion').value = config.direccion || '';
  document.getElementById('cfg-legal').value = config.legal || 'Los precios detallados están sujetos a modificaciones sin previo aviso.\nGracias por confiar en nosotros.';
  document.getElementById('cfg-wa-saludo').value = config.waSaludo || '¡Hola! Te envío el presupuesto:';
  document.getElementById('cfg-wa-despedida').value = config.waDespedida || `Cualquier duda, estamos a tu disposición.\nSaludos!`;
  document.getElementById('cfg-wa-confirmacion').value = config.waConfirmacionTurno || '✅ Turno guardado exitosamente para {{nombre}} a las {{hora}}. Servicio: {{servicio}}';
}

async function guardarConfig() {
  config = {
    negocio: document.getElementById('cfg-negocio').value,
    marca: document.getElementById('cfg-marca').value,
    comision: parseFloat(document.getElementById('cfg-comision').value) || 14,
    iva: parseFloat(document.getElementById('cfg-iva').value) || 21,
    iibb: parseFloat(document.getElementById('cfg-iibb').value) || 3,
    cuotas: parseFloat(document.getElementById('cfg-cuotas').value) || 0,
    costoFijo: parseFloat(document.getElementById('cfg-costoFijo').value) || 0,
    darkTheme: document.body.classList.contains('dark-theme'),
    telefono: document.getElementById('cfg-telefono').value.trim(),
    direccion: document.getElementById('cfg-direccion').value.trim(),
    legal: document.getElementById('cfg-legal').value.trim(),
    waSaludo: document.getElementById('cfg-wa-saludo').value.trim(),
    waDespedida: document.getElementById('cfg-wa-despedida').value.trim(),
    waConfirmacionTurno: document.getElementById('cfg-wa-confirmacion').value.trim()
  };
  await window.api.saveConfig(config);
  cargarConfig();
  renderizarTodo();
  toast('✅ Configuración guardada');
}

function toggleTheme() {
  document.body.classList.toggle('dark-theme');
  const isDark = document.body.classList.contains('dark-theme');
  document.getElementById('btn-theme').textContent = isDark ? '☀️' : '🌙';
  guardarConfig();
}

function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show' + (isError ? ' error' : '');
  setTimeout(() => t.className = 'toast', 2800);
}

function cerrarModal(id) {
  document.getElementById(id).classList.remove('open');
}

document.querySelectorAll('.modal-overlay').forEach(el => {
  el.addEventListener('click', function(e) {
    if (e.target === this) cerrarModal(this.id);
  });
});

// ---------------- WHATSAPP BOT ----------------
async function initWaFrontend() {
  window.api.onWaQR((qr) => {
    document.getElementById('wa-qr-img').src = qr;
    document.getElementById('wa-qr-img').style.display = 'block';
    document.getElementById('wa-qr-help').style.display = 'block';
  });

  window.api.onWaStatus((status) => {
    document.getElementById('wa-status-text').textContent = status;
    if (status === 'Conectado') {
      document.getElementById('wa-qr-img').style.display = 'none';
      document.getElementById('wa-qr-help').style.display = 'none';
    }
  });

  window.api.onTurnoNuevo(async () => {
    toast('✅ NUEVO TURNO recibido por WhatsApp!');
    const data = await Promise.all([
      window.api.getTurnos(),
      window.api.getClientes()
    ]);
    turnos = data[0] || [];
    clientes = data[1] || [];
    renderizarAgenda();
    renderizarTablero();
  });

  const { status, qr } = await window.api.getWaStatus();
  document.getElementById('wa-status-text').textContent = status;
  if (qr && status !== 'Conectado') {
    document.getElementById('wa-qr-img').src = qr;
    document.getElementById('wa-qr-img').style.display = 'block';
    document.getElementById('wa-qr-help').style.display = 'block';
  }
}

async function conectarWhatsApp() {
  document.getElementById('wa-status-text').textContent = 'Iniciando...';
  const { status, qr } = await window.api.connectWa();
  document.getElementById('wa-status-text').textContent = status;
  if (qr) {
    document.getElementById('wa-qr-img').src = qr;
    document.getElementById('wa-qr-img').style.display = 'block';
    document.getElementById('wa-qr-help').style.display = 'block';
  }
}

async function desconectarWhatsApp() {
  if (confirm('¿Seguro que deseas desvincular el dispositivo de WhatsApp?')) {
    await window.api.logoutWa();
  }
}

init();
