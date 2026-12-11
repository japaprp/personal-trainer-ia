/**
 * Tipos base da análise de pose.
 * Coordenadas dos landmarks do MediaPipe: x/y entre 0 e 1 (relativas ao vídeo),
 * y cresce para baixo. z é aproximado e não é usado nos critérios.
 */

export interface Landmark {
  x: number
  y: number
  z?: number
  visibility?: number
}

export type Landmarks = Landmark[]

export interface PoseFrame {
  /** timestamp em milissegundos */
  t: number
  landmarks: Landmarks
}

export type CheckStatus = 'pending' | 'ok' | 'warn' | 'error'

export interface CheckResult {
  id: string
  label: string
  /** valor medido já formatado (ex.: "92°") */
  value: string
  status: CheckStatus
  /** referência curta do critério, mostrada na tabela do relatório */
  reference: string
}

export interface FrameQuality {
  /** true quando dá para medir com segurança */
  ok: boolean
  /** mensagem de correção para a tela (null quando ok) */
  message: string | null
  /** true quando o corpo não cabe no quadro */
  cutOff: boolean
  /** true quando a pessoa está muito longe */
  tooFar: boolean
}

export interface FrameMetrics {
  t: number
  side: 'left' | 'right'
  /** ângulo do joelho, quadril-joelho-tornozelo (180 = perna esticada) */
  kneeAngle: number
  /** ângulo do quadril, ombro-quadril-joelho (180 = tronco e coxa alinhados) */
  hipAngle: number
  /** ângulo do cotovelo, ombro-cotovelo-punho (180 = braço esticado) */
  elbowAngle: number
  /** inclinação do tronco em relação à vertical, em graus (0 = ereto) */
  torsoLean: number
  /** elevação do punho em relação ao ombro: 180 = braço pendurado, 0 = braço para cima */
  armElevation: number
  /** altura do punho acima do tornozelo, dividida pelo comprimento da perna */
  barHeight: number
  /** altura do quadril acima do tornozelo, dividida pelo comprimento da perna */
  hipHeight: number
  /** quadril atrás do tornozelo, dividido pela perna (positivo = atrás) */
  hipBack: number
  /** punho à frente do ombro, dividido pelo braço (positivo = à frente) */
  wristOverShoulder: number
  /** cotovelo à frente do ombro, dividido pelo braço (positivo = à frente) */
  elbowOverShoulder: number
  /** punho acima do ombro, dividido pelo braço (positivo = acima) */
  wristAboveShoulder: number
  /** punho à frente do tornozelo, dividido pela perna (positivo = à frente) */
  wristOverAnkle: number
  /** punho à frente do meio do pé, dividido pela perna (positivo = à frente) */
  wristOverMidfoot: number
  /** joelho à frente do tornozelo, dividido pela canela (positivo = à frente) */
  kneeOverToe: number
  /** comprimento da perna em unidades normalizadas (para escala/tamanho no quadro) */
  legSize: number
  visibility: number
  quality: FrameQuality
}

export interface RepSample {
  t: number
  m: FrameMetrics
}

export interface RepEvaluation {
  index: number
  startT: number
  endT: number
  durationS: number
  /** fase de descida: começo até o ponto mais baixo/mais alto */
  loweringS: number
  /** fase de subida/impulso: ponto mais baixo até o fim */
  raisingS: number
  peakSpeed: number
  minKneeAngle: number
  maxTorsoLean: number
  checks: CheckResult[]
  score: number
  /** ids das verificações com erro */
  errorIds: string[]
  /** ids das verificações no limite */
  warnIds: string[]
}

export type ExerciseId =
  | 'squat'
  | 'deadlift'
  | 'pushpress'
  | 'curl'
  | 'lateralraise'
  | 'dumbbellpress'
  | 'hammercurl'
  | 'frontraise'
  | 'uprightrow'
  | 'overheadtriceps'
  | 'militarypress'
  | 'lunge'
  | 'kettlebellswing'
  | 'pushup'
  | 'abdominal'

export interface Quality {
  ok: boolean
  message: string | null
}
