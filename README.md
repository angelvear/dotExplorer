<p align="center"><b>English</b> · <a href="README.es.md">Español</a></p>

# DotExplorer

Lightweight Windows file explorer with a **Nothing / Dot Matrix** aesthetic, built with **Tauri v2**, **Rust**, and a zero-bundler frontend (**HTML / CSS / Vanilla JS**).

## Features

- **Dot Matrix + Nothing OS aesthetic**: `Doto` display typography for headings, `Space Grotesk` for crisp file names, and `JetBrains Mono` for sizes, paths, and timestamps, with instant **Dark / Light** theme switching and soft rounded corners (`8–10 px`).
- **Fast native Rust navigation**:
  - Quick Access to user folders (Desktop, Downloads, Documents, Pictures, Music, Videos) and automatic Windows drive detection (`C:\`, `D:\`, etc.).
  - Navigation history (**Back**, **Forward**, **Up**) and clickable or editable **breadcrumb** path bar.
  - Instant search, sorting by name/size/type/date, and **List** or **Grid** view modes.
- **Safe filesystem operations**:
  - Open files with the default Windows application and **Reveal in Explorer** (`explorer /select`).
  - Create folders, rename items, and move selected items safely to the **Windows Recycle Bin** (no accidental permanent deletion).
  - Right-hand metadata **Inspector** panel and keyboard shortcuts (`Alt+←`, `Alt+→`, `Backspace`, `Enter`, `F2`, `Delete`, `Ctrl+Shift+N`, `Ctrl+F`, `F5`).
- **Browser preview mode**: opening `src/index.html` directly in a browser without compiling launches an interactive demo filesystem so you can preview the full UI immediately.

## Requirements (Windows)

1. **Rust** (`stable-msvc`): <https://rustup.rs>
2. **Microsoft C++ Build Tools** (*"Desktop development with C++"* workload).
3. **Node.js 18+**.
4. **WebView2** (pre-installed on Windows 10/11).

## Development & Build

```powershell
npm install
npm run dev     # Run DotExplorer in development mode
npm run build   # Build .exe (NSIS) and .msi installers in src-tauri/target/release/bundle/
```

## Automated Releases

Every `v*` tag (e.g. `v0.1.0`) triggers `.github/workflows/release.yml`, compiling on Windows and publishing `.exe` and `.msi` installers to GitHub Releases.
