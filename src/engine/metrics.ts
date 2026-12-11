import { LM, angleAt, dist, leanFromVertical, pick, visibilityOf } from './geometry'
import type { FrameMetrics, FrameQuality, Landmarks, PoseFrame } from './types'

const SIDE_INDEXES = {
  left: {
    shoulder: LM.leftShoulder,
    elbow: LM.leftElbow,
    wrist: LM.leftWrist,
    hip: LM.leftHip,
    knee: LM.leftKnee,
    ankle: LM.leftAnkle,
    foot: LM.leftFoot,
  },
  right: {
    shoulder: LM.rightShoulder,
    elbow: LM.rightElbow,
    wrist: LM.rightWrist,
    hip: LM.rightHip,
    knee: LM.rightKnee,
    ankle: LM.rightAnkle,
    foot: LM.rightFoot,
  },
}

/** Peso mínimo de visibilidade para considerar o corpo inteiro no quadro. */
const MIN_VISIBILITY = 0.55
/** Altura mínima do corpo no quadro (fração da imagem) para medir com precisão. */
const MIN_BODY_HEIGHT = 0.32

function sideScore(landmarks: Landmarks, side: 'left' | 'right'): number {
  const i = SIDE_INDEXES[side]
  return visibilityOf(landmarks, [i.shoulder, i.elbow, i.wrist, i.hip, i.knee, i.ankle])
}

function qualityOf(landmarks: Landmarks, hips: number[], shoulders: number[], ankles: number[]): FrameQuality {
  const key = [...hips, ...shoulders, ...ankles]
  const vis = Math.min(...key.map((i) => landmarks[i]?.visibility ?? 0))
  const inFrame = key.every((i) => {
    const lm = landmarks[i]
    return lm && lm.x > 0.01 && lm.x < 0.99 && lm.y > 0.01 && lm.y < 0.995
  })
  const bodyHeight =
    Math.max(
      Math.abs((landmarks[shoulders[0]]?.y ?? 0) - (landmarks[ankles[0]]?.y ?? 0)),
      Math.abs((landmarks[shoulders[0]]?.x ?? 0) - (landmarks[ankles[0]]?.x ?? 0)),
    ) || 0

  if (!inFrame || vis < MIN_VISIBILITY) {
    return {
      ok: false,
      message: 'Afaste o celular e enquadre o corpo inteiro',
      cutOff: true,
      tooFar: false,
    }
  }
  if (bodyHeight < MIN_BODY_HEIGHT) {
    return {
      ok: false,
      message: 'Aproxime o celular: você está pequeno no quadro',
      cutOff: false,
      tooFar: true,
    }
  }
  return { ok: true, message: null, cutOff: false, tooFar: false }
}

/**
 * Calcula métricas de um frame. Escolhe o lado mais visível (o app pede uma
 * vista de lado/três quartos, então um dos lados fica mais claro).
 * A direção "para frente" é inferida pelo nariz em relação ao quadril, para
 * que os deslocamentos (quadril atrás, joelho à frente) tenham sinal correto
 * mesmo se a pessoa estiver virada para a esquerda ou para a direita.
 */
export function computeMetrics(frame: PoseFrame): FrameMetrics | null {
  const { landmarks } = frame
  if (!landmarks || landmarks.length < 33) return null

  const leftScore = sideScore(landmarks, 'left')
  const rightScore = sideScore(landmarks, 'right')
  const side: 'left' | 'right' = leftScore >= rightScore ? 'left' : 'right'
  const idx = SIDE_INDEXES[side]

  const shoulder = pick(landmarks, idx.shoulder)
  const elbow = pick(landmarks, idx.elbow)
  const wrist = pick(landmarks, idx.wrist)
  const hip = pick(landmarks, idx.hip)
  const knee = pick(landmarks, idx.knee)
  const ankle = pick(landmarks, idx.ankle)
  const toe = pick(landmarks, idx.foot)
  // Meio do pé: 40% do caminho do tornozelo até a ponta do pé.
  const midfootX = ankle.x + (toe.x - ankle.x) * 0.4

  const hips = [LM.leftHip, LM.rightHip]
  const shoulders = [LM.leftShoulder, LM.rightShoulder]
  const ankles = [LM.leftAnkle, LM.rightAnkle]
  const quality = qualityOf(landmarks, hips, shoulders, ankles)

  const nose = pick(landmarks, LM.nose)
  const hipMidX = (pick(landmarks, LM.leftHip).x + pick(landmarks, LM.rightHip).x) / 2
  const forward = nose.x >= hipMidX ? 1 : -1

  const shin = dist(knee, ankle)
  const thigh = dist(hip, knee)
  const legLen = Math.max(1e-4, shin + thigh)
  const armLen = Math.max(1e-4, dist(shoulder, elbow))

  const kneeAngle = angleAt(hip, knee, ankle)
  const hipAngle = angleAt(shoulder, hip, knee)
  const elbowAngle = angleAt(shoulder, elbow, wrist)
  const torsoLean = leanFromVertical(hip, shoulder)

  const dWristY = wrist.y - shoulder.y
  const dWristX = wrist.x - shoulder.x
  // 0 = braço para cima, 90 = braço na horizontal, 180 = braço pendurado.
  const armElevation = (Math.atan2(Math.abs(dWristX), -dWristY) * 180) / Math.PI

  const facingFactor = forward

  return {
    t: frame.t,
    side,
    kneeAngle,
    hipAngle,
    elbowAngle,
    torsoLean,
    armElevation,
    barHeight: (ankle.y - wrist.y) / legLen,
    hipHeight: (ankle.y - hip.y) / legLen,
    wristOverShoulder: ((wrist.x - shoulder.x) * facingFactor) / armLen,
    elbowOverShoulder: ((elbow.x - shoulder.x) * facingFactor) / armLen,
    wristAboveShoulder: (shoulder.y - wrist.y) / armLen,
    hipBack: ((ankle.x - hip.x) * facingFactor) / legLen,
    wristOverAnkle: ((wrist.x - ankle.x) * facingFactor) / legLen,
    wristOverMidfoot: ((wrist.x - midfootX) * facingFactor) / legLen,
    kneeOverToe: ((knee.x - ankle.x) * facingFactor) / shin,
    legSize: legLen,
    visibility: Math.min(leftScore, rightScore) * 0.5 + Math.max(leftScore, rightScore) * 0.5,
    quality,
  }
}
