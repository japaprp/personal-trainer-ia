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
  /** título do mini gráfico de altura */
  sparkLabel: string
  /** fase do movimento medida pelo tempo (mostrada no relatório) */
  tempoPhase: 'descida' | 'subida'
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
    sparkLabel: 'ALTURA DO QUADRIL',
    tempoPhase: 'descida',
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
    sparkLabel: 'ALTURA DA BARRA',
    tempoPhase: 'subida',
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
    sparkLabel: 'ALTURA DA BARRA',
    tempoPhase: 'subida',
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
  curl: {
    id: 'curl',
    name: 'Rosca bíceps',
    tagline: 'Braço · halteres, de pé',
    howTo:
      'Um halter em cada mão, palma para frente. Fique de lado para o celular. Suba só o antebraço, sem balançar o tronco, e desça até esticar o braço.',
    phases: ['BRAÇO ESTICADO', 'SUBIDA', 'ENCOLHIDO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'range',
        label: 'Amplitude',
        weight: 30,
        reference: 'Cotovelo ≤ 60° no topo, com o halter perto do ombro. Ref.: rosca completa, ACSM.',
        cue: 'encolhe mais o braço',
      },
      {
        id: 'bottom',
        label: 'Braço esticado no fim',
        weight: 20,
        reference: 'Cotovelo ≥ 150° no fim da rep. Ref.: amplitude completa para o bíceps.',
        cue: 'desce até esticar',
      },
      {
        id: 'elbowFixed',
        label: 'Cotovelo parado',
        weight: 15,
        reference: 'Cotovelo a no máximo 25% do braço à frente do ombro. Ref.: sem balançar o braço.',
        cue: 'cotovelo parado',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 20,
        reference: 'Tronco ≤ 15° da vertical durante a rep. Ref.: sem usar impulso do corpo.',
        cue: 'levanta o peito',
      },
      {
        id: 'tempo',
        label: 'Tempo de subida',
        weight: 15,
        reference: 'Subida entre 0,6 e 2,5 s. Ref.: fase concêntrica controlada.',
        cue: 'sobe controlado',
      },
    ],
  },
  lateralraise: {
    id: 'lateralraise',
    name: 'Elevação lateral',
    tagline: 'Ombro · halteres, de frente',
    howTo:
      'Fique de frente para o celular, um halter em cada mão ao lado do corpo. Suba os braços para os lados até a linha do ombro e desça devagar.',
    phases: ['BRAÇOS EMBAIXO', 'SUBIDA', 'NA LINHA DO OMBRO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'height',
        label: 'Altura do braço',
        weight: 30,
        reference: 'Braço na horizontal ou logo acima: punho entre 80° e 100° do ombro. Ref.: elevação lateral clássica.',
        cue: 'sobe até o ombro',
      },
      {
        id: 'aboveShoulder',
        label: 'Não passa do ombro',
        weight: 10,
        reference: 'Braço não sobe acima da cabeça (≥ 35° do ombro). Ref.: evitar impacto no ombro.',
        cue: 'não passa do ombro',
      },
      {
        id: 'elbow',
        label: 'Cotovelo leve',
        weight: 20,
        reference: 'Cotovelo entre 130° e 175° no topo. Ref.: leve dobra, sem travar o braço.',
        cue: 'relaxa o cotovelo',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 20,
        reference: 'Tronco ≤ 12° da vertical. Ref.: sem jogar o corpo para trás.',
        cue: 'tronco firme',
      },
      {
        id: 'tempo',
        label: 'Tempo de subida',
        weight: 20,
        reference: 'Subida entre 0,8 e 3,0 s. Ref.: fase concêntrica controlada.',
        cue: 'sobe controlado',
      },
    ],
  },
  dumbbellpress: {
    id: 'dumbbellpress',
    name: 'Desenvolvimento com halteres',
    tagline: 'Ombro · halteres, de pé ou sentado',
    howTo:
      'Fique de frente ou três quartos para o celular, um halter em cada mão na altura da orelha. Empurre para cima até esticar os braços e desça devagar.',
    phases: ['NA ORELHA', 'SUBIDA', 'BRAÇO ESTICADO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'startDepth',
        label: 'Descida completa',
        weight: 25,
        reference: 'Punho até 0,45 braço acima do ombro no ponto baixo (halter na orelha). Ref.: amplitude do desenvolvimento.',
        cue: 'desce mais o halter',
      },
      {
        id: 'lockout',
        label: 'Braço esticado no topo',
        weight: 30,
        reference: 'Punho ≥ 1,15 braço acima do ombro no topo. Ref.: extensão completa sem travar com dor.',
        cue: 'estica o braço',
      },
      {
        id: 'vertical',
        label: 'Braço na vertical',
        weight: 20,
        reference: 'Punho a no máximo 25% do braço à frente do ombro. Ref.: halter sobre o ombro.',
        cue: 'braço na vertical',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 15,
        reference: 'Tronco ≤ 15° da vertical no topo, sem arquear a lombar. Ref.: sem hiperextensão.',
        cue: 'não joga o tronco',
      },
      {
        id: 'tempo',
        label: 'Tempo de subida',
        weight: 10,
        reference: 'Subida entre 0,5 e 2,5 s. Ref.: fase concêntrica controlada.',
        cue: 'sobe controlado',
      },
    ],
  },
  hammercurl: {
    id: 'hammercurl',
    name: 'Rosca martelo',
    tagline: 'Braço · halteres, pegada neutra',
    howTo:
      'Um halter em cada mão, palma virada para dentro (como segurar um martelo). Fique de lado para o celular. Suba o antebraço sem girar o punho e desça até esticar o braço.',
    phases: ['BRAÇO ESTICADO', 'SUBIDA', 'ENCOLHIDO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'range',
        label: 'Amplitude',
        weight: 30,
        reference: 'Cotovelo ≤ 60° no topo, com o halter perto do ombro. Ref.: rosca martelo completa.',
        cue: 'encolhe mais o braço',
      },
      {
        id: 'bottom',
        label: 'Braço esticado no fim',
        weight: 20,
        reference: 'Cotovelo ≥ 150° no fim da rep. Ref.: amplitude completa do braquial.',
        cue: 'desce até esticar',
      },
      {
        id: 'elbowFixed',
        label: 'Cotovelo parado',
        weight: 15,
        reference: 'Cotovelo a no máximo 25% do braço à frente do ombro. Ref.: sem balançar o braço.',
        cue: 'cotovelo parado',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 20,
        reference: 'Tronco ≤ 15° da vertical durante a rep. Ref.: sem impulso do corpo.',
        cue: 'levanta o peito',
      },
      {
        id: 'tempo',
        label: 'Tempo de subida',
        weight: 15,
        reference: 'Subida entre 0,6 e 2,5 s. Ref.: fase concêntrica controlada.',
        cue: 'sobe controlado',
      },
    ],
  },
  frontraise: {
    id: 'frontraise',
    name: 'Elevação frontal',
    tagline: 'Ombro · halteres, à frente do corpo',
    howTo:
      'Fique de lado para o celular, um halter em cada mão na frente das coxas. Suba os braços à frente até a linha do ombro e desça devagar.',
    phases: ['BRAÇOS EMBAIXO', 'SUBIDA', 'NA LINHA DO OMBRO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'height',
        label: 'Altura do braço',
        weight: 30,
        reference: 'Braço na horizontal ou logo acima: elevação do punho entre 80° e 100°. Ref.: elevação frontal clássica.',
        cue: 'sobe até o ombro',
      },
      {
        id: 'forward',
        label: 'Braço à frente',
        weight: 20,
        reference: 'Punho a pelo menos 30% do braço à frente do ombro no topo. Ref.: movimento para a frente, não para o lado.',
        cue: 'sobe pela frente',
      },
      {
        id: 'elbow',
        label: 'Cotovelo leve',
        weight: 20,
        reference: 'Cotovelo entre 140° e 180° no topo. Ref.: leve dobra, sem travar com força.',
        cue: 'relaxa o cotovelo',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 20,
        reference: 'Tronco ≤ 12° da vertical. Ref.: sem jogar o corpo para trás.',
        cue: 'tronco firme',
      },
      {
        id: 'tempo',
        label: 'Tempo de subida',
        weight: 10,
        reference: 'Subida entre 0,8 e 3,0 s. Ref.: fase concêntrica controlada.',
        cue: 'sobe controlado',
      },
    ],
  },
  uprightrow: {
    id: 'uprightrow',
    name: 'Remada alta',
    tagline: 'Ombro e trapézio · halteres, pegada neutra',
    howTo:
      'Fique de lado para o celular, um halter em cada mão na frente das coxas. Puxe os halteres para cima, perto do corpo, até a altura do peito, e desça devagar.',
    phases: ['BRAÇOS EMBAIXO', 'SUBIDA', 'NA ALTURA DO PEITO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'height',
        label: 'Altura da puxada',
        weight: 30,
        reference: 'Punho entre a linha do ombro e 35% do braço acima dela no topo. Ref.: remada alta até o peito.',
        cue: 'puxa até o peito',
      },
      {
        id: 'elbow',
        label: 'Cotovelo alto',
        weight: 20,
        reference: 'Cotovelo entre 70° e 120° no topo, apontando para o lado. Ref.: cotovelo guia o movimento.',
        cue: 'sobe o cotovelo',
      },
      {
        id: 'close',
        label: 'Halter perto do corpo',
        weight: 20,
        reference: 'Punho a no máximo 35% do braço à frente do ombro. Ref.: halteres raspando o tronco.',
        cue: 'halter perto do corpo',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 20,
        reference: 'Tronco ≤ 12° da vertical. Ref.: sem balançar para puxar.',
        cue: 'tronco firme',
      },
      {
        id: 'tempo',
        label: 'Tempo de subida',
        weight: 10,
        reference: 'Subida entre 0,8 e 3,0 s. Ref.: fase concêntrica controlada.',
        cue: 'sobe controlado',
      },
    ],
  },
  overheadtriceps: {
    id: 'overheadtriceps',
    name: 'Tríceps acima da cabeça',
    tagline: 'Braço · halter atrás da cabeça',
    howTo:
      'Fique de lado para o celular com um halter nas duas mãos acima da cabeça. Dobre os cotovelos e desça o halter atrás da cabeça, depois estique os braços.',
    phases: ['BRAÇO ESTICADO', 'DESCIDA', 'ATRÁS DA CABEÇA', 'SUBIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'descida',
    checks: [
      {
        id: 'startDepth',
        label: 'Descida completa',
        weight: 25,
        reference: 'Cotovelo ≤ 100° atrás da cabeça no ponto baixo. Ref.: amplitude do tríceps.',
        cue: 'desce mais o halter',
      },
      {
        id: 'lockout',
        label: 'Braço esticado no topo',
        weight: 30,
        reference: 'Cotovelo ≥ 165° no topo. Ref.: extensão completa do tríceps.',
        cue: 'estica o braço',
      },
      {
        id: 'elbowFixed',
        label: 'Cotovelo parado',
        weight: 20,
        reference: 'Cotovelo a no máximo 35% do braço à frente do ombro. Ref.: cotovelo aponta para a frente.',
        cue: 'cotovelo parado',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 15,
        reference: 'Tronco ≤ 12° da vertical. Ref.: sem arquear a lombar.',
        cue: 'tronco firme',
      },
      {
        id: 'tempo',
        label: 'Tempo de descida',
        weight: 10,
        reference: 'Descida entre 0,8 e 3,0 s. Ref.: fase excêntrica controlada.',
        cue: 'desce controlado',
      },
    ],
  },
  militarypress: {
    id: 'militarypress',
    name: 'Desenvolvimento militar',
    tagline: 'Ombro · barra ou halteres, sem impulso',
    howTo:
      'Fique de lado para o celular, peso na altura do ombro. Empurre para cima até esticar os braços, sem dobrar as pernas e sem jogar o tronco para trás.',
    phases: ['NO OMBRO', 'SUBIDA', 'BRAÇO ESTICADO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'startDepth',
        label: 'Descida completa',
        weight: 20,
        reference: 'Punho até 0,45 braço acima do ombro no ponto baixo. Ref.: peso na altura do ombro.',
        cue: 'desce até o ombro',
      },
      {
        id: 'lockout',
        label: 'Braço esticado no topo',
        weight: 30,
        reference: 'Punho ≥ 1,15 braço acima do ombro no topo. Ref.: extensão completa.',
        cue: 'estica o braço',
      },
      {
        id: 'vertical',
        label: 'Braço na vertical',
        weight: 20,
        reference: 'Punho a no máximo 20% do braço à frente do ombro. Ref.: peso sobre o ombro.',
        cue: 'braço na vertical',
      },
      {
        id: 'torso',
        label: 'Tronco firme',
        weight: 15,
        reference: 'Tronco ≤ 10° da vertical no topo, sem arquear a lombar. Ref.: sem hiperextensão.',
        cue: 'não joga o tronco',
      },
      {
        id: 'knee',
        label: 'Sem impulso de perna',
        weight: 10,
        reference: 'Joelho ≥ 160° durante a rep. Ref.: desenvolvimento estrito, sem dip.',
        cue: 'não dobra a perna',
      },
      {
        id: 'tempo',
        label: 'Tempo de subida',
        weight: 5,
        reference: 'Subida entre 0,5 e 2,5 s. Ref.: fase concêntrica controlada.',
        cue: 'sobe controlado',
      },
    ],
  },
  lunge: {
    id: 'lunge',
    name: 'Afundo',
    tagline: 'Pernas · passada e equilíbrio',
    howTo:
      'Fique de lado para o celular, pés juntos. Dê um passo à frente e desça até os dois joelhos dobrarem; volte à posição de pé. Emende as repetições.',
    phases: ['EM PÉ', 'DESCIDA', 'FUNDO', 'SUBIDA'],
    tracked: 'hip',
    sparkLabel: 'ALTURA DO QUADRIL',
    tempoPhase: 'descida',
    checks: [
      {
        id: 'depth',
        label: 'Profundidade',
        weight: 30,
        reference: 'Joelho da frente ≤ 105° no fundo (coxa perto da horizontal). Ref.: afundo completo.',
        cue: 'desce mais',
      },
      {
        id: 'torso',
        label: 'Tronco',
        weight: 20,
        reference: 'Tronco ≤ 20° da vertical no fundo. Ref.: afundo com tronco alto.',
        cue: 'levanta o peito',
      },
      {
        id: 'kneeTrack',
        label: 'Joelho sobre o pé',
        weight: 15,
        reference: 'Joelho de 0 a 50% da canela à frente do tornozelo. Ref.: joelho acompanha o pé.',
        cue: 'joelho sobre o pé',
      },
      {
        id: 'tempo',
        label: 'Tempo de descida',
        weight: 20,
        reference: 'Descida entre 0,6 e 3,0 s. Ref.: fase excêntrica controlada.',
        cue: 'mais devagar',
      },
      {
        id: 'lockout',
        label: 'Volta em pé',
        weight: 15,
        reference: 'Joelho ≥ 158° ao final da repetição. Ref.: extensão completa.',
        cue: 'estica a perna',
      },
    ],
  },
  pushup: {
    id: 'pushup',
    name: 'Flexão de braço',
    tagline: 'Peito e tríceps · no chão',
    howTo:
      'Apoie as mãos no chão na largura dos ombros, corpo reto da cabeça aos pés. Desça o peito quase tocando o chão e empurre até esticar os braços.',
    phases: ['BRAÇOS ESTICADOS', 'DESCIDA', 'PEITO NO CHÃO', 'SUBIDA'],
    tracked: 'hip',
    sparkLabel: 'ALTURA DO QUADRIL',
    tempoPhase: 'descida',
    checks: [
      {
        id: 'depth',
        label: 'Profundidade',
        weight: 30,
        reference: 'Cotovelo ≤ 100° no ponto mais baixo (peito quase no chão). Ref.: flexão completa.',
        cue: 'desce mais',
      },
      {
        id: 'lockout',
        label: 'Braço esticado no topo',
        weight: 20,
        reference: 'Cotovelo ≥ 160° no topo. Ref.: extensão completa do braço.',
        cue: 'estica o braço',
      },
      {
        id: 'bodyLine',
        label: 'Corpo reto',
        weight: 30,
        reference: 'Quadril entre 150° e 200° (corpo em linha reta, sem afundar o quadril). Ref.: prancha durante a flexão.',
        cue: 'aperta o abdômen',
      },
      {
        id: 'tempo',
        label: 'Tempo de descida',
        weight: 20,
        reference: 'Descida entre 0,8 e 3,0 s. Ref.: fase excêntrica controlada.',
        cue: 'mais devagar',
      },
    ],
  },
  abdominal: {
    id: 'abdominal',
    name: 'Abdominal',
    tagline: 'Core · no chão',
    howTo:
      'Deite de costas, joelhos dobrados e pés no chão. Cruze os braços no peito. Suba o tronco em direção aos joelhos e desça devagar, sem tirar a lombar do chão.',
    phases: ['DEITADO', 'SUBIDA', 'CONTRAÍDO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PUNHO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'range',
        label: 'Amplitude',
        weight: 50,
        reference: 'Quadril ≤ 100° no ponto mais alto (tronco perto das coxas). Ref.: abdominal completo.',
        cue: 'sobe mais o tronco',
      },
      {
        id: 'return',
        label: 'Volta ao chão',
        weight: 25,
        reference: 'Quadril ≥ 160° ao final da repetição (tronco de volta ao chão). Ref.: amplitude completa.',
        cue: 'desce até o chão',
      },
      {
        id: 'tempo',
        label: 'Tempo de subida',
        weight: 25,
        reference: 'Subida entre 0,6 e 2,5 s. Ref.: fase concêntrica controlada.',
        cue: 'sobe controlado',
      },
    ],
  },
  kettlebellswing: {
    id: 'kettlebellswing',
    name: 'Balanço com kettlebell',
    tagline: 'Funcional · quadril e potência',
    howTo:
      'Fique de lado para o celular com a kettlebell (ou um halter) nas duas mãos. Jogue o quadril para trás e balance o peso para a frente até a altura do peito, sem agachar.',
    phases: ['ENTRE AS PERNAS', 'BALANÇO', 'NO PEITO', 'DESCIDA'],
    tracked: 'wrist',
    sparkLabel: 'ALTURA DO PESO',
    tempoPhase: 'subida',
    checks: [
      {
        id: 'hinge',
        label: 'Dobradiça do quadril',
        weight: 25,
        reference: 'Quadril ≤ 120° no ponto baixo, com o peso entre as pernas. Ref.: balanço vem do quadril, não do joelho.',
        cue: 'joga o quadril para trás',
      },
      {
        id: 'back',
        label: 'Coluna neutra',
        weight: 20,
        reference: 'Tronco ≤ 45° da vertical no ponto baixo, sem arredondar. Ref.: coluna neutra no balanço.',
        cue: 'levanta o peito',
      },
      {
        id: 'drive',
        label: 'Travamento em pé',
        weight: 25,
        reference: 'Quadril ≥ 165° e tronco ≤ 20° no topo. Ref.: extensão de quadril no alto.',
        cue: 'estica o quadril',
      },
      {
        id: 'swingHeight',
        label: 'Altura do peso',
        weight: 15,
        reference: 'Peso sobe ao menos 0,3 perna acima do ponto baixo. Ref.: kettlebell na altura do peito.',
        cue: 'sobe mais o peso',
      },
      {
        id: 'arms',
        label: 'Braços esticados',
        weight: 5,
        reference: 'Cotovelo ≥ 150° no topo. Ref.: braço reto, sem puxar com o ombro.',
        cue: 'estica o braço',
      },
      {
        id: 'tempo',
        label: 'Tempo de balanço',
        weight: 10,
        reference: 'Balanço entre 0,3 e 1,5 s. Ref.: movimento explosivo de quadril.',
        cue: 'mais explosão',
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

/** Faixa com margem: ok dentro da faixa, "no limite" dentro da margem. */
function band(v: number, okMin: number, okMax: number, warnMin: number, warnMax: number): CheckStatus {
  if (v >= okMin && v <= okMax) return 'ok'
  if (v >= warnMin && v <= warnMax) return 'warn'
  return 'error'
}

/**
 * Rosca bíceps — faixas:
 * - Amplitude: cotovelo ≤ 60° no topo é ok; ≤ 78° é limite.
 * - Braço esticado: cotovelo ≥ 150° no fim é ok; ≥ 140° é limite.
 * - Cotovelo parado: cotovelo a ≤ 25% do braço à frente do ombro é ok; ≤ 45% limite.
 * - Tronco: ≤ 15° é ok; ≤ 25° limite. Subida: 0,6–2,5 s ok; 0,4–3,5 s limite.
 */
function curlChecks(ctx: RepContext): CheckOutcome[] {
  const minElbow = Math.min(...ctx.samples.map((s) => s.m.elbowAngle))
  const maxTorso = Math.max(...ctx.samples.map((s) => s.m.torsoLean))
  const elbowDrift = Math.max(...ctx.samples.map((s) => Math.abs(s.m.elbowOverShoulder)))

  const range: CheckStatus = minElbow <= 60 ? 'ok' : minElbow <= 78 ? 'warn' : 'error'
  const bottom: CheckStatus = !ctx.final
    ? 'pending'
    : ctx.end.m.elbowAngle >= 150
      ? 'ok'
      : ctx.end.m.elbowAngle >= 140
        ? 'warn'
        : 'error'
  const elbowFixed: CheckStatus = elbowDrift <= 0.25 ? 'ok' : elbowDrift <= 0.45 ? 'warn' : 'error'
  const torso: CheckStatus = maxTorso <= 15 ? 'ok' : maxTorso <= 25 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.6, 2.5, 0.4, 3.5)

  return [
    outcome('range', range, deg(minElbow)),
    outcome('bottom', bottom, deg(ctx.end.m.elbowAngle)),
    outcome('elbowFixed', elbowFixed, pct(elbowDrift)),
    outcome('torso', torso, deg(maxTorso)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Elevação lateral — faixas:
 * - Altura: braço na horizontal ou logo acima (armElevation ≤ 100°) é ok; ≤ 115° limite.
 * - Não passa do ombro: armElevation ≥ 35° é ok; ≥ 20° limite.
 * - Cotovelo leve: 130–175° é ok; 120–180° limite.
 * - Tronco: ≤ 12° é ok; ≤ 20° limite. Subida: 0,8–3,0 s ok.
 */
function lateralRaiseChecks(ctx: RepContext): CheckOutcome[] {
  const peak = ctx.peak.m
  const maxTorso = Math.max(...ctx.samples.map((s) => s.m.torsoLean))

  const height: CheckStatus = peak.armElevation <= 100 ? 'ok' : peak.armElevation <= 115 ? 'warn' : 'error'
  const aboveShoulder: CheckStatus =
    peak.armElevation >= 35 ? 'ok' : peak.armElevation >= 20 ? 'warn' : 'error'
  const elbow: CheckStatus = band(peak.elbowAngle, 130, 175, 120, 180)
  const torso: CheckStatus = maxTorso <= 12 ? 'ok' : maxTorso <= 20 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.8, 3, 0.6, 4)

  return [
    outcome('height', height, deg(peak.armElevation)),
    outcome('aboveShoulder', aboveShoulder, deg(peak.armElevation)),
    outcome('elbow', elbow, deg(peak.elbowAngle)),
    outcome('torso', torso, deg(maxTorso)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Desenvolvimento com halteres — faixas (altura do punho sobre o ombro, em
 * comprimentos de braço):
 * - Descida: punho a ≤ 0,45 braço acima do ombro é ok; ≤ 0,70 limite.
 * - Travamento: punho a ≥ 1,15 braço acima do ombro é ok; ≥ 0,95 limite.
 * - Vertical: punho a ≤ 25% do braço à frente do ombro é ok; ≤ 40% limite.
 * - Tronco: ≤ 15° é ok; ≤ 25° limite. Subida: 0,5–2,5 s ok.
 */
function dumbbellPressChecks(ctx: RepContext): CheckOutcome[] {
  const minWrist = Math.min(...ctx.samples.map((s) => s.m.wristAboveShoulder))
  const peak = ctx.peak.m

  const startDepth: CheckStatus = !ctx.final && ctx.samples.length < 6
    ? 'pending'
    : minWrist <= 0.45
      ? 'ok'
      : minWrist <= 0.7
        ? 'warn'
        : 'error'
  const lockout: CheckStatus = !ctx.final && peak.wristAboveShoulder < 0.95
    ? 'pending'
    : peak.wristAboveShoulder >= 1.15
      ? 'ok'
      : peak.wristAboveShoulder >= 0.95
        ? 'warn'
        : 'error'
  const vertical: CheckStatus =
    Math.abs(peak.wristOverShoulder) <= 0.25
      ? 'ok'
      : Math.abs(peak.wristOverShoulder) <= 0.4
        ? 'warn'
        : 'error'
  const torso: CheckStatus = statusFor(peak.torsoLean, 15, 25)
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.5, 2.5, 0.35, 3.5)

  return [
    outcome('startDepth', startDepth, `${round(minWrist, 2)}× braço`),
    outcome('lockout', lockout, `${round(peak.wristAboveShoulder, 2)}× braço`),
    outcome('vertical', vertical, pct(Math.abs(peak.wristOverShoulder))),
    outcome('torso', torso, deg(peak.torsoLean)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Rosca martelo — mesmas faixas da rosca, com pegada neutra:
 * cotovelo ≤ 60° no topo; ≥ 150° no fim; desvio ≤ 25%; tronco ≤ 15°.
 */
function hammerCurlChecks(ctx: RepContext): CheckOutcome[] {
  return curlChecks(ctx)
}

/**
 * Elevação frontal — faixas:
 * - Altura: braço na horizontal (elevação ≤ 100°) ok; ≤ 115° limite.
 * - À frente: punho ≥ 30% do braço à frente do ombro ok; ≥ 15% limite.
 * - Cotovelo: 140–180° ok; 130–180° limite.
 * - Tronco: ≤ 12° ok; ≤ 20° limite. Subida: 0,8–3,0 s ok.
 */
function frontRaiseChecks(ctx: RepContext): CheckOutcome[] {
  const peak = ctx.peak.m
  const maxTorso = Math.max(...ctx.samples.map((s) => s.m.torsoLean))

  const height: CheckStatus = peak.armElevation <= 100 ? 'ok' : peak.armElevation <= 115 ? 'warn' : 'error'
  const forward: CheckStatus = peak.wristOverShoulder >= 0.3 ? 'ok' : peak.wristOverShoulder >= 0.15 ? 'warn' : 'error'
  const elbow: CheckStatus = band(peak.elbowAngle, 140, 180, 130, 180)
  const torso: CheckStatus = maxTorso <= 12 ? 'ok' : maxTorso <= 20 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.8, 3, 0.6, 4)

  return [
    outcome('height', height, deg(peak.armElevation)),
    outcome('forward', forward, pct(peak.wristOverShoulder)),
    outcome('elbow', elbow, deg(peak.elbowAngle)),
    outcome('torso', torso, deg(maxTorso)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Remada alta — faixas (altura do punho sobre o ombro, em braços):
 * - Altura: entre -0,05 e 0,35 braço ok; -0,2 a 0,45 limite.
 * - Cotovelo: 70–120° no topo ok; 55–135° limite.
 * - Perto do corpo: punho a ≤ 35% do braço à frente do ombro ok; ≤ 50% limite.
 * - Tronco: ≤ 12° ok; ≤ 20° limite. Subida: 0,8–3,0 s ok.
 */
function uprightRowChecks(ctx: RepContext): CheckOutcome[] {
  const peak = ctx.peak.m
  const maxTorso = Math.max(...ctx.samples.map((s) => s.m.torsoLean))

  const height: CheckStatus = band(peak.wristAboveShoulder, -0.05, 0.35, -0.2, 0.45)
  const elbow: CheckStatus = band(peak.elbowAngle, 70, 120, 55, 135)
  const close: CheckStatus = Math.abs(peak.wristOverShoulder) <= 0.35 ? 'ok' : Math.abs(peak.wristOverShoulder) <= 0.5 ? 'warn' : 'error'
  const torso: CheckStatus = maxTorso <= 12 ? 'ok' : maxTorso <= 20 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.8, 3, 0.6, 4)

  return [
    outcome('height', height, `${round(peak.wristAboveShoulder, 2)}× braço`),
    outcome('elbow', elbow, deg(peak.elbowAngle)),
    outcome('close', close, pct(Math.abs(peak.wristOverShoulder))),
    outcome('torso', torso, deg(maxTorso)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Tríceps acima da cabeça — faixas:
 * - Descida: cotovelo ≤ 100° no ponto baixo ok; ≤ 115° limite.
 * - Travamento: cotovelo ≥ 165° no topo ok; ≥ 155° limite.
 * - Cotovelo parado: a ≤ 35% do braço à frente do ombro ok; ≤ 55% limite.
 * - Tronco: ≤ 12° ok; ≤ 20° limite.
 */
function overheadTricepsChecks(ctx: RepContext): CheckOutcome[] {
  const minElbow = Math.min(...ctx.samples.map((s) => s.m.elbowAngle))
  const peakElbow = ctx.peak.m.elbowAngle
  const elbowDrift = Math.max(...ctx.samples.map((s) => Math.abs(s.m.elbowOverShoulder)))
  const maxTorso = Math.max(...ctx.samples.map((s) => s.m.torsoLean))

  const startDepth: CheckStatus = !ctx.final && ctx.samples.length < 6 ? 'pending' : minElbow <= 100 ? 'ok' : minElbow <= 115 ? 'warn' : 'error'
  const lockout: CheckStatus = !ctx.final && ctx.samples.length < 6 ? 'pending' : peakElbow >= 165 ? 'ok' : peakElbow >= 155 ? 'warn' : 'error'
  const elbowFixed: CheckStatus = elbowDrift <= 0.35 ? 'ok' : elbowDrift <= 0.55 ? 'warn' : 'error'
  const torso: CheckStatus = maxTorso <= 12 ? 'ok' : maxTorso <= 20 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.8, 3, 0.6, 4)

  return [
    outcome('startDepth', startDepth, deg(minElbow)),
    outcome('lockout', lockout, deg(peakElbow)),
    outcome('elbowFixed', elbowFixed, pct(elbowDrift)),
    outcome('torso', torso, deg(maxTorso)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Desenvolvimento militar — desenvolvimento estrito, sem perna:
 * - Descida: punho ≤ 0,45 braço acima do ombro ok; ≤ 0,70 limite.
 * - Travamento: punho ≥ 1,15 braço acima do ombro ok; ≥ 0,95 limite.
 * - Vertical: punho a ≤ 20% do braço à frente do ombro ok; ≤ 35% limite.
 * - Tronco: ≤ 10° ok; ≤ 20° limite.
 * - Pernas: joelho ≥ 160° em toda a rep ok; ≥ 150° limite.
 */
function militaryPressChecks(ctx: RepContext): CheckOutcome[] {
  const minWrist = Math.min(...ctx.samples.map((s) => s.m.wristAboveShoulder))
  const minKnee = Math.min(...ctx.samples.map((s) => s.m.kneeAngle))
  const peak = ctx.peak.m

  const startDepth: CheckStatus = !ctx.final && ctx.samples.length < 6 ? 'pending' : minWrist <= 0.45 ? 'ok' : minWrist <= 0.7 ? 'warn' : 'error'
  const lockout: CheckStatus = !ctx.final && peak.wristAboveShoulder < 0.95 ? 'pending' : peak.wristAboveShoulder >= 1.15 ? 'ok' : peak.wristAboveShoulder >= 0.95 ? 'warn' : 'error'
  const vertical: CheckStatus = Math.abs(peak.wristOverShoulder) <= 0.2 ? 'ok' : Math.abs(peak.wristOverShoulder) <= 0.35 ? 'warn' : 'error'
  const torso: CheckStatus = peak.torsoLean <= 10 ? 'ok' : peak.torsoLean <= 20 ? 'warn' : 'error'
  const knee: CheckStatus = minKnee >= 160 ? 'ok' : minKnee >= 150 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.5, 2.5, 0.35, 3.5)

  return [
    outcome('startDepth', startDepth, `${round(minWrist, 2)}× braço`),
    outcome('lockout', lockout, `${round(peak.wristAboveShoulder, 2)}× braço`),
    outcome('vertical', vertical, pct(Math.abs(peak.wristOverShoulder))),
    outcome('torso', torso, deg(peak.torsoLean)),
    outcome('knee', knee, deg(minKnee)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Afundo — faixas:
 * - Profundidade: joelho ≤ 105° no fundo ok; ≤ 120° limite.
 * - Tronco: ≤ 20° ok; ≤ 32° limite.
 * - Joelho sobre o pé: entre -5% e 50% da canela ok; até 70% limite.
 * - Tempo: 0,6–3,0 s ok; 0,4–4,0 s limite.
 * - Volta em pé: joelho ≥ 158° ok; ≥ 148° limite.
 */
function lungeChecks(ctx: RepContext): CheckOutcome[] {
  const minKnee = Math.min(...ctx.samples.map((s) => s.m.kneeAngle))
  const atBottom = ctx.peak.m

  const depth: CheckStatus = minKnee <= 105 ? 'ok' : minKnee <= 120 ? 'warn' : 'error'
  const torso: CheckStatus = statusFor(atBottom.torsoLean, 20, 32)
  const kneeTrack: CheckStatus = atBottom.kneeOverToe >= -0.05 && atBottom.kneeOverToe <= 0.5 ? 'ok' : atBottom.kneeOverToe <= 0.7 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.6, 3, 0.4, 4)
  const lockout: CheckStatus = !ctx.final ? 'pending' : ctx.end.m.kneeAngle >= 158 ? 'ok' : ctx.end.m.kneeAngle >= 148 ? 'warn' : 'error'

  return [
    outcome('depth', depth, deg(minKnee)),
    outcome('torso', torso, deg(atBottom.torsoLean)),
    outcome('kneeTrack', kneeTrack, pct(atBottom.kneeOverToe)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
    outcome('lockout', lockout, deg(ctx.end.m.kneeAngle)),
  ]
}

/**
 * Balanço com kettlebell — faixas:
 * - Dobradiça: quadril ≤ 120° no ponto baixo ok; ≤ 140° limite.
 * - Coluna: tronco ≤ 45° na dobra ok; ≤ 58° limite.
 * - Travamento: quadril ≥ 165° e tronco ≤ 20° no topo ok; ≥ 158° limite.
 * - Altura: peso sobe ≥ 0,3 perna ok; ≥ 0,2 limite.
 * - Braços: cotovelo ≥ 150° no topo ok; ≥ 140° limite.
 * - Tempo: 0,3–1,5 s ok; 0,2–2,0 s limite.
 */
function kettlebellSwingChecks(ctx: RepContext): CheckOutcome[] {
  const minHip = Math.min(...ctx.samples.map((s) => s.m.hipAngle))
  const peak = ctx.peak.m
  const rise = peak.barHeight - ctx.start.m.barHeight

  const hinge: CheckStatus = minHip <= 120 ? 'ok' : minHip <= 140 ? 'warn' : 'error'
  const back: CheckStatus = statusFor(ctx.start.m.torsoLean, 45, 58)
  const drive: CheckStatus = peak.hipAngle >= 165 && peak.torsoLean <= 20 ? 'ok' : peak.hipAngle >= 158 ? 'warn' : 'error'
  const swingHeight: CheckStatus = rise >= 0.3 ? 'ok' : rise >= 0.2 ? 'warn' : 'error'
  const arms: CheckStatus = peak.elbowAngle >= 150 ? 'ok' : peak.elbowAngle >= 140 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.3, 1.5, 0.2, 2)

  return [
    outcome('hinge', hinge, deg(minHip)),
    outcome('back', back, deg(ctx.start.m.torsoLean)),
    outcome('drive', drive, `${deg(peak.hipAngle)} / ${deg(peak.torsoLean)}`),
    outcome('swingHeight', swingHeight, `${round(rise, 2)}× perna`),
    outcome('arms', arms, deg(peak.elbowAngle)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Flexão de braço — faixas (vista de lado, corpo no chão):
 * - Profundidade: cotovelo ≤ 100° no ponto baixo é ok; ≤ 120° é limite.
 * - Travamento: cotovelo ≥ 160° no topo é ok; ≥ 150° é limite.
 * - Corpo reto: quadril (ângulo ombro-quadril-joelho) entre 150° e 200° é ok;
 *   desvio maior é limite. Ref.: prancha durante a flexão.
 * - Tempo: descida entre 0,8 e 3,0 s ok; 0,5 a 4,0 s limite.
 */
function pushupChecks(ctx: RepContext): CheckOutcome[] {
  const minElbow = Math.min(...ctx.samples.map((s) => s.m.elbowAngle))
  const minHip = Math.min(...ctx.samples.map((s) => s.m.hipAngle))
  const maxHipDeviation = Math.max(...ctx.samples.map((s) => Math.abs(s.m.hipAngle - 180)))
  const peakElbow = ctx.peak.m.elbowAngle

  const depth: CheckStatus = !ctx.final && ctx.samples.length < 4 ? 'pending' : minElbow <= 100 ? 'ok' : minElbow <= 120 ? 'warn' : 'error'
  const lockout: CheckStatus = !ctx.final && ctx.samples.length < 4 ? 'pending' : peakElbow >= 160 ? 'ok' : peakElbow >= 150 ? 'warn' : 'error'
  const bodyLine: CheckStatus = maxHipDeviation <= 20 ? 'ok' : maxHipDeviation <= 35 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.8, 3, 0.5, 4)

  return [
    outcome('depth', depth, deg(minElbow)),
    outcome('lockout', lockout, deg(peakElbow)),
    outcome('bodyLine', bodyLine, `${Math.round(minHip)}°`),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

/**
 * Abdominal — faixas (deitado de costas):
 * - Amplitude: quadril ≤ 100° no ponto mais alto é ok; ≤ 120° é limite.
 * - Volta ao chão: quadril ≥ 160° ao final é ok; ≥ 145° é limite.
 * - Tempo: subida entre 0,6 e 2,5 s ok; 0,4 a 3,5 s limite.
 */
function abdominalChecks(ctx: RepContext): CheckOutcome[] {
  const minHip = Math.min(...ctx.samples.map((s) => s.m.hipAngle))

  const range: CheckStatus = !ctx.final && ctx.samples.length < 4 ? 'pending' : minHip <= 100 ? 'ok' : minHip <= 120 ? 'warn' : 'error'
  const ret: CheckStatus = !ctx.final ? 'pending' : ctx.end.m.hipAngle >= 160 ? 'ok' : ctx.end.m.hipAngle >= 145 ? 'warn' : 'error'
  const tempo: CheckStatus = !ctx.final ? 'pending' : band(ctx.loweringS, 0.6, 2.5, 0.4, 3.5)

  return [
    outcome('range', range, deg(minHip)),
    outcome('return', ret, deg(ctx.end.m.hipAngle)),
    outcome('tempo', tempo, `${round(ctx.loweringS, 1)} s`),
  ]
}

const EVALUATORS: Record<ExerciseId, (ctx: RepContext) => CheckOutcome[]> = {
  squat: squatChecks,
  deadlift: deadliftChecks,
  pushpress: pushPressChecks,
  curl: curlChecks,
  lateralraise: lateralRaiseChecks,
  dumbbellpress: dumbbellPressChecks,
  hammercurl: hammerCurlChecks,
  frontraise: frontRaiseChecks,
  uprightrow: uprightRowChecks,
  overheadtriceps: overheadTricepsChecks,
  militarypress: militaryPressChecks,
  lunge: lungeChecks,
  kettlebellswing: kettlebellSwingChecks,
  pushup: pushupChecks,
  abdominal: abdominalChecks,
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
  const valueOf = (r: RepEvaluation, id: string): number => {
    const c = r.checks.find((x) => x.id === id)
    return c ? parseFloat(c.value.replace(',', '.')) : 0
  }
  if (exercise === 'curl' || exercise === 'hammercurl') {
    const range = avg((r) => valueOf(r, 'range'))
    if (range <= 60) return 'Rosca completa (halter no ombro)'
    if (range <= 78) return 'Rosca na metade'
    return 'Rosca curta'
  }
  if (exercise === 'frontraise') {
    const height = avg((r) => valueOf(r, 'height'))
    return height <= 100 ? 'Elevação frontal até a linha do ombro' : 'Elevação frontal parcial'
  }
  if (exercise === 'uprightrow') {
    const height = avg((r) => valueOf(r, 'height'))
    return height >= -0.05 && height <= 0.35 ? 'Remada alta até o peito' : 'Remada alta curta'
  }
  if (exercise === 'overheadtriceps') {
    const depth = avg((r) => valueOf(r, 'startDepth'))
    return depth <= 100 ? 'Tríceps com amplitude completa' : 'Tríceps com amplitude curta'
  }
  if (exercise === 'militarypress') {
    const lockout = avg((r) => valueOf(r, 'lockout'))
    return lockout >= 1.15 ? 'Desenvolvimento militar com braço esticado' : 'Desenvolvimento militar com braço dobrado'
  }
  if (exercise === 'lunge') {
    const depth = avg((r) => r.minKneeAngle)
    if (depth <= 105) return 'Afundo completo'
    if (depth <= 120) return 'Afundo na metade'
    return 'Afundo curto'
  }
  if (exercise === 'pushup') {
    const depth = avg((r) => valueOf(r, 'depth'))
    if (depth <= 100) return 'Flexão completa (peito no chão)'
    if (depth <= 120) return 'Flexão na metade'
    return 'Flexão curta'
  }
  if (exercise === 'abdominal') {
    const range = avg((r) => valueOf(r, 'range'))
    if (range <= 100) return 'Abdominal completo'
    if (range <= 120) return 'Abdominal parcial'
    return 'Abdominal curto'
  }
  if (exercise === 'kettlebellswing') {
    const rise = avg((r) => valueOf(r, 'swingHeight'))
    return rise >= 0.3 ? 'Balanço até a altura do peito' : 'Balanço curto'
  }
  if (exercise === 'lateralraise') {
    const height = avg((r) => valueOf(r, 'height'))
    return height <= 100 ? 'Elevação até a linha do ombro' : 'Elevação parcial'
  }
  if (exercise === 'dumbbellpress') {
    const lockout = avg((r) => valueOf(r, 'lockout'))
    return lockout >= 1.15 ? 'Desenvolvimento com braço esticado' : 'Desenvolvimento com braço dobrado'
  }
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
