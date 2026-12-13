export const PROJECT_TYPES = [
  { id: 'commercial', label: 'Commercial electrical contracting' },
  { id: 'tenant', label: 'Tenant or rehabilitation interior' },
  { id: 'panel', label: 'Panel or distribution upgrade' },
  { id: 'lighting', label: 'Commercial lighting or fit-out' },
  { id: 'residential', label: 'Residential electrical' },
  { id: 'maintenance', label: 'Service and maintenance' },
  { id: 'estimate', label: 'Estimating and bid support' },
] as const;

export const PROPERTY_TYPES = [
  { id: 'office', label: 'Office' },
  { id: 'hospital', label: 'Hospital or clinic' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'association', label: 'Association' },
  { id: 'private', label: 'Private institution' },
  { id: 'government', label: 'Government institution' },
  { id: 'home', label: 'Home' },
] as const;

export const SERVICE_AREAS = [
  { id: 'manassas', label: 'Manassas', covered: true },
  { id: 'nova', label: 'Northern Virginia', covered: true },
  { id: 'dc', label: 'Washington, DC metro', covered: true },
  { id: 'other', label: 'Outside that area', covered: false },
] as const;

export const PROJECT_PHASES = [
  { id: 'planning', label: 'Still planning the scope' },
  { id: 'bidding', label: 'Collecting bids now' },
  { id: 'construction', label: 'Construction is underway' },
  { id: 'service', label: 'Existing system needs service' },
] as const;

export interface EstimatorInput {
  projectType: string;
  propertyType: string;
  area: string;
  phase: string;
  hasDrawings: boolean;
  hasPanelSchedule: boolean;
  hasSpecs: boolean;
  hasPhotos: boolean;
  hasTimeline: boolean;
  hasSiteAccess: boolean;
}

export interface ChecklistItem {
  id: string;
  label: string;
  ready: boolean;
  detail: string;
}

export interface EstimatorResult {
  score: number;
  label: 'Early' | 'Developing' | 'Bid-ready';
  summary: string;
  items: ChecklistItem[];
  nextStep: string;
  message: string;
  serviceLabel: string;
}

export const EMPTY_ESTIMATOR: EstimatorInput = {
  projectType: '',
  propertyType: '',
  area: '',
  phase: '',
  hasDrawings: false,
  hasPanelSchedule: false,
  hasSpecs: false,
  hasPhotos: false,
  hasTimeline: false,
  hasSiteAccess: false,
};

function labelOf<T extends { id: string; label: string }>(list: readonly T[], id: string, fallback: string): string {
  return list.find((item) => item.id === id)?.label ?? fallback;
}

export function evaluateEstimator(input: EstimatorInput): EstimatorResult {
  const area = SERVICE_AREAS.find((item) => item.id === input.area);
  const covered = Boolean(area?.covered);
  const projectLabel = labelOf(PROJECT_TYPES, input.projectType, 'Project type not chosen');
  const propertyLabel = labelOf(PROPERTY_TYPES, input.propertyType, 'Property type not chosen');
  const phaseLabel = labelOf(PROJECT_PHASES, input.phase, 'Phase not chosen');

  const items: ChecklistItem[] = [
    {
      id: 'type',
      label: 'Project type',
      ready: Boolean(input.projectType),
      detail: input.projectType ? projectLabel : 'Choose the kind of electrical work.',
    },
    {
      id: 'property',
      label: 'Property',
      ready: Boolean(input.propertyType),
      detail: input.propertyType ? propertyLabel : 'Choose the type of building or home.',
    },
    {
      id: 'area',
      label: 'Service area',
      ready: covered,
      detail: area
        ? covered
          ? `${area.label} is inside the Manassas, Northern Virginia, and DC metro area.`
          : 'Outside the published area. The office has to confirm whether it can take the trip.'
        : 'Say whether the site is in Manassas, Northern Virginia, or Washington, DC.',
    },
    {
      id: 'phase',
      label: 'Project phase',
      ready: Boolean(input.phase),
      detail: input.phase ? phaseLabel : 'Say whether you are planning, bidding, in construction, or need service.',
    },
    {
      id: 'drawings',
      label: 'Drawings or a written scope',
      ready: input.hasDrawings,
      detail: input.hasDrawings ? 'You have drawings or a written scope.' : 'Add drawings or a room-by-room description.',
    },
    {
      id: 'panel',
      label: 'Panel schedule or gear photos',
      ready: input.hasPanelSchedule || input.hasPhotos,
      detail:
        input.hasPanelSchedule || input.hasPhotos
          ? 'You can show the existing gear or a panel schedule.'
          : 'A panel schedule or photos of the open gear make distribution work easier to price.',
    },
    {
      id: 'specs',
      label: 'Specifications or a fixture schedule',
      ready: input.hasSpecs,
      detail: input.hasSpecs ? 'You have specifications or a fixture schedule.' : 'Attach specs or a fixture schedule if lighting or materials are specified.',
    },
    {
      id: 'timeline',
      label: 'Timeline',
      ready: input.hasTimeline,
      detail: input.hasTimeline ? 'You know the timing you need.' : 'Add the date you need pricing or the work performed.',
    },
    {
      id: 'access',
      label: 'Site access',
      ready: input.hasSiteAccess,
      detail: input.hasSiteAccess
        ? 'You know how the crew will get into the building.'
        : 'Note occupied hours, a loading dock, or after-hours access.',
    },
  ];

  let score = 0;
  if (input.projectType) score += 8;
  if (input.propertyType) score += 8;
  if (covered) score += 12;
  if (input.phase) score += 8;
  if (input.hasDrawings) score += 16;
  if (input.hasPanelSchedule) score += 12;
  if (input.hasPhotos) score += 8;
  if (input.hasSpecs) score += 10;
  if (input.hasTimeline) score += 10;
  if (input.hasSiteAccess) score += 8;
  score = Math.max(0, Math.min(100, score));

  const label: EstimatorResult['label'] = score >= 75 ? 'Bid-ready' : score >= 45 ? 'Developing' : 'Early';
  const missing = items.filter((item) => !item.ready);
  const ready = items.filter((item) => item.ready);

  const summary =
    label === 'Bid-ready'
      ? 'This package has enough for the estimating desk to start a real review. It is still not a price.'
      : label === 'Developing'
        ? 'A reviewer can start, and a few missing pieces will make the proposal more precise.'
        : 'This is an early request, not a price. Sending it is useful, and the missing items are what to gather next.';

  const nextStep = covered
    ? 'Send the checklist to bids@CruzElectricllc.com or use the form below. Someone at CruzElectric follows up. The score is not a quote and it does not reserve a date.'
    : 'Tell the office the project sits outside Manassas, Northern Virginia, and the DC metro. CruzElectric will say whether it can take the work before anyone treats this as a bid.';

  const message = [
    'Bid readiness checklist from the CruzElectric website.',
    `Project: ${projectLabel}.`,
    `Property: ${propertyLabel}.`,
    `Location: ${area?.label ?? 'Not selected'}.`,
    `Phase: ${phaseLabel}.`,
    `Readiness: ${label} (${score}/100). This is not a price.`,
    ready.length ? `Already in hand: ${ready.map((item) => item.label).join('; ')}.` : 'Nothing on the checklist is marked ready yet.',
    missing.length ? `Still to gather: ${missing.map((item) => item.label).join('; ')}.` : 'Checklist items are marked ready.',
  ].join('\n');

  return {
    score,
    label,
    summary,
    items,
    nextStep,
    message,
    serviceLabel: projectLabel,
  };
}
