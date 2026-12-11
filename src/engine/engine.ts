import { clamp } from './geometry'
import { EXERCISES, evaluateRep, type ExerciseSpec, type RepContext } from './exercises'
import type {
  CheckResult,
  ExerciseId,
  FrameMetrics,
  RepEvaluation,
  RepSample,
} from './types'

/** Comprimento usado para converter medidas normalizadas em metros (perna ≈ 0,9 m). */
const LEG_METERS = 0.9
const CUE_MIN_INTERVAL_MS = 1500
const CUE_SAME_KEY_MS = 4000
const PREROLL = 18

type Mode =
  | 'idle'
  | 'down'
  | 'up'
  | 'floor'
  | 'pull'
  | 'lockout'
  | 'lower'
  | 'rack'
  | 'dip'
  | 'drive'
  | 'top'
  | 'start'
  | 'lift'
  | 'return'

/** Exercícios de pé que contam pelo braço (halteres, barra ou peso livre). */
const ARM_EXERCISES: ExerciseId[] = [
  'curl',
  'lateralraise',
  'dumbbellpress',
  'hammercurl',
  'frontraise',
  'uprightrow',
  'overheadtriceps',
  'militarypress',
]

/** Exercícios com o joelho como medida principal (agachamento e afundo). */
const KNEE_EXERCISES: ExerciseId[] = ['squat', 'lunge']

/** Exercícios feitos no chão (flexão e abdominal). */
const FLOOR_EXERCISES: ExerciseId[] = ['pushup', 'abdominal']

function isArmExercise(exercise: ExerciseId): boolean {
  return ARM_EXERCISES.includes(exercise)
}

function isKneeExercise(exercise: ExerciseId): boolean {
  return KNEE_EXERCISES.includes(exercise)
}

function isFloorExercise(exercise: ExerciseId): boolean {
  return FLOOR_EXERCISES.includes(exercise)
}

/** Balanceio com kettlebell: sobe e desce o peso, como o terra. */
function isHingeExercise(exercise: ExerciseId): boolean {
  return exercise === 'deadlift' || exercise === 'kettlebellswing'
}

/**
 * Progresso da repetição no braço, de 0 (posição de saída) a 1 (topo).
 * - Rosca: cotovelo esticado a encolhido.
 * - Elevação lateral: braço embaixo a braço na horizontal.
 * - Desenvolvimento: halter na orelha a braço esticado acima da cabeça.
 *   Usa a altura do punho sobre o ombro: o ângulo do cotovelo não serve para
 *   braço levantado, porque ombro e punho ficam do mesmo lado do cotovelo.
 */
function armProgress(exercise: ExerciseId, m: FrameMetrics): number {
  if (exercise === 'curl' || exercise === 'hammercurl') return clamp((158 - m.elbowAngle) / 108, 0, 1)
  if (exercise === 'lateralraise' || exercise === 'frontraise') return clamp((180 - m.armElevation) / 90, 0, 1)
  if (exercise === 'uprightrow') return clamp((m.wristAboveShoulder + 0.35) / 0.55, 0, 1)
  // Tríceps acima da cabeça: começa dobrado (~90°) e termina esticado (~175°).
  if (exercise === 'overheadtriceps') return clamp((m.elbowAngle - 90) / 85, 0, 1)
  if (exercise === 'pushup') return clamp((160 - m.elbowAngle) / 70, 0, 1)
  if (exercise === 'abdominal') return clamp((180 - m.hipAngle) / 90, 0, 1)
  return clamp((m.wristAboveShoulder - 0.2) / 1.15, 0, 1)
}

export interface EngineUpdate {
  phaseIndex: number
  repCount: number
  /** true quando existe repetição em andamento */
  active: boolean
  /** checagens da repetição em andamento (ou da última, se parada) */
  checks: CheckResult[]
  /** nota ao vivo da repetição em andamento, ou nota da última concluída */
  score: number | null
  lastRep: RepEvaluation | null
  activeTimings: { loweringS: number; raisingS: number; peakSpeed: number }
  cue: string | null
  metrics: FrameMetrics
  spark: number[]
  newRep: RepEvaluation | null
  progress: number
}

/** Fila com os últimos frames, para incluir o início do movimento no buffer. */
function pushCapped<T>(arr: T[], item: T, max: number): void {
  arr.push(item)
  if (arr.length > max) arr.shift()
}

function peakSpeedOf(samples: RepSample[], exercise: ExerciseId): number {
  const key: 'hipHeight' | 'barHeight' = isKneeExercise(exercise) ? 'hipHeight' : 'barHeight'
  let best = 0
  for (let i = 2; i < samples.length; i++) {
    const a = samples[i - 2]
    const b = samples[i]
    const dt = (b.t - a.t) / 1000
    if (dt <= 0.001) continue
    const v = (Math.abs(b.m[key] - a.m[key]) * LEG_METERS) / dt
    if (v > best) best = v
  }
  return Math.round(best * 100) / 100
}

function makeContext(samples: RepSample[], peakIndex: number, exercise: ExerciseId, final: boolean): RepContext {
  const peak = samples[Math.min(peakIndex, samples.length - 1)]
  // No terra e no push press a repetição começa no ponto mais baixo da barra
  // (chão/rack). O buffer inclui frames anteriores, então o início é o mínimo.
  const start =
    isKneeExercise(exercise)
      ? // último frame ainda em pé antes de chegar ao fundo
        samples
          .slice(0, Math.max(1, peakIndex))
          .reduce((best, s) => (s.m.kneeAngle >= 152 ? s : best), samples[0])
      : isFloorExercise(exercise)
        ? // ponto de saída = menor progresso antes do pico
          samples.reduce((best, s) => (armProgress(exercise, s.m) < armProgress(exercise, best.m) ? s : best), samples[0])
        : samples.reduce((best, s) => (s.m.barHeight < best.m.barHeight ? s : best), samples[0])
  const end = samples[samples.length - 1]
  return {
    samples,
    start,
    peak,
    end,
    loweringS: Math.max(0, (peak.t - start.t) / 1000),
    raisingS: Math.max(0, (end.t - peak.t) / 1000),
    peakSpeed: peakSpeedOf(samples, exercise),
    final,
  }
}

export class WorkoutEngine {
  readonly exercise: ExerciseId
  readonly spec: ExerciseSpec
  reps: RepEvaluation[] = []
  cue: string | null = null

  private mode: Mode = 'idle'
  private phaseIndex = 0
  private buffer: RepSample[] = []
  private preroll: RepSample[] = []
  private peakIndex = 0
  private repStartT = 0
  private repMinKnee = 180
  private repMaxBar = 0
  private floorRef = Number.POSITIVE_INFINITY
  private rackRef = Number.POSITIVE_INFINITY
  private startBar = 0
  private lastGoodT = 0
  private lastCueAt = -Infinity
  private cueKeyAt: Record<string, number> = {}
  private lastRep: RepEvaluation | null = null
  private spark: number[] = []
  private phaseHoldUntil = 0
  private justFinished: RepEvaluation | null = null

  constructor(exercise: ExerciseId) {
    this.exercise = exercise
    this.spec = EXERCISES[exercise]
    this.mode = this.restMode()
  }

  /** Modo de espera (sem repetição em andamento) de cada exercício. */
  private restMode(): Mode {
    if (isKneeExercise(this.exercise)) return 'idle'
    if (isHingeExercise(this.exercise)) return 'floor'
    if (this.exercise === 'pushpress') return 'rack'
    return 'start'
  }

  reset(): void {
    this.reps = []
    this.lastRep = null
    this.buffer = []
    this.preroll = []
    this.spark = []
    this.cue = null
    this.lastCueAt = -Infinity
    this.cueKeyAt = {}
    this.phaseIndex = 0
    this.mode = this.restMode()
  }

  private provisional(final = false): RepEvaluation | null {
    if (this.buffer.length < 2) return null
    const ctx = makeContext(this.buffer, this.peakIndex, this.exercise, final)
    return evaluateRep(this.exercise, ctx, this.reps.length + 1)
  }

  private activeTimings(): { loweringS: number; raisingS: number; peakSpeed: number } {
    if (this.buffer.length < 2) return { loweringS: 0, raisingS: 0, peakSpeed: 0 }
    const peak = this.buffer[this.peakIndex]
    const start = this.buffer[0]
    const end = this.buffer[this.buffer.length - 1]
    return {
      loweringS: Math.max(0, (peak.t - start.t) / 1000),
      raisingS: Math.max(0, (end.t - peak.t) / 1000),
      peakSpeed: peakSpeedOf(this.buffer, this.exercise),
    }
  }

  /** Retorna o aviso (no máximo 1 por vez, intervalo mínimo de 1,5 s). */
  private tryCue(text: string, key: string, t: number): string | null {
    if (t - this.lastCueAt < CUE_MIN_INTERVAL_MS) return null
    const last = this.cueKeyAt[key] ?? -Infinity
    if (t - last < CUE_SAME_KEY_MS) return null
    this.lastCueAt = t
    this.cueKeyAt[key] = t
    this.cue = text
    return text
  }

  private finishRep(t: number): RepEvaluation | null {
    if (this.buffer.length < 3 || t - this.repStartT < 350) {
      this.resetBuffer()
      return null
    }
    const ctx = makeContext(this.buffer, this.peakIndex, this.exercise, true)
    const rep = evaluateRep(this.exercise, ctx, this.reps.length + 1)
    this.reps.push(rep)
    this.lastRep = rep
    this.justFinished = rep
    this.resetBuffer()
    this.phaseHoldUntil = t + 1200
    if (rep.score >= 85 && rep.errorIds.length === 0) {
      this.tryCue('boa', 'good', t)
    }
    return rep
  }

  private resetBuffer(): void {
    this.buffer = []
    this.peakIndex = 0
    this.repMinKnee = 180
    this.repMaxBar = 0
    this.startBar = 0
  }

  feed(m: FrameMetrics): EngineUpdate {
    const t = m.t
    this.cue = null
    this.justFinished = null
    const sample: RepSample = { t, m }

    if (!m.quality.ok) {
      // Sem corpo inteiro no quadro: não mede, e descarta repetição em andamento longa.
      if (this.buffer.length > 0 && t - this.lastGoodT > 1500) {
        this.resetBuffer()
        this.mode = this.restMode()
      }
      return this.update(m, null)
    }
    this.lastGoodT = t
    pushCapped(this.preroll, sample, PREROLL)
    const height = isKneeExercise(this.exercise) ? m.hipHeight : m.barHeight
    this.spark.push(height)
    if (this.spark.length > 140) this.spark.shift()

    let newRep: RepEvaluation | null = null
    let cue: string | null = null

    if (isKneeExercise(this.exercise)) cue = this.feedSquat(m, sample)
    else if (isHingeExercise(this.exercise)) cue = this.feedPress(m, sample, 'deadlift')
    else if (this.exercise === 'pushpress') cue = this.feedPress(m, sample, 'pushpress')
    else cue = this.feedArm(m, sample)

    newRep = this.justFinished
    if (newRep) this.phaseHoldUntil = t + 1200
    if (t > this.phaseHoldUntil && this.phaseIndex === this.spec.phases.length - 1) {
      this.phaseIndex = 0
    }
    return this.update(m, cue, newRep)
  }

  private feedSquat(m: FrameMetrics, sample: RepSample): string | null {
    let cue: string | null = null
    if (this.mode === 'idle') {
      this.phaseIndex = 0
      if (m.kneeAngle < 152) {
        this.mode = 'down'
        this.buffer = [...this.preroll]
        this.repStartT = sample.t
        this.repMinKnee = 180
        this.peakIndex = this.buffer.length - 1
        this.buffer.forEach((s, i) => {
          if (s.m.kneeAngle < this.repMinKnee) {
            this.repMinKnee = s.m.kneeAngle
            this.peakIndex = i
          }
        })
        this.phaseIndex = 1
      }
      return null
    }

    this.buffer.push(sample)
    if (this.mode === 'down') {
      if (m.kneeAngle < this.repMinKnee) {
        this.repMinKnee = m.kneeAngle
        this.peakIndex = this.buffer.length - 1
      }
      this.phaseIndex = 1
      if (m.kneeAngle <= 118) this.phaseIndex = 2
      if (this.repMinKnee <= 145 && m.kneeAngle > this.repMinKnee + 6 && sample.t - this.repStartT > 300) {
        this.mode = 'up'
        this.phaseIndex = 3
        // Aviso na virada do fundo: é aqui que o erro de profundidade aparece.
        if (this.repMinKnee > 115) {
          cue = this.tryCue('desce mais', 'depth', sample.t)
        }
      }
      if (cue === null && sample.t - this.repStartT < 650 && m.kneeAngle < 128) {
        cue = this.tryCue('mais devagar', 'tempo', sample.t)
      }
      if (cue === null && this.repMinKnee <= 145) {
        cue = this.depthCues(m, sample.t)
      }
      return cue
    }

    // subida
    this.phaseIndex = 3
    cue = this.depthCues(m, sample.t)
    if (m.kneeAngle >= 158) {
      this.mode = 'idle'
      this.phaseIndex = 4
      this.finishRep(sample.t)
      this.repMinKnee = 180
    }
    return cue
  }

  private depthCues(m: FrameMetrics, t: number): string | null {
    if (this.repMinKnee > 145) return null
    let cue: string | null = null
    if (m.torsoLean > 45) cue = this.tryCue('levanta o peito', 'torso', t)
    if (!cue && m.hipBack < 0.03) cue = this.tryCue('quadril para trás', 'hip', t)
    if (!cue && m.kneeOverToe > 0.7) cue = this.tryCue('joelho sobre o pé', 'knee', t)
    return cue
  }

  /**
   * Detector para levantamento terra e push press: encontra o ponto baixo
   * (barra no chão / barra no rack) e conta a repetição quando a barra volta.
   * A referência de baixo é recalculada continuamente, então funciona com
   * pessoas de tamanhos e enquadramentos diferentes.
   */
  private feedPress(m: FrameMetrics, sample: RepSample, exercise: 'deadlift' | 'pushpress'): string | null {
    const isDeadlift = exercise === 'deadlift'
    const ref = isDeadlift ? this.floorRef : this.rackRef
    const baseline = Number.isFinite(ref) ? ref : m.barHeight
    const height = m.barHeight

    if (this.mode === 'floor' || this.mode === 'rack') {
      if (isDeadlift) this.floorRef = Math.min(baseline, height)
      // No push press a referência é a altura do rack, não o fundo do dip
      // nem a barra subindo. Só atualiza perto do rack.
      else if (height <= baseline + 0.08) this.rackRef = Math.max(baseline, height)
      this.phaseIndex = 0
      if (!isDeadlift && m.kneeAngle < 160) this.phaseIndex = 1
      if (height > baseline + (isDeadlift ? 0.15 : 0.2)) {
        this.mode = 'pull'
        this.buffer = [...this.preroll]
        this.repStartT = sample.t
        this.startBar = height
        this.repMinKnee = m.kneeAngle
        this.repMaxBar = height
        this.peakIndex = this.buffer.length - 1
        this.buffer.forEach((s, i) => {
          if (s.m.barHeight > this.repMaxBar) {
            this.repMaxBar = s.m.barHeight
            this.peakIndex = i
          }
          if (s.m.kneeAngle < this.repMinKnee) this.repMinKnee = s.m.kneeAngle
        })
        this.phaseIndex = isDeadlift ? 1 : 2
      }
      return null
    }

    this.buffer.push(sample)
    if (m.kneeAngle < this.repMinKnee) this.repMinKnee = m.kneeAngle
    if (height > this.repMaxBar) {
      this.repMaxBar = height
      // mantém o índice do topo (travamento) para a avaliação
      this.peakIndex = this.buffer.length - 1
    }

    if (this.mode === 'pull') {
      this.phaseIndex = isDeadlift ? 1 : 2
      if (height >= this.startBar + 0.22 || height >= baseline + 0.3) {
        this.mode = 'lockout'
        this.phaseIndex = isDeadlift ? 2 : 3
      } else if (height < baseline + (isDeadlift ? 0.05 : 0.12) && this.buffer.length > 6) {
        // voltou sem travar: não conta repetição
        this.resetBuffer()
        this.mode = isDeadlift ? 'floor' : 'rack'
        return null
      }
      return this.pressCue(m, sample.t, exercise, false)
    }

    if (this.mode === 'lockout' || this.mode === 'top') {
      this.mode = 'lockout'
      this.phaseIndex = isDeadlift ? 2 : 3
      if (height < this.repMaxBar - 0.1) this.mode = 'lower'
      return this.pressCue(m, sample.t, exercise, this.mode === 'lockout')
    }

    // descida
    this.phaseIndex = isDeadlift ? 3 : 4
    if (height <= baseline + (isDeadlift ? 0.06 : 0.1)) {
      this.mode = isDeadlift ? 'floor' : 'rack'
      this.finishRep(sample.t)
      this.resetBuffer()
      return null
    }
    return this.pressCue(m, sample.t, exercise, false)
  }

  private pressCue(m: FrameMetrics, t: number, exercise: 'deadlift' | 'pushpress', atTop: boolean): string | null {
    if (this.exercise === 'kettlebellswing') {
      if (m.hipAngle > 145) return this.tryCue('joga o quadril para trás', 'hinge', t)
      if (m.torsoLean > 55) return this.tryCue('levanta o peito', 'back', t)
      if (atTop && (m.hipAngle < 165 || m.torsoLean > 22)) return this.tryCue('estica o quadril', 'drive', t)
      if (atTop && m.elbowAngle < 150) return this.tryCue('estica o braço', 'arms', t)
      return null
    }
    if (exercise === 'deadlift') {
      const progress = Math.max(0, m.barHeight - this.startBar)
      if (progress < 0.18) {
        if (m.torsoLean > 58) return this.tryCue('levanta o peito', 'back', t)
        if (m.hipAngle > 152) return this.tryCue('quadril para trás', 'hip', t)
      }
      if (Math.abs(m.wristOverMidfoot) > 0.14) return this.tryCue('barra perto do corpo', 'path', t)
      if (atTop && m.hipAngle < 165) return this.tryCue('estica o quadril', 'lockout', t)
      return null
    }

    // push press
    if (this.mode === 'pull' || this.mode === 'drive') {
      if (this.repMinKnee > 162) return this.tryCue('desce o dip', 'dip', t)
      if (m.elbowAngle > 150 && m.kneeAngle < this.repMinKnee + 35) return this.tryCue('usa a perna', 'drive', t)
    }
    if (atTop || this.mode === 'lockout') {
      if (m.elbowAngle < 158) return this.tryCue('estica o braço', 'lockout', t)
      if (Math.abs(m.wristOverShoulder) > 0.3) return this.tryCue('braço na vertical', 'vertical', t)
      if (m.torsoLean > 28) return this.tryCue('não joga o tronco', 'torso', t)
    }
    return null
  }

  /**
   * Detector dos exercícios com halteres. Usa um progresso de 0 a 1 que sobe
   * na subida e desce na volta. A rep conta quando o braço volta à saída.
   */
  private feedArm(m: FrameMetrics, sample: RepSample): string | null {
    const p = armProgress(this.exercise, m)

    if (this.mode !== 'lift' && this.mode !== 'top' && this.mode !== 'return') {
      this.mode = 'start'
      this.phaseIndex = 0
      if (p > 0.2) {
        this.mode = 'lift'
        this.buffer = [...this.preroll]
        this.repStartT = sample.t
        this.peakIndex = this.buffer.length - 1
        this.phaseIndex = 1
      }
      return null
    }

    this.buffer.push(sample)
    const peakP = armProgress(this.exercise, this.buffer[this.peakIndex].m)
    if (p > peakP) this.peakIndex = this.buffer.length - 1

    if (this.mode === 'lift') {
      this.phaseIndex = 1
      if (p >= 0.85) {
        this.mode = 'top'
        this.phaseIndex = 2
        return this.armCue(m, sample.t, true)
      }
      if (p < 0.15 && this.buffer.length > 6) {
        // voltou sem chegar ao topo: não conta repetição
        this.resetBuffer()
        this.mode = 'start'
      }
      return this.armCue(m, sample.t, false)
    }

    if (this.mode === 'top') {
      this.phaseIndex = 2
      if (p < 0.7) {
        this.mode = 'return'
        this.phaseIndex = 3
      }
      return this.armCue(m, sample.t, true)
    }

    // descida
    this.phaseIndex = 3
    const cue = this.armCue(m, sample.t, false)
    if (p <= this.armBottomP()) {
      this.finishRep(sample.t)
      this.mode = 'start'
    }
    return cue
  }

  /** Progresso em que o braço conta como de volta à posição de saída. */
  private armBottomP(): number {
    if (this.exercise === 'curl' || this.exercise === 'hammercurl') return 0.06
    if (this.exercise === 'lateralraise' || this.exercise === 'frontraise') return 0.15
    if (this.exercise === 'uprightrow') return 0.08
    if (this.exercise === 'pushup' || this.exercise === 'abdominal') return 0.1
    return 0.1
  }

  private armCue(m: FrameMetrics, t: number, atTop: boolean): string | null {
    if (this.exercise === 'curl' || this.exercise === 'hammercurl') {
      if (m.torsoLean > 20) return this.tryCue('levanta o peito', 'torso', t)
      if (Math.abs(m.elbowOverShoulder) > 0.4) return this.tryCue('cotovelo parado', 'elbow', t)
      if (atTop && m.elbowAngle > 72) return this.tryCue('encolhe mais o braço', 'range', t)
      return null
    }
    if (this.exercise === 'lateralraise' || this.exercise === 'frontraise') {
      if (m.torsoLean > 18) return this.tryCue('tronco firme', 'torso', t)
      if (atTop && m.armElevation > 108) return this.tryCue('sobe até o ombro', 'height', t)
      if (this.exercise === 'frontraise') {
        if (atTop && m.wristOverShoulder < 0.2) return this.tryCue('sobe pela frente', 'forward', t)
      } else if (atTop && m.armElevation < 35) {
        return this.tryCue('não passa do ombro', 'above', t)
      }
      return null
    }
    if (this.exercise === 'uprightrow') {
      if (m.torsoLean > 18) return this.tryCue('tronco firme', 'torso', t)
      if (atTop && Math.abs(m.wristOverShoulder) > 0.4) return this.tryCue('halter perto do corpo', 'close', t)
      if (atTop && m.wristAboveShoulder > 0.45) return this.tryCue('puxa até o peito', 'height', t)
      return null
    }
    if (this.exercise === 'overheadtriceps') {
      if (m.torsoLean > 18) return this.tryCue('tronco firme', 'torso', t)
      if (Math.abs(m.elbowOverShoulder) > 0.5) return this.tryCue('cotovelo parado', 'elbow', t)
      if (atTop && m.elbowAngle < 158) return this.tryCue('estica o braço', 'lockout', t)
      return null
    }
    if (this.exercise === 'militarypress') {
      if (m.torsoLean > 18) return this.tryCue('não joga o tronco', 'torso', t)
      if (m.kneeAngle < 158) return this.tryCue('não dobra a perna', 'knee', t)
      if (atTop && m.wristAboveShoulder < 1) return this.tryCue('estica o braço', 'lockout', t)
      if (atTop && Math.abs(m.wristOverShoulder) > 0.3) return this.tryCue('braço na vertical', 'vertical', t)
      return null
    }
    if (m.torsoLean > 22) return this.tryCue('não joga o tronco', 'torso', t)
    if (atTop && m.wristAboveShoulder < 1) return this.tryCue('estica o braço', 'lockout', t)
    if (atTop && Math.abs(m.wristOverShoulder) > 0.35) return this.tryCue('braço na vertical', 'vertical', t)
    return null
  }

  private update(m: FrameMetrics, cue: string | null, newRep: RepEvaluation | null = null): EngineUpdate {
    const active = this.provisional(false)
    const base = isHingeExercise(this.exercise) ? this.floorRef : this.rackRef
    const top = Number.isFinite(base) && this.repMaxBar > base + 0.05 ? this.repMaxBar : base + 0.3
    const progress =
      isKneeExercise(this.exercise)
        ? clamp((152 - m.kneeAngle) / 62, 0, 1)
        : isArmExercise(this.exercise) || isFloorExercise(this.exercise)
          ? this.buffer.length > 0
            ? armProgress(this.exercise, m)
            : 0
          : Number.isFinite(base)
            ? clamp((m.barHeight - base) / Math.max(0.05, top - base), 0, 1)
            : 0
    const last = this.lastRep
    const checks = active?.checks ?? last?.checks ?? []
    const score = active ? active.score : (last?.score ?? null)
    return {
      phaseIndex: this.phaseIndex,
      repCount: this.reps.length,
      active: this.buffer.length > 0,
      checks,
      score,
      lastRep: last,
      activeTimings: this.activeTimings(),
      cue,
      metrics: m,
      spark: [...this.spark],
      newRep,
      progress: active ? progress : 0,
    }
  }

  /** Detecta "queda de qualidade" e retorna a mensagem para a tela. */
  static qualityMessage(m: FrameMetrics | null): string | null {
    return m?.quality.message ?? null
  }

}
