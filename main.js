const { BrowserWindow, app, ipcMain, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const qrcode = require('qrcode');
const { Client, LocalAuth } = require('whatsapp-web.js');

let waClient = null;
let waStatus = 'Desconectado';
let waQR = '';

function getBrowserExecutablePath() {
  const paths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function initWhatsApp(win) {
  waClient = new Client({
    authStrategy: new LocalAuth({ dataPath: path.join(getDataDir(), 'wwebjs_auth') }),
    puppeteer: {
      headless: true,
      executablePath: getBrowserExecutablePath(),
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
    }
  });

  waClient.on('qr', async (qr) => {
    waStatus = 'Esperando QR';
    waQR = await qrcode.toDataURL(qr);
    if (win) {
      win.webContents.send('wa:qr', waQR);
      win.webContents.send('wa:status', waStatus);
    }
  });

  waClient.on('ready', () => {
    waStatus = 'Conectado';
    waQR = '';
    if (win) win.webContents.send('wa:status', waStatus);
  });

  waClient.on('authenticated', () => {
    waStatus = 'Conectado';
    if (win) win.webContents.send('wa:status', waStatus);
  });

  waClient.on('disconnected', () => {
    waStatus = 'Desconectado';
    waQR = '';
    if (win) win.webContents.send('wa:status', waStatus);
  });

  waClient.on('message', async msg => {
    handleConversationalBot(msg, win);
  });

  waClient.initialize().catch(err => {
    console.error('Error al inicializar WhatsApp:', err);
    waStatus = 'Error';
    if (win) win.webContents.send('wa:status', waStatus);
  });
}

const waSessions = {};

const WA_MENU_SERVICIOS = [
  'Lavado Premium',
  'Tratamiento Cerámico',
  'Pulido/Corrección',
  'Limpieza Interior',
  'PPF/Polarizado'
];

function handleConversationalBot(msg, win) {
  if (msg.fromMe) return; // Ignorar mensajes propios
  if (msg.from.includes('-') || msg.from.includes('@g.us')) return; // Ignorar grupos

  const phone = msg.from;
  const text = msg.body.trim();
  const lowerText = text.toLowerCase();
  
  const now = Date.now();
  
  // Limpiar sesión vieja (más de 1 hora)
  if (waSessions[phone] && (now - waSessions[phone].lastActivity > 60 * 60 * 1000)) {
    delete waSessions[phone];
  }

  if (lowerText === 'cancelar' || lowerText === 'salir') {
    if (waSessions[phone]) {
      delete waSessions[phone];
      msg.reply('❌ Operación cancelada. Si necesitas algo más, no dudes en escribirnos.');
    }
    return;
  }

  // Iniciar flujo si no hay sesión
  if (!waSessions[phone]) {
    waSessions[phone] = {
      state: 'AWAITING_SERVICE',
      data: {},
      lastActivity: now
    };
    
    let menuText = '¡Hola! Bienvenido. Por favor, responde con el número del servicio que te interesa:\n\n';
    WA_MENU_SERVICIOS.forEach((s, i) => {
      menuText += `${i + 1}. ${s}\n`;
    });
    menuText += '\n(Responde "cancelar" en cualquier momento para salir)';
    
    msg.reply(menuText);
    return;
  }

  waSessions[phone].lastActivity = now;
  const session = waSessions[phone];

  switch(session.state) {
    case 'AWAITING_SERVICE':
      const opt = parseInt(text);
      if (isNaN(opt) || opt < 1 || opt > WA_MENU_SERVICIOS.length) {
        msg.reply('❌ Opción no válida. Por favor responde con un número del 1 al ' + WA_MENU_SERVICIOS.length + '.');
        return;
      }
      session.data.servicio = WA_MENU_SERVICIOS[opt - 1];
      session.state = 'AWAITING_VEHICLE';
      msg.reply(`Has seleccionado *${session.data.servicio}*.\n\n🚗 ¿Qué vehículo tienes? (Ej: Ford Fiesta)`);
      break;
      
    case 'AWAITING_VEHICLE':
      session.data.vehiculo = text;
      session.state = 'AWAITING_DATETIME';
      msg.reply('📅 ¿En qué fecha y horario te gustaría traerlo?\n(Ej: Mañana a las 14:00)');
      break;
      
    case 'AWAITING_DATETIME':
      session.data.horario = text;
      session.state = 'AWAITING_NAME';
      msg.reply('👤 Por último, ¿cuál es tu nombre y apellido para agendar el turno?');
      break;
      
    case 'AWAITING_NAME':
      session.data.nombre = text;
      
      createTurnoFromBot(phone, session.data, win);
      
      const config = readJson('config.json', DEFAULT_CONFIG);
      let replyTemplate = config.waConfirmacionTurno || '✅ Turno guardado exitosamente para {{nombre}} a las {{hora}}. Servicio: {{servicio}}';
      
      let finalReply = replyTemplate
        .replace(/\{\{nombre\}\}/gi, session.data.nombre)
        .replace(/\{\{hora\}\}/gi, session.data.horario)
        .replace(/\{\{servicio\}\}/gi, session.data.servicio);
        
      msg.reply(finalReply);
      
      delete waSessions[phone];
      break;
  }
}

function createTurnoFromBot(phone, data, win) {
  const nombre = data.nombre;
  const vehiculoDesc = data.vehiculo;
  const horario = data.horario;
  const servicio = data.servicio;
  const telefonoStr = phone.split('@')[0];

  const clientes = readJson('clientes.json', []);
  let cliente = clientes.find(c => c.telefono === telefonoStr || c.nombreGomeria.toLowerCase() === nombre.toLowerCase());
  
  let clienteId = null;
  let vehiculoId = null;
  
  if (!cliente) {
    clienteId = clientes.reduce((max, c) => Math.max(max, Number(c.id) || 0), 0) + 1;
    cliente = {
      id: clienteId,
      nombreGomeria: nombre,
      telefono: telefonoStr,
      estado: 'Activo',
      vehiculos: [],
      fechaAlta: new Date().toISOString()
    };
    clientes.push(cliente);
  } else {
    clienteId = cliente.id;
    if (cliente.nombreGomeria === 'S/D' || !cliente.nombreGomeria) {
      cliente.nombreGomeria = nombre;
    }
  }
  
  if (!cliente.vehiculos) cliente.vehiculos = [];
  
  vehiculoId = Date.now().toString();
  let vehiculo = {
    id: vehiculoId,
    patente: 'S/D',
    marca: vehiculoDesc,
    modelo: 'S/D'
  };
  cliente.vehiculos.push(vehiculo);
  
  writeJson('clientes.json', clientes);
  
  let fecha = new Date().toISOString().split('T')[0]; 

  const turnos = readJson('turnos.json', []);
  const turnoId = turnos.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0) + 1;
  const nuevoTurno = {
    id: turnoId,
    idCliente: clienteId,
    idVehiculo: vehiculoId,
    fecha: fecha,
    hora: horario, 
    servicio: servicio,
    estado: 'Pendiente',
    notas: `Creado vía WhatsApp Bot. Vehículo: ${vehiculoDesc}`
  };
  
  turnos.push(nuevoTurno);
  writeJson('turnos.json', turnos);
  
  if (win) win.webContents.send('turno:nuevo');
}

const DEFAULT_CONFIG = {
  comision: 14,
  iva: 21,
  iibb: 3,
  cuotas: 0,
  costoFijo: 0,
  marca: 'Yokohama',
  negocio: 'Neumáticos Valdez',
  waConfirmacionTurno: '✅ Turno guardado exitosamente para {{nombre}} a las {{hora}}. Servicio: {{servicio}}'
};

function getDataDir() {
  return app.isPackaged
    ? path.join(path.dirname(app.getPath('exe')), 'data')
    : path.join(__dirname, 'data');
}

function ensureDataDir() {
  const dataDir = getDataDir();
  fs.mkdirSync(dataDir, { recursive: true });

  const filesToInit = ['productos.json', 'config.json', 'clientes.json', 'presupuestos.json', 'pedidos.json', 'turnos.json'];
  const seedDir = path.join(__dirname, 'data');

  filesToInit.forEach(file => {
    const filePath = path.join(dataDir, file);
    if (!fs.existsSync(filePath)) {
      const seedFile = path.join(seedDir, file);
      let defaultContent = '[]';
      if (file === 'config.json') defaultContent = JSON.stringify(DEFAULT_CONFIG, null, 2);
      fs.writeFileSync(filePath, fs.existsSync(seedFile) ? fs.readFileSync(seedFile) : defaultContent);
    }
  });
}

function dataFile(name) {
  ensureDataDir();
  return path.join(getDataDir(), name);
}

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(dataFile(name), 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(name, value) {
  fs.writeFileSync(dataFile(name), JSON.stringify(value, null, 2), 'utf8');
}

function normalizeHeader(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function normalizeKey(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const raw = String(value || '').trim();
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d,.-]/g, '');
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    return parseFloat(cleaned.replaceAll(thousandsSep, '').replace(decimalSep, '.')) || 0;
  }

  if (hasComma) return parseFloat(cleaned.replaceAll('.', '').replace(',', '.')) || 0;
  return parseFloat(cleaned.replaceAll(',', '')) || 0;
}

function normalizeTipo(value) {
  const text = String(value || '').trim().toLowerCase();
  if (text.includes('deportivo') || text.includes('sport')) return 'Auto Deportivo';
  if (text.includes('suv') || text.includes('camioneta')) return 'SUV/Camioneta';
  if (text.includes('pickup') || text.includes('pick up') || text.includes('lt')) return 'Pickup/LT';
  return 'Auto';
}

function findColumn(headers, aliases) {
  return headers.findIndex(header => aliases.some(alias => header.includes(alias)));
}

function parseProductsFromSheet(filePath) {
  const workbook = XLSX.readFile(filePath, { cellDates: false });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });
  if (!rows.length) return { productos: [], skipped: 0 };

  const normalizedFirstRow = rows[0].map(normalizeHeader);
  const hasHeader = normalizedFirstRow.some(header =>
    ['descripcion', 'medida', 'producto', 'linea', 'modelo', 'tipo', 'contado', 'credito', 'costo', 'precio'].some(alias => header.includes(alias))
  );

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const headers = hasHeader ? normalizedFirstRow : [];
  const columns = hasHeader
    ? {
        desc: findColumn(headers, ['descripcion', 'medida', 'producto', 'nombre']),
        linea: findColumn(headers, ['linea', 'modelo', 'marca']),
        tipo: findColumn(headers, ['tipo', 'vehiculo', 'categoria']),
        contado: findColumn(headers, ['preciocontado', 'contado', 'precio', 'venta']),
        credito: findColumn(headers, ['credito', '0306090', 'cuotas', 'financiado']),
        costo: findColumn(headers, ['costocompra', 'costo', 'compra'])
      }
    : { desc: 0, linea: 1, tipo: 2, contado: 3, credito: 4, costo: 5 };

  let skipped = 0;
  const productos = dataRows.map(row => {
    const desc = String(row[columns.desc] || '').trim();
    if (!desc) {
      skipped += 1;
      return null;
    }

    const contado = parseMoney(row[columns.contado]);
    const credito = columns.credito >= 0 ? parseMoney(row[columns.credito]) : contado;

    return {
      desc,
      linea: String(row[columns.linea] || '').trim(),
      tipo: normalizeTipo(columns.tipo >= 0 ? row[columns.tipo] : ''),
      contado,
      credito: credito || contado,
      costo: columns.costo >= 0 ? parseMoney(row[columns.costo]) : 0
    };
  }).filter(Boolean);

  return { productos, skipped };
}

function registerIpc() {
  ipcMain.handle('config:get', () => readJson('config.json', DEFAULT_CONFIG));
  ipcMain.handle('config:save', (_event, config) => {
    writeJson('config.json', config);
    return config;
  });

  ipcMain.handle('productos:get', () => readJson('productos.json', []));
  ipcMain.handle('productos:add', (_event, producto) => {
    const productos = readJson('productos.json', []);
    const nextId = productos.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
    const nuevo = { id: nextId, ...producto };
    productos.push(nuevo);
    writeJson('productos.json', productos);
    return nuevo;
  });
  ipcMain.handle('productos:update', (_event, id, producto) => {
    const productos = readJson('productos.json', []);
    const numericId = Number(id);
    const idx = productos.findIndex(p => Number(p.id) === numericId);
    if (idx === -1) throw new Error('Producto no encontrado');
    productos[idx] = { ...productos[idx], ...producto, id: numericId };
    writeJson('productos.json', productos);
    return productos[idx];
  });
  ipcMain.handle('productos:delete', (_event, id) => {
    const numericId = Number(id);
    const productos = readJson('productos.json', []).filter(p => Number(p.id) !== numericId);
    writeJson('productos.json', productos);
    return productos;
  });
  ipcMain.handle('productos:import', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Importar lista de precios',
      properties: ['openFile'],
      filters: [
        { name: 'Listas de precios', extensions: ['xlsx', 'xls', 'csv'] },
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    });

    if (result.canceled || !result.filePaths.length) return { canceled: true };

    const filePath = result.filePaths[0];
    const parsed = parseProductsFromSheet(filePath);
    const actuales = readJson('productos.json', []);
    const byKey = new Map(actuales.map((p, index) => [`${normalizeKey(p.desc)}|${normalizeKey(p.linea)}`, index]));
    let nextId = actuales.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
    let created = 0;
    let updated = 0;

    parsed.productos.forEach(producto => {
      const key = `${normalizeKey(producto.desc)}|${normalizeKey(producto.linea)}`;
      const existingIndex = byKey.get(key);
      if (existingIndex === undefined) {
        actuales.push({ id: nextId++, ...producto });
        byKey.set(key, actuales.length - 1);
        created += 1;
      } else {
        actuales[existingIndex] = { ...actuales[existingIndex], ...producto, id: actuales[existingIndex].id };
        updated += 1;
      }
    });

    writeJson('productos.json', actuales);
    return {
      canceled: false,
      fileName: path.basename(filePath),
      created,
      updated,
      skipped: parsed.skipped,
      total: parsed.productos.length,
      productos: actuales
    };
  });
  
  const createCrudHandlers = (entityName, fileName) => {
    ipcMain.handle(`${entityName}:get`, () => readJson(fileName, []));
    ipcMain.handle(`${entityName}:add`, (_event, item) => {
      const items = readJson(fileName, []);
      const nextId = items.reduce((max, i) => Math.max(max, Number(i.id) || 0), 0) + 1;
      const newItem = { id: nextId, ...item };
      items.push(newItem);
      writeJson(fileName, items);
      return newItem;
    });
    ipcMain.handle(`${entityName}:update`, (_event, id, item) => {
      const items = readJson(fileName, []);
      const numericId = Number(id);
      const idx = items.findIndex(i => Number(i.id) === numericId);
      if (idx === -1) throw new Error(`${entityName} no encontrado`);
      items[idx] = { ...items[idx], ...item, id: numericId };
      writeJson(fileName, items);
      return items[idx];
    });
    ipcMain.handle(`${entityName}:delete`, (_event, id) => {
      const numericId = Number(id);
      const items = readJson(fileName, []).filter(i => Number(i.id) !== numericId);
      writeJson(fileName, items);
      return items;
    });
  };

  createCrudHandlers('clientes', 'clientes.json');
  createCrudHandlers('presupuestos', 'presupuestos.json');
  createCrudHandlers('pedidos', 'pedidos.json');
  createCrudHandlers('turnos', 'turnos.json');

  ipcMain.handle('open-url', (_event, url) => {
    shell.openExternal(url);
  });

  ipcMain.handle('wa:get-status', () => ({ status: waStatus, qr: waQR }));
  
  ipcMain.handle('wa:connect', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (waStatus === 'Desconectado' || waStatus === 'Error') {
      waStatus = 'Iniciando...';
      if(win) win.webContents.send('wa:status', waStatus);
      if(waClient) {
        waClient.destroy().then(() => initWhatsApp(win)).catch(() => initWhatsApp(win));
      } else {
        initWhatsApp(win);
      }
    }
    return { status: waStatus, qr: waQR };
  });

  ipcMain.handle('wa:logout', async () => {
    if (waClient) {
      try { await waClient.logout(); } catch(e){}
      try { await waClient.destroy(); } catch(e){}
      waClient = null;
      waStatus = 'Desconectado';
      waQR = '';
      const win = BrowserWindow.getAllWindows()[0];
      if(win) win.webContents.send('wa:status', waStatus);
    }
    return true;
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    autoHideMenuBar: true,

    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile('public/index.html');
  return win;
}

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');

app.whenReady().then(() => {
  ensureDataDir();
  registerIpc();
  const win = createWindow();
  initWhatsApp(win);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
