import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeDatabase } from '@/test/fake-data-api';

const { getRayfinClient } = vi.hoisted(() => ({ getRayfinClient: vi.fn() }));

// The areas that read data get an empty in-memory database. What they show
// for stored records is covered in `pages/data-areas.spec.tsx`.
vi.mock('@/lib/rayfin-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rayfin-client')>()),
  getRayfinClient,
}));

import App from '@/App';
import { SECTIONS, resolveSection, sectionHref } from '@/app/navigation';
import { ROADMAP_PHASES } from '@/app/roadmap';
import { ThemeContext } from '@/hooks/theme.context';

const NAVIGATION_LABELS = [
  'Overview',
  'Data Estate',
  'Connections',
  'Scans',
  'Classification',
  'Data Quality',
  'Lineage',
  'Governance',
  'Administration',
];

function navigateTo(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

function primaryNavigation() {
  return screen.getByRole('navigation', { name: 'Primary' });
}

describe('App', () => {
  beforeEach(() => {
    window.location.hash = '';
    getRayfinClient.mockReset();
    getRayfinClient.mockResolvedValue({ data: new FakeDatabase() });
  });

  afterEach(() => {
    window.location.hash = '';
  });

  describe('application shell', () => {
    it('identifies the application as Open Fabric Governance', () => {
      render(<App />);
      expect(
        within(screen.getByRole('banner')).getByRole('link', {
          name: 'Open Fabric Governance',
        })
      ).toHaveAttribute('href', '#/');
      expect(document.title).toBe('Overview · Open Fabric Governance');
    });

    it('lists the nine areas in the agreed order', () => {
      render(<App />);
      const links = within(primaryNavigation()).getAllByRole('link');
      expect(
        links.map((link) =>
          link.textContent?.replace(/(Planned|In progress)$/, '')
        )
      ).toEqual(NAVIGATION_LABELS);
    });

    it('marks every area except Overview as in progress or planned', () => {
      render(<App />);
      const links = within(primaryNavigation()).getAllByRole('link');
      expect(
        links.map((link) => link.textContent?.match(/(Planned|In progress)$/)?.[0])
      ).toEqual([
        undefined,
        'In progress',
        'In progress',
        'In progress',
        'Planned',
        'Planned',
        'Planned',
        'Planned',
        'Planned',
      ]);
    });

    it('offers a way to skip to the main content', () => {
      render(<App />);
      fireEvent.click(
        screen.getByRole('link', { name: 'Skip to main content' })
      );
      expect(screen.getByRole('main')).toHaveFocus();
    });

    it('states that the project is independent of Microsoft', () => {
      render(<App />);
      expect(screen.getByRole('contentinfo')).toHaveTextContent(
        'not an official Microsoft product'
      );
    });

    it('exposes only working controls', () => {
      render(<App />);
      expect(
        screen
          .getAllByRole('button')
          .map((button) => button.getAttribute('aria-label'))
      ).toEqual(['Navigation menu', 'Switch to dark theme']);
    });

    it('opens and closes the navigation menu used on small screens', async () => {
      render(<App />);
      const menuButton = screen.getByRole('button', {
        name: 'Navigation menu',
      });
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(menuButton);
      expect(menuButton).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(
        within(primaryNavigation()).getByRole('link', { name: /^Scans/ })
      );
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');

      // Following the link is a navigation, which completes after the click.
      // Wait for it, so that it cannot land in the middle of a later test.
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Scans' })
      ).toBeVisible();
      expect(
        await screen.findByText('No scans have been recorded')
      ).toBeVisible();
    });

    it('switches the theme through the theme context', () => {
      const toggleTheme = vi.fn();
      render(
        <ThemeContext.Provider value={{ isDark: true, toggleTheme }}>
          <App />
        </ThemeContext.Provider>
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'Switch to light theme' })
      );
      expect(toggleTheme).toHaveBeenCalledTimes(1);
    });
  });

  describe('Overview', () => {
    it('is the starting page and the current navigation entry', () => {
      render(<App />);
      expect(
        screen.getByRole('heading', { level: 1, name: 'Overview' })
      ).toBeVisible();
      expect(
        within(primaryNavigation()).getByRole('link', { name: 'Overview' })
      ).toHaveAttribute('aria-current', 'page');
    });

    it('says plainly what the build does and does not do', () => {
      render(<App />);
      const status = screen
        .getByRole('heading', { name: 'This is an early foundation' })
        .closest('section');
      expect(status).toHaveTextContent(
        'The scanner is built, but it has not completed a scan of a real workspace'
      );
      expect(status).toHaveTextContent(
        'The app does not classify or assess any data.'
      );
    });

    it('requests no data for the Overview', () => {
      render(<App />);
      expect(getRayfinClient).not.toHaveBeenCalled();
    });

    it('links to every area and labels its state', () => {
      render(<App />);
      const region = screen
        .getByRole('heading', { name: 'Governance areas' })
        .closest('section');
      expect(region).not.toBeNull();
      const cards = within(region as HTMLElement).getAllByRole('link');
      expect(cards.map((card) => card.getAttribute('href'))).toEqual([
        '#/data-estate',
        '#/connections',
        '#/scans',
        '#/classification',
        '#/data-quality',
        '#/lineage',
        '#/governance',
        '#/administration',
      ]);
      for (const card of cards.slice(0, 3)) {
        expect(card).toHaveTextContent('In progress');
        expect(card).not.toHaveTextContent('Planned');
      }
      for (const card of cards.slice(3)) {
        expect(card).toHaveTextContent('Planned');
        expect(card).not.toHaveTextContent('In progress');
      }
    });

    it('shows the five roadmap phases with phases 0 and 1 in progress', () => {
      render(<App />);
      const region = screen
        .getByRole('heading', { name: 'Roadmap' })
        .closest('section');
      const phases = within(region as HTMLElement).getAllByRole('listitem');
      expect(phases).toHaveLength(5);
      expect(phases[0]).toHaveTextContent('Phase 0');
      expect(phases[0]).toHaveTextContent('In progress');
      expect(phases[1]).toHaveTextContent('Phase 1');
      expect(phases[1]).toHaveTextContent('In progress');
      for (const phase of phases.slice(2)) {
        expect(phase).toHaveTextContent('Planned');
      }
    });

    it('shows no figures that could be mistaken for results', () => {
      render(<App />);
      const main = screen.getByRole('main');
      // The only digits on the page are roadmap phase numbers.
      const withoutPhases = (main.textContent ?? '').replace(/Phase \d/g, '');
      expect(withoutPhases).not.toMatch(/\d/);
    });
  });

  describe('planned areas', () => {
    it.each(SECTIONS.filter((section) => section.status === 'planned'))(
      'presents $label as planned rather than as a working page',
      (section) => {
        render(<App />);
        navigateTo(sectionHref(section.id));

        expect(
          screen.getByRole('heading', { level: 1, name: section.label })
        ).toBeVisible();
        expect(
          screen.getByRole('heading', {
            name: 'This area is not available yet',
          })
        ).toBeVisible();
        expect(screen.getByText(/Nothing here works yet/)).toBeVisible();

        const main = screen.getByRole('main');
        expect(within(main).queryAllByRole('button')).toHaveLength(0);
        expect(within(main).queryAllByRole('textbox')).toHaveLength(0);
        expect(
          within(main).getByRole('link', { name: 'Back to Overview' })
        ).toHaveAttribute('href', '#/');
      }
    );

    it('follows the location when the user navigates', () => {
      render(<App />);
      navigateTo('#/lineage');

      expect(
        within(primaryNavigation()).getByRole('link', { name: /^Lineage/ })
      ).toHaveAttribute('aria-current', 'page');
      expect(
        within(primaryNavigation()).getByRole('link', { name: 'Overview' })
      ).not.toHaveAttribute('aria-current');
      expect(document.title).toBe('Lineage · Open Fabric Governance');
      expect(screen.getByRole('main')).toHaveFocus();

      navigateTo('#/');
      expect(
        screen.getByRole('heading', { level: 1, name: 'Overview' })
      ).toBeVisible();
    });

    it('opens Overview for a location it does not recognise', () => {
      window.location.hash = '#/does-not-exist';
      render(<App />);
      expect(
        screen.getByRole('heading', { level: 1, name: 'Overview' })
      ).toBeVisible();
    });
  });

  describe('areas in progress', () => {
    it.each(SECTIONS.filter((section) => section.status === 'in-progress'))(
      'opens $label as a page that reads the data service',
      async (section) => {
        render(<App />);
        navigateTo(sectionHref(section.id));

        expect(
          screen.getByRole('heading', { level: 1, name: section.label })
        ).toBeVisible();
        expect(document.title).toBe(
          `${section.label} · Open Fabric Governance`
        );
        expect(screen.getByRole('main')).toHaveFocus();
        expect(
          await screen.findByRole('heading', { name: 'Works in this build' })
        ).toBeVisible();
        await waitFor(() =>
          expect(screen.queryByRole('status')).toBeNull()
        );
        expect(getRayfinClient).toHaveBeenCalled();
      }
    );

    it('starts each area afresh when the user moves between them', async () => {
      render(<App />);
      navigateTo('#/connections');
      expect(
        await screen.findByText('No sources have been registered')
      ).toBeVisible();

      navigateTo('#/scans');
      expect(screen.queryByText('No sources have been registered')).toBeNull();
      expect(
        await screen.findByText('No scans have been recorded')
      ).toBeVisible();
    });
  });
});

describe('navigation model', () => {
  it('resolves locations to areas', () => {
    expect(resolveSection('').id).toBe('overview');
    expect(resolveSection('#/').id).toBe('overview');
    expect(resolveSection('#/data-quality').id).toBe('data-quality');
    expect(resolveSection('#data-quality').id).toBe('data-quality');
    expect(resolveSection('#/data-quality/').id).toBe('data-quality');
    expect(resolveSection('#/unknown').id).toBe('overview');
  });

  it('assigns every planned area to a phase on the roadmap', () => {
    const phaseNumbers = ROADMAP_PHASES.map((phase) => phase.number);
    for (const section of SECTIONS) {
      if (section.status === 'planned') {
        expect(phaseNumbers).toContain(section.phase);
        expect(section.phase).toBeGreaterThan(0);
        expect(section.intendedCapabilities.length).toBeGreaterThan(0);
      }
    }
  });

  it('makes every area in progress say what works and what is planned', () => {
    const inProgress = SECTIONS.filter(
      (section) => section.status === 'in-progress'
    );
    expect(inProgress.map((section) => section.id)).toEqual([
      'data-estate',
      'connections',
      'scans',
    ]);
    for (const section of inProgress) {
      expect(section.availableNow.length).toBeGreaterThan(0);
      expect(section.stillPlanned.length).toBeGreaterThan(0);
      // An area cannot be further along than the phase it belongs to.
      expect(
        ROADMAP_PHASES.find((phase) => phase.number === section.phase)?.status
      ).toBe('in-progress');
    }
  });
});
