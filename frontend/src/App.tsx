import { WrappedRoute } from './app/WrappedRoute'
import { useRoute } from './app/route'
import { AmbientBackground } from './design/background/AmbientBackground'
import { EchoDesignProvider } from './design/provider/EchoDesignProvider'
import { DesignLab } from './features/design-lab/DesignLab'
import { Overview } from './features/overview/Overview'

export function App() {
  const route = useRoute()
  return (
    <EchoDesignProvider>
      <AmbientBackground />
      {route.name === 'wrapped' ? <WrappedRoute year={route.year} /> : null}
      {route.name === 'design-lab' ? <DesignLab /> : null}
      {route.name === 'overview' ? <Overview /> : null}
    </EchoDesignProvider>
  )
}
