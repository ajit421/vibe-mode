import { useEffect, useState, type ReactNode } from 'react';
import { Bot, Check, Cloud, CloudOff, Copy, LogOut, MonitorSmartphone, RefreshCw, UserRound } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Switch } from '@/components/ui/Switch';
import { ConfirmButton, SMALL_BUTTON } from '@/components/ui/ConfirmButton';
import { GoogleButton } from '@/components/account/GoogleButton';
import { Avatar } from '@/components/account/Avatar';
import { useSync } from '@/state/sync-context';
import { useToast } from '@/state/toast-context';
import { cn } from '@/utils/cn';

interface AccountPanelProps {
  open: boolean;
  onClose: () => void;
}

/** What signing in with Google unlocks — the "premium" tier, shown to visitors who haven't. */
const PERKS: { icon: ReactNode; title: string; text: string }[] = [
  {
    icon: <Cloud />,
    title: 'Cloud save',
    text: 'Your modes, playlists and pictures, saved as you change them.',
  },
  {
    icon: <MonitorSmartphone />,
    title: 'Every device',
    text: 'Sign in with Google on any phone, laptop or browser — the same modes on all of them.',
  },
  {
    icon: <Bot />,
    title: 'Your AI assistant',
    text: 'Let Claude or ChatGPT switch modes and play music for you.',
  },
];

/**
 * The profile icon's panel: signing in with Google, and everything that needs
 * it (src/state/SyncProvider.tsx does the work). A native <dialog> like every
 * panel (Modal.tsx); toasts sit behind it, so it shows its own messages.
 */
export function AccountPanel({ open, onClose }: AccountPanelProps) {
  const sync = useSync();
  const { account } = sync;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={account ? 'Your account' : 'Sign in to Vibe Mode'}
      description={
        account
          ? 'Cloud save, your devices and your AI assistant.'
          : 'Free, with your Google account. Without it, music and your modes work in this browser only, and nothing is sent anywhere.'
      }
    >
      {sync.message && (
        <p role="status" className="mb-4 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-ink">
          {sync.message}
        </p>
      )}
      {account ? <SignedIn /> : <SignedOut />}
    </Modal>
  );
}

function SignedOut() {
  const sync = useSync();
  const { googleClientId } = sync;
  const [clientId, setClientId] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void googleClientId().then(setClientId);
  }, [googleClientId]);

  return (
    <div className="flex flex-col gap-5">
      {/* One per row, each on a faint card like the switches in Settings —
          a list to read down, not a grid of tiles to scan across. */}
      <ul className="flex flex-col gap-2">
        {PERKS.map((perk) => (
          <li key={perk.title} className="flex items-center gap-3.5 rounded-xl bg-ink/[0.035] px-3.5 py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary [&_svg]:size-[18px]">
              {perk.icon}
            </span>
            <span>
              <span className="block text-sm font-semibold text-ink">{perk.title}</span>
              <span className="block text-xs text-muted">{perk.text}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-col items-center gap-2">
        {clientId === undefined ? (
          <p className="text-sm text-muted">Getting sign-in ready…</p>
        ) : clientId === null ? (
          <p className="text-sm text-muted">Sign-in isn’t set up on this site yet.</p>
        ) : (
          <div className={cn(busy && 'pointer-events-none opacity-60')}>
            <GoogleButton
              clientId={clientId}
              onCredential={(credential) => {
                setBusy(true);
                void sync.continueWithGoogle(credential).finally(() => setBusy(false));
              }}
            />
          </div>
        )}
        <p className="max-w-sm text-center text-xs text-muted">
          We get your name, email and photo. Signed in, your modes and how you use the site are kept
          with your account.{' '}
          <a className="underline hover:text-ink" href="/privacy" target="_blank" rel="noopener">
            Privacy
          </a>
        </p>
      </div>
    </div>
  );
}

const STATUS: Record<string, string> = {
  saved: 'Saved to the cloud',
  saving: 'Saving…',
  offline: 'Offline — saved when you’re back',
  error: 'The last save didn’t go through',
};

function SignedIn() {
  const sync = useSync();
  const { push } = useToast();
  const account = sync.account!;
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const mcp = `${window.location.origin}/mcp`;

  const run = (task: () => Promise<unknown>) => {
    setBusy(true);
    return task().finally(() => setBusy(false));
  };
  const copy = (text: string, what: string) =>
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(what);
        window.setTimeout(() => setCopied((now) => (now === what ? null : now)), 2000);
      })
      .catch(() => push('Couldn’t copy — select it and copy it by hand.', 'SYNC'));

  return (
    <div className="flex flex-col gap-6">
      {/* ── Who ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-4 rounded-2xl bg-ink/[0.035] p-4">
        <Avatar account={account} className="size-14 text-xl ring-2 ring-primary/40" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-semibold text-ink">{account.name ?? 'Signed in'}</p>
          {account.email && <p className="truncate font-mono text-xs text-muted">{account.email}</p>}
          {/* The save state as a small chip, as in the rest of the app's readouts. */}
          <p
            className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-ink/8 px-2.5 py-0.5 font-mono text-[0.7rem] text-muted"
            role="status"
          >
            <span
              className={cn(
                'size-2 rounded-full',
                sync.status === 'saved' ? 'bg-emerald-400' : sync.status === 'error' ? 'bg-red-400' : 'bg-amber-400',
              )}
              aria-hidden="true"
            />
            {STATUS[sync.status] ?? ''}
            {sync.status === 'saved' && sync.savedAt
              ? ` · ${new Date(sync.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : ''}
          </p>
        </div>
        <button
          type="button"
          className={cn(SMALL_BUTTON, 'shrink-0')}
          onClick={sync.refresh}
          aria-label="Check for changes from your other devices"
          title="Check for changes from your other devices"
        >
          <RefreshCw className="size-3.5" />
        </button>
      </div>

      {/* ── Devices ─────────────────────────────────────────────────────── */}
      <Group title="Your devices" icon={<MonitorSmartphone />}>
        <p className="text-xs text-muted">
          Sign in with Google on any other phone, laptop or browser to get these modes there.
        </p>
        <ConfirmButton
          label="Sign out other devices"
          confirmLabel="Sure? Sign them all out"
          icon={<LogOut className="size-3.5" />}
          disabled={busy}
          className="self-start"
          onConfirm={() => run(sync.signOutOtherDevices)}
        />
      </Group>

      {/* ── AI assistant ────────────────────────────────────────────────── */}
      <Group title="Your AI assistant" icon={<Bot />}>
        <p className="text-xs text-muted">
          Your personal MCP server. Add it as a custom connector in Claude or ChatGPT — it asks you to sign
          in with Google once, then can change your modes, playlists and the player.{' '}
          <a className="underline hover:text-ink" href="/docs#ai" target="_blank" rel="noopener">
            How it works
          </a>
        </p>
        <CopyField value={mcp} label="Your MCP server address" copied={copied === 'mcp'} onCopy={() => copy(mcp, 'mcp')} />
        <ol className="list-decimal space-y-0.5 pl-5 text-xs text-muted">
          <li>
            <span className="text-ink">Claude:</span> Settings → Connectors → Add custom connector → paste.
          </li>
          <li>
            <span className="text-ink">ChatGPT:</span> Settings → Apps &amp; Connectors → Create → paste, sign-in: OAuth.
          </li>
          <li>
            <span className="text-ink">Gemini:</span> Connectors → + Custom → paste, leave client ID and secret empty.
          </li>
        </ol>
        <Switch
          checked={sync.remoteControl}
          onChange={sync.setRemoteControl}
          label="Let AI control this tab"
          description="Your assistant can play, pause, skip, switch mode and change the volume here. Checks every few seconds while on."
        />
      </Group>

      {/* ── Leaving ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-4">
        <button type="button" className={SMALL_BUTTON} disabled={busy} onClick={() => run(sync.signOut)}>
          <UserRound className="size-3.5" />
          Sign out
        </button>
        <ConfirmButton
          label="Delete my cloud copy"
          confirmLabel="Sure? Delete for good"
          icon={<CloudOff className="size-3.5" />}
          disabled={busy}
          className="hover:border-red-400/60 hover:text-red-300"
          onConfirm={() => run(sync.deleteCloudCopy)}
        />
      </div>
    </div>
  );
}

function Group({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink [&_svg]:size-4 [&_svg]:text-primary">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}

function CopyField({ value, label, copied, onCopy }: { value: string; label: string; copied: boolean; onCopy: () => void }) {
  return (
    <div className="flex gap-2">
      <input
        readOnly
        aria-label={label}
        className="w-full min-w-0 rounded-lg border border-line bg-canvas/60 px-3 py-2 font-mono text-xs text-ink focus-visible:border-primary/60"
        value={value}
        onFocus={(event) => event.currentTarget.select()}
      />
      <button type="button" className={cn(SMALL_BUTTON, 'shrink-0')} onClick={onCopy}>
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
