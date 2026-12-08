/** Shared identity and heading for both credential-entry screens. */
export function AuthHeading({ id, title, description }: { id: string; title: string; description?: string }) {
  return <header className="auth-heading">
    <div className="auth-brand"><span>우리WON뱅킹</span></div>
    <h1 id={id}>{title}</h1>
    {description && <p>{description}</p>}
  </header>;
}
