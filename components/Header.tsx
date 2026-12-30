import Link from "next/link";

const LINKS = [
  { href: "/", label: "Thẻ" },
  { href: "/chien-thuat", label: "Chiến thuật" },
  { href: "/quan-ly", label: "Quản lý" },
] as const;

export default function Header({ here }: { here: (typeof LINKS)[number]["href"] }) {
  return (
    <>
      <header className="top">
        <h1><Link href="/" title="Về trang chủ">NVC Board</Link></h1>
        <nav aria-label="Các trang">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={l.href === here ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
      </header>
      <div className="net" aria-hidden="true" />
    </>
  );
}
