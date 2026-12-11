import { useEffect, useRef, useState } from 'react'
import { EXERCISES } from '../engine/exercises'
import { WorkoutEngine, type EngineUpdate } from '../engine/engine'
import { computeMetrics } from '../engine/metrics'
import type { CheckResult, ExerciseId, FrameMetrics, Landmarks } from '../engine/types'
import { averageLuma, createPoseLandmarker, drawSkeleton } from '../lib/pose'
import { describeCameraError, startCamera, stopCamera, type CameraError } from '../lib/camera'
import { VoiceCoach } from '../lib/voice'
import { buildReport, type SessionReport } from '../lib/report'
import Sparkline from './Sparkline'

interface Props {
  exercise: ExerciseId
  onExit: () => void
  onFinish: (report: SessionReport) => void
}

const STATUS_WORD = { ok: 'OK', warn: 'LIMITE', error: 'ERRO', pending: 'AGUARDANDO' } as const

function num(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',')
}

export default function LiveScreen({ exercise, onExit, onFinish }: Props) {
  const spec = EXERCISES[exercise]
  const isArm = [
    'curl',
    'lateralraise',
    'dumbbellpress',
    'hammercurl',
    'frontraise',
    'uprightrow',
    'overheadtriceps',
    'militarypress',
  ].includes(exercise)
  const isFloor = exercise === 'pushup' || exercise === 'abdominal'
  const isKnee = exercise === 'squat' || exercise === 'lunge'
  const [engine] = useState(() => new WorkoutEngine(exercise))
  const [speaker] = useState(() => new VoiceCoach())
  const [ui, setUi] = useState<EngineUpdate | null>(null)
  const [muted, setMuted] = useState(false)
  const [status, setStatus] = useState('Ligando a câmera...')
  const [ready, setReady] = useState(false)
  const [cameraError, setCameraError] = useState<CameraError | null>(null)
  const [quality, setQuality] = useState<string | null>(null)
  const [lightWarning, setLightWarning] = useState(false)
  const [cue, setCue] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [poseNote, setPoseNote] = useState<string | null>(null)
  const [modelError, setModelError] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const lumaRef = useRef<HTMLCanvasElement | null>(null)
  const mutedRef = useRef(false)
  const runningRef = useRef(true)
  const landmarkerRef = useRef<Awaited<ReturnType<typeof createPoseLandmarker>>['landmarker'] | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const startAtRef = useRef(Date.now())
  const lastUiRef = useRef(0)
  const lastLumaRef = useRef(0)
  const lastVideoTimeRef = useRef(-1)
  const qualityRef = useRef<string | null>(null)
  const cueTimerRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    lumaRef.current = document.createElement('canvas')

    const cleanup = () => {
      runningRef.current = false
      stopCamera(streamRef.current)
      streamRef.current = null
      landmarkerRef.current?.close()
      landmarkerRef.current = null
      speaker.stop()
      if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current)
    }

    const showCue = (text: string) => {
      setCue(text)
      if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current)
      cueTimerRef.current = window.setTimeout(() => setCue(null), 2000)
    }

    const setQualityIfChanged = (message: string | null) => {
      if (qualityRef.current !== message) {
        qualityRef.current = message
        setQuality(message)
      }
    }

    const draw = (lms: Landmarks, side: 'left' | 'right') => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawSkeleton(ctx, lms, width, height, video.videoWidth, video.videoHeight, side)
    }

    const loop = () => {
      if (!runningRef.current) return
      requestAnimationFrame(loop)
      const landmarker = landmarkerRef.current
      if (!landmarker || video.readyState < 2) return

      const now = performance.now()
      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime
        let lms: Landmarks | null = null
        try {
          const result = landmarker.detectForVideo(video, now)
          lms = result.landmarks?.[0] ?? null
        } catch {
          lms = null
        }

        if (lms && lms.length >= 33) {
          const metrics: FrameMetrics | null = computeMetrics({ t: now, landmarks: lms })
          if (metrics) {
            const update = engine.feed(metrics)
            setQualityIfChanged(metrics.quality.message)
            if (update.cue) {
              if (!mutedRef.current) speaker.speak(update.cue)
              showCue(update.cue)
            }
            draw(lms, metrics.side)
            if (now - lastUiRef.current > 110) {
              lastUiRef.current = now
              setUi(update)
            }
          }
        } else {
          setQualityIfChanged('Não encontrei seu corpo. Afaste o celular e enquadre o corpo inteiro')
          const ctx = canvas.getContext('2d')
          if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
        }
      }

      if (now - lastLumaRef.current > 2000) {
        lastLumaRef.current = now
        const luma = averageLuma(video, lumaRef.current ?? document.createElement('canvas'))
        setLightWarning(luma < 42)
      }
    }

    ;(async () => {
      try {
        const stream = await startCamera()
        if (cancelled) {
          stopCamera(stream)
          return
        }
        streamRef.current = stream
        video.srcObject = stream
        await video.play()
        setStatus('Carregando o modelo de pose...')
        let setup: Awaited<ReturnType<typeof createPoseLandmarker>>
        try {
          setup = await createPoseLandmarker((text) => {
            if (!cancelled) setStatus(text)
          })
        } catch {
          if (!cancelled) {
            setModelError(true)
            setStatus('')
          }
          return
        }
        if (cancelled) {
          setup.landmarker.close()
          return
        }
        landmarkerRef.current = setup.landmarker
        setPoseNote(setup.usedCpu ? 'Rodando na CPU' : 'Rodando na GPU')
        setReady(true)
        setStatus('')
        startAtRef.current = Date.now()
        requestAnimationFrame(loop)
      } catch (err) {
        if (!cancelled) setCameraError(describeCameraError(err))
      }
    })()

    return () => {
      cancelled = true
      cleanup()
    }
    // roda só na montagem: câmera e modelo não devem reiniciar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    mutedRef.current = next
    speaker.setMuted(next)
  }

  const finish = () => {
    if (engine.reps.length === 0) {
      setNotice('Nenhuma repetição detectada ainda. Enquadre o corpo inteiro e faça o movimento completo.')
      window.setTimeout(() => setNotice(null), 4000)
      return
    }
    runningRef.current = false
    speaker.stop()
    stopCamera(streamRef.current)
    const report = buildReport(exercise, engine.reps, (Date.now() - startAtRef.current) / 1000)
    onFinish(report)
  }

  const metrics = ui?.metrics ?? null
  const score = ui?.score ?? null
  const activeRep = Boolean(ui?.active)
  const repNumber = activeRep ? (ui?.repCount ?? 0) + 1 : Math.max(1, ui?.repCount ?? 1)
  const warning = lightWarning ? 'Melhore a luz: o ambiente está escuro' : quality

  const liveValues = metrics
    ? [
        { label: 'Joelho', value: `${Math.round(metrics.kneeAngle)}°` },
        { label: 'Quadril', value: `${Math.round(metrics.hipAngle)}°` },
        { label: 'Cotovelo', value: `${Math.round(metrics.elbowAngle)}°` },
        { label: 'Tronco', value: `${Math.round(metrics.torsoLean)}°` },
        { label: 'Punho / ombro', value: `${Math.round(metrics.wristOverShoulder * 100)}%` },
        { label: 'Quadril / pé', value: `${Math.round(metrics.hipBack * 100)}%` },
      ]
    : []

  const pendingChecks: CheckResult[] = spec.checks.map((c) => ({
    id: c.id,
    label: c.label,
    value: '—',
    status: 'pending',
    reference: c.reference,
  }))

  if (modelError) {
    return (
      <div className="error-screen">
        <div className="error-card">
          <span className="label">MODELO INDISPONÍVEL</span>
          <h1>Não foi possível carregar o modelo de pose</h1>
          <p>
            O app precisa baixar o modelo uma vez, com internet. Ele fica guardado no cache do celular e
            nas próximas vezes abre sem baixar de novo.
          </p>
          <div className="error-hint">
            <strong>O que fazer</strong>
            <span>Confira a internet, feche outras abas pesadas e toque em tentar de novo.</span>
          </div>
          <div className="error-actions">
            <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
              Tentar de novo
            </button>
            <button type="button" className="btn-ghost" onClick={onExit}>
              Voltar
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (cameraError) {
    return (
      <div className="error-screen">
        <div className="error-card">
          <span className="label">CÂMERA INDISPONÍVEL</span>
          <h1>{cameraError.title}</h1>
          <p>{cameraError.message}</p>
          <div className="error-hint">
            <strong>O que fazer</strong>
            <span>{cameraError.hint}</span>
          </div>
          <div className="error-actions">
            <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
              Tentar de novo
            </button>
            <button type="button" className="btn-ghost" onClick={onExit}>
              Voltar
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="live">
      <div className="live-stage">
        <video ref={videoRef} className="video" playsInline muted autoPlay />
        <canvas ref={canvasRef} className="pose-canvas" />
        <div className="stage-vignette" />

        <div className="stage-top">
          <button type="button" className="icon-btn" onClick={onExit} aria-label="Sair do treino">
            ←
          </button>
          <div className="stage-title">
            <span className="label">MODO AO VIVO</span>
            <strong>{spec.name}</strong>
          </div>
          <button
            type="button"
            className={`icon-btn mute ${muted ? 'is-muted' : ''}`}
            onClick={toggleMute}
            aria-label={muted ? 'Ativar voz' : 'Silenciar voz'}
            aria-pressed={muted}
          >
            {muted ? 'Mudo' : 'Voz'}
          </button>
        </div>

        <div className="stage-stats">
          <div className="rep-box">
            <span className="label">REPS</span>
            <strong>{ui?.repCount ?? 0}</strong>
          </div>
          <div className={`score-box ${score !== null && score >= 85 ? 'good' : score !== null && score < 70 ? 'bad' : ''}`}>
            <span className="label">{activeRep ? 'NOTA AO VIVO' : 'ÚLTIMA NOTA'}</span>
            <strong>
              {score ?? '—'}
              <small>/100</small>
            </strong>
          </div>
        </div>

        {cue && <div className="cue-text">{cue}</div>}

        {warning && (
          <div className="quality-warn">
            <span className="quality-icon">!</span>
            {warning}
          </div>
        )}

        {notice && <div className="notice">{notice}</div>}

        {!ready && (
          <div className="loader">
            <div className="loader-ring" />
            <span className="label">PREPARANDO</span>
            <p>{status}</p>
            <small>O modelo é baixado uma vez e fica no cache do celular.</small>
          </div>
        )}
      </div>

      <aside className="live-panel">
        <div className="panel-head">
          <div>
            <span className="label">{activeRep ? `REP ${repNumber} EM ANDAMENTO` : 'ANÁLISE DA SÉRIE'}</span>
            <h2>{spec.name}</h2>
          </div>
          <div className="panel-score">
            <strong>{score ?? '—'}</strong>
            <span>/100</span>
          </div>
        </div>

        <div className="phase-row">
          {spec.phases.map((p, i) => (
            <span key={p} className={`phase ${ui?.phaseIndex === i ? 'is-active' : ''}`}>
              {p}
            </span>
          ))}
        </div>

        <div className="panel-grid">
          <div className="metric">
            <span className="label">VELOCIDADE PICO</span>
            <strong>
              {ui ? num(ui.activeTimings.peakSpeed, 2) : '0,00'}
              <small> m/s</small>
            </strong>
          </div>
          <div className="metric">
            <span className="label">
              {isKnee ? 'DESCIDA' : isArm || isFloor ? 'SUBIDA' : 'PUXADA / IMPULSO'}
            </span>
            <strong>
              {ui ? num(ui.activeTimings.loweringS, 1) : '0,0'}
              <small> s</small>
            </strong>
          </div>
          <div className="metric">
            <span className="label">
              {isKnee ? 'SUBIDA' : isArm || isFloor ? 'DESCIDA' : 'RETORNO'}
            </span>
            <strong>
              {ui ? num(ui.activeTimings.raisingS, 1) : '0,0'}
              <small> s</small>
            </strong>
          </div>
        </div>

        <Sparkline values={ui?.spark ?? []} label={spec.sparkLabel} />

        <div className="live-block">
          <div className="live-block-head">
            <span className="label">AO VIVO</span>
            <span className="live-dot" />
          </div>
          <div className="live-values">
            {liveValues.map((v) => (
              <div key={v.label} className="live-value">
                <span>{v.label}</span>
                <strong>{v.value}</strong>
              </div>
            ))}
            {liveValues.length === 0 && <p className="empty">Aguardando o corpo no quadro…</p>}
          </div>
        </div>

        <div className="live-block">
          <div className="live-block-head">
            <span className="label">REP {repNumber} · CHECAGENS</span>
            <span className="label dim">{activeRep ? 'EM ANDAMENTO' : 'PARADO'}</span>
          </div>
          <ul className="checks">
            {(ui?.checks && ui.checks.length > 0 ? ui.checks : pendingChecks).map((check) => (
              <li key={check.id} className={`check ${check.status}`}>
                <span className="check-dot" />
                <span className="check-label">{check.label}</span>
                <span className="check-value">{check.value}</span>
                <span className="check-status">{STATUS_WORD[check.status]}</span>
              </li>
            ))}
          </ul>
        </div>

        <button type="button" className="stop" onClick={finish}>
          <span>Parar e ver relatório</span>
          <span>{ui?.repCount ? `${ui.repCount} reps` : '—'}</span>
        </button>

        <p className="panel-foot">
          {poseNote ?? 'Processando no aparelho'} · o vídeo não sai do celular · não substitui um profissional
        </p>
      </aside>
    </div>
  )
}
