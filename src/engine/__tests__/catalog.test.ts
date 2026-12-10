import { describe, expect, it } from 'vitest'
import { EXERCISES, evaluateRep, type RepContext } from '../exercises'
import type { ExerciseId } from '../types'
import { computeMetrics } from '../metrics'
import type { Landmarks } from '../types'

/**
 * Verifica que todo exercício do catálogo está completo: fases, checagens com
 * peso somando 100, relatório possível e nenhuma avaliação que quebre com um
 * frame parado.
 */
const IDS = Object.keys(EXERCISES) as ExerciseId[]

function still(): RepContext {
  // Pessoa em pé, braços ao lado do corpo, vista de lado.
  const p: number[][] = Array.from({ length: 33 }, () => [0.5, 0.5, 1])
  const put = (i: number, x: number, y: number) => {
    p[i] = [x, y, 1]
  }
  put(0, 0.52, 0.12)
  put(11, 0.5, 0.3)
  put(12, 0.5, 0.3)
  put(13, 0.5, 0.45)
  put(14, 0.5, 0.45)
  put(15, 0.5, 0.62)
  put(16, 0.5, 0.62)
  put(23, 0.5, 0.78)
  put(24, 0.5, 0.78)
  put(25, 0.52, 0.95)
  put(26, 0.52, 0.95)
  put(27, 0.56, 0.97)
  put(28, 0.56, 0.97)
  put(31, 0.58, 0.98)
  put(32, 0.58, 0.98)
  const landmarks: Landmarks = p.map(([x, y, visibility]) => ({ x, y, z: 0, visibility }))
  const m = computeMetrics({ t: 0, landmarks })
  if (!m) throw new Error('métricas nulas')
  return {
    samples: [{ t: 0, m }],
    start: { t: 0, m },
    peak: { t: 0, m },
    end: { t: 1000, m },
    loweringS: 1,
    raisingS: 1,
    peakSpeed: 0.5,
    final: true,
  }
}

describe('catálogo de exercícios', () => {
  it('tem 13 exercícios com fases e pesos somando 100', () => {
    expect(IDS).toHaveLength(13)
    for (const id of IDS) {
      const spec = EXERCISES[id]
      expect(spec.id).toBe(id)
      expect(spec.name.length).toBeGreaterThan(0)
      expect(spec.howTo.length).toBeGreaterThan(0)
      expect(spec.phases.length).toBeGreaterThanOrEqual(4)
      const total = spec.checks.reduce((s, c) => s + c.weight, 0)
      expect(total).toBe(100)
    }
  })

  it('avalia uma repetição de todo exercício sem quebrar', () => {
    for (const id of IDS) {
      const rep = evaluateRep(id, still(), 1)
      expect(rep.checks).toHaveLength(EXERCISES[id].checks.length)
      expect(rep.score).toBeGreaterThanOrEqual(0)
      expect(rep.score).toBeLessThanOrEqual(100)
      expect(rep.checks.every((c) => c.value.length > 0)).toBe(true)
    }
  })
})
