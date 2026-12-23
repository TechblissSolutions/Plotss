'use client';
import { T } from '../content';
import { useData } from '../data/DataProvider';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import React from 'react';
import { ScreenId, UserRole } from '../types';
import {
  PlusCircle,
  User,
  Menu,
  X,
} from 'lucide-react';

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
}

export const Header: React.FC<HeaderProps> = ({
  currentScreen,
  onNavigate,
  userRole,
  isLoggedIn,
  onLogout,
  savedCount,
}) => {
  const { features } = useData();
  const path = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <>

      {/* Main Brand Header */}
      <header className="corridor-header sticky top-0 z-40 border-b border-line" onKeyDown={(event) => {
        if (event.key === 'Escape' && mobileMenuOpen) { setMobileMenuOpen(false); document.getElementById('mobile-menu-trigger-btn')?.focus(); }
      }}>
        <div className="container-site flex min-h-16 items-center justify-between gap-2 sm:gap-4">
          
          {/* Logo & Brand System */}
          <div className="flex items-center gap-3">
            <Link
              id="brand-home-link"
              href="/"
              className="flex h-11 w-[92px] items-center text-left sm:w-[112px]"
            >
              {/* PLOTSS wordmark logo — transparent PNG, works on ivory header */}
              <Image
                src="/corridor/plotss.webp"
                alt="PLOTSS home"
                width={250}
                height={97}
                fetchPriority="high"
                className="h-auto w-full object-contain"
              />
            </Link>
          </div>

          {/* Desktop Navigation Links */}
          <nav aria-label="Marketplace" className="hidden min-[1000px]:flex items-center gap-5 text-sm font-semibold text-graphite">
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
            <Link href={isLoggedIn ? '/dashboard/buyer#saved-h' : '/login'} className="inline-flex min-h-11 items-center hover:text-clay"><T k="header.saved-listings">Saved listings</T></Link>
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
          </nav>

          {/* Actions: Post Property + Dashboard / Login */}
          <div className="flex items-center gap-3">
            {/* Post Property Button */}
            <button
              id="header-post-property-btn"
              onClick={() => onNavigate('post_property')}
              className="market-secondary hidden min-[540px]:inline-flex"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Post a Listing</span>
            </button>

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
                className="market-secondary whitespace-nowrap px-3"
              >
                <span>Login / Register</span>
              </a>
            )}

            {/* Mobile menu trigger */}
            <button
              id="mobile-menu-trigger-btn"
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
        {mobileMenuOpen && (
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
              <Link href={isLoggedIn ? '/dashboard/buyer#saved-h' : '/login'} onClick={() => setMobileMenuOpen(false)} className="market-secondary"><T k="header.saved-listings">Saved listings</T></Link>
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
