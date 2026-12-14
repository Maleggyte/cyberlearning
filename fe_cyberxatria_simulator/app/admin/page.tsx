import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import ScenarioAdmin from './ScenarioAdmin';

export const metadata: Metadata = { title: 'Scenario Admin · CyberXatria' };

export default function AdminPage() {
  return <ScenarioAdmin />;
}
