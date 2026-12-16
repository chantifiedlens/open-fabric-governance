/**
 * The development phases of the project, as published in ROADMAP.md.
 * Keep this list in step with that file.
 */
export type RoadmapPhaseStatus = 'in-progress' | 'planned';

export interface RoadmapPhase {
  number: number;
  title: string;
  status: RoadmapPhaseStatus;
}

export const ROADMAP_PHASES: readonly RoadmapPhase[] = [
  {
    number: 0,
    title: 'Repository foundation and technical proof of concept',
    status: 'in-progress',
  },
  {
    number: 1,
    title: 'Fabric metadata scanning and core catalogue',
    status: 'in-progress',
  },
  {
    number: 2,
    title: 'PII classification and Data Quality',
    status: 'planned',
  },
  {
    number: 3,
    title: 'External source connectors',
    status: 'planned',
  },
  {
    number: 4,
    title: 'Advanced governance, lineage and business glossary',
    status: 'planned',
  },
];

export function getRoadmapPhase(number: number): RoadmapPhase {
  const phase = ROADMAP_PHASES.find((candidate) => candidate.number === number);
  if (!phase) {
    throw new Error(`Unknown roadmap phase: ${number}`);
  }
  return phase;
}
