import { Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import {
  APP_NAME,
  SECTIONS,
  isInProgress,
  isPlanned,
  sectionHref,
  type AppSection,
} from '@/app/navigation';
import { BrandMark } from '@/components/brand-mark.component';
import { useTheme } from '@/hooks/theme.context';
import { cn } from '@/lib/utils';

const NAVIGATION_ID = 'primary-navigation';
const MAIN_ID = 'main-content';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const ICON_BUTTON = cn(
  'inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent',
  FOCUS_RING
);

interface AppShellProps {
  currentSection: AppSection;
  children: ReactNode;
}

/**
 * The frame around every page: header, primary navigation, main region and
 * footer. Navigation entries are links, so they work with the keyboard, the
 * browser history and assistive technology without extra code.
 */
export function AppShell({ currentSection, children }: AppShellProps) {
  const { isDark, toggleTheme } = useTheme();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const previousSectionId = useRef(currentSection.id);

  useEffect(() => {
    document.title = `${currentSection.label} · ${APP_NAME}`;

    // After in-app navigation, move focus to the new content so keyboard and
    // screen reader users do not stay on the link they just activated.
    if (previousSectionId.current !== currentSection.id) {
      previousSectionId.current = currentSection.id;
      mainRef.current?.focus();
    }
  }, [currentSection]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href={`#${MAIN_ID}`}
        onClick={(event) => {
          // Keep the location hash for navigation; move focus directly.
          event.preventDefault();
          mainRef.current?.focus();
        }}
        className={cn(
          'sr-only rounded-lg bg-primary px-400 py-200 text-[length:var(--text-300)] font-semibold text-primary-foreground focus:not-sr-only focus:absolute focus:top-200 focus:left-200 focus:z-10',
          FOCUS_RING
        )}
      >
        Skip to main content
      </a>

      <header className="border-b border-border bg-card">
        <div className="flex items-center gap-300 px-400 py-300 lg:px-600">
          <button
            type="button"
            className={cn(ICON_BUTTON, 'lg:hidden')}
            aria-expanded={isMenuOpen}
            aria-controls={NAVIGATION_ID}
            aria-label="Navigation menu"
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? (
              <X aria-hidden="true" className="icon-size-300" />
            ) : (
              <Menu aria-hidden="true" className="icon-size-300" />
            )}
          </button>

          <a
            href={sectionHref('overview')}
            className={cn(
              'flex min-w-0 items-center gap-200 rounded-lg',
              FOCUS_RING
            )}
          >
            <BrandMark className="icon-size-400 shrink-0 text-brand-foreground" />
            <span className="truncate font-heading text-400 leading-400 font-semibold">
              {APP_NAME}
            </span>
          </a>

          <p className="ml-auto hidden text-200 leading-200 text-muted-foreground sm:block">
            Community project · Early development
          </p>

          <button
            type="button"
            className={cn(ICON_BUTTON, 'ml-auto sm:ml-0')}
            aria-label={
              isDark ? 'Switch to light theme' : 'Switch to dark theme'
            }
            onClick={toggleTheme}
          >
            {isDark ? (
              <Sun aria-hidden="true" className="icon-size-300" />
            ) : (
              <Moon aria-hidden="true" className="icon-size-300" />
            )}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <nav
          id={NAVIGATION_ID}
          aria-label="Primary"
          className={cn(
            'border-b border-border bg-card lg:block lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0',
            isMenuOpen ? 'block' : 'hidden'
          )}
        >
          <ul className="flex flex-col gap-100 p-300 lg:p-400">
            {SECTIONS.map((section) => {
              const Icon = section.icon;
              const isCurrent = section.id === currentSection.id;
              return (
                <li key={section.id}>
                  <a
                    href={sectionHref(section.id)}
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={() => setIsMenuOpen(false)}
                    className={cn(
                      'flex items-center gap-300 rounded-lg border-l-2 px-300 py-200 text-[length:var(--text-300)] leading-300',
                      FOCUS_RING,
                      isCurrent
                        ? 'border-brand-foreground bg-accent font-semibold text-accent-foreground'
                        : 'border-transparent text-foreground hover:bg-hover'
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        'icon-size-200 shrink-0',
                        isCurrent
                          ? 'text-brand-foreground'
                          : 'text-muted-foreground'
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {section.label}
                    </span>
                    {isPlanned(section) || isInProgress(section) ? (
                      <span className="text-[length:var(--text-200)] leading-200 font-regular text-muted-foreground">
                        {isPlanned(section) ? 'Planned' : 'In progress'}
                      </span>
                    ) : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-1 flex-col">
          <main
            id={MAIN_ID}
            ref={mainRef}
            tabIndex={-1}
            className="flex-1 px-400 py-600 focus:outline-none lg:px-800 lg:py-800"
          >
            <div className="mx-auto w-full max-w-5xl">{children}</div>
          </main>

          <footer className="border-t border-border px-400 py-400 lg:px-800">
            <p className="mx-auto w-full max-w-5xl text-200 leading-200 text-muted-foreground">
              {APP_NAME} is an independent, community-built open-source
              project, licensed under the Apache License 2.0. It is not an
              official Microsoft product and is not endorsed by Microsoft.
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
