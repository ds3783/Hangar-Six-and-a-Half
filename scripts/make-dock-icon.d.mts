export const CANVAS: number
export const CONTENT: number
export const RADIUS: number
export const SOURCE_PATH: string
export const OUTPUT_PATH: string
export function decodePng(bytes: Uint8Array): { width: number; height: number; channels: number; data: Buffer }
export function encodePng(width: number, height: number, rgba: Buffer): Buffer
export function makeDockIcon(sourcePng: Uint8Array): Buffer
