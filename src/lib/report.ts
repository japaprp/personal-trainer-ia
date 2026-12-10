import { EXERCISES, variantOf } from '../engine/exercises'
import { clamp } from '../engine/geometry'
import type { CheckStatus, ExerciseId, RepEvaluation } from '../engine/types'

export interface ReportRow {
  id: string
  label: string
  values: CheckStatus[]
  conclusion: string
}

export interface WorkedItem {
  element: string
  result: string
  reference: string
}

export interface SessionReport {
  id: string
  date: string
  exercise: ExerciseId
  exerciseName: string
  durationS: number
  totalReps: number
  average: number
  bestIndex: number
  worstIndex: number
  variant: string
  avgSpeed: number
  errorRate: number
  topFaultLabel: string | null
  topFaultCount: number
  reps: RepEvaluation[]
  rows: ReportRow[]
  worked: WorkedItem[]
  recommendations: string[]
  verdict: string
}

function checkValue(rep: RepEvaluation, id: string): number | null {
  const c = rep.checks.find((x) => x.id === id)
  if (!c) return null
  const v = parseFloat(c.value.replace(',', '.'))
  return Number.isFinite(v) ? v : null
}

const STATUS_LABEL: Record<CheckStatus, string> = {
  ok: 'ok',
  warn: 'no limite',
  error: 'erro',
  pending: 'aguardando',
}

function conclusionFor(values: CheckStatus[]): string {
  if (values.length === 0) return 'Sem dados'
  const errors = values.filter((v) => v === 'error').length
  const warns = values.filter((v) => v === 'warn').length
  if (errors > 0) return errors === values.length ? 'Erro em todas' : `Erro em ${errors} de ${values.length}`
  if (warns > 0) return `No limite em ${warns} de ${values.length}`
  return 'Consistente'
}

function fmt(v: number, digits = 0): string {
  return v.toFixed(digits).replace('.', ',')
}

interface Fault {
  id: string
  label: string
  count: number
  kind: 'error' | 'warn'
}

function collectFaults(reps: RepEvaluation[], exercise: ExerciseId): Fault[] {
  const spec = EXERCISES[exercise]
  const faults: Fault[] = []
  for (const def of spec.checks) {
    const errors = reps.filter((r) => r.errorIds.includes(def.id)).length
    if (errors > 0) {
      faults.push({ id: def.id, label: def.label, count: errors, kind: 'error' })
      continue
    }
    const warns = reps.filter((r) => r.warnIds.includes(def.id)).length
    if (warns > 0) faults.push({ id: def.id, label: def.label, count: warns, kind: 'warn' })
  }
  return faults.sort((a, b) => b.count - a.count)
}

function recommendationFor(fault: Fault, reps: RepEvaluation[], total: number, exercise: ExerciseId): string {
  const avg = (id: string) => {
    const vals = reps.map((r) => checkValue(r, id)).filter((v): v is number => v !== null)
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0
  }
  const n = fault.count
  const kindWord = fault.kind === 'error' ? 'falhou' : 'ficou no limite'
  switch (fault.id) {
    case 'depth':
      return `Profundidade ${kindWord} em ${n} de ${total} reps (joelho médio de ${fmt(avg('depth'))}°). Faça 3 séries de 8 agachamentos tocando uma caixa na altura do joelho, sem pressa na descida.`
    case 'torso':
      return `Tronco ${kindWord} em ${n} de ${total} reps (máximo de ${fmt(avg('torso'))}°). Faça 3 séries de 8 agachamentos com o peito alto e 3 séries de prancha de 30 s.`
    case 'hipBack':
      return `Quadril ${kindWord} em ${n} de ${total} reps (média de ${fmt(avg('hipBack'))}% da perna atrás do tornozelo). Faça 3 séries de 8 agachamentos sentando em uma caixa baixa atrás de você.`
    case 'kneeTrack':
      return `Joelho ${kindWord} em ${n} de ${total} reps (avanço médio de ${fmt(avg('kneeTrack'))}% da canela). Reduza a carga e faça 3 séries de 8 com um apoio de 2 cm sob os calcanhares.`
    case 'tempo':
      return `Tempo ${kindWord} em ${n} de ${total} reps (média de ${fmt(avg('tempo'), 1)} s). Use um metrônomo em 60 bpm e conte 2 segundos na fase lenta em 3 séries de 6.`
    case 'lockout':
      return exercise === 'dumbbellpress' || exercise === 'militarypress'
        ? `Travamento ${kindWord} em ${n} de ${total} reps (punho médio de ${fmt(avg('lockout'), 2)} braço acima do ombro). Baixe a carga e faça 3 séries de 8 esticando o braço por cima da cabeça.`
        : exercise === 'overheadtriceps'
          ? `Travamento ${kindWord} em ${n} de ${total} reps (cotovelo médio de ${fmt(avg('lockout'))}° no topo). Reduza o peso e faça 3 séries de 10 esticando o braço por completo.`
        : `Travamento ${kindWord} em ${n} de ${total} reps. Termine cada rep em pé, com o quadril estendido, e faça 3 séries de 5 com pausa de 1 s no topo.`
    case 'range':
      return `Amplitude ${kindWord} em ${n} de ${total} reps (cotovelo mínimo de ${fmt(avg('range'))}°). Reduza o peso e faça 3 séries de 8 roscas completas, levando o halter perto do ombro.`
    case 'bottom':
      return `Braço ${kindWord} em ${n} de ${total} reps (cotovelo médio de ${fmt(avg('bottom'))}° no fim). Faça 3 séries de 8 descendo até esticar o braço por completo.`
    case 'elbowFixed':
      return `Cotovelo ${kindWord} em ${n} de ${total} reps (${fmt(avg('elbowFixed'))}% do braço à frente do ombro). Faça 3 séries de 6 com as costas na parede para parar o braço.`
    case 'height':
      return `Altura ${kindWord} em ${n} de ${total} reps (braço médio de ${fmt(avg('height'))}° do ombro). Use menos peso e faça 3 séries de 10 subindo até a linha do ombro.`
    case 'aboveShoulder':
      return `Braço ${kindWord} em ${n} de ${total} reps passou da linha do ombro. Pare na altura do ombro e faça 3 séries de 10 com carga leve.`
    case 'elbow':
      return `Cotovelo ${kindWord} em ${n} de ${total} reps (${fmt(avg('elbow'))}° no topo). Mantenha uma dobra leve e fixa no cotovelo em 3 séries de 10.`
    case 'startDepth':
      if (exercise === 'overheadtriceps') {
        return `Descida ${kindWord} em ${n} de ${total} reps (cotovelo mínimo de ${fmt(avg('startDepth'))}°). Desça o halter atrás da cabeça em 3 séries de 8, sem mexer o cotovelo.`
      }
      if (exercise === 'militarypress') {
        return `Descida ${kindWord} em ${n} de ${total} reps (punho mínimo de ${fmt(avg('startDepth'), 2)} braço acima do ombro). Desça o peso até o ombro em 3 séries de 8.`
      }
      return `Descida ${kindWord} em ${n} de ${total} reps (cotovelo mínimo de ${fmt(avg('startDepth'))}°). Desça o halter até a altura da orelha em 3 séries de 8.`
    case 'forward':
      return `Braço ${kindWord} em ${n} de ${total} reps (punho a ${fmt(avg('forward'))}% do braço à frente do ombro). Suba os halteres pela frente do corpo, na linha do ombro, em 3 séries de 10.`
    case 'close':
      return `Halter ${kindWord} em ${n} de ${total} reps (punho a ${fmt(avg('close'))}% do braço à frente do ombro). Puxe os halteres raspando o tronco, com o cotovelo para o lado, em 3 séries de 10.`
    case 'knee':
      return `Impulso de perna ${kindWord} em ${n} de ${total} reps (joelho mínimo de ${fmt(avg('knee'))}°). Faça 3 séries de 8 em pé, com as pernas esticadas, sem dip.`
    case 'hinge':
      return `Dobradiça ${kindWord} em ${n} de ${total} reps (quadril mínimo de ${fmt(avg('hinge'))}°). Faça 3 séries de 8 empurrando o quadril para trás, com a canela parada.`
    case 'drive':
      return `Travamento ${kindWord} em ${n} de ${total} reps. Termine cada balanço em pé, com o quadril esticado, e faça 3 séries de 8 com pausa de 1 s no alto.`
    case 'swingHeight':
      return `Altura ${kindWord} em ${n} de ${total} reps (subida média de ${fmt(avg('swingHeight'), 2)} perna). Use um peso menor e leve o kettlebell até a altura do peito em 3 séries de 10.`
    case 'arms':
      return `Braço ${kindWord} em ${n} de ${total} reps (cotovelo médio de ${fmt(avg('arms'))}° no topo). Mantenha os braços esticados e deixe o quadril fazer o movimento em 3 séries de 10.`
    case 'hipStart':
      return `Saída do chão ${kindWord} em ${n} de ${total} reps (quadril médio de ${fmt(avg('hipStart'))}°). Faça 3 séries de 5 com pausa de 2 s no chão antes de puxar.`
    case 'back':
      return `Coluna ${kindWord} em ${n} de ${total} reps (tronco médio de ${fmt(avg('back'))}° na saída). Baixe a carga e faça 3 séries de 6 com peito alto e barra encostada na canela.`
    case 'barPath':
      return `Trajetória ${kindWord} em ${n} de ${total} reps (punho a ${fmt(avg('barPath'))}% da perna do meio do pé). Puxe com a barra raspando a canela e o meio do pé fixo no chão.`
    case 'barClose':
      return `Barra ${kindWord} em ${n} de ${total} reps (punho a ${fmt(avg('barClose'))}% do braço à frente do ombro). Mantenha o braço rente ao corpo e os ombros sobre a barra.`
    case 'dip':
      return `Dip ${kindWord} em ${n} de ${total} reps (joelho mínimo de ${fmt(avg('dip'))}°). Faça 3 séries de 5 push press contando o dip: desça 10 cm e já empurre.`
    case 'legDrive':
      return `Impulso ${kindWord} em ${n} de ${total} reps: o braço esticou antes das pernas. Faça 3 séries de 4 com pausa de 1 s no dip e braço ainda dobrado.`
    case 'vertical':
      return `Braço ${kindWord} em ${n} de ${total} reps (punho a ${fmt(avg('vertical'))}% do braço à frente do ombro). Empurre a barra na linha da orelha, sem jogar para frente.`
    default:
      return `${fault.label} ${kindWord} em ${n} de ${total} reps. Repita o movimento devagar em 3 séries de 6 para corrigir.`
  }
}

function workedItems(reps: RepEvaluation[], exercise: ExerciseId): WorkedItem[] {
  const spec = EXERCISES[exercise]
  return spec.checks
    .map((def) => {
      const okCount = reps.filter((r) => r.checks.find((c) => c.id === def.id)?.status === 'ok').length
      return { def, okCount }
    })
    .filter((x) => x.okCount >= Math.ceil(reps.length * 0.7))
    .sort((a, b) => b.okCount - a.okCount)
    .map((x) => ({
      element: x.def.label,
      result: `ok em ${x.okCount} de ${reps.length} reps`,
      reference: x.def.reference,
    }))
}

export function buildReport(exercise: ExerciseId, reps: RepEvaluation[], durationS: number): SessionReport {
  const spec = EXERCISES[exercise]
  const scores = reps.map((r) => r.score)
  const average = scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : 0
  let bestIndex = 0
  let worstIndex = 0
  reps.forEach((r, i) => {
    if (r.score > (reps[bestIndex]?.score ?? -1)) bestIndex = i
    if (r.score < (reps[worstIndex]?.score ?? 101)) worstIndex = i
  })

  const rows: ReportRow[] = spec.checks.map((def) => {
    const values = reps.map(
      (r) => r.checks.find((c) => c.id === def.id)?.status ?? 'pending',
    )
    return {
      id: def.id,
      label: def.label,
      values,
      conclusion: conclusionFor(values),
    }
  })

  const faults = collectFaults(reps, exercise)
  const errorTotal = reps.reduce((s, r) => s + r.errorIds.length, 0)
  const avgSpeed = reps.length ? reps.reduce((s, r) => s + r.peakSpeed, 0) / reps.length : 0

  const recommendations: string[] = []
  for (const fault of faults) {
    if (recommendations.length >= 3) break
    recommendations.push(recommendationFor(fault, reps, reps.length, exercise))
  }

  const tempoValues = reps.map((r) => r.loweringS)
  const tempoRange = tempoValues.length
    ? `${fmt(Math.min(...tempoValues), 1)} a ${fmt(Math.max(...tempoValues), 1)} s`
    : '—'

  if (recommendations.length < 3) {
    if (faults.length === 0) {
      recommendations.push(
        `Nota média ${average} sem erros medidos em ${reps.length} reps. Aumente a carga em 2,5% a 5% na próxima sessão e mantenha o tempo de ${spec.tempoPhase} de ${fmt(tempoValues[0] ?? 0, 1)} s.`,
      )
    }
    recommendations.push(
      `Seus tempos de ${spec.tempoPhase} ficaram entre ${tempoRange}. Escolha um ritmo (por exemplo 2 s) e repita em todas as reps para deixar o movimento igual.`,
    )
    recommendations.push(
      `Velocidade média de pico de ${fmt(avgSpeed, 2)} m/s. Faça 3 séries de 5 com a mesma carga buscando a mesma velocidade em cada rep.`,
    )
  }

  let verdict: string
  if (reps.length === 0) {
    verdict = 'Nenhuma repetição foi medida. Ajuste o enquadramento, a luz e o exercício escolhido.'
  } else if (average >= 85 && errorTotal === 0) {
    verdict = `Série sólida: ${reps.length} reps, média ${average}. Nenhum erro técnico medido. Mantenha o padrão e progrida a carga.`
  } else if (faults.length > 0) {
    verdict = `${reps.length} reps, média ${average}. O ponto principal é ${faults[0].label.toLowerCase()}, que falhou em ${faults[0].count} de ${reps.length} reps. Corrija isso antes de aumentar a carga.`
  } else {
    verdict = `${reps.length} reps, média ${average}. Movimento dentro da faixa aceitável, com pontos no limite. Repita a série buscando mais consistência.`
  }

  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    date: new Date().toISOString(),
    exercise,
    exerciseName: spec.name,
    durationS: Math.round(durationS),
    totalReps: reps.length,
    average,
    bestIndex,
    worstIndex,
    variant: variantOf(exercise, reps),
    avgSpeed: Math.round(avgSpeed * 100) / 100,
    errorRate: reps.length ? Math.round((errorTotal / reps.length) * 10) / 10 : 0,
    topFaultLabel: faults[0]?.label ?? null,
    topFaultCount: faults[0]?.count ?? 0,
    reps,
    rows,
    worked: workedItems(reps, exercise),
    recommendations: recommendations.slice(0, 3),
    verdict,
  }
}

export function scoreTone(score: number): 'good' | 'mid' | 'bad' {
  if (score >= 85) return 'good'
  if (score >= 70) return 'mid'
  return 'bad'
}

export function statusLabel(status: CheckStatus): string {
  return STATUS_LABEL[status]
}

export function clampScore(v: number): number {
  return clamp(Math.round(v), 0, 100)
}
