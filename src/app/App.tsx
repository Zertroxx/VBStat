import { useState, useSyncExternalStore } from 'react';
import type { Accounts } from '../account/accounts';
import { supabaseAccounts } from '../account/supabaseAccounts';
import LoginScreen from '../components/LoginScreen';
import { createMatchSync } from '../database/matchSync';
import type { MatchSync } from '../database/matchSync';
import { supabaseBackup } from '../database/remoteBackup';
import type { RemoteBackup } from '../database/remoteBackup';
import { supabaseCompetitions } from '../database/remoteCompetitions';
import type { RemoteCompetitions } from '../database/remoteCompetitions';
import { supabaseSharing } from '../database/remoteSharing';
import type { RemoteSharing } from '../database/remoteSharing';
import { supabaseMatches } from '../database/remoteMatches';
import { supabaseTeams } from '../database/remoteTeams';
import type { RemoteTeams } from '../database/remoteTeams';
import { browserStores } from '../storage/browserStores';
import type { Stores } from '../storage/stores';
import Workspace from './Workspace';
import '../styles/App.css';

const syncWithSupabase = (userId: string) => createMatchSync(supabaseMatches, userId);

// Decyduje, czyje dane widać: zalogowanej osoby z bazy albo zapisane w tej
// przeglądarce bez logowania. Nie mieszają się, więc każde mają własny ekran.
function App({
  stores = browserStores,
  accounts = supabaseAccounts,
  databaseTeams = supabaseTeams,
  databaseBackup = supabaseBackup,
  databaseSharing = supabaseSharing,
  databaseCompetitions = supabaseCompetitions,
  createSync = syncWithSupabase,
  allowsLocalWork = import.meta.env.DEV,
}: {
  stores?: Stores;
  accounts?: Accounts;
  databaseTeams?: RemoteTeams;
  databaseBackup?: RemoteBackup;
  databaseSharing?: RemoteSharing;
  databaseCompetitions?: RemoteCompetitions;
  createSync?: (userId: string) => MatchSync;
  // Praca bez logowania. Tylko w wersji z `npm run dev`, a nie pod publicznym adresem.
  allowsLocalWork?: boolean;
}) {
  const accountState = useSyncExternalStore(accounts.subscribe, accounts.getState);
  const { account, notice } = accountState;
  const [userId, setUserId] = useState(account?.id ?? null);

  // Wygaśnięcie logowania nie zmienia danych, bo mogłoby przerwać rejestrowanie.
  const nextUserId = account ? account.id : notice === 'signedOut' ? null : userId;
  if (nextUserId !== userId) {
    setUserId(nextUserId);
  }

  if (nextUserId === null && !allowsLocalWork) {
    return (
      <LoginScreen
        onSignIn={(email, password) => accounts.signIn(email, password)}
        onMenu={null}
      />
    );
  }

  return (
    <Workspace
      key={nextUserId ?? 'browser'}
      userId={nextUserId}
      stores={stores}
      accounts={accounts}
      accountState={accountState}
      databaseTeams={databaseTeams}
      databaseBackup={databaseBackup}
      databaseSharing={databaseSharing}
      databaseCompetitions={databaseCompetitions}
      createSync={createSync}
    />
  );
}

export default App;
