import { isAdminRole, REFERENCE_LIST_VERSIONS } from '@odysseus/shared-schemas';
import { ExternalLink, MousePointerClick, Share2, UsersRound, Lock } from 'lucide-react';

import { useAuthStore } from '@domains/authentication';
import { AlertBanner, SubsectionHeader, Well } from '@shared/ui';

import { HELP_TABS } from '../../../../content/helpContent';
import { useHelpNav } from '../HelpNavContext';
import { HelpSection } from '../HelpSection';

import type { HelpTabId } from '../../../../content/helpContent';

const TAB_BLURBS: Partial<Record<HelpTabId, string>> = {
  tubes: 'What every element on a tube cell means — lock states and color coding.',
  storage: 'How tanks, racks, and boxes nest, plus ownership and permissions.',
  'lab-management': 'Track equipment, supplies, and reagents — stock, maintenance, and expiry.',
  donors: 'Browse donor profiles and collection history, and link donors to tubes.',
  researchers: 'How users and researchers differ, and how tubes connect to them.',
  shortcuts: 'Keyboard shortcuts for the grid, the navigator, and the app.',
  administration: 'Manage users, security, catalog values, and system settings.',
};

const REFERENCE_SOURCES = [
  {
    name: 'Cellosaurus',
    url: 'https://www.cellosaurus.org',
    covers: 'cell lines',
    version: REFERENCE_LIST_VERSIONS.cellosaurus,
    license: 'CC BY 4.0',
  },
  {
    name: 'ChEBI',
    url: 'https://www.ebi.ac.uk/chebi',
    covers: 'chemicals',
    version: REFERENCE_LIST_VERSIONS.chebi,
    license: 'CC BY 4.0',
  },
  { name: 'HGNC', url: 'https://www.genenames.org', covers: 'human genes', license: 'CC0' },
  {
    name: 'MGI',
    url: 'https://www.informatics.jax.org',
    covers: 'mouse genes',
    license: 'CC BY 4.0',
  },
];

export function GettingStartedTab() {
  const { user } = useAuthStore();
  const { goToTab } = useHelpNav();
  const isDemo = user?.isDemo ?? false;
  const isAdmin = isAdminRole(user?.role);

  const quickLinks = HELP_TABS.filter(
    tab => tab.id !== 'getting-started' && (isAdmin || !tab.adminOnly)
  );

  return (
    <div className="space-y-8">
      <HelpSection id="gs-grid">
        <p className="text-body-sm text-muted-foreground mb-2">
          Use the navigator sidebar to browse tanks, racks, and boxes. Click a tube in the grid to
          open the Tube Information panel on the right, where you can see its details — cell type,
          donor, researcher, lock status, shared access, and location. Your current location is
          always visible above the grid.
        </p>
        <p className="text-body-sm text-muted-foreground inline-flex items-center gap-1 flex-wrap">
          Racks and boxes assigned to you display your initials. Common (unassigned) spaces show the{' '}
          <UsersRound size={13} className="text-secondary-foreground inline -mt-px" /> icon.
        </p>
      </HelpSection>

      <HelpSection id="gs-edit">
        <p className="text-body-sm text-muted-foreground">
          Click an empty position to add a tube. Double-click an existing tube to edit it, or
          right-click for more options. Select multiple tubes to bulk add or edit. You can also
          copy, cut, and paste tubes between positions. You can only add or edit tubes in boxes
          assigned to you or marked as common.
        </p>
      </HelpSection>

      <HelpSection id="gs-lock">
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <MousePointerClick size={14} className="text-muted-foreground flex-shrink-0 mt-0.5" />
            <p className="text-body-sm text-muted-foreground">
              <span className="text-card-foreground font-medium">Lock</span> a tube to prevent
              others from editing it. Add a lock note to explain why.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <Share2 size={14} className="text-muted-foreground flex-shrink-0 mt-0.5" />
            <p className="text-body-sm text-muted-foreground">
              <span className="text-card-foreground font-medium">Share</span> access with specific
              users so they can still edit a tube you&apos;ve locked.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <Lock size={14} className="text-muted-foreground flex-shrink-0 mt-0.5" />
            <p className="text-body-sm text-muted-foreground">
              See the{' '}
              <button
                type="button"
                onClick={() => goToTab('tubes')}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                Tubes
              </button>{' '}
              tab for the full lock-state legend.
            </p>
          </div>
        </div>
      </HelpSection>

      <HelpSection id="gs-search">
        <p className="text-body-sm text-muted-foreground">
          Find tubes across all storage using the search bar. Use advanced filters to narrow results
          by cell type, donor, researcher, location, and more. Clicking a result navigates directly
          to that tube in the grid. You can also export your search results to CSV.
        </p>
      </HelpSection>

      <HelpSection id="gs-reference-data">
        <p className="mb-2 text-body-sm text-muted-foreground">
          The workbench recognizes cell lines, chemicals and gene names with trimmed copies of these
          public lists, each used under its license. Each computer downloads them once and keeps
          them in the browser, so a name is looked up on your own computer and nothing you type is
          sent anywhere.
        </p>
        <p className="mb-2 text-body-sm text-muted-foreground">
          What the workbench learns as you work, its lab memory, stays in the browser too. To bring
          it to another computer, choose Lab memory, then Save lab memory to a file, and load that
          file on the other computer; loading adds to what that computer already knows. The file
          holds your private names, so keep it wherever you keep your protocol files.
        </p>
        <ul className="mb-2 space-y-1 text-body-sm text-muted-foreground">
          {REFERENCE_SOURCES.map(source => (
            <li key={source.name}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                {source.name}
                <ExternalLink aria-hidden className="h-3 w-3" />
              </a>
              {` · ${source.covers}${source.version ? ` · version ${source.version}` : ''} · ${source.license}`}
            </li>
          ))}
        </ul>
        <p className="text-body-sm text-muted-foreground">
          ChEBI data is from http://www.ebi.ac.uk/chebi - the version of ChEBI is{' '}
          {REFERENCE_LIST_VERSIONS.chebi}.
        </p>
      </HelpSection>

      <section>
        <SubsectionHeader title="Explore the Guide" accent className="mb-3" />
        <div className="grid grid-cols-2 gap-3">
          {quickLinks.map(tab => {
            const Icon = tab.icon;
            return (
              <Well
                key={tab.id}
                onClick={() => goToTab(tab.id)}
                className="group flex items-start gap-3 p-3 text-left"
              >
                <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-none border border-line-faint bg-shade/30 text-secondary-foreground">
                  <Icon size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block text-body font-medium text-card-foreground">
                    {tab.label}
                  </span>
                  <span className="block text-caption leading-snug text-muted-foreground">
                    {TAB_BLURBS[tab.id]}
                  </span>
                </span>
              </Well>
            );
          })}
        </div>
      </section>

      {isDemo && (
        <AlertBanner variant="demo" spacing="none" className="text-body-sm">
          <span className="font-medium">Demo Mode</span> — You&apos;re exploring a sandboxed
          environment. You can freely add, edit, and delete tubes within the demo tanks, but account
          and password changes are disabled.
        </AlertBanner>
      )}
    </div>
  );
}
