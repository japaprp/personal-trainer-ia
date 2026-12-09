import { clamp, round } from './geometry'
import type { CheckResult, CheckStatus, ExerciseId, RepEvaluation, RepSample } from './types'

/**
 * Critérios de cada exercício. Cada verificação tem um peso; a soma dos pesos
 * é 100. Erro desconta o peso inteiro, "no limite" desconta metade.
 * As faixas foram escolhidas a partir de referências de treino de força e são
 * medidas na projeção 2D da câmera (vista de lado/três quartos).
 */

export interface CheckSpec {
  id: string
  label: string
  weight: number
  /** referência do critério, usada no relatório */
  reference: string
  /** aviso falado quando a verificação está em erro */
  cue: string
}

export interface ExerciseSpec {
  id: ExerciseId
  name: string
  tagline: string
  howTo: string
  /** fases do movimento, na ordem */
  phases: string[]
  checks: CheckSpec[]
  /** ponto do corpo usado no mini gráfico de altura */
  tracked: 'hip' | 'wrist'
}

export interface RepContext {
  samples: RepSample[]
  start: RepSample
  /** ponto mais baixo (agachamento) ou travamento (terra e push press) */
  peak: RepSample
  end: RepSample
  loweringS: number
  raisingS: number
  peakSpeed: number
  final: boolean
}

export interface CheckOutcome {
  id: string
  status: CheckStatus
  value: string
}

export const EXERCISES: Record<ExerciseId, ExerciseSpec> = {
  squat: {
    id: 'squat',
    name: 'Agachamento',
    tagline: 'Força de pernas · profundidade e tronco',
    howTo: 'Fique de lado para o celular, pés na largura dos ombros. Desça até a coxa passar da paralela e suba.',
    phases: ['EM PÉ', 'DESCIDA', 'FUNDO', 'SUBIDA', 'TRAVADO'],
    tracked: 'hip',
    checks: [
      {
        id: 'depth',
        label: 'Profundidade',
        weight: 30,
        reference: 'Joelho ≤ 85° no ponto mais baixo (quadril na linha do joelho ou abaixo). Ref.: padrão de agachamento livre.',
        cue: 'desce mais',
      },
      {
        id: 'torso',
        label: 'Tronco',
        weight: 20,
        reference: 'Tronco ≤ 40° da vertical no fundo. Ref.: agachamento com barra alta, Schoenfeld 2010.',
        cue: 'levanta o peito',
      },
      {
        id: 'hipBack',
        label: 'Quadril para trás',
        weight: 15,
        reference: 'Quadril ≥ 8% da perna atrás do tornozelo no fundo. Ref.: sentar entre os pés.',
        cue: 'quadril para trás',
      },
      {
        id: 'kneeTrack',
        label: 'Joelho sobre o pé',
        weight: 10,
        reference: 'Joelho de 0 a 60% da canela à frente do tornozelo. Ref.: joelho acompanha o pé, sem colapsar.',
        cue: 'joelho sobre o pé',
      },
      {
        id: 'tempo',
        label: 'Tempo de descida',
        weight: 15,
        reference: 'Descida entre 0,8 e 3,0 s. Ref.: fase excêntrica controlada, ACSM (~2 s).',
        cue: 'mais devagar',
      },
      {
        id: 'lockout',
        label: 'Travamento no topo',
        weight: 10,
        reference: 'Joelho ≥ 160° ao final da repetição. Ref.: extensão completa no topo.',
        cue: 'estica a perna',
      },
    ],
  },
  deadlift: {
    id: 'deadlift',
    name: 'Levantamento terra',
    tagline: 'Cadeia posterior · coluna e travamento',
    howTo: 'Fique de lado para o celular, barra sobre o meio do pé. Empurre o chão e termine com o quadril estendido.',
    phases: ['CHÃO', 'PUXADA', 'TRAVAMENTO', 'DESCIDA'],
    tracked: 'wrist',
    checks: [
      {
        id: 'hipStart',
        label: 'Saída do chão',
        weight: 20,
        reference: 'Quadril ≤ 140° na saída (quadril entre joelho e ombro). Ref.: técnica de terra, NSCA.',
        cue: 'quadril para trás',
      },
      {
        id: 'back',
        label: 'Coluna neutra',
        weight: 20,
        reference: 'Tronco ≤ 50° da vertical na saída, sem arredondar. Ref.: terra convencional.',
        cue: 'levanta o peito',
      },
      {
        id: 'barPath',
        label: 'Trajetória da barra',
        weight: 20,
        reference: 'Punho a no máximo 10% da perna do meio do pé durante a puxada. Ref.: barra sobre o meio do pé.',
        cue: 'barra perto do corpo',
      },
      {
        id: 'lockout',
        label: 'Travamento',
        weight: 20,
        reference: 'Quadril ≥ 165° no topo, tronco ≤ 18°. Ref.: extensão completa do quadril.',
        cue: 'estica o quadril',
      },
      {
        id: 'barClose',
        label: 'Barra junto ao corpo',
        weight: 10,
        reference: 'Punho a no máximo 35% do braço à frente do ombro. Ref.: barra raspando a perna.',
        cue: 'barra perto do corpo',
      },
      {
        id: 'tempo',
        label: 'Tempo de puxada',
        weight: 10,
        reference: 'Puxada entre 0,4 e 1,6 s. Ref.: intenção de velocidade no terra.',
        cue: 'puxa mais forte',
      },
    ],
  },
  pushpress: {
    id: 'pushpress',
    name: 'Push press',
    tagline: 'Potência · pernas, braço e tronco',
    howTo: 'Fique de lado para o celular, barra nos ombros. Faça um dip curto, empurre o chão e trave o braço acima da cabeça.',
    phases: ['RACK', 'DIP', 'IMPULSO', 'TRAVAMENTO', 'DESCIDA'],
    tracked: 'wrist',
    checks: [
      {
        id: 'dip',
        label: 'Dip',
        weight: 20,
        reference: 'Joelho entre 120° e 155° no ponto baixo do dip. Ref.: dip curto de 10–15 cm.',
        cue: 'desce mais no dip',
      },
      {
        id: 'legDrive',
        label: 'Impulso das pernas',
        weight: 20,
        reference: 'Cotovelo ≤ 120° quando as pernas estendem. Ref.: pernas iniciam o movimento.',
        cue: 'usa a perna',
      },
      {
        id: 'lockout',
        label: 'Travamento do braço',
        weight: 30,
        reference: 'Cotovelo ≥ 170° no topo. Ref.: braço estendido acima da cabeça.',
        cue: 'estica o braço',
      },
      {
        id: 'vertical',
        label: 'Braço na vertical',
        weight: 15,
        reference: 'Punho a no máximo 25% do braço à frente do ombro no topo. Ref.: braço na linha do ombro.',
        cue: 'braço na vertical',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 15,
        reference: 'Tronco ≤ 15° da vertical no topo, sem arquear a lombar. Ref.: sem hiperextensão.',
        cue: 'não joga o tronco',
      },
    ],
  },
}

function statusFor(v: number, okMax: number, warnMax: number): CheckStatus {
  if (v <= okMax) return 'ok'
  if (v <= warnMax) return 'warn'
  return 'error'
}

function deg(v: number): string {
  return `${Math.round(v)}°`
}

function pct(v: number): string {
  return `${Math.round(v * 100)}%`
}

function outcome(id: string, status: CheckStatus, value: string): CheckOutcome {
  return { id, status, value }
}

/**
 * Agachamento — faixas medidas na projeção 2D (vista de lado):
 * - Profundidade: joelho ≤ 85° é ok; ≤ 102° é limite; acima é erro.
 *   Ref.: coxa na horizontal ou abaixo (padrão de agachamento livre).
 * - Tronco: ≤ 40° da vertical é ok; ≤ 52° é limite. Ref.: barra alta, Schoenfeld 2010.
 * - Quadril para trás: ≥ 8% da perna atrás do tornozelo é ok; ≥ 0 é limite.
 * - Joelho sobre o pé: entre -10% e 60% da canela é ok; até 80% é limite.
 * - Tempo de descida: 0,8–3,0 s ok; 0,5–4,5 s limite. Ref.: excêntrica ~2 s, ACSM.
 * - Travamento: joelho ≥ 160° no fim é ok; ≥ 148° é limite.
 */
function squatChecks(ctx: RepContext): CheckOutcome[] {
  const minKnee = Math.min(...ctx.samples.map((s) => s.m.kneeAngle))
  const atBottom = ctx.peak.m
  const hasDepth = minKnee <= 140

  const depth: CheckStatus = minKnee <= 85 ? 'ok' : minKnee <= 102 ? 'warn' : 'error'
  const torso: CheckStatus = !hasDepth && !ctx.final ? 'pending' : statusFor(atBottom.torsoLean, 40, 52)
  const hipBack: CheckStatus = !hasDepth && !ctx.final ? 'pending' : atBottom.hipBack >= 0.08 ? 'ok' : atBottom.hipBack >= 0 ? 'warn' : 'error'
  const kneeTrack: CheckStatus =
    !hasDepth && !ctx.final
      ? 'pending'
      : atBottom.kneeOverToe >= -0.1 && atBottom.kneeOverToe <= 0.6
        ? 'ok'
        : atBottom.kneeOverToe <= 0.8
          ? 'warn'
          : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : ctx.loweringS >= 0.8 && ctx.loweringS <= 3 ? 'ok' : ctx.loweringS >= 0.5 && ctx.loweringS <= 4.5 ? 'warn' : 'error'
  const lockout: CheckStatus = !ctx.final ? 'pending' : ctx.end.m.kneeAngle >= 160 ? 'ok' : ctx.end.m.kneeAngle >= 148 ? 'warn' : 'error'

  return [
    outcome('depth', depth, deg(minKnee)),
    outcome('torso', torso, deg(atBottom.torsoLean)),
    outcome('hipBack', hipBack, pct(atBottom.hipBack)),
    outcome('kneeTrack', kneeTrack, pct(atBottom.kneeOverToe)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
    outcome('lockout', lockout, deg(ctx.end.m.kneeAngle)),
  ]
}

/**
 * Levantamento terra — faixas:
 * - Saída: quadril entre 35° e 140° na saída é ok; até 150° é limite.
 *   Ref.: quadril entre joelho e ombro (NSCA).
 * - Coluna: tronco ≤ 50° da vertical na saída é ok; ≤ 62° é limite.
 * - Trajetória: punho a ≤ 10% da perna do meio do pé é ok; ≤ 18% é limite.
 * - Travamento: quadril ≥ 165° e tronco ≤ 18° no topo é ok; ≥ 158° é limite.
 * - Barra junto: punho a ≤ 35% do braço à frente do ombro é ok; ≤ 60% é limite.
 * - Tempo de puxada: 0,4–1,6 s ok; 0,3–2,5 s limite. Ref.: intenção de velocidade.
 */
function deadliftChecks(ctx: RepContext): CheckOutcome[] {
  const start = ctx.start.m
  const peak = ctx.peak.m
  // Só a fase de puxada conta para trajetória: do chão até o travamento.
  const pull = ctx.samples.filter((s) => s.t <= ctx.peak.t)
  const maxBarDeviation = Math.max(...pull.map((s) => Math.abs(s.m.wristOverMidfoot)))
  const maxArmForward = Math.max(...pull.map((s) => Math.abs(s.m.wristOverShoulder)))
  const reachedTop = peak.barHeight >= start.barHeight + 0.15

  const hipStart: CheckStatus = start.hipAngle >= 35 && start.hipAngle <= 140 ? 'ok' : start.hipAngle <= 150 ? 'warn' : 'error'
  const back: CheckStatus = statusFor(start.torsoLean, 50, 62)
  const barPath: CheckStatus = maxBarDeviation <= 0.1 ? 'ok' : maxBarDeviation <= 0.18 ? 'warn' : 'error'
  const lockout: CheckStatus =
    !ctx.final && !reachedTop
      ? 'pending'
      : peak.hipAngle >= 165 && peak.torsoLean <= 18
        ? 'ok'
        : peak.hipAngle >= 158
          ? 'warn'
          : 'error'
  const barClose: CheckStatus = maxArmForward <= 0.35 ? 'ok' : maxArmForward <= 0.6 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : ctx.loweringS >= 0.4 && ctx.loweringS <= 1.6 ? 'ok' : ctx.loweringS >= 0.3 && ctx.loweringS <= 2.5 ? 'warn' : 'error'

  return [
    outcome('hipStart', hipStart, deg(start.hipAngle)),
    outcome('back', back, deg(start.torsoLean)),
    outcome('barPath', barPath, pct(maxBarDeviation)),
    outcome('lockout', lockout, `${deg(peak.hipAngle)} / ${deg(peak.torsoLean)}`),
    outcome('barClose', barClose, pct(maxArmForward)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Push press — faixas:
 * - Dip: joelho entre 120° e 155° é ok; 110–162° é limite; fora disso é erro.
 *   Ref.: dip curto de 10–15 cm.
 * - Impulso: cotovelo ≤ 120° quando as pernas estendem é ok; ≤ 150° é limite.
 *   Ref.: pernas iniciam o movimento.
 * - Travamento: cotovelo ≥ 170° é ok; ≥ 160° é limite.
 * - Vertical: punho a ≤ 25% do braço à frente do ombro é ok; ≤ 45% é limite.
 * - Tronco: ≤ 15° da vertical no topo é ok; ≤ 25° é limite.
 */
function pushPressChecks(ctx: RepContext): CheckOutcome[] {
  const minKnee = Math.min(...ctx.samples.map((s) => s.m.kneeAngle))
  const peak = ctx.peak.m
  const minElbow = Math.min(...ctx.samples.map((s) => s.m.elbowAngle))

  // Impulso: avalia o cotovelo no frame em que o joelho volta a estender.
  const kneeMinIndex = ctx.samples.reduce((best, s, i, arr) => (s.m.kneeAngle < arr[best].m.kneeAngle ? i : best), 0)
  let driveSample = ctx.peak
  for (let i = kneeMinIndex; i < ctx.samples.length; i++) {
    if (ctx.samples[i].m.kneeAngle >= minKnee + 25) {
      driveSample = ctx.samples[i]
      break
    }
  }

  const dip: CheckStatus = !ctx.final && minKnee > 165 ? 'pending' : minKnee >= 120 && minKnee <= 155 ? 'ok' : minKnee >= 110 && minKnee <= 162 ? 'warn' : 'error'
  const legDrive: CheckStatus = driveSample.m.elbowAngle <= 120 ? 'ok' : driveSample.m.elbowAngle <= 150 ? 'warn' : 'error'
  const lockout: CheckStatus = !ctx.final && peak.armElevation > 45 ? 'pending' : peak.elbowAngle >= 170 ? 'ok' : peak.elbowAngle >= 160 ? 'warn' : 'error'
  const vertical: CheckStatus = Math.abs(peak.wristOverShoulder) <= 0.25 ? 'ok' : Math.abs(peak.wristOverShoulder) <= 0.45 ? 'warn' : 'error'
  const torso: CheckStatus = peak.torsoLean <= 15 ? 'ok' : peak.torsoLean <= 25 ? 'warn' : 'error'

  return [
    outcome('dip', dip, deg(minKnee)),
    outcome('legDrive', legDrive, `${deg(driveSample.m.elbowAngle)} (${round(minElbow)}° mín.)`),
    outcome('lockout', lockout, deg(peak.elbowAngle)),
    outcome('vertical', vertical, pct(Math.abs(peak.wristOverShoulder))),
    outcome('torso', torso, deg(peak.torsoLean)),
  ]
}

const EVALUATORS: Record<ExerciseId, (ctx: RepContext) => CheckOutcome[]> = {
  squat: squatChecks,
  deadlift: deadliftChecks,
  pushpress: pushPressChecks,
}

export function scoreFromChecks(checks: CheckResult[], spec: ExerciseSpec): number {
  let lost = 0
  for (const check of checks) {
    const def = spec.checks.find((c) => c.id === check.id)
    if (!def) continue
    if (check.status === 'error') lost += def.weight
    else if (check.status === 'warn' || check.status === 'pending') lost += def.weight * 0.5
  }
  return clamp(Math.round(100 - lost), 0, 100)
}

/** Avalia uma repetição (ou a repetição em andamento, com final = false). */
export function evaluateRep(
  exercise: ExerciseId,
  ctx: RepContext,
  index: number,
): RepEvaluation {
  const spec = EXERCISES[exercise]
  const outcomes = EVALUATORS[exercise](ctx)
  const checks: CheckResult[] = spec.checks.map((def) => {
    const found = outcomes.find((o) => o.id === def.id)
    return {
      id: def.id,
      label: def.label,
      value: found?.value ?? '—',
      status: found?.status ?? 'pending',
      reference: def.reference,
    }
  })
  const score = scoreFromChecks(checks, spec)
  return {
    index,
    startT: ctx.start.t,
    endT: ctx.end.t,
    durationS: (ctx.end.t - ctx.start.t) / 1000,
    loweringS: ctx.loweringS,
    raisingS: ctx.raisingS,
    peakSpeed: ctx.peakSpeed,
    minKneeAngle: Math.min(...ctx.samples.map((s) => s.m.kneeAngle)),
    maxTorsoLean: Math.max(...ctx.samples.map((s) => s.m.torsoLean)),
    checks,
    score,
    errorIds: checks.filter((c) => c.status === 'error').map((c) => c.id),
    warnIds: checks.filter((c) => c.status === 'warn').map((c) => c.id),
  }
}

export function variantOf(exercise: ExerciseId, reps: RepEvaluation[]): string {
  if (reps.length === 0) return '—'
  const avg = (fn: (r: RepEvaluation) => number) => reps.reduce((s, r) => s + fn(r), 0) / reps.length
  if (exercise === 'squat') {
    const depth = avg((r) => r.minKneeAngle)
    if (depth <= 85) return 'Agachamento completo (abaixo da paralela)'
    if (depth <= 102) return 'Agachamento na paralela'
    return 'Agachamento parcial'
  }
  if (exercise === 'deadlift') {
    // Quadril mais alto e tronco mais inclinado indicam variação com pernas estendidas.
    const torso = avg((r) => {
      const c = r.checks.find((x) => x.id === 'back')
      return c ? parseFloat(c.value) : 0
    })
    const hip = avg((r) => {
      const c = r.checks.find((x) => x.id === 'hipStart')
      return c ? parseFloat(c.value) : 0
    })
    if (hip >= 155 && torso >= 45) return 'Terra com pernas estendidas (estilo stiff)'
    return 'Levantamento terra convencional'
  }
  const minKnee = avg((r) => r.minKneeAngle)
  if (minKnee >= 165) return 'Desenvolvimento sem impulso (não é push press)'
  if (minKnee >= 140) return 'Push press com dip curto'
  return 'Push press com dip completo'
}
