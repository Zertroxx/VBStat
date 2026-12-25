import type { Account } from '../account/accounts';

interface AccountBarProps {
  account: Account | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

function describeRole({ role }: Account): string | null {
  if (!role) {
    return null;
  }
  if (role.isAdmin) {
    return 'Admin';
  }
  return role.teams.length > 0 ? `Statystyk: ${role.teams.join(', ')}` : 'Bez drużyny';
}

// Prawa strona paska w menu: kto jest zalogowany i gdzie są dane.
function AccountBar({ account, onSignIn, onSignOut }: AccountBarProps) {
  const role = account && describeRole(account);
  return (
    <div className="account-bar">
      <span>
        {account
          ? 'Drużyny są w bazie, a mecz na razie tylko w tej przeglądarce'
          : 'Dane są tylko w tej przeglądarce'}
      </span>
      {account && (
        <div className="account-name">
          <strong>{account.email}</strong>
          {role && <span>{role}</span>}
        </div>
      )}
      <button className="secondary-button" onClick={account ? onSignOut : onSignIn}>
        {account ? 'Wyloguj się' : 'Zaloguj się'}
      </button>
    </div>
  );
}

export default AccountBar;
