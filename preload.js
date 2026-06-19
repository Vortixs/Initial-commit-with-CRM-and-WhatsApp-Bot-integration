const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
  version: process.versions.electron
});

contextBridge.exposeInMainWorld('api', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),
  getProductos: () => ipcRenderer.invoke('productos:get'),
  addProducto: (producto) => ipcRenderer.invoke('productos:add', producto),
  updateProducto: (id, producto) => ipcRenderer.invoke('productos:update', id, producto),
  deleteProducto: (id) => ipcRenderer.invoke('productos:delete', id),
  importProductos: () => ipcRenderer.invoke('productos:import'),
  
  getClientes: () => ipcRenderer.invoke('clientes:get'),
  addCliente: (cliente) => ipcRenderer.invoke('clientes:add', cliente),
  updateCliente: (id, cliente) => ipcRenderer.invoke('clientes:update', id, cliente),
  deleteCliente: (id) => ipcRenderer.invoke('clientes:delete', id),

  getPresupuestos: () => ipcRenderer.invoke('presupuestos:get'),
  addPresupuesto: (presupuesto) => ipcRenderer.invoke('presupuestos:add', presupuesto),
  updatePresupuesto: (id, presupuesto) => ipcRenderer.invoke('presupuestos:update', id, presupuesto),
  deletePresupuesto: (id) => ipcRenderer.invoke('presupuestos:delete', id),

  getPedidos: () => ipcRenderer.invoke('pedidos:get'),
  addPedido: (pedido) => ipcRenderer.invoke('pedidos:add', pedido),
  updatePedido: (id, pedido) => ipcRenderer.invoke('pedidos:update', id, pedido),
  deletePedido: (id) => ipcRenderer.invoke('pedidos:delete', id),

  getTurnos: () => ipcRenderer.invoke('turnos:get'),
  addTurno: (turno) => ipcRenderer.invoke('turnos:add', turno),
  updateTurno: (id, turno) => ipcRenderer.invoke('turnos:update', id, turno),
  deleteTurno: (id) => ipcRenderer.invoke('turnos:delete', id),

  openExternal: (url) => ipcRenderer.invoke('open-url', url),

  getWaStatus: () => ipcRenderer.invoke('wa:get-status'),
  connectWa: () => ipcRenderer.invoke('wa:connect'),
  logoutWa: () => ipcRenderer.invoke('wa:logout'),
  onWaQR: (cb) => ipcRenderer.on('wa:qr', (e, qr) => cb(qr)),
  onWaStatus: (cb) => ipcRenderer.on('wa:status', (e, s) => cb(s)),
  onTurnoNuevo: (cb) => ipcRenderer.on('turno:nuevo', () => cb())
});
