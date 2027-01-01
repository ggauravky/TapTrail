import Link from "next/link";
import { MobileMenu } from "@/components/app-nav";
import { HeaderFrame } from "@/components/header-frame";
import { HeaderMenu, type MenuItem } from "@/components/landing/header-menu";
import { ShortenButton } from "@/components/landing/shorten-button";
import { ThemeSwitch } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { Visitor } from "@/components/visitor";
import { Wordmark } from "@/components/wordmark";
import { hasBlog } from "@/lib/blog/posts";
import { pages } from "@/lib/pages";
import { site } from "@/lib/site";

const products: MenuItem[] = [
  { href: "/#control", label: "Short links", text: "Names you choose, limits you set" },
  { href: "/#print", label: "QR codes and posters", text: "Ready to print" },
  { href: "/#page", label: "Bio page", text: "All your links on one page" },
  { href: "/#statistics", label: "Statistics", text: "See where clicks come from" },
  { href: "/#ask", label: "AI assistants", text: "Ask instead of clicking" },
];
const developers: MenuItem[] = [
  { href: pages.api.path, label: "API", text: "Make and read links from your own code" },
  { href: pages.mcp.path, label: "MCP setup", text: "Connect an AI assistant" },
  { href: "/api/v1/openapi.json", label: "OpenAPI file", text: "For your tools and coding agents" },
  { href: site.repo, label: "GitHub", text: "Read the code of TapTrail" },
];
const plain = [
  { href: pages.docs.path, label: "Docs" },
  ...(hasBlog() ? [{ href: pages.blog.path, label: pages.blog.label }] : []),
];

/** For public pages. It lives apart from the dashboard's header, whose code is much larger. */
export function LandingHeader({ floating = false }: { floating?: boolean }) {
  return (
    <HeaderFrame floating={floating}>
      <Wordmark />
      <nav aria-label="Main" className="ml-3 hidden items-center gap-0.5 lg:flex">
        <HeaderMenu label="Products" items={products} />
        <HeaderMenu label="Developers" items={developers} />
        {plain.map(({ href, label }) => (
          <a key={href} href={href} className={buttonVariants({ variant: "ghost" })}>
            {label}
          </a>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <ThemeSwitch />
        <Visitor
          guest={
            <>
              <Link href="/sign-in" prefetch={false} className={buttonVariants({ variant: "ghost", className: "hidden sm:inline-flex" })}>
                Sign in
              </Link>
              <ShortenButton className="ml-1 hidden min-[22rem]:inline-flex" />
            </>
          }
          member={
            <Link href="/dashboard" prefetch={false} className={buttonVariants({ className: "ml-1" })}>
              Dashboard
            </Link>
          }
        />
        <MobileMenu items={[...products, ...developers, ...plain]} hideFrom="lg">
          <Visitor
            guest={
              <div className="mt-3 grid grid-cols-2 gap-2 border-t px-1 pt-4">
                <Link href="/sign-in" prefetch={false} className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Sign in
                </Link>
                <Link href="/sign-up" prefetch={false} className={buttonVariants({ size: "lg" })}>
                  Sign up
                </Link>
              </div>
            }
          />
        </MobileMenu>
      </div>
    </HeaderFrame>
  );
}
