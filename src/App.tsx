import { useState } from 'react'
import { EXERCISES } from './engine/exercises'
import type { ExerciseId } from './engine/types'
import { loadHistory, saveSession } from './lib/history'
import type { SessionReport } from './lib/report'
import HomeScreen from './components/HomeScreen'
import LiveScreen from './components/LiveScreen'
import ReportScreen from './components/ReportScreen'

type Screen =
  | { name: 'home' }
  | { name: 'live'; exercise: ExerciseId }
  | { name: 'report'; report: SessionReport }

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [history, setHistory] = useState<SessionReport[]>(() => loadHistory())

  const refreshHistory = () => setHistory(loadHistory())

  if (screen.name === 'live') {
    return (
      <LiveScreen
        exercise={screen.exercise}
        onExit={() => setScreen({ name: 'home' })}
        onFinish={(report) => {
          saveSession(report)
          refreshHistory()
          setScreen({ name: 'report', report })
        }}
      />
    )
  }

  if (screen.name === 'report') {
    return (
      <ReportScreen
        report={screen.report}
        onClose={() => setScreen({ name: 'home' })}
        onRepeat={() => setScreen({ name: 'live', exercise: screen.report.exercise })}
      />
    )
  }

  return (
    <HomeScreen
      history={history}
      onStart={(exercise) => setScreen({ name: 'live', exercise })}
      onOpen={(report) => setScreen({ name: 'report', report })}
      exercises={Object.values(EXERCISES).map((e) => ({ id: e.id, name: e.name, tagline: e.tagline, howTo: e.howTo }))}
    />
  )
}
