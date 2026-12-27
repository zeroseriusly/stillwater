import { Layout } from './components/Layout';
import { SettingsModal } from './components/SettingsModal';
import { WelcomeOnboarding } from './components/WelcomeOnboarding';
import { DirectionPage } from './pages/DirectionPage';
import { FinancesPage } from './pages/FinancesPage';
import { JournalPage } from './pages/JournalPage';
import { ReflectPage } from './pages/ReflectPage';
import { TodayPage } from './pages/TodayPage';
import { useApp } from './state/AppContext';

export default function App() {
  const { loading, data, activeTab, onboardingModalOpen } = useApp();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontFamily: 'var(--font-serif)',
          fontSize: '1.15rem',
        }}
      >
        Opening Stillwater...
      </div>
    );
  }

  if (!data.settings.onboardingCompleted || onboardingModalOpen) {
    return <WelcomeOnboarding isReopened={onboardingModalOpen && data.settings.onboardingCompleted} />;
  }

  return (
    <Layout>
      {activeTab === 'today' && <TodayPage />}
      {activeTab === 'journal' && <JournalPage />}
      {activeTab === 'direction' && <DirectionPage />}
      {activeTab === 'finances' && <FinancesPage />}
      {activeTab === 'reflect' && <ReflectPage />}
      <SettingsModal />
    </Layout>
  );
}
