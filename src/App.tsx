import { MotionConfig } from 'framer-motion';
import { AppShell } from './components/layout/AppShell';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppShell />
    </MotionConfig>
  );
}

export default App;
