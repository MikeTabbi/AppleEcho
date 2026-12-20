import { lazy, Suspense } from 'react'

import { WrappedRoute } from './app/WrappedRoute'
import { useRoute } from './app/route'
import { DataStatusProvider } from './data/DataStatusProvider'
import { AmbientBackground } from './design/background/AmbientBackground'
import { EchoDesignProvider } from './design/provider/EchoDesignProvider'
import { Overview } from './features/overview/Overview'
import { PreferencesProvider } from './preferences/PreferencesProvider'

// Screens outside the main path load on demand, keeping the startup bundle within its budget.
const DesignLab = lazy(() => import('./features/design-lab/DesignLab').then((m) => ({ default: m.DesignLab })))
const Settings = lazy(() => import('./features/settings/Settings').then((m) => ({ default: m.Settings })))
const Onboarding = lazy(() => import('./features/settings/Onboarding').then((m) => ({ default: m.Onboarding })))

export function App() {
  const route = useRoute()
  return (
    <EchoDesignProvider>
      <PreferencesProvider>
        <DataStatusProvider>
          <AmbientBackground />
          {route.name === 'wrapped' ? <WrappedRoute year={route.year} /> : null}
          {route.name === 'overview' ? <Overview /> : null}
          <Suspense fallback={null}>
            {route.name === 'design-lab' ? <DesignLab /> : null}
            {route.name === 'settings' ? <Settings /> : null}
            {route.name === 'onboarding' ? <Onboarding /> : null}
          </Suspense>
        </DataStatusProvider>
      </PreferencesProvider>
    </EchoDesignProvider>
  )
}
