import { clsx } from 'clsx';
export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'success' | 'warning' | 'danger' | 'neutral';
}) {
  return <span className={clsx('badge', `badge-${tone}`)}>{children}</span>;
}
