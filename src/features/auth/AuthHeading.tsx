/** Shared identity and heading for both credential-entry screens. */
export function AuthHeading({ id, title, description }: { id: string; title: string; description: string }) {
  return <header className="auth-heading">
    <div className="auth-brand"><img src="/payday/won_bank.png" alt="" width={28} height={28} /><span>우리WON뱅킹</span></div>
    <h1 id={id}>{title}</h1>
    <p>{description}</p>
  </header>;
}
