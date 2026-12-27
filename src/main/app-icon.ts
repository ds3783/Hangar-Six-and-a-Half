/// <reference types="electron-vite/node" />
// The rounded Dock and package icon, generated from docs/app-icon.png by scripts/make-dock-icon.mjs. electron-vite copies it into the build output and resolves this path from
// the shipped files in a packaged app; nothing reads docs/ at run time.
import iconPath from './assets/dock-icon.png?asset'

export const APP_ICON_PATH: string = iconPath
