# Librerías y dependencias de Canasta Vital

## Resumen

`index.html` es una aplicación web autónoma que no utiliza librerías externas ni gestores de paquetes. La interfaz está en `index.html`, mientras que los estilos y la lógica están separados en `styles.css` y `app.js`.

Esto significa que no hay dependencias como React, Vue, jQuery, Bootstrap, Tailwind, Chart.js, Axios ni paquetes instalados mediante npm, yarn o pnpm.

## Tecnologías base

### HTML5

El documento usa elementos HTML5 para construir la interfaz:

- Secciones y navegación semántica.
- Formularios con `input`, `select`, `textarea` y botones.
- Atributos de accesibilidad como `role`, `aria-label` y `aria-modal`.
- Controles móviles como `inputmode`, `tel` y `type="file"`.

HTML proporciona la estructura del documento, pero no requiere una librería adicional para funcionar.

### CSS

Los estilos están definidos en `styles.css` y se cargan desde `index.html` mediante una etiqueta `<link>`. No se cargan hojas de estilo externas.

El CSS utiliza funcionalidades nativas del navegador:

- Variables CSS (`--green`, `--cream`, etc.).
- Flexbox y CSS Grid.
- Media queries para adaptar la interfaz.
- Transiciones y transformaciones.
- `clamp()` para tamaños de texto responsivos.
- `env(safe-area-inset-bottom)` para respetar el área segura en dispositivos móviles.
- Pseudoestados como `:focus-visible` y `:active`.

La fuente principal usa una pila de fuentes del sistema:

```css
system-ui, -apple-system, "Segoe UI", Roboto, sans-serif
```

Por lo tanto, no se descarga ninguna fuente externa.

### JavaScript

La lógica está escrita en JavaScript moderno en `app.js` y se carga desde `index.html` mediante una etiqueta `<script src="./app.js">`. No usa módulos, bundlers ni archivos JavaScript externos.

El código utiliza características estándar de JavaScript, entre ellas:

- Constantes y variables con `const`/`let`.
- Funciones flecha.
- Desestructuración y expansión de objetos.
- Plantillas de texto con `` `...` ``.
- Métodos de arrays como `map`, `filter`, `find`, `flatMap`, `reduce` y `slice`.
- Manejo de errores con `try/catch`.
- `JSON.parse()` y `JSON.stringify()`.

## APIs nativas del navegador

La aplicación depende de APIs disponibles directamente en el navegador.

### DOM y eventos

Se utilizan:

- `document.getElementById()`.
- `document.createElement()`.
- `document.querySelector()`.
- `addEventListener()`.
- `classList`.
- `textContent`, `innerHTML`, `hidden` y otros atributos DOM.
- `scrollIntoView()` y `window.scrollTo()`.

Estas APIs permiten crear la interfaz, actualizar vistas y gestionar interacciones sin una librería DOM.

### `localStorage`

`localStorage` guarda el estado de la aplicación bajo la clave `cv3`.

Se usa para persistir:

- Catálogo de productos.
- Stock.
- Pedidos.
- Gastos.
- Configuración bancaria y porcentajes.

La aplicación maneja errores de lectura y escritura, por ejemplo cuando el navegador está en modo privado o alcanza la cuota de almacenamiento.

### `structuredClone()`

Se utiliza para crear copias profundas del estado inicial y de datos antes de modificarlos.

Esta API requiere un navegador moderno. Si el navegador no la soporta, la aplicación no podrá iniciar correctamente.

### `JSON`

El estado se serializa y restaura con `JSON.stringify()` y `JSON.parse()`.

Además, los respaldos exportados e importados son archivos JSON. El archivo importado se valida antes de reemplazar los datos actuales.

### `Blob`, `URL.createObjectURL()` y enlaces de descarga

Estas APIs permiten generar y descargar archivos:

- Un respaldo JSON de la aplicación.
- Una imagen PNG de precios generada con Canvas.

El objeto URL temporal se revoca con `URL.revokeObjectURL()` después de iniciar la descarga.

### `FileReader`

`FileReader` lee el contenido del archivo JSON seleccionado por el usuario durante la restauración del respaldo.

La implementación limita el tamaño máximo de importación a 5 MB (`MAX_JSON_BYTES`).

### Canvas 2D

El método `story()` usa `HTMLCanvasElement` y `CanvasRenderingContext2D` para generar una imagen vertical de precios:

- `getContext('2d')`.
- `fillRect()`.
- `fillText()`.
- Configuración de fuentes, colores y alineación.
- `toDataURL('image/png')`.

No se utiliza una librería de gráficos. El Canvas se usa únicamente para dibujar la imagen de precios.

### Portapapeles

La función `copy()` usa:

- `navigator.clipboard.writeText()` cuando está disponible.
- `document.execCommand('copy')` como alternativa de compatibilidad.

El fallback crea temporalmente un `textarea`, selecciona su contenido y lo elimina después de copiar.

### `Date`, `Intl` y formatos de fecha

La aplicación usa APIs nativas para:

- Obtener la fecha actual con `new Date()`.
- Generar claves de fecha `YYYY-MM-DD`.
- Mostrar fechas en español chileno con `toLocaleDateString('es-CL')`.
- Crear nombres de archivos con la fecha actual.

### `confirm()` y `alert` de estado

- `confirm()` solicita confirmación antes de borrar pedidos, productos, gastos o restaurar datos.
- Los mensajes de estado se muestran en un elemento `#toast`, sin usar una librería de notificaciones.

### `encodeURIComponent()`

Se usa al construir enlaces de WhatsApp para convertir el mensaje a un formato seguro dentro del parámetro `text`.

## Servicio externo opcional

### WhatsApp

La aplicación abre enlaces de WhatsApp mediante `https://wa.me/<telefono>?text=<mensaje>`.

Características:

- No se instala SDK de WhatsApp.
- No se usa una API autenticada.
- El navegador abre el enlace en una pestaña nueva.
- El usuario debe tener WhatsApp Web o la aplicación de WhatsApp disponible.

Si no se proporciona teléfono, la aplicación copia el mensaje al portapapeles.

## Seguridad y políticas del navegador

El documento incluye una política CSP (`Content-Security-Policy`) con estas características:

- `default-src 'none'`: bloquea recursos no autorizados por defecto.
- `style-src 'unsafe-inline'`: permite el CSS incluido en el documento.
- `script-src 'unsafe-inline'`: permite el JavaScript incluido en el documento.
- `img-src 'self' data: blob:`: permite imágenes locales, data URLs y blobs.
- `base-uri 'none'`: evita cambiar el `base` del documento.
- `form-action 'none'`: impide enviar formularios a destinos externos.

Esta configuración refuerza el carácter autónomo del documento y evita cargar librerías externas.

## Dependencias internas

Aunque no existen módulos externos, el archivo contiene dependencias internas que deben mantenerse juntas:

- `DEF`: estado inicial de catálogo, stock, pedidos, gastos y ajustes.
- `D`: estado activo cargado desde `localStorage`.
- `CATS`: categorías disponibles.
- `UN`: unidades de medida.
- `PAY`: formas de pago.
- `computeMetrics()`: calcula ventas, cobros, costos y stock.
- `render()`: actualiza la vista activa.
- `save()`: persiste el estado.
- `openO()` y `saveO()`: gestionan el formulario de pedidos.
- `story()`: genera la imagen de precios.

Estas funciones dependen de los elementos DOM definidos en el mismo archivo. Cambiar un ID HTML puede romper la función que lo consulta.

## Compatibilidad requerida

Para usar todas las funciones se recomienda un navegador moderno con soporte para:

- CSS Grid y Flexbox.
- Variables CSS.
- `localStorage`.
- `structuredClone()`.
- `Blob` y `URL.createObjectURL()`.
- `FileReader`.
- Canvas 2D.
- `navigator.clipboard` o `document.execCommand()` como fallback.
- `toLocaleDateString('es-CL')`.

La aplicación no necesita instalación, compilación ni servidor de aplicaciones. Puede abrirse directamente desde `index.html`, aunque algunas capacidades del navegador —especialmente el portapapeles— pueden exigir un contexto seguro (`HTTPS`) o permisos específicos.
