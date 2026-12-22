/** www.gnuinu.com 홈으로 돌아가는 표시. 다른 앱들에도 같은 모양으로 들어 있다. */
export function HomeLink({ className }: { className?: string }) {
  return (
    <a
      className={className}
      href="https://www.gnuinu.com/home/"
      aria-label="www.gnuinu.com"
      title="www.gnuinu.com"
    >
      <svg viewBox="0 0 64 64" width="24" height="24" aria-hidden="true">
        <circle cx="32" cy="13" r="10" fill="#ff5a4e" />
        <circle cx="50" cy="26" r="10" fill="#ffb01f" />
        <circle cx="44" cy="48" r="10" fill="#2fbf8f" />
        <circle cx="20" cy="48" r="10" fill="#4a6bff" />
        <circle cx="14" cy="26" r="10" fill="#8a5bff" />
      </svg>
    </a>
  );
}
