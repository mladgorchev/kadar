/** The Ogledom mark: a house outline with a play button. */
export function Logo({ name, href = "/" }: { name: string; href?: string }) {
  return (
    <a className="brand" href={href} aria-label={name}>
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        <path d="M4 14.5 16 4l12 10.5V28H4z" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M13 12.5v9l7.5-4.5z" fill="var(--orange)" />
      </svg>
      <span>{name.toLowerCase()}</span>
    </a>
  );
}
