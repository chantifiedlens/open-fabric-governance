import {
  Cable,
  ClipboardCheck,
  Database,
  LayoutDashboard,
  Scale,
  ScanSearch,
  Settings,
  Tags,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

export const APP_NAME = 'Open Fabric Governance';

export type SectionId =
  | 'overview'
  | 'data-estate'
  | 'connections'
  | 'scans'
  | 'classification'
  | 'data-quality'
  | 'lineage'
  | 'governance'
  | 'administration';

interface SectionBase {
  id: SectionId;
  label: string;
  icon: LucideIcon;
  /** One sentence describing the purpose of the area. */
  summary: string;
}

export interface AvailableSection extends SectionBase {
  status: 'available';
}

/**
 * An area that is not built yet. It is shown in the navigation so the intended
 * structure is visible, and it must always be presented as planned.
 */
export interface PlannedSection extends SectionBase {
  status: 'planned';
  /** The roadmap phase in which the area is planned. See ROADMAP.md. */
  phase: number;
  /** What the area is intended to offer. Intentions, not features. */
  intendedCapabilities: readonly string[];
}

/**
 * An area that works in part. It reads real data, and it must say plainly
 * which parts work in this build and which are still planned.
 */
export interface InProgressSection extends SectionBase {
  status: 'in-progress';
  /** The roadmap phase the area belongs to. See ROADMAP.md. */
  phase: number;
  /** One or two sentences on what the area reads and what it changes. */
  scope: string;
  /** What the area does in this build. Facts, not intentions. */
  availableNow: readonly string[];
  /** What the area is intended to offer and does not do yet. */
  stillPlanned: readonly string[];
}

export type AppSection = AvailableSection | InProgressSection | PlannedSection;

export const SECTIONS: readonly AppSection[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
    status: 'available',
    summary: 'What this project is, what exists today and what is planned.',
  },
  {
    id: 'data-estate',
    label: 'Data Estate',
    icon: Database,
    status: 'in-progress',
    phase: 1,
    summary:
      'A catalogue of the workspaces, items, tables and columns in your data estate.',
    scope:
      'This area reads the assets in the app database. A workspace scan, started from Scans, stores them there. Nothing on this page changes a record.',
    availableNow: [
      'Lists the assets stored in the catalogue, with their type, source and place in the hierarchy.',
      'Counts the assets by type and shows which are no longer present in their source.',
      'Narrows the list to one source.',
    ],
    stillPlanned: [
      'Fill the catalogue from a real scan. The scanner is built, but Microsoft Fabric has not yet let the app run one: see Scans.',
      'Store Fabric item types beyond reports, dashboards, semantic models, dataflows and datamarts, and the tables and columns inside items.',
      'Search the catalogue and open an asset to see its structure, down to its columns.',
      'See classification and data quality findings next to each asset.',
    ],
  },
  {
    id: 'connections',
    label: 'Connections',
    icon: Cable,
    status: 'in-progress',
    phase: 1,
    summary:
      'The sources to be scanned, each with a least-privilege, read-only identity.',
    scope:
      'This area reads the sources in the app database. A workspace becomes a source when it is scanned from Scans. Nothing on this page changes a record.',
    availableNow: [
      'Lists the sources stored in the catalogue, with their provider and connection status.',
    ],
    stillPlanned: [
      'Register, change and remove a source from this page.',
      'Check that a connection works before it is used for a scan.',
      'Keep credentials on the server, never in the browser or in the catalogue.',
      'Add sources outside Microsoft Fabric in a later phase.',
    ],
  },
  {
    id: 'scans',
    label: 'Scans',
    icon: ScanSearch,
    status: 'in-progress',
    phase: 1,
    summary:
      'Metadata scans that run in the background, with their status and history.',
    scope:
      'This area takes a request to scan one workspace, stores what the scan finds in the app database, and reads the scan history from it.',
    availableNow: [
      'Takes the ID of one workspace, checks it, and hands the scan to a server-side function of the app.',
      'Reports plainly what stopped a scan, including a refusal by Microsoft Fabric.',
      'Lists the scans recorded in the catalogue, with their status, times and asset counts.',
    ],
    stillPlanned: [
      'Complete a scan of a real workspace. The scan is built and tested against synthetic answers, but Microsoft Fabric gives an app a token for the Admin APIs only when the app item runs under its own identity.',
      'Scan a whole tenant, or only what has changed since the last scan.',
      'Run scans in the background and on a schedule, without an open browser.',
    ],
  },
  {
    id: 'classification',
    label: 'Classification',
    icon: Tags,
    status: 'planned',
    phase: 2,
    summary: 'Detection and labelling of personal and sensitive data.',
    intendedCapabilities: [
      'Label columns that hold personal or sensitive data.',
      'Show which rule led to each label, and with what confidence.',
      'Store the findings only, never the values that were inspected.',
    ],
  },
  {
    id: 'data-quality',
    label: 'Data Quality',
    icon: ClipboardCheck,
    status: 'planned',
    phase: 2,
    summary: 'Configurable quality rules, with scores and trends per asset.',
    intendedCapabilities: [
      'Define rules such as completeness, uniqueness and validity.',
      'See a quality score for each asset.',
      'Follow how quality develops over time.',
    ],
  },
  {
    id: 'lineage',
    label: 'Lineage',
    icon: Workflow,
    status: 'planned',
    phase: 4,
    summary: 'How data moves between items and sources.',
    intendedCapabilities: [
      'Trace where the data in an asset comes from.',
      'See which assets depend on an asset before it is changed.',
    ],
  },
  {
    id: 'governance',
    label: 'Governance',
    icon: Scale,
    status: 'planned',
    phase: 4,
    summary: 'Ownership, stewardship, a business glossary and policies.',
    intendedCapabilities: [
      'Record the owner and the steward of each asset.',
      'Maintain a business glossary and link its terms to assets.',
      'Define governance policies and follow their application.',
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    icon: Settings,
    status: 'planned',
    phase: 4,
    summary: 'Access, configuration and audit for the governance app itself.',
    intendedCapabilities: [
      'Manage who can use which part of the app.',
      'Configure the app for your organisation.',
      'Review an audit trail of governance activity.',
    ],
  },
];

export const DEFAULT_SECTION_ID: SectionId = 'overview';

export function isPlanned(section: AppSection): section is PlannedSection {
  return section.status === 'planned';
}

export function isInProgress(
  section: AppSection
): section is InProgressSection {
  return section.status === 'in-progress';
}

/** Every area except Overview, in navigation order. */
export const GOVERNANCE_SECTIONS: readonly (
  | InProgressSection
  | PlannedSection
)[] = SECTIONS.filter(
  (section) => isInProgress(section) || isPlanned(section)
);

/** The in-app link target of a section, for use in `href`. */
export function sectionHref(id: SectionId): string {
  return id === DEFAULT_SECTION_ID ? '#/' : `#/${id}`;
}

/**
 * Resolves a location hash such as `#/scans` to a section. An empty or
 * unrecognised hash resolves to the default section, so a stale or mistyped
 * link still opens the app.
 */
export function resolveSection(hash: string): AppSection {
  const id = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  const match = SECTIONS.find((section) => section.id === id);
  if (match) return match;
  const fallback = SECTIONS.find(
    (section) => section.id === DEFAULT_SECTION_ID
  );
  if (!fallback) {
    throw new Error('The default section is not defined.');
  }
  return fallback;
}
