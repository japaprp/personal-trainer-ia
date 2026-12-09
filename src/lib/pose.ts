import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import { SKELETON } from '../engine/geometry'
import type { Landmarks } from '../engine/types'

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const CACHE_NAME = 'personal-trainer-ia:modelo:v1'

export interface PoseSetupResult {
  landmarker: PoseLandmarker
  usedCpu: boolean
  fromCache: boolean
}

/**
 * Baixa o modelo .task uma vez e guarda no Cache Storage do navegador.
 * Depois disso o app abre sem baixar de novo (desde que o cache não seja limpo).
 */
async function modelAssetPath(): Promise<{ path: string; fromCache: boolean }> {
  if (typeof caches === 'undefined') return { path: MODEL_URL, fromCache: false }
  try {
    const cache = await caches.open(CACHE_NAME)
    const cached = await cache.match(MODEL_URL)
    if (cached) {
      const blob = await cached.blob()
      return { path: URL.createObjectURL(blob), fromCache: true }
    }
    const response = await fetch(MODEL_URL)
    if (!response.ok) return { path: MODEL_URL, fromCache: false }
    await cache.put(MODEL_URL, response.clone())
    const blob = await response.blob()
    return { path: URL.createObjectURL(blob), fromCache: false }
  } catch {
    return { path: MODEL_URL, fromCache: false }
  }
}

export async function createPoseLandmarker(onStatus?: (text: string) => void): Promise<PoseSetupResult> {
  onStatus?.('Preparando o modelo de pose...')
  // Caminho relativo: funciona na raiz ou em uma subpasta (Cloudflare Pages).
  const wasmBase = new URL('wasm', document.baseURI).href
  const fileset = await FilesetResolver.forVisionTasks(wasmBase)
  const { path, fromCache } = await modelAssetPath()
  onStatus?.(fromCache ? 'Modelo em cache. Iniciando a GPU...' : 'Modelo baixado. Iniciando a GPU...')

  const baseOptions = { modelAssetPath: path, delegate: 'GPU' as const }
  const common = {
    runningMode: 'VIDEO' as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputSegmentationMasks: false,
  }

  try {
    const landmarker = await PoseLandmarker.createFromOptions(fileset, {
      ...common,
      baseOptions,
    })
    return { landmarker, usedCpu: false, fromCache }
  } catch {
    onStatus?.('GPU indisponível. Usando a CPU...')
    const landmarker = await PoseLandmarker.createFromOptions(fileset, {
      ...common,
      baseOptions: { modelAssetPath: path, delegate: 'CPU' as const },
    })
    return { landmarker, usedCpu: true, fromCache }
  }
}

/** Desenha o esqueleto em verde/limão sobre o vídeo, com 4 pontos numerados. */
export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmarks,
  canvasWidth: number,
  canvasHeight: number,
  videoWidth: number,
  videoHeight: number,
  side: 'left' | 'right',
): void {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight)
  if (videoWidth === 0 || videoHeight === 0) return

  // O vídeo usa object-fit: cover; a mesma conta vale para o canvas.
  const scale = Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight)
  const offsetX = (canvasWidth - videoWidth * scale) / 2
  const offsetY = (canvasHeight - videoHeight * scale) / 2
  const px = (x: number) => offsetX + x * videoWidth * scale
  const py = (y: number) => offsetY + y * videoHeight * scale

  const index = {
    left: { shoulder: 11, hip: 23, knee: 25, ankle: 27 },
    right: { shoulder: 12, hip: 24, knee: 26, ankle: 28 },
  }[side]

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // linhas do corpo
  ctx.lineWidth = Math.max(2, canvasWidth * 0.006)
  for (const [a, b] of SKELETON) {
    const la = landmarks[a]
    const lb = landmarks[b]
    if (!la || !lb) continue
    const vis = Math.min(la.visibility ?? 1, lb.visibility ?? 1)
    if (vis < 0.35) continue
    const accent =
      (a === 11 && b === 23) || (a === 12 && b === 24) || (a === 23 && b === 24) ||
      (a === 23 && b === 25) || (a === 24 && b === 26)
    ctx.strokeStyle = accent ? 'rgba(198,242,78,0.95)' : 'rgba(198,242,78,0.5)'
    ctx.beginPath()
    ctx.moveTo(px(la.x), py(la.y))
    ctx.lineTo(px(lb.x), py(lb.y))
    ctx.stroke()
  }

  // pontos principais
  for (const [a, b] of SKELETON) {
    for (const i of [a, b]) {
      const lm = landmarks[i]
      if (!lm || (lm.visibility ?? 1) < 0.4) continue
      ctx.fillStyle = '#0a1109'
      ctx.strokeStyle = '#c6f24e'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(px(lm.x), py(lm.y), Math.max(3, canvasWidth * 0.007), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }

  // articulações numeradas: 1 ombro, 2 quadril, 3 joelho, 4 tornozelo
  const numbered: Array<[number, number, string]> = [
    [index.shoulder, landmarks[index.shoulder]?.visibility ?? 0, '1'],
    [index.hip, landmarks[index.hip]?.visibility ?? 0, '2'],
    [index.knee, landmarks[index.knee]?.visibility ?? 0, '3'],
    [index.ankle, landmarks[index.ankle]?.visibility ?? 0, '4'],
  ]
  const fontSize = Math.max(11, canvasWidth * 0.024)
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  for (const [i, vis, label] of numbered) {
    const lm = landmarks[i]
    if (!lm || vis < 0.45) continue
    const x = px(lm.x)
    const y = py(lm.y)
    ctx.fillStyle = '#c6f24e'
    ctx.beginPath()
    ctx.arc(x, y, fontSize * 0.85, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#0a1109'
    ctx.fillText(label, x, y + 1)
  }
}

/** Luz média do vídeo (0-255). Usada para o aviso de luz ruim. */
export function averageLuma(video: HTMLVideoElement, canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || video.videoWidth === 0) return 255
  canvas.width = 32
  canvas.height = 32
  ctx.drawImage(video, 0, 0, 32, 32)
  const data = ctx.getImageData(0, 0, 32, 32).data
  let sum = 0
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  }
  return sum / (data.length / 4)
}
