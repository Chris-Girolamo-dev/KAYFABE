import { useEffect } from 'react';
import { useGame } from './engine/store';
import { validateContent } from './content';
import TitleView from './components/TitleView';
import CreatorView from './components/CreatorView';
import SceneView from './components/SceneView';
import ArcadeMatchView from './components/ArcadeMatchView';
import SummaryView from './components/SummaryView';
import StatusBar from './components/StatusBar';
import RosterView from './components/RosterView';
import SaveMenu from './components/SaveMenu';

export default function App() {
  const screen = useGame((s) => s.screen);
  const game = useGame((s) => s.game);
  const rosterOpen = useGame((s) => s.rosterOpen);
  const saveMenuOpen = useGame((s) => s.saveMenuOpen);

  // Dev guard: surface dangling content links in the console immediately.
  useEffect(() => {
    if (import.meta.env.DEV) {
      const errors = validateContent();
      if (errors.length) console.error('[kayfabe] content errors:\n' + errors.join('\n'));
    }
  }, []);

  const showStatusBar = game && screen !== 'title' && screen !== 'creator';

  return (
    <div className="app-shell">
      {showStatusBar && <StatusBar />}
      <main className="content-area">
        {screen === 'title' && <TitleView />}
        {screen === 'creator' && <CreatorView />}
        {screen === 'scene' && <SceneView />}
        {screen === 'match' && <ArcadeMatchView />}
        {screen === 'summary' && <SummaryView />}
      </main>
      {rosterOpen && <RosterView />}
      {saveMenuOpen && <SaveMenu />}
    </div>
  );
}
