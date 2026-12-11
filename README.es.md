<p align="center"><a href="README.md">English</a> · <b>Español</b></p>

# DotExplorer

Explorador de archivos ligero para Windows con estética **Nothing / Dot Matrix**, construido con **Tauri v2**, **Rust** y frontend sin bundler (**HTML / CSS / Vanilla JS**).

## Características

- **Estética Dot Matrix + Nothing OS**: tipografía `Doto` en cabeceras, `Space Grotesk` para nombres y `JetBrains Mono` para tamaños, rutas y fechas, con modo **Oscuro / Claro** instantáneo y esquinas redondeadas limpias (`8–10 px`).
- **Navegación nativa ultrarrápida en Rust**:
  - Acceso rápido a carpetas de usuario (Escritorio, Descargas, Documentos, Imágenes, Música, Vídeos) y detección automática de unidades de Windows (`C:\`, `D:\`, etc.).
  - Historial de navegación (**Atrás**, **Adelante**, **Subir nivel**) y barra de **breadcrumbs** clicable o editable.
  - Búsqueda instantánea, ordenación por nombre/tamaño/tipo/fecha y vistas **Lista** y **Cuadrícula**.
- **Operaciones seguras sobre el sistema de archivos**:
  - Abrir archivos con la aplicación predeterminada de Windows y opción **Mostrar en Explorer**.
  - Crear carpetas, renombrar elementos y **enviar a la Papelera de Reciclaje de Windows** (sin borrado permanente accidental).
  - Panel lateral de inspección de metadatos y atajos de teclado (`Alt+←`, `Alt+→`, `Backspace`, `Enter`, `F2`, `Supr`, `Ctrl+Shift+N`, `Ctrl+F`, `F5`).
- **Modo preview en navegador**: si abres `src/index.html` directamente en el navegador sin compilar, funciona con un sistema de archivos de ejemplo interactivo.

## Requisitos (Windows)

1. **Rust** (`stable-msvc`): <https://rustup.rs>
2. **Microsoft C++ Build Tools** (carga *"Desarrollo para el escritorio con C++"*).
3. **Node.js 18+**.
4. **WebView2** (incluido en Windows 10/11).

## Desarrollo y compilación

```powershell
npm install
npm run dev     # Ejecuta DotExplorer en modo desarrollo
npm run build   # Genera instaladores .exe (NSIS) y .msi en src-tauri/target/release/bundle/
```

## Releases automáticas

Cada etiqueta `v*` (por ejemplo `v0.1.0`) dispara `.github/workflows/release.yml`, compila en Windows y publica los instaladores `.exe` y `.msi` en GitHub Releases.
