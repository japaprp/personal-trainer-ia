import { useState } from 'react'
import type { ExerciseId } from '../engine/types'
import { formatDate, formatTime } from '../lib/history'
import { useInstall } from '../lib/install'
import type { SessionReport } from '../lib/report'

interface ExerciseCard {
  id: ExerciseId
  name: string
  tagline: string
  howTo: string
}

interface Props {
  history: SessionReport[]
  exercises: ExerciseCard[]
  onStart: (exercise: ExerciseId) => void
  onOpen: (report: SessionReport) => void
}

export default function HomeScreen({ history, exercises, onStart, onOpen }: Props) {
  const [selected, setSelected] = useState<ExerciseId>('squat')
  const current = exercises.find((e) => e.id === selected)
  const { canInstall, iosHint, install } = useInstall()

  return (
    <div className="home">
      <header className="home-top">
        <div className="brand">
          <span className="brand-mark">PT<span>IA</span></span>
          <span className="brand-name">Personal Trainer IA</span>
        </div>
        <div className="home-actions">
          {canInstall && (
            <button type="button" className="install-btn" onClick={install}>
              Instalar app
            </button>
          )}
          <div className="chip-local">
            <span className="dot" /> 100% no aparelho
          </div>
        </div>
      </header>

      {iosHint && (
        <p className="install-hint">
          No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início” para usar como app.
        </p>
      )}

      <main className="home-main">
        <section className="hero">
          <p className="eyebrow">YAGO · ANÁLISE DE MOVIMENTO AO VIVO</p>
          <h1>
            Seu treino,
            <br />
            medido de verdade.
          </h1>
          <p className="hero-sub">
            Apoie o celular, filme de lado e treine. O app desenha o esqueleto, conta as repetições,
            fala os ajustes e monta o relatório técnico no fim.
          </p>
        </section>

        <section className="block">
          <div className="block-head">
            <span className="label">01 · ESCOLHA O EXERCÍCIO</span>
            <span className="block-rule" />
          </div>
          <div className="exercise-list">
            {exercises.map((ex, i) => (
              <button
                key={ex.id}
                type="button"
                className={`exercise-card ${selected === ex.id ? 'is-selected' : ''}`}
                onClick={() => setSelected(ex.id)}
                aria-pressed={selected === ex.id}
              >
                <span className="exercise-index">0{i + 1}</span>
                <span className="exercise-text">
                  <strong>{ex.name}</strong>
                  <small>{ex.tagline}</small>
                </span>
                <span className="exercise-check">{selected === ex.id ? '●' : '○'}</span>
              </button>
            ))}
          </div>
          {current && <p className="exercise-howto">{current.howTo}</p>}
        </section>

        <button type="button" className="start" onClick={() => onStart(selected)}>
          <span>Iniciar treino</span>
          <span className="start-arrow">→</span>
        </button>

        <section className="block">
          <div className="block-head">
            <span className="label">02 · ANTES DE COMEÇAR</span>
            <span className="block-rule" />
          </div>
          <ol className="setup-list">
            <li>
              <span>01</span>
              <div>
                <strong>Apoie o celular na vertical</strong>
                <p>A uns 2,5 m de você, na altura do quadril, sem mexer durante a série.</p>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <strong>Fique de lado para a câmera</strong>
                <p>Vista de lado (ou três quartos). Assim o app vê ângulos de joelho, quadril e tronco.</p>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <strong>Enquadre o corpo inteiro</strong>
                <p>Da cabeça aos pés, com folga. Se cortar, o app avisa “afaste o celular”.</p>
              </div>
            </li>
            <li>
              <span>04</span>
              <div>
                <strong>Acenda a luz</strong>
                <p>Fique de frente para uma janela ou luz. Se escurecer, o app pede “melhore a luz”.</p>
              </div>
            </li>
          </ol>
        </section>

        {history.length > 0 && (
          <section className="block">
            <div className="block-head">
              <span className="label">03 · HISTÓRICO NO APARELHO</span>
              <span className="block-rule" />
            </div>
            <div className="history-list">
              {history.map((item) => (
                <button key={item.id} type="button" className="history-row" onClick={() => onOpen(item)}>
                  <span className="history-date">
                    <strong>{formatDate(item.date)}</strong>
                    <small>{formatTime(item.date)}</small>
                  </span>
                  <span className="history-name">{item.exerciseName}</span>
                  <span className={`history-score ${item.average >= 85 ? 'good' : item.average >= 70 ? 'mid' : 'bad'}`}>
                    {item.average}
                    <small>/100</small>
                  </span>
                  <span className="history-arrow">→</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <footer className="disclaimer">
          <strong>Aviso honesto:</strong> este app é uma ferramenta de acompanhamento e não substitui
          um profissional de educação física, fisioterapeuta ou médico. Não é conselho médico. Pare se
          sentir dor. O vídeo nunca sai do seu celular: tudo é processado aqui.
        </footer>
      </main>
    </div>
  )
}
