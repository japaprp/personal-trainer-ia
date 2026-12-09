// Copia os arquivos wasm do @mediapipe/tasks-vision para public/wasm.
// O navegador carrega o wasm local, sem CDN.
import { cp, mkdir, access } from 'node:fs/promises'
import { join } from 'node:path'

const root = process.cwd()
const src = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const dest = join(root, 'public', 'wasm')

try {
  await access(src)
} catch {
  console.error('Pasta wasm do mediapipe nao encontrada. Rode npm install antes.')
  process.exit(1)
}

await mkdir(dest, { recursive: true })
await cp(src, dest, { recursive: true })
console.log('wasm copiado para public/wasm')
