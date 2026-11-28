<div align="center">
  <img src="public/icon.png" width="128" height="128" alt="LaunchFlow Logo" />
  <h1>LaunchFlow</h1>
  <p><strong>A modern, high-performance Windows Startup & Workspace Manager</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-0078D6?logo=windows&logoColor=white" alt="Platform Windows" />
    <img src="https://img.shields.io/badge/Built%20With-Electron%2033-47848F?logo=electron&logoColor=white" alt="Electron" />
    <img src="https://img.shields.io/badge/Frontend-React%2018%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black" alt="React & TS" />
    <img src="https://img.shields.io/badge/Styling-Tailwind%20CSS-38B2AC?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/License-MIT-green.svg" alt="License" />
  </p>
</div>

---

## 🚀 Overview

**LaunchFlow** gives you complete control over your Windows boot sequence and daily workflows. Organize your applications, dev tools, and project folders into custom **Workspaces & Groups**, configure non-blocking launch delays, and run or terminate whole workflows with a single click.

Designed with a sleek cyberpunk dark UI, LaunchFlow runs seamlessly with zero administrator privileges required.

---

## ✨ Features

- 📁 **Group & Workspace Management**: Cluster your apps and folders into focused workspaces (e.g., *Dev Work*, *Productivity*, *Media*).
- ⚡ **Native Windows Startup Integration**: Safely manages genuine `.lnk` shortcuts in user startup (`shell:startup`) using an isolated `LaunchFlow_` namespace.
- ⏱️ **Staggered Boot & Launch Delays**: Prevent Windows boot freezes by delaying heavy apps with non-blocking VBS launchers (5s, 10s, 30s, or custom delays).
- 🎯 **One-Click Launch & Kill**: Launch all apps in a group at once, or instantly close/kill running group processes when switching tasks.
- 🔄 **Per-Group Independent Toggles**: Enable or disable the same application independently across different groups.
- 📂 **Folder & Binary Support**: Seamlessly launch executable binaries (`.exe`, `.bat`, `.cmd`) or open project directories directly in Windows Explorer.
- 🔍 **Real-Time Search & Quick Assign**: Fast filtering that automatically brings relevant items to the top for easy group management.
- 🖥️ **Adaptive Window & Native Zooming**: Clean responsive layout supporting `Ctrl +`, `Ctrl -`, and `Ctrl 0` zoom controls.
- 🛡️ **Safe & Atomic Storage**: Local JSON store with atomic file writes to prevent configuration corruption.

---

## 🛠️ Architecture & Tech Stack

- **Desktop Framework**: [Electron 33](https://www.electronjs.org/)
- **UI Framework**: [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Build Tooling**: [Vite](https://vitejs.dev/) + [Tailwind CSS](https://tailwindcss.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Security**: Context Isolation, strict IPC protocol (`contextBridge`), and detached safe process execution.

---

## 🏁 Getting Started

### Prerequisites
- Windows 10 or 11 (x64)
- [Node.js](https://nodejs.org/) (v18 or higher recommended)
- `npm`

### Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Mohamed-Aashik-24/LaunchFlow.git
   cd LaunchFlow
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Run in development mode:**
   ```bash
   npm run electron:dev
   ```

---

## 📦 Building Executables

### Generate Unpacked Binaries
```bash
npm run electron:build:dir
```
Outputs to `release/win-unpacked/LaunchFlow.exe`.

### Package Full Windows Installer / Portable
```bash
npm run electron:build
```

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/Mohamed-Aashik-24/LaunchFlow/issues).

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
