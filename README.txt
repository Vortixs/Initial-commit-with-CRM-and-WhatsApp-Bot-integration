# Calculadora ML — Neumáticos Yokohama
## Versión 1.0 — Junio 2026

---

## ¿QUÉ ES ESTO?

Una calculadora portable para saber exactamente cuánto ganás vendiendo neumáticos en Mercado Libre,
descontando comisiones, IVA, IIBB y financiación.

No requiere instalar nada. Funciona offline. Los datos se guardan automáticamente en la misma carpeta.

---

## REQUISITOS

- **Windows 10 o superior**
- **Node.js** instalado (gratuito, se descarga de https://nodejs.org)
  - Elegir la versión "LTS" (la recomendada)
  - Instalar con todas las opciones por defecto

---

## CÓMO USAR

### Primera vez:
1. Instalar Node.js si no lo tenés (ver arriba)
2. Copiar esta carpeta completa donde quieras (escritorio, USB, etc.)
3. Hacer **doble clic** en `INICIAR_CALCULADORA.bat`
4. Se abre automáticamente en tu navegador

### Las próximas veces:
- Solo hacer doble clic en `INICIAR_CALCULADORA.bat`

---

## FUNCIONES

### 🧮 Calculadora ML
- Ve todos tus productos con los descuentos calculados automáticamente
- Ingresá el costo de compra en cada fila para ver la ganancia real
- Filtrá por tipo de vehículo o buscá por medida
- Cambiá entre precio contado y 0-30-60-90
- Exportá a CSV para abrir en Excel

### 🗂️ Gestión de Productos
- Agregá, editá o eliminá productos
- Organizá por línea y tipo de vehículo
- Los datos se guardan solos en la carpeta `data/`

### ⚙️ Configuración
- Cambiá el % de comisión ML (Premium / Clásica)
- Ajustá la retención IIBB según tu provincia
- Configurá cuotas sin interés si las ofrecés
- Personalizá el nombre de tu negocio y marca

---

## DÓNDE SE GUARDAN LOS DATOS

En la carpeta `data/` dentro de esta misma carpeta:
- `productos.json` — tu lista de productos y costos
- `config.json` — tu configuración de comisiones

**Hacé una copia de seguridad de esa carpeta cada tanto.**

---

## PREGUNTAS FRECUENTES

**¿Funciona sin internet?**
Sí, 100% offline.

**¿Puedo usarlo en un pendrive?**
Sí, copiá toda la carpeta al pendrive. Funciona en cualquier PC con Node.js instalado.

**¿Qué pasa si cierro la ventana negra (consola)?**
La app se cierra. Siempre dejá esa ventana abierta mientras usás la calculadora.

**¿Puedo tener varios negocios?**
Sí, copiá la carpeta entera y cada copia tiene sus propios datos independientes.

---

## SOPORTE
Desarrollado para Neumáticos Valdez — Junio 2026
