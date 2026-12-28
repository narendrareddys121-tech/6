import Link from "next/link";

const primaryLinks = [
  { href: "/booking", label: "Book a delivery" },
  { href: "/history", label: "My deliveries" },
  { href: "/tracking", label: "Track" },
  { href: "/assistant", label: "AI assistant" },
  { href: "/support", label: "Help" }
];

export default function AppChrome({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <header className="site-header">
        <div className="nav">
          <Link className="brand" href="/" aria-label="PICKUP home">
            <span className="brand-mark" aria-hidden="true">P</span>
            <span>PICKUP</span>
          </Link>
          <nav className="primary-links" aria-label="Main navigation">
            {primaryLinks.map((link) => <Link href={link.href} key={link.href}>{link.label}</Link>)}
          </nav>
          <div className="header-actions">
            <Link className="nav-secondary" href="/partners">For partners</Link>
            <Link className="button button-small button-quiet" href="/login">Log in</Link>
            <Link className="button button-small" href="/register">Get started <span aria-hidden="true">↗</span></Link>
          </div>
          <details className="mobile-menu">
            <summary aria-label="Open navigation menu"><span /><span /><span /></summary>
            <nav aria-label="Mobile navigation">
              {[...primaryLinks, { href: "/partners", label: "For partners" }, { href: "/technical-lab", label: "Technical lab" }, { href: "/login", label: "Log in" }, { href: "/register", label: "Create an account" }].map((link) => (
                <Link href={link.href} key={link.href}>{link.label}</Link>
              ))}
            </nav>
          </details>
        </div>
      </header>
      <div id="main-content">{children}</div>
      <footer className="site-footer">
        <div className="footer-inner">
          <Link className="brand footer-brand" href="/"><span className="brand-mark" aria-hidden="true">P</span><span>PICKUP</span></Link>
          <span>Thoughtful delivery, right around the corner.</span>
          <nav aria-label="Footer navigation">
            <Link href="/technical-lab">Platform details</Link>
            <Link href="/status">Service status</Link>
            <Link href="/settings">Preferences</Link>
            <Link href="/support">Support</Link>
          </nav>
          <small>Built for Bengaluru · © {new Date().getFullYear()} PICKUP</small>
        </div>
      </footer>
    </>
  );
}
