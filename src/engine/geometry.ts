import type { Landmark, Landmarks } from './types'

/** Índices dos 33 landmarks do MediaPipe Pose. */
export const LM = {
  nose: 0,
  leftEye: 2,
  rightEye: 5,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFoot: 31,
  rightFoot: 32,
} as const

export const SKELETON: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [27, 29],
  [29, 31],
  [28, 30],
  [30, 32],
]

export function dist(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Ângulo interno em b, em graus. Usa só x/y (projeção 2D da câmera). */
export function angleAt(a: Landmark, b: Landmark, c: Landmark): number {
  const v1x = a.x - b.x
  const v1y = a.y - b.y
  const v2x = c.x - b.x
  const v2y = c.y - b.y
  const n1 = Math.hypot(v1x, v1y)
  const n2 = Math.hypot(v2x, v2y)
  if (n1 < 1e-6 || n2 < 1e-6) return NaN
  const cos = (v1x * v2x + v1y * v2y) / (n1 * n2)
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
}

/** Inclinação (graus) de um vetor a→b em relação à vertical para cima (0 = ereto). */
export function leanFromVertical(a: Landmark, b: Landmark): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  return (Math.atan2(Math.abs(dx), Math.max(1e-6, -dy)) * 180) / Math.PI
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

export function round(v: number, digits = 0): number {
  const f = Math.pow(10, digits)
  return Math.round(v * f) / f
}

export function isFiniteNumber(v: number): boolean {
  return Number.isFinite(v)
}

/** Média de landmarks de um lado, com checagem de visibilidade. */
export function pick(landmarks: Landmarks, index: number): Landmark {
  const lm = landmarks[index]
  return lm ?? { x: 0, y: 0, visibility: 0 }
}

export function visibilityOf(landmarks: Landmarks, indexes: number[]): number {
  let total = 0
  let n = 0
  for (const i of indexes) {
    const lm = landmarks[i]
    if (!lm) continue
    total += lm.visibility ?? 1
    n += 1
  }
  return n === 0 ? 0 : total / n
}
