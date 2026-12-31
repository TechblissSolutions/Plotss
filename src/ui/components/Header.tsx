'use client';
import { T } from '../content';
import { useData } from '../data/DataProvider';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import React from 'react';
import { ScreenId, UserRole } from '../types';
import {
  ChevronDown,
  Globe,
  PlusCircle,
  User,
  Menu,
  X,
} from 'lucide-react';

function HeaderGroup({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return <details className="bay04-nav-group" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  }}>
    <summary>{label}<ChevronDown size={14} aria-hidden /></summary>
    <div className="bay04-nav-panel">{children}</div>
  </details>;
}

interface HeaderProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId, slug?: string) => void;
  userRole: UserRole;
  onChangeRole?: (role: UserRole) => void;
  isLoggedIn: boolean;
  onOpenAuth: () => void;
  onLogout: () => void;
  isMobileView?: boolean;
  onToggleMobileView?: () => void;
  savedCount: number;
  bay04?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentScreen,
  onNavigate,
  userRole,
  isLoggedIn,
  onLogout,
  savedCount,
  bay04,
}) => {
  const { features } = useData();
  const path = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const mobileTrigger = React.useRef<HTMLButtonElement>(null);
  const savedHref = isLoggedIn ? '/dashboard/buyer#saved-h' : '/login';
  const closeMobileMenu = () => setMobileMenuOpen(false);
  const discoverLinks = <>
    <Link href="/search" aria-current={path === '/search' ? 'page' : undefined}><T k="header.explore-plots">Find property</T></Link>
    <Link href="/category/warehousing"><T k="header.warehouses-logistics">Warehouses &amp; Logistics</T></Link>
    <Link href="/category/industrial"><T k="header.industrial-land">Industrial Land</T></Link>
    <Link href={savedHref}><T k="header.saved-listings">Saved listings</T></Link>
  </>;
  const businessLinks = <>
    <Link href="/post-listing"><T k="home.cta-list-btn">Post a listing</T></Link>
    {features.brokers && <Link href="/dashboard/broker"><T k="home.open-broker-dashboard">Open broker dashboard</T></Link>}
    <Link href="/contact"><T k="footer.company.contact">Contact</T></Link>
  </>;

  return (
    <>

      {/* Main Brand Header */}
      <header className={`corridor-header sticky top-0 z-40 border-b border-line${bay04 ? ' bay04-header' : ''}`} onBlur={(event) => {
        if (bay04 && mobileMenuOpen && !event.currentTarget.contains(event.relatedTarget)) closeMobileMenu();
      }} onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        const group = (event.target as HTMLElement).closest<HTMLDetailsElement>('details.bay04-nav-group[open]');
        if (group) {
          group.open = false;
          group.querySelector<HTMLElement>('summary')?.focus();
        } else if (mobileMenuOpen) {
          closeMobileMenu();
          mobileTrigger.current?.focus();
        }
      }}>
        <div className={`container-site flex min-h-16 items-center justify-between gap-2 sm:gap-4${bay04 ? ' bay04-header-inner' : ''}`}>
          
          {/* Logo & Brand System */}
          <div className="flex items-center gap-3">
            <Link
              id="brand-home-link"
              href="/"
              className={`flex h-11 w-[92px] items-center text-left sm:w-[112px]${bay04 ? ' bay04-brand' : ''}`}
            >
              {/* PLOTSS wordmark logo — transparent PNG, works on ivory header */}
              <Image
                unoptimized src="/corridor/plotss.webp"
                alt="PLOTSS home"
                width={250}
                height={97}
                fetchPriority="high"
                className="h-auto w-full object-contain"
              />
            </Link>
          </div>

          {/* Desktop Navigation Links */}
          {bay04 ? <nav aria-label="Marketplace" className="bay04-nav">
            <HeaderGroup label={<T k="bay04.nav-discover">Discover</T>}>{discoverLinks}</HeaderGroup>
            <Link href="/match" aria-current={path === '/match' ? 'page' : undefined}><T k="bay04.nav-match">Smart Match</T></Link>
            <Link href="/#plotss-studio"><T k="bay04.studio-title">Plotss Studio</T></Link>
            <HeaderGroup label={<T k="bay04.nav-business">For Business</T>}>{businessLinks}</HeaderGroup>
            <Link id="nav-insights-link" href="/blog" aria-current={path.startsWith('/blog') ? 'page' : undefined}><T k="header.market-insights">Market Insights</T></Link>
          </nav> : <nav aria-label="Marketplace" className="hidden min-[1000px]:flex items-center gap-5 text-sm font-semibold text-graphite">
            <Link
              id="nav-search-link"
              href="/search"
              aria-current={path === '/search' ? 'page' : undefined}
              className={`inline-flex min-h-16 items-center border-b-2 border-transparent hover:text-clay ${
                currentScreen === 'search' ? 'text-clay font-semibold' : ''
              }`}
            >
              <T k="header.explore-plots">Find property</T>
            </Link>
            <Link href="/match" aria-current={path === '/match' ? 'page' : undefined}
              className="inline-flex min-h-16 items-center border-b-2 border-transparent hover:text-clay aria-[current=page]:border-clay aria-[current=page]:text-clay">
              <T k="header.match-requirements">Match requirements</T>
            </Link>
            <Link href={savedHref} className="inline-flex min-h-11 items-center hover:text-clay"><T k="header.saved-listings">Saved listings</T></Link>
            {features.brokers && (
            <button
              id="nav-brokers-link"
              onClick={() => onNavigate('broker_profile')}
              className={`hover:text-clay transition-colors cursor-pointer ${
                currentScreen === 'broker_profile' ? 'text-clay font-semibold' : ''
              }`}
            >
              <T k="header.verified-brokers">Verified Brokers</T>
            </button>
            )}
            <Link id="nav-insights-link" href="/blog" className="hover:text-clay transition-colors">
              <T k="header.market-insights">Market Insights</T>
            </Link>
          </nav>}

          {/* Actions: Post Property + Dashboard / Login */}
          <div className={`flex items-center gap-3${bay04 ? ' bay04-header-actions' : ''}`}>
            {bay04 && <span className="bay04-market-label"><Globe size={15} aria-hidden /> <T k="bay04.nav-market">Delhi NCR</T></span>}
            {/* Post Property Button */}
            {!bay04 && <button
              id="header-post-property-btn"
              onClick={() => onNavigate('post_property')}
              className="market-secondary hidden min-[540px]:inline-flex"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Post a Listing</span>
            </button>}

            {/* Dashboard or Auth Button */}
            {isLoggedIn ? (
              <div className="flex items-center gap-2">
                {userRole === 'admin' ? (
                  <a
                    id="header-dashboard-btn"
                    href="/admin"
                    target="_blank"
                    rel="noopener"
                    title="Opens the super admin panel in a new tab"
                    className="flex items-center gap-2 paint-graphite text-ivory hover:bg-ink-3 text-xs font-medium px-3 py-2 rounded-sm border border-graphite transition-colors cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-signal" />
                    <span>Admin panel ↗</span>
                  </a>
                ) : (
                  <button
                    id="header-dashboard-btn"
                    onClick={() => onNavigate((userRole + '_dashboard') as ScreenId)}
                    className="flex items-center gap-2 paint-graphite text-ivory hover:bg-ink-3 text-xs font-medium px-3 py-2 rounded-sm border border-graphite transition-colors cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-signal" />
                    <span><span className="hidden min-[540px]:inline">My </span>Dashboard</span>
                    {userRole === 'buyer' && savedCount > 0 && (
                      <span className="paint-clay text-[11px] font-bold px-1.5 py-0.5 rounded-full font-tabular">{savedCount}</span>
                    )}
                  </button>
                )}
                <button
                  id="header-logout-btn"
                  onClick={onLogout}
                  className="market-secondary whitespace-nowrap px-1.5 text-xs min-[540px]:px-3"
                  title="Sign out"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <a
                id="header-login-btn"
                href="/login"
                className={bay04 ? 'bay04-sign-in' : 'market-secondary whitespace-nowrap px-3'}
              >
                {bay04 ? <T k="bay04.nav-sign-in">Sign in</T> : <span>Login / Register</span>}
              </a>
            )}
            {bay04 && !isLoggedIn && <Link id="header-post-property-btn" href="/post-listing" className="bay04-list-link">
              <T k="home.cta-list-btn">Post a listing</T>
            </Link>}

            {/* Mobile menu trigger */}
            <button
              id="mobile-menu-trigger-btn"
              ref={mobileTrigger}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="market-icon min-[1000px]:hidden"
              aria-label="Toggle Navigation Menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (bay04 ? <nav id="mobile-menu" className="bay04-mobile-nav" aria-label="Marketplace menu"
          onClick={event => { if ((event.target as HTMLElement).closest('a')) closeMobileMenu(); }}>
          <div>{discoverLinks}</div>
          <div>
            <Link href="/match"><T k="bay04.nav-match">Smart Match</T></Link>
            <Link href="/#plotss-studio"><T k="bay04.studio-title">Plotss Studio</T></Link>
            <Link href="/blog"><T k="header.market-insights">Market Insights</T></Link>
            {businessLinks}
            {!isLoggedIn && <Link href="/login"><T k="bay04.nav-sign-in">Sign in</T></Link>}
          </div>
        </nav> :
          <div id="mobile-menu" className="container-site border-t border-line bg-ivory py-3 min-[1000px]:hidden">
            <div className="grid grid-cols-2 gap-2 text-xs font-medium">
              <button
                onClick={() => { onNavigate('search'); setMobileMenuOpen(false); }}
                className="text-left py-2 px-2.5 rounded-sm bg-sand text-graphite"
              >
                <T k="header.explore-all-plots">Explore All Plots</T>
              </button>
              <Link href="/match" onClick={() => setMobileMenuOpen(false)} className="market-secondary"><T k="header.match-requirements">Match requirements</T></Link>
              <Link href="/search?category=Industrial&filtered=1" onClick={() => setMobileMenuOpen(false)} className="market-secondary"><T k="header.industrial-land">Industrial Land</T></Link>
              <Link href="/search?category=Warehousing&filtered=1" onClick={() => setMobileMenuOpen(false)} className="market-secondary"><T k="header.warehouses-logistics">Warehouses & Logistics</T></Link>
              <Link href={savedHref} onClick={() => setMobileMenuOpen(false)} className="market-secondary"><T k="header.saved-listings">Saved listings</T></Link>
              <button
                onClick={() => { onNavigate('post_property'); setMobileMenuOpen(false); }}
                className="text-left py-2 px-2.5 rounded-sm paint-clay text-ivory font-semibold"
              >
                + Post Property
              </button>
              {features.brokers && <button
                onClick={() => { onNavigate('broker_profile'); setMobileMenuOpen(false); }}
                className="text-left py-2 px-2.5 rounded-sm border border-line text-graphite"
              >
                <T k="header.broker-profile">Broker Profile</T>
              </button>}
              <Link
                href="/blog"
                onClick={() => setMobileMenuOpen(false)}
                className="text-left py-2 px-2.5 rounded-sm border border-line text-graphite"
              >
                <T k="header.market-insights">Market Insights</T>
              </Link>
            </div>

                      </div>
        )}
      </header>
    </>
  );
};
