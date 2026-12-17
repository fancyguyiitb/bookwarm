/** A placeholder block. The parent should tell screen readers what is loading. */
export default function Skeleton({ className = '' }) {
  return <div aria-hidden="true" className={`animate-pulse rounded bg-rule/70 ${className}`} />;
}
