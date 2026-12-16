import { isPlanned, type AppSection } from '@/app/navigation';
import { useCurrentSection } from '@/app/use-current-section';
import { AppShell } from '@/components/app-shell.component';
import { ConnectionsPage } from '@/pages/connections.page';
import { DataEstatePage } from '@/pages/data-estate.page';
import { OverviewPage } from '@/pages/overview.page';
import { PlannedSectionPage } from '@/pages/planned-section.page';
import { ScansPage } from '@/pages/scans.page';

function SectionContent({ section }: { section: AppSection }) {
  if (isPlanned(section)) return <PlannedSectionPage section={section} />;
  if (section.status === 'available') return <OverviewPage />;

  switch (section.id) {
    case 'connections':
      return <ConnectionsPage section={section} />;
    case 'data-estate':
      return <DataEstatePage section={section} />;
    case 'scans':
      return <ScansPage section={section} />;
    default:
      // An area marked as in progress without a page is a programming error.
      throw new Error(`No page is defined for the area "${section.id}".`);
  }
}

/**
 * The authenticated application. `Root` renders this only after the auth gate
 * has established a signed-in session, so no page requests data before
 * sign-in.
 */
function App() {
  const section = useCurrentSection();

  return (
    <AppShell currentSection={section}>
      {/* The key gives each area a fresh page, so a filter or a failed load
          in one area does not carry over to the next. */}
      <SectionContent key={section.id} section={section} />
    </AppShell>
  );
}

export default App;