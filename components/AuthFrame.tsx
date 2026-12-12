import { Logo } from "@/components/Logo";

/** Sign-in, sign-up and invite pages: the dark frame with one white card (Shopify's sign-in, in Ogledom colours). */
export function AuthFrame({ app, children, foot }: { app: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="auth">
      <header className="auth-top">
        <Logo name={app} />
      </header>
      <main className="auth-main">
        <div className="auth-box">{children}</div>
      </main>
      {foot && <footer className="auth-foot">{foot}</footer>}
    </div>
  );
}
