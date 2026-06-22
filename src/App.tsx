import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, startTransition, type CSSProperties } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { 
  type ColDef, 
  type ColGroupDef,
  type ValueFormatterParams,
  ModuleRegistry,
  AllEnterpriseModule,
  type GridApi
} from 'ag-grid-enterprise';
import type { IHeaderParams } from 'ag-grid-community';
import { AgChartsCommunityModule } from 'ag-charts-community';
import Papa from 'papaparse';

import 'ag-grid-enterprise/styles/ag-grid.css';
import 'ag-grid-enterprise/styles/ag-theme-quartz.css';
import 'ag-grid-enterprise/styles/agGridQuartzFont.css';

ModuleRegistry.registerModules([AllEnterpriseModule.with(AgChartsCommunityModule)]);

function flattenLeafColDefs(defs: (ColDef | ColGroupDef)[]): ColDef[] {
  const out: ColDef[] = [];
  const walk = (items: (ColDef | ColGroupDef)[]) => {
    for (const item of items) {
      if ((item as ColGroupDef).children) {
        walk((item as ColGroupDef).children!);
      } else {
        out.push(item as ColDef);
      }
    }
  };
  walk(defs);
  return out;
}

function flattenColDefsToHideMap(defs: (ColDef | ColGroupDef)[]): Map<string, boolean> {
  const map = new Map<string, boolean>();
  const walk = (items: (ColDef | ColGroupDef)[]) => {
    for (const col of items) {
      if ((col as ColGroupDef).children) {
        walk((col as ColGroupDef).children!);
      } else {
        const c = col as ColDef;
        const id = c.colId ?? c.field;
        if (id) map.set(id, !!c.hide);
      }
    }
  };
  walk(defs);
  return map;
}

/** Wartości tagów z list 3–14 (nagłówki CSV po migracji z Tag3…Tag14). */
const TAG_VALUE_COLUMN_FIELDS: string[] = [
  'Premium Customers',
  'Tag type',
  'Activity marketing',
  'Activity support',
  'Kamil G Tags',
  'test',
  'Activity Success',
  'Activity HR',
  'Cost Center',
  'Tests',
  'AI',
  'Types',
];

/** Domyślna lista pól tagów (dopóki nie wczytano nagłówka CSV). */
const DEFAULT_TAG_COLUMN_FIELDS: string[] = ['Domain', 'Activity', ...TAG_VALUE_COLUMN_FIELDS];

/**
 * Kolumny tagów = wszystko między „Approved On” a „Sum of Revenue Rates” w nagłówku CSV
 * (uwzględnia ręczne zmiany nazw i liczby kolumn w public/data.csv).
 */
function extractTagColumnFieldsFromCsvHeader(fields: string[]): string[] | null {
  const iApproved = fields.indexOf('Approved On');
  const iFinance = fields.indexOf('Sum of Revenue Rates');
  if (iApproved < 0 || iFinance <= iApproved + 1) return null;
  return fields.slice(iApproved + 1, iFinance);
}

/** Tylko reguły widoku (allowedFields / hiddenPrefixes) — te kolumny muszą zostać ukryte. */
function flattenColDefsToMandatoryHideMap(
  defs: (ColDef | ColGroupDef)[],
  allowedFields: string[] | undefined,
  hiddenFieldPrefixes: string[] | undefined,
): Map<string, boolean> {
  const map = new Map<string, boolean>();
  const walk = (items: (ColDef | ColGroupDef)[]) => {
    for (const col of items) {
      if ((col as ColGroupDef).children) {
        walk((col as ColGroupDef).children!);
      } else {
        const c = col as ColDef;
        const id = c.colId ?? c.field;
        if (id) map.set(id, isColHiddenByViewRules(c, allowedFields, hiddenFieldPrefixes));
      }
    }
  };
  walk(defs);
  return map;
}

/** Domyślnie odznaczone w Settings → Columns availability (wszystkie zakładki). */
const DEFAULT_COLUMNS_POOL_OFF_KEYS = [
  'User Id',
  'Entry Id',
  'User External Id',
  'User Organization Main Role',
  'Group Breadcrumb',
  'Task Id',
  'Task Breadcrumb',
] as const;

function getDefaultColumnPoolAvailability(): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const k of DEFAULT_COLUMNS_POOL_OFF_KEYS) {
    out[k] = false;
  }
  /** Status / Type: brak wpisu = domyślnie włączone w Columns availability (checkbox zaznaczony). */
  return out;
}

function isColHiddenByViewRules(
  col: ColDef,
  allowedFields: string[] | undefined,
  hiddenFieldPrefixes: string[] | undefined,
): boolean {
  const field = col.field;
  const colId = col.colId;
  let shouldHide = false;
  if (allowedFields && allowedFields.length > 0) {
    if (field) {
      shouldHide = !allowedFields.includes(field);
    } else if (colId && colId !== 'ag-Grid-AutoColumn') {
      shouldHide = !allowedFields.includes(colId);
    }
  } else if (hiddenFieldPrefixes && hiddenFieldPrefixes.length > 0) {
    const target = field ?? colId;
    if (target) {
      shouldHide = hiddenFieldPrefixes.some((prefix) => target.startsWith(prefix));
    }
  }
  return shouldHide;
}

interface GroupCollapseHeaderParams extends IHeaderParams {
  expanded: boolean;
  onToggle: () => void;
}

function GroupCollapseHeader(props: GroupCollapseHeaderParams) {
  return (
    <div className="tc-auto-group-header-inner">
      <span className="tc-auto-group-header-title">{props.displayName}</span>
      <button
        type="button"
        className="tc-auto-group-header-icon-btn"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          props.onToggle();
        }}
        aria-label={props.expanded ? 'Collapse groups' : 'Expand groups'}
        title={props.expanded ? 'Collapse groups' : 'Expand groups'}
      >
        <i
          className={`fas ${props.expanded ? 'fa-compress-arrows-alt' : 'fa-expand-arrows-alt'}`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

interface TimeEntry {
  "Entry Id": string;
  "Entry Date": string;
  Year: string;
  Quarter: string;
  Month: string;
  Week: string;
  Duration: string;
  "Entry From": string;
  "Entry To": string;
  Billable: string;
  Invoiced: string;
  "Entry Note": string;
  "User Name": string;
  "Group Name": string;
  "Task Name": string;
  "Project": string;
  "Sum of Revenue Rates": string;
  Revenue: string;
  "Sum of Cost Rates": string;
  Costs: string;
  "Margin": string;
  /** Ostatnie wartości Duration (do sparkline) – ustawiane przy ładowaniu danych */
  durationSparkline?: number[];
  [key: string]: any;
}

interface GridSettings {
  showSidebar: boolean;
  /** Panel „Filters” w bocznym pasku AG Grid (obok Columns). */
  showFiltersInSidebar: boolean;
  showFloatingFilter: boolean;
  showColumnMenu: boolean;
  showSearchInColumns: boolean;
  showRowNumbers: boolean;
  showRowCheckboxes: boolean;
  enableRowSpanning: boolean;
  enableRowPinning: boolean;
  enablePagination: boolean;
  showRowGroupPanel: boolean;
  enableColumnSpanning: boolean;
  showGrandTotalRow: boolean;
  showContextMenu: boolean;
  showStatusBar: boolean;
}

type GridSettingsUpdater = (updater: (prev: GridSettings) => GridSettings) => void;

type ExportFormat = 'csv' | 'xlsx' | 'pdf';
type ExportScope = 'full' | 'displayed' | 'withoutLastLevel';
type PeriodOption = 'week' | 'month';

const EXPORT_FORMAT_OPTIONS: Array<{ value: ExportFormat; label: string }> = [
  { value: 'xlsx', label: '.xlsx' },
  { value: 'csv', label: '.csv' },
  { value: 'pdf', label: '.pdf' },
];

const EXPORT_SCOPE_OPTIONS: Array<{ value: ExportScope; label: string }> = [
  { value: 'full', label: 'All data' },
  { value: 'displayed', label: 'Current view' },
];

const PERIOD_OPTIONS: Array<{ value: PeriodOption; label: string }> = [
  { value: 'week', label: 'Last week' },
  { value: 'month', label: 'Last month' },
];

const SPARKLINE_EXPORT_COL_IDS = new Set([
  'durationAcc',
  'revenueAcc',
  'costAcc',
  'marginAcc',
]);

function getExportColumnKeysExcludingSparklines(api: GridApi): string[] {
  const cols = (api as any).getAllDisplayedColumns?.() ?? [];
  const keys: string[] = [];
  for (const col of cols) {
    if (!col || typeof col.getColDef !== 'function') continue;
    const def = col.getColDef();
    const colId =
      typeof col.getColId === 'function' ? col.getColId() : (def.colId ?? def.field);
    if (!colId) continue;
    if (SPARKLINE_EXPORT_COL_IDS.has(colId)) continue;
    if (def.cellRenderer === 'agSparklineCellRenderer') continue;
    keys.push(colId);
  }
  return keys;
}

function getExportParams(
  api: GridApi | null,
  scope: ExportScope,
  opts?: { withoutTimeEntries?: boolean },
): Record<string, unknown> {
  if (!api) return {};

  const columnKeys = getExportColumnKeysExcludingSparklines(api);
  const colParam = columnKeys.length > 0 ? { columnKeys } : {};

  const shouldSkipTimeEntries =
    !!opts?.withoutTimeEntries && ((api as any).getRowGroupColumns?.() ?? []).length > 0;
  const timeEntriesParam = shouldSkipTimeEntries
    ? {
        // omit leaf/detail rows under the final group level
        shouldRowBeSkipped: (params: { node: any }) => {
          const node = params.node;
          if (node.footer) return false;
          return !node.group;
        },
      }
    : {};

  if (scope === 'full') {
    return { ...colParam, ...timeEntriesParam };
  }

  if (scope === 'displayed') {
    const n = api.getDisplayedRowCount();
    const rowPositions: { rowIndex: number; rowPinned: null }[] = [];
    for (let i = 0; i < n; i += 1) {
      rowPositions.push({ rowIndex: i, rowPinned: null });
    }
    return { ...colParam, rowPositions, ...timeEntriesParam };
  }

  // Without the last level: only group rows (omit leaf/detail rows under the final group level).
  const groupCols = (api as any).getRowGroupColumns?.() ?? [];
  if (!groupCols.length) return colParam;

  return {
    ...colParam,
    shouldRowBeSkipped: (params: { node: any }) => {
      const node = params.node;
      if (node.footer) return false;
      return !node.group;
    },
  };
}

interface GridViewProps {
  viewId: string;
  rowData: TimeEntry[];
  visible: boolean;
  allowRowGrouping: boolean;
  hiddenFieldPrefixes?: string[];
  showGroupToggle?: boolean;
  allowedFields?: string[];
  groupByColumns?: string[];
  firstColumnFlex?: number;
  /** Włącza pivot: kolumny z unikalnych wartości pivotColumn, komórki = agg (np. sum Duration) */
  enablePivot?: boolean;
  pivotColumn?: string;
  showSparklines?: boolean;
  onDeleteSelected?: (rows: TimeEntry[]) => void;
  onDuplicateSelected?: (rows: TimeEntry[]) => void;
  onAddNewEntry?: () => void;
  onEditEntry?: () => void;
  isApprovalsView?: boolean;
  settings: GridSettings;
  updateSettings: GridSettingsUpdater;
  onGroupByColumnsChange?: (groupBy: string[]) => void;
  lockedGroupFields?: string[];
  /** Free plan: daily approvals layout, approval actions replaced with upgrade CTA */
  isApprovalsPlanFree?: boolean;
  /** Label for grouped approvals columns (User / Entry Date...) */
  approvalsHeaderLabel?: string;
  /** Registers handler to restore default view for this tab */
  onRegisterRestoreDefaultView?: (viewId: string, handler: () => void) => void;
  /** Registers handler to save current grid state as the new default for this tab */
  onRegisterSaveView?: (viewId: string, handler: (() => void) | undefined) => void;
  /** Notifies parent when unsaved column/filter/grouping changes vs saved snapshot */
  onViewDirtyChange?: (viewId: string, dirty: boolean) => void;
  /** Nagłówek z Papa.parse — budowa kolumn tagów wg kolejności w pliku CSV */
  csvColumnFields?: string[] | null;
}

/** Wycina kolumny o podanych `field` z drzewa (także z grup) i wstawia je pod jednym nagłówkiem (np. "Daily approvals"). */
function wrapDefaultGroupingUnderApprovalsHeader(
  defs: (ColDef | ColGroupDef)[],
  fields: string[],
  label: string,
): (ColDef | ColGroupDef)[] {
  if (!fields.length) return defs;
  const set = new Set(fields);
  const extracted: ColDef[] = [];

  const visit = (items: (ColDef | ColGroupDef)[]): (ColDef | ColGroupDef)[] => {
    const out: (ColDef | ColGroupDef)[] = [];
    for (const item of items) {
      const anyItem = item as ColGroupDef & { children?: (ColDef | ColGroupDef)[] };
      if (anyItem.children && Array.isArray(anyItem.children)) {
        const kids = visit(anyItem.children);
        if (kids.length > 0) {
          out.push({ ...item, children: kids } as ColGroupDef);
        }
      } else {
        const col = item as ColDef;
        if (col.field && set.has(col.field)) {
          extracted.push({ ...col });
        } else {
          out.push(item);
        }
      }
    }
    return out;
  };

  const remaining = visit(defs);
  const ordered = fields
    .map((f) => extracted.find((c) => c.field === f))
    .filter((c): c is ColDef => !!c);
  if (!ordered.length) return defs;
  return [{ headerName: label, children: ordered }, ...remaining];
}

/** One uppercase letter — first character of the first name (Figma Cell - Avatar). */
function userAvatarLetter(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const ch = parts[0].charAt(0);
  return ch ? ch.toUpperCase() : '?';
}

/**
 * Figma `--background/avatar-*` tokens on Cell - Avatar (Operations hub table).
 */
const USER_AVATAR_BACKGROUND_TOKENS = [
  '#5c6bc0',
  '#8d6e63',
  '#ffca28',
  '#26c6da',
  '#42a5f5',
  '#9ccc65',
  '#26a69a',
  '#ec407a',
] as const;

function userAvatarBackground(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) {
    h = (h + name.charCodeAt(i) * 31) % USER_AVATAR_BACKGROUND_TOKENS.length;
  }
  return USER_AVATAR_BACKGROUND_TOKENS[h];
}

function GridView({
  viewId,
  rowData,
  visible,
  allowRowGrouping,
  hiddenFieldPrefixes,
  showGroupToggle,
  allowedFields,
  groupByColumns,
  firstColumnFlex,
  enablePivot,
  pivotColumn,
  onDeleteSelected,
  onDuplicateSelected,
  showSparklines,
  onAddNewEntry,
  onEditEntry,
  isApprovalsView,
  settings,
  updateSettings,
  onGroupByColumnsChange,
  lockedGroupFields,
  isApprovalsPlanFree,
  approvalsHeaderLabel,
  onRegisterRestoreDefaultView,
  onRegisterSaveView,
  onViewDirtyChange,
  csvColumnFields,
}: GridViewProps) {
  const gridApiRef = useRef<GridApi | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const rowActionsIslandRef = useRef<HTMLDivElement | null>(null);
  /** When AG Grid omits `event` on cell mouse out, immediate clear hides the island before the pointer can reach it. */
  const rowHoverLeaveTimeoutRef = useRef<number | null>(null);
  const ROW_ACTION_ISLAND_LEAVE_DELAY_MS = 120;
  const theme = 'ag-theme-quartz';
  const didInitTimeInProjectsExpandRef = useRef(false);
  const [isViewDirty, setIsViewDirty] = useState(false);
  const defaultViewSnapshotRef = useRef<{
    columnState: any[];
    filterModel: any;
    pivotMode: boolean;
    rowGroupColIds: string[];
  } | null>(null);

  const stableStringify = useCallback((value: any): string => {
    const seen = new WeakSet();
    const normalize = (v: any): any => {
      if (v === null || typeof v !== 'object') return v;
      if (seen.has(v)) return undefined;
      seen.add(v);
      if (Array.isArray(v)) return v.map(normalize);
      const out: Record<string, any> = {};
      Object.keys(v).sort().forEach((k) => {
        out[k] = normalize(v[k]);
      });
      return out;
    };
    return JSON.stringify(normalize(value));
  }, []);

  const getCurrentViewSignature = useCallback((api: any) => {
    const columnState = api.getColumnState?.() ?? [];
    const filterModel = api.getFilterModel?.() ?? null;
    const pivotMode = !!api.isPivotMode?.();
    const rowGroupCols = api.getRowGroupColumns?.() ?? [];
    const rowGroupColIds: string[] = rowGroupCols
      .map((c: any) => c?.getColId?.())
      .filter((v: any) => typeof v === 'string' && v.length > 0);
    return {
      columnState,
      filterModel,
      pivotMode,
      rowGroupColIds,
    };
  }, []);

  const updateDirtyState = useCallback(() => {
    const api = gridApiRef.current as any;
    const snap = defaultViewSnapshotRef.current;
    if (!api || !snap) return;
    const current = getCurrentViewSignature(api);
    const dirty =
      stableStringify(current) !== stableStringify(snap);
    setIsViewDirty(dirty);
  }, [getCurrentViewSignature, stableStringify]);

  const [hoveredRow, setHoveredRow] = useState<{
    node: any;
    rowId?: string;
    rowIndex?: string | number;
    top: number;
    height: number;
    colLeft: number;
    colRight: number;
    /** Szerokość kontenera siatki — do pozycjonowania wyspy po `right` (bez sztywnego `width`). */
    containerWidth: number;
  } | null>(null);

  // W Approvals nie musimy mierzyć DOM ani odświeżać stanu dla każdej komórki.
  // Zapamiętujemy ostatni najechany "grupowy" węzeł po key/field, żeby nie robić setState za często.
  const lastApprovalHoverRef = useRef<{ key: string; field: string } | null>(null);

  const [isDetailsSheetOpen, setIsDetailsSheetOpen] = useState(false);
  const [detailsStatus, setDetailsStatus] = useState<'approved' | 'rejected' | 'pending'>('approved');

  const isReopenVariant = useCallback((node: any) => {
    const key = String(node?.key ?? '');
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * 31 + key.charCodeAt(i)) | 0;
    }
    // Co któryś węzeł (ok. 1/3) dostaje wariant z \"reopen\"
    return (Math.abs(hash) % 3) === 0;
  }, []);

  const isRejectedVariant = useCallback((node: any) => {
    const key = String(node?.key ?? '');
    let hash = 7;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * 29 + key.charCodeAt(i)) | 0;
    }
    // Podzbiór węzłów z Reopen dostaje status "rejected"
    return (Math.abs(hash) % 2) === 0;
  }, []);

  const openDetailsSheet = useCallback((node?: any) => {
    if (!isApprovalsView) return;
    let status: 'approved' | 'rejected' | 'pending' = 'pending';
    if (node) {
      if (isReopenVariant(node)) {
        status = isRejectedVariant(node) ? 'rejected' : 'approved';
      } else {
        status = 'pending';
      }
    }
    setDetailsStatus(status);
    setIsDetailsSheetOpen(true);
  }, [isApprovalsView, isReopenVariant, isRejectedVariant]);

  const closeDetailsSheet = useCallback(() => {
    setIsDetailsSheetOpen(false);
  }, []);

  const cancelPendingRowHoverClear = useCallback(() => {
    if (rowHoverLeaveTimeoutRef.current != null) {
      clearTimeout(rowHoverLeaveTimeoutRef.current);
      rowHoverLeaveTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => () => cancelPendingRowHoverClear(), [cancelPendingRowHoverClear]);

  const clearHoveredRow = useCallback(() => {
    cancelPendingRowHoverClear();
    setHoveredRow(null);
    lastApprovalHoverRef.current = null;
    requestAnimationFrame(() => {
      gridContainerRef.current?.querySelectorAll('.ag-row.ag-row-hover').forEach((el) => el.classList.remove('ag-row-hover'));
    });
  }, [cancelPendingRowHoverClear]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportMoreMenuOpen, setExportMoreMenuOpen] = useState(false);
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodOption>('month');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('xlsx');
  const [exportScope, setExportScope] = useState<ExportScope>('full');
  const [exportWithoutTimeEntries, setExportWithoutTimeEntries] = useState(false);
  const [settingsView, setSettingsView] = useState<
    'root' | 'headers' | 'rows' | 'other' | 'columnsAvailability'
  >('root');
  const [columnPoolAvailability, setColumnPoolAvailability] = useState<Record<string, boolean>>(
    getDefaultColumnPoolAvailability,
  );
  const columnPoolAvailabilityKey = useMemo(
    () => JSON.stringify(columnPoolAvailability),
    [columnPoolAvailability],
  );
  const [showSidebar, showFiltersInSidebar, showFloatingFilter, showColumnMenu, showSearchInColumns, showRowNumbers,
    showRowCheckboxes, enableRowSpanning, enableRowPinning, enablePagination, showRowGroupPanel,
    enableColumnSpanning, showGrandTotalRow, showContextMenu, showStatusBar] = [
      settings.showSidebar,
      settings.showFiltersInSidebar,
      settings.showFloatingFilter,
      settings.showColumnMenu,
      settings.showSearchInColumns,
      settings.showRowNumbers,
      settings.showRowCheckboxes,
      settings.enableRowSpanning,
      settings.enableRowPinning,
      settings.enablePagination,
      settings.showRowGroupPanel,
      settings.enableColumnSpanning,
      settings.showGrandTotalRow,
      settings.showContextMenu,
      settings.showStatusBar,
    ];

  const sideBarConfig = useMemo(
    () => ({
      toolPanels: [
        {
          id: 'columns',
          labelDefault: 'Columns',
          labelKey: 'columns',
          iconKey: 'columns',
          toolPanel: 'agColumnsToolPanel',
          toolPanelParams: {
            suppressPivotMode: true,
            suppressPivots: true,
            /** Hierarchia tylko w panelu „Columns”; siatka zostaje płaska (setColumnLayout + docs AG Grid). */
            suppressSyncLayoutWithGrid: true,
          },
        },
        ...(showFiltersInSidebar
          ? [
              {
                id: 'filters',
                labelDefault: 'Filters',
                labelKey: 'filters',
                iconKey: 'filter',
                toolPanel: 'agFiltersToolPanel',
              },
            ]
          : []),
      ],
    }),
    [showFiltersInSidebar],
  );

  const [groupsExpanded, setGroupsExpanded] = useState(true);
  const [selectedCount, setSelectedCount] = useState(0);
  const [hasApprovalGroupSelected, setHasApprovalGroupSelected] = useState(false);
  const [approvalCommentModal, setApprovalCommentModal] = useState<{
    open: boolean;
    action: 'approve' | 'reject' | null;
    source: 'single' | 'bulk';
    targets: Array<{
      id: string;
      title: string;
      scope: string;
      history: Array<{
        action: string;
        user: string;
        modified: string;
        comment: string;
      }>;
    }>;
  }>({ open: false, action: null, source: 'single', targets: [] });
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const periodMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [settingsPanelStyle, setSettingsPanelStyle] = useState<CSSProperties>({});
  const prevSidebarEnabledRef = useRef<boolean | null>(null);

  const applyLockedGroupCellsUi = useCallback(() => {
    if (!gridContainerRef.current || !lockedGroupFields?.length) return;
    const lockSet = new Set(lockedGroupFields);
    const cells = Array.from(
      gridContainerRef.current.querySelectorAll('.ag-column-drop-cell[col-id]'),
    ) as HTMLElement[];

    cells.forEach((cell) => {
      const colId = cell.getAttribute('col-id') ?? '';
      if (lockSet.has(colId)) {
        cell.classList.add('tc-group-lock');
      } else {
        cell.classList.remove('tc-group-lock');
      }
    });
  }, [lockedGroupFields]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
      if (periodMenuRef.current && !periodMenuRef.current.contains(e.target as Node)) {
        setPeriodMenuOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!exportMenuOpen) {
      setExportMoreMenuOpen(false);
    }
  }, [exportMenuOpen]);

  const updateSettingsPanelPosition = useCallback(() => {
    const button = settingsButtonRef.current;
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const topbar = button.closest('.tc-grid-topbar') as HTMLElement | null;
    const topbarRect = topbar?.getBoundingClientRect();
    const preferredTop = Math.max(16, Math.round(rect.bottom + 8));
    const preferredRight = Math.max(24, Math.round(window.innerWidth - (topbarRect?.right ?? window.innerWidth) + 24));
    const availableHeight = Math.max(320, window.innerHeight - preferredTop - 12);
    const height = Math.min(891, availableHeight);
    const top = Math.min(preferredTop, Math.max(16, window.innerHeight - height - 12));

    setSettingsPanelStyle({
      top,
      right: preferredRight,
      height,
      maxHeight: availableHeight,
    });
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;

    updateSettingsPanelPosition();
    window.addEventListener('resize', updateSettingsPanelPosition);
    window.addEventListener('scroll', updateSettingsPanelPosition, true);

    return () => {
      window.removeEventListener('resize', updateSettingsPanelPosition);
      window.removeEventListener('scroll', updateSettingsPanelPosition, true);
    };
  }, [settingsOpen, updateSettingsPanelPosition]);

  useEffect(() => {
    if (!showRowCheckboxes) setSelectedCount(0);
  }, [showRowCheckboxes]);

  useEffect(() => {
    if (!gridContainerRef.current || !lockedGroupFields?.length) return;
    applyLockedGroupCellsUi();
    const observer = new MutationObserver(() => applyLockedGroupCellsUi());
    observer.observe(gridContainerRef.current, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'col-id'],
    });
    return () => observer.disconnect();
  }, [lockedGroupFields, applyLockedGroupCellsUi]);

  const baseColDefsRef = useRef<(ColDef | ColGroupDef)[]>([]);

  const applyColSettings = useCallback(
    (cols: (ColDef | ColGroupDef)[]): (ColDef | ColGroupDef)[] =>
      cols.map((col: any) => {
        if (col.children) {
          return { ...col, children: applyColSettings(col.children) };
        }

        const field: string | undefined = col.field;
        const colId: string | undefined = col.colId;

        const shouldHide = isColHiddenByViewRules(col, allowedFields, hiddenFieldPrefixes);
        const poolKey = colId ?? field;
        const isCustomFieldAvailabilityKey = poolKey === 'Status' || poolKey === 'Type';
        let hide = shouldHide || col.hide;
        if (isCustomFieldAvailabilityKey && columnPoolAvailability[poolKey] === false) {
          hide = true;
        }

        let suppressColumnsToolPanel = !!col.suppressColumnsToolPanel;
        if (poolKey && columnPoolAvailability[poolKey] !== undefined) {
          if (isCustomFieldAvailabilityKey) {
            suppressColumnsToolPanel = false;
          } else {
            suppressColumnsToolPanel = !columnPoolAvailability[poolKey];
          }
        }

        const shouldGroup =
          allowRowGrouping &&
          field &&
          (groupByColumns && groupByColumns.length > 0
            ? groupByColumns.includes(field)
            : !!col.rowGroup);

        const groupIndex =
          shouldGroup && groupByColumns && field
            ? groupByColumns.indexOf(field)
            : -1;

        const isPivotCol = !!enablePivot && !!pivotColumn && field === pivotColumn;
        const isPivotValueCol = !!enablePivot && field === 'Duration';
        // W widoku pivot (People) jedyna miara to Duration – pozostałe kolumny bez aggFunc
        const aggFunc =
          enablePivot ? (isPivotValueCol ? 'sum' : undefined) : col.aggFunc;

        return {
          ...col,
          floatingFilter: showFloatingFilter && showSearchInColumns,
          filter: showFloatingFilter ? (col.filter ?? true) : false,
          suppressHeaderMenuButton: !showColumnMenu,
          hide,
          suppressColumnsToolPanel,
          rowGroup: shouldGroup,
          ...(groupIndex >= 0 ? { rowGroupIndex: groupIndex } : {}),
          ...(isPivotCol && { pivot: true }),
          aggFunc,
        };
      }),
    [
      allowRowGrouping,
      hiddenFieldPrefixes,
      allowedFields,
      groupByColumns,
      enablePivot,
      pivotColumn,
      showFloatingFilter,
      showSearchInColumns,
      showColumnMenu,
      columnPoolAvailability,
    ],
  );

  const approvalGroupField = useMemo(
    () =>
      isApprovalsView && groupByColumns && groupByColumns.length > 0
        ? groupByColumns[groupByColumns.length - 1]
        : 'Entry Date',
    [isApprovalsView, groupByColumns],
  );

  const applyGridSettings = useCallback(() => {
    const api = gridApiRef.current;
    if (!api || baseColDefsRef.current.length === 0 || !visible) return;

    const maybeSizeColumnsToFit = () => {
      // Jeśli używamy flex na auto-group column, to ona sama "wypełnia" wolne miejsce.
      // sizeColumnsToFit potrafi walczyć z flexem i efekt bywa niezauważalny.
      if (allowRowGrouping && firstColumnFlex) return;

      const bodyRect = (api as any).getGridBodyClientRect?.();
      const gridWidth: number | undefined = bodyRect?.width;
      const cols = (api as any).getAllDisplayedColumns?.() ?? [];
      if (!gridWidth || !cols.length) return;

      const totalColsWidth = cols.reduce((sum: number, col: any) => {
        const w = typeof col?.getActualWidth === 'function' ? col.getActualWidth() : 0;
        return sum + (Number.isFinite(w) ? w : 0);
      }, 0);

      // Dopasuj tylko, jeśli kolumny realnie nie zajmują całej szerokości.
      if (totalColsWidth > 0 && totalColsWidth < gridWidth - 24) {
        (api as any).sizeColumnsToFit?.();
      }
    };

    {
      const openedToolPanel = (api as any).getOpenedToolPanel?.();
      api.setGridOption('sideBar', showSidebar ? sideBarConfig : false);
      if (showSidebar) {
        if (openedToolPanel === 'filters' && !showFiltersInSidebar) {
          (api as any).openToolPanel?.('columns');
        } else if (openedToolPanel) {
          const stillExists = sideBarConfig.toolPanels.some((p: { id: string }) => p.id === openedToolPanel);
          if (stillExists) {
            (api as any).openToolPanel?.(openedToolPanel);
          } else if (sideBarConfig.toolPanels.length) {
            (api as any).openToolPanel?.(sideBarConfig.toolPanels[0].id);
          }
        }
      }
      prevSidebarEnabledRef.current = showSidebar;
    }
    api.setGridOption('rowNumbers', showRowNumbers);
    (api as any).setGridOption('enableRowSpanning', enableRowSpanning);
    api.setGridOption('enableRowPinning', enableRowPinning);
    api.setGridOption('pagination', enablePagination);
    api.setGridOption('rowGroupPanelShow', allowRowGrouping && showRowGroupPanel ? 'always' : 'never');
    (api as any).setGridOption('enableColumnSpanning', enableColumnSpanning);
    api.setGridOption('grandTotalRow', showGrandTotalRow ? 'bottom' : undefined);
    api.setGridOption('suppressContextMenu', !showContextMenu);
    api.setGridOption('statusBar', showStatusBar ? {
      statusPanels: [
        { statusPanel: 'agTotalAndFilteredRowCountComponent', align: 'left' },
        { statusPanel: 'agTotalRowCountComponent', align: 'center' },
        { statusPanel: 'agAggregationComponent', align: 'right' },
      ]
    } : undefined);

    api.setGridOption('pivotMode', !!enablePivot);
    const rowSelectionOptions =
      isApprovalsView
        ? {
            mode: 'multiRow' as const,
            checkboxes: true,
            hideDisabledCheckboxes: true,
            isRowSelectable: (node: any) =>
              node.group ? node.field === approvalGroupField : true,
          }
        : showRowCheckboxes
          ? {
              mode: 'multiRow' as const,
              checkboxes: true,
              isRowSelectable: (node: any) => !(node?.group),
            }
          : undefined;
    api.setGridOption('rowSelection', rowSelectionOptions as any);
    (api as any).setGridOption('rowGroup', groupByColumns && groupByColumns.length ? groupByColumns : undefined);

    // Re-applying columnDefs can reset transient column state (visibility/order) coming from the sidebar.
    // Ukrycie z colDef (domyślne hide: true) nie może nadpisywać wyboru użytkownika z panelu Columns —
    // wymuszamy tylko reguły widoku (allowedFields / hiddenPrefixes) oraz jawne hide: false w definicji.
    const prevColumnState = (api as any).getColumnState?.();
    const newColDefs = applyColSettings(baseColDefsRef.current);
    const hideMap = flattenColDefsToHideMap(newColDefs);
    const mandatoryHideMap = flattenColDefsToMandatoryHideMap(
      baseColDefsRef.current,
      allowedFields,
      hiddenFieldPrefixes,
    );
    api.setGridOption('columnDefs', newColDefs);
    if (prevColumnState && typeof (api as any).applyColumnState === 'function') {
      const merged = prevColumnState.map((s: any) => {
        const colId = s.colId;
        if (
          (colId === 'Status' || colId === 'Type') &&
          columnPoolAvailability[colId] === false
        ) {
          return { ...s, hide: true };
        }
        if (mandatoryHideMap.get(colId)) {
          return { ...s, hide: true };
        }
        const defHide = hideMap.get(colId);
        if (defHide === false) {
          return { ...s, hide: false };
        }
        return { ...s, hide: s.hide };
      });
      (api as any).applyColumnState({ state: merged, applyOrder: true });
    }
    api.setGridOption('defaultColDef', {
      sortable: true,
      resizable: true,
      filter: showFloatingFilter,
      floatingFilter: showFloatingFilter && showSearchInColumns,
      editable: true,
      enableRowGroup: allowRowGrouping,
    });

    // Po zastosowaniu columnDefs dopasuj szerokości, jeśli jest miejsce.
    // (pozwól gridowi się ułożyć; w praktyce lepiej działa niż pojedynczy rAF)
    requestAnimationFrame(() => requestAnimationFrame(maybeSizeColumnsToFit));
  }, [
    visible,
    sideBarConfig,
    applyColSettings,
    allowRowGrouping,
    firstColumnFlex,
    enablePivot,
    showRowCheckboxes,
    showSidebar,
    showFiltersInSidebar,
    showRowNumbers,
    enableRowSpanning,
    enableRowPinning,
    enablePagination,
    showRowGroupPanel,
    enableColumnSpanning,
    showGrandTotalRow,
    showContextMenu,
    showStatusBar,
    showFloatingFilter,
    showSearchInColumns,
    groupByColumns,
    isApprovalsView,
    allowedFields,
    hiddenFieldPrefixes,
    columnPoolAvailability,
  ]);

  const fitColumnsIfRoom = useCallback(() => {
    const api = gridApiRef.current;
    if (!api || !visible) return;
    if (allowRowGrouping && firstColumnFlex) return;
    const bodyRect = (api as any).getGridBodyClientRect?.();
    const gridWidth: number | undefined = bodyRect?.width;
    const cols = (api as any).getAllDisplayedColumns?.() ?? [];
    if (!gridWidth || !cols.length) return;
    const totalColsWidth = cols.reduce((sum: number, col: any) => {
      const w = typeof col?.getActualWidth === 'function' ? col.getActualWidth() : 0;
      return sum + (Number.isFinite(w) ? w : 0);
    }, 0);
    if (totalColsWidth > 0 && totalColsWidth < gridWidth - 24) {
      (api as any).sizeColumnsToFit?.();
    }
  }, [visible, allowRowGrouping, firstColumnFlex]);

  // Default: in "Time in projects" expand all group levels except the last one.
  useEffect(() => {
    if (viewId !== 'view-2') return;
    if (!visible) return;
    if (!allowRowGrouping) return;
    if (didInitTimeInProjectsExpandRef.current) return;
    if (!groupByColumns || groupByColumns.length < 2) return;
    const api = gridApiRef.current as any;
    if (!api) return;

    const maxLevelToExpand = groupByColumns.length - 2; // expand everything except last level
    requestAnimationFrame(() => {
      api.forEachNode?.((node: any) => {
        if (node?.group) {
          node.setExpanded(node.level <= maxLevelToExpand);
        }
      });
      didInitTimeInProjectsExpandRef.current = true;
      setGroupsExpanded(true);
    });
  }, [viewId, visible, allowRowGrouping, groupByColumns]);

  const runExport = useCallback((
    format: ExportFormat,
    scope: ExportScope,
    options?: { withoutTimeEntries?: boolean },
  ) => {
    const api = gridApiRef.current as any;
    if (!api) return;
    const params = getExportParams(api, scope, {
      withoutTimeEntries: options?.withoutTimeEntries,
    });
    if (format === 'csv') {
      api.exportDataAsCsv(params);
    } else if (format === 'xlsx' && typeof api.exportDataAsExcel === 'function') {
      api.exportDataAsExcel(params);
    } else if (format === 'pdf') {
      window.print();
    }
  }, []);

  const downloadExportReport = useCallback(() => {
    runExport(exportFormat, exportScope, {
      withoutTimeEntries: exportWithoutTimeEntries,
    });
    setExportMoreMenuOpen(false);
    setExportMenuOpen(false);
  }, [exportFormat, exportScope, exportWithoutTimeEntries, runExport]);

  const captureDefaultViewSnapshot = useCallback((api: any) => {
    if (defaultViewSnapshotRef.current) return;
    if (!api) return;
    const columnState = api.getColumnState?.() ?? [];
    const filterModel = api.getFilterModel?.() ?? null;
    const pivotMode = !!api.isPivotMode?.();
    const rowGroupCols = api.getRowGroupColumns?.() ?? [];
    const rowGroupColIds: string[] = rowGroupCols
      .map((c: any) => c?.getColId?.())
      .filter((v: any) => typeof v === 'string' && v.length > 0);
    defaultViewSnapshotRef.current = { columnState, filterModel, pivotMode, rowGroupColIds };
    setIsViewDirty(false);
  }, []);

  const saveView = useCallback(() => {
    const api = gridApiRef.current as any;
    if (!api) return;
    const columnState = api.getColumnState?.() ?? [];
    const filterModel = api.getFilterModel?.() ?? null;
    const pivotMode = !!api.isPivotMode?.();
    const rowGroupCols = api.getRowGroupColumns?.() ?? [];
    const rowGroupColIds: string[] = rowGroupCols
      .map((c: any) => c?.getColId?.())
      .filter((v: any) => typeof v === 'string' && v.length > 0);
    defaultViewSnapshotRef.current = { columnState, filterModel, pivotMode, rowGroupColIds };
    setIsViewDirty(false);
    onViewDirtyChange?.(viewId, false);
  }, [viewId, onViewDirtyChange]);

  const restoreDefaultView = useCallback(() => {
    const api = gridApiRef.current as any;
    const snap = defaultViewSnapshotRef.current;
    if (!api || !snap) return;
    setColumnPoolAvailability(getDefaultColumnPoolAvailability());
    api.setFilterModel?.(snap.filterModel ?? null);
    if (typeof api.setPivotMode === 'function') {
      api.setPivotMode(!!snap.pivotMode);
    }
    if (typeof api.applyColumnState === 'function') {
      api.applyColumnState({ state: snap.columnState, applyOrder: true });
    }
    if (typeof api.setRowGroupColumns === 'function' && snap.rowGroupColIds.length) {
      api.setRowGroupColumns(snap.rowGroupColIds);
    }
    api.onFilterChanged?.();
    requestAnimationFrame(() => {
      applyGridSettings();
      setIsViewDirty(false);
    });
  }, [applyGridSettings]);

  useEffect(() => {
    if (!onRegisterRestoreDefaultView) return;
    onRegisterRestoreDefaultView(viewId, restoreDefaultView);
  }, [onRegisterRestoreDefaultView, restoreDefaultView, viewId]);

  useEffect(() => {
    onViewDirtyChange?.(viewId, isViewDirty);
  }, [isViewDirty, viewId, onViewDirtyChange]);

  useEffect(() => {
    return () => {
      onViewDirtyChange?.(viewId, false);
    };
  }, [viewId, onViewDirtyChange]);

  useEffect(() => {
    if (!onRegisterSaveView) return;
    onRegisterSaveView(viewId, saveView);
    return () => {
      onRegisterSaveView(viewId, undefined);
    };
  }, [onRegisterSaveView, saveView, viewId]);

  const handleGroupExpandCollapse = useCallback(() => {
    const api = gridApiRef.current;
    if (!api) return;
    if (groupsExpanded) {
      api.collapseAll();
      setGroupsExpanded(false);
    } else {
      const maxLevel =
        (groupByColumns && groupByColumns.length > 0
          ? groupByColumns.length
          : Number.MAX_SAFE_INTEGER) - 1;
      api.forEachNode((node: any) => {
        if (node.group) {
          node.setExpanded(node.level < maxLevel);
        }
      });
      setGroupsExpanded(true);
    }
  }, [groupsExpanded, groupByColumns]);

  const handleSelectionChanged = useCallback((params: any) => {
    if (!params?.api) return;
    const rows = params.api.getSelectedRows();
    setSelectedCount(rows?.length ?? 0);

    const selectedNodes: any[] = [];
    params.api.forEachNode((node: any) => {
      if (node.isSelected && node.isSelected()) {
        selectedNodes.push(node);
      }
    });
    const hasGroupDay = selectedNodes.some(
      (node: any) => node.group && node.field === approvalGroupField,
    );
    setHasApprovalGroupSelected(hasGroupDay);
  }, [approvalGroupField]);

  const handleColumnRowGroupChanged = useCallback((params: any) => {
    if (!onGroupByColumnsChange || !allowRowGrouping) return;
    const groupedFields = (params?.api?.getRowGroupColumns?.() ?? [])
      .map((col: any) => col?.getColDef?.()?.field)
      .filter((field: unknown): field is string => typeof field === 'string' && field.length > 0);
    const locked = (lockedGroupFields ?? []).filter((field) => field && field.length > 0);
    const missingLocked = locked.filter((field) => !groupedFields.includes(field));
    const next = missingLocked.length
      ? [...locked, ...groupedFields.filter((f: string) => !locked.includes(f))]
      : groupedFields;
    onGroupByColumnsChange(next);
    requestAnimationFrame(() => applyLockedGroupCellsUi());
  }, [allowRowGrouping, onGroupByColumnsChange, lockedGroupFields, applyLockedGroupCellsUi]);

  const handleClearSelection = useCallback(() => {
    gridApiRef.current?.deselectAll();
    setSelectedCount(0);
    setHasApprovalGroupSelected(false);
  }, []);

  const handleDeleteSelected = useCallback(() => {
    const api = gridApiRef.current;
    if (!api || !onDeleteSelected) return;
    const rows = api.getSelectedRows();
    if (rows.length === 0) return;
    onDeleteSelected(rows);
    api.deselectAll();
    setSelectedCount(0);
    setHasApprovalGroupSelected(false);
  }, [onDeleteSelected]);

  const handleDuplicateSelected = useCallback(() => {
    const api = gridApiRef.current;
    if (!api || !onDuplicateSelected) return;
    const rows = api.getSelectedRows();
    if (rows.length === 0) return;
    onDuplicateSelected(rows);
    api.deselectAll();
    setSelectedCount(0);
    setHasApprovalGroupSelected(false);
  }, [onDuplicateSelected]);

  const openApprovalComment = useCallback((action: 'approve' | 'reject', source: 'single' | 'bulk' = 'single') => {
    const makeHash = (v: string) => {
      let h = 0;
      for (let i = 0; i < v.length; i += 1) h = (h * 31 + v.charCodeAt(i)) | 0;
      return Math.abs(h);
    };
    const pick = (seed: number, arr: string[]) => arr[seed % arr.length];

    const targets =
      source === 'bulk'
        ? (() => {
            const api = gridApiRef.current;
            if (!api) return [];
            const selectedGroupNodes: any[] = [];
            api.forEachNode((node: any) => {
              if (node?.isSelected?.() && node?.group && node?.field === approvalGroupField) {
                selectedGroupNodes.push(node);
              }
            });

            return selectedGroupNodes.map((node: any) => {
              const lineage: string[] = [];
              let parent = node?.parent;
              while (parent && parent.level >= 0) {
                if (parent.field && parent.key !== undefined && parent.key !== null) {
                  lineage.unshift(`${parent.field}: ${parent.key}`);
                }
                parent = parent.parent;
              }

              const scope = `${lineage.join(' / ')}${lineage.length ? ' / ' : ''}${approvalGroupField}: ${node?.key ?? '—'}`;
              const seed = makeHash(scope);
              const person = pick(seed, ['Paweł Czaja', 'Anna Kowalska', 'Marek Nowak', 'Julia Adams']);
              const reviewer = pick(seed + 7, ['Team Lead', 'Finance Lead', 'Ops Manager']);
              const firstAction = seed % 2 === 0 ? 'Timesheet submitted' : 'Reminder sent';
              const secondAction = seed % 3 === 0 ? 'Status updated' : 'Comment added';

              return {
                id: String(node?.id ?? `${approvalGroupField}-${node?.key ?? seed}`),
                title: `${approvalGroupField}: ${node?.key ?? '—'}`,
                scope,
                history: [
                  {
                    action: firstAction,
                    user: person,
                    modified: '2026-02-25 09:14',
                    comment: seed % 4 === 0 ? 'Please verify missing entries.' : 'Waiting for final review.',
                  },
                  {
                    action: secondAction,
                    user: reviewer,
                    modified: '2026-02-25 13:42',
                    comment: seed % 5 === 0 ? 'Budget check completed.' : 'Looks good from my side.',
                  },
                ],
              };
            });
          })()
        : [];

    setApprovalCommentModal({ open: true, action, source, targets });
  }, [approvalGroupField]);

  const closeApprovalComment = useCallback(() => {
    setApprovalCommentModal({ open: false, action: null, source: 'single', targets: [] });
  }, []);

  const resolveRowElementFromCellEvent = useCallback((e: any, container: HTMLElement): HTMLElement | null => {
    const target = e?.event?.target as HTMLElement | undefined;
    if (target) {
      const fromEvent = target.closest?.('.ag-row');
      if (fromEvent && container.contains(fromEvent)) return fromEvent as HTMLElement;
    }
    const node = e?.node;
    const rowId = node?.id;
    if (rowId != null && String(rowId).length > 0) {
      const escaped =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(String(rowId))
          : String(rowId).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      const byId = container.querySelector<HTMLElement>(`.ag-row[row-id="${escaped}"]`);
      if (byId) return byId;
    }
    const ri = e?.rowIndex;
    if (ri != null && ri !== '') {
      const byIndex = container.querySelector<HTMLElement>(`.ag-row[row-index="${ri}"]`);
      if (byIndex) return byIndex;
    }
    return null;
  }, []);

  const handleCellMouseOver = useCallback((e: any) => {
    cancelPendingRowHoverClear();
    const node = e?.node;
    const isGroupNode = !!node?.group;

    if (isApprovalsView) {
      // W Approvals tylko zapisujemy "który" grupowy węzeł jest hovered.
      // Dzięki temu nie re-renderujemy i nie mierzymy DOM przy każdym ruchu myszą.
      if (!e?.event) return;
      if (!isGroupNode || node?.field !== approvalGroupField) return;

      const key = String(node?.key ?? '');
      const field = String(node?.field ?? '');
      if (
        lastApprovalHoverRef.current?.key === key &&
        lastApprovalHoverRef.current?.field === field
      ) {
        return;
      }

      lastApprovalHoverRef.current = { key, field };
      setHoveredRow({
        node,
        top: 0,
        height: 0,
        colLeft: 0,
        colRight: 0,
        containerWidth: 0,
      });
      return;
    }

    // W pozostałych widokach ignorujemy grupy i mierzymy pozycję pływającej wyspy.
    // Przy React 18+ domyślny renderingMode w ag-grid-react to "default" — często bez `e.event`;
    // wtedy szukamy wiersza po row-id / row-index (albo wymuszamy renderingMode="legacy" na gridzie).
    if (isGroupNode) return;
    const container = gridContainerRef.current;
    if (!container) return;
    const rowEl = resolveRowElementFromCellEvent(e, container);
    if (!rowEl) return;

    // Zawsze bazujemy na "pierwszej kolumnie" z punktu widzenia UX.
    // Przy grupowaniu jest to auto-group column (drzewko), a nie kolumna selekcji.
    const firstColCell =
      (allowRowGrouping
        ? rowEl.querySelector('.ag-cell[col-id="ag-Grid-AutoColumn"]')
        : null) ||
      rowEl.querySelector('.ag-cell[col-id="Entry Date"]') ||
      rowEl.querySelector('.ag-cell');

    const containerRect = container.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const cellRect = firstColCell
      ? (firstColCell as HTMLElement).getBoundingClientRect()
      : rowRect;

    // Wyspa: prawa krawędź przy prawej krawędzi pierwszej kolumny (bez sztywnego width — unika zawijania ikon).
    const colLeft = cellRect.left - containerRect.left;
    const colRight = cellRect.right - containerRect.left;

    setHoveredRow({
      node,
      rowId: node?.id != null ? String(node.id) : undefined,
      rowIndex: e?.rowIndex,
      top: rowRect.top - containerRect.top,
      height: rowRect.height,
      colLeft,
      colRight,
      containerWidth: containerRect.width,
    });
  }, [
    isApprovalsView,
    allowRowGrouping,
    approvalGroupField,
    resolveRowElementFromCellEvent,
    cancelPendingRowHoverClear,
  ]);

  const handleBodyScroll = useCallback(() => {
    if (isApprovalsView) {
      clearHoveredRow();
      return;
    }
    const container = gridContainerRef.current;
    if (!container || !hoveredRow) return;

    const rowEl =
      (hoveredRow.rowId
        ? container.querySelector<HTMLElement>(`.ag-row[row-id="${typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(hoveredRow.rowId) : hoveredRow.rowId.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`)
        : null) ||
      (hoveredRow.rowIndex != null
        ? container.querySelector<HTMLElement>(`.ag-row[row-index="${hoveredRow.rowIndex}"]`)
        : null);

    if (!rowEl) {
      clearHoveredRow();
      return;
    }

    const firstColCell =
      (allowRowGrouping
        ? rowEl.querySelector('.ag-cell[col-id="ag-Grid-AutoColumn"]')
        : null) ||
      rowEl.querySelector('.ag-cell[col-id="Entry Date"]') ||
      rowEl.querySelector('.ag-cell');

    const containerRect = container.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const cellRect = firstColCell
      ? (firstColCell as HTMLElement).getBoundingClientRect()
      : rowRect;

    const colLeft = cellRect.left - containerRect.left;
    const colRight = cellRect.right - containerRect.left;

    setHoveredRow((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        top: rowRect.top - containerRect.top,
        height: rowRect.height,
        colLeft,
        colRight,
        containerWidth: containerRect.width,
      };
    });
  }, [allowRowGrouping, clearHoveredRow, hoveredRow, isApprovalsView]);

  const handleCellMouseOut = useCallback((e: any) => {
    const native = e?.event as MouseEvent | undefined;
    const related = (native?.relatedTarget ?? null) as Node | null;
    if (related && rowActionsIslandRef.current?.contains(related)) return;

    cancelPendingRowHoverClear();
    rowHoverLeaveTimeoutRef.current = window.setTimeout(() => {
      rowHoverLeaveTimeoutRef.current = null;
      clearHoveredRow();
    }, ROW_ACTION_ISLAND_LEAVE_DELAY_MS);
  }, [cancelPendingRowHoverClear, clearHoveredRow]);

  const handleRowActionsIslandMouseLeave = useCallback(
    (ev: { relatedTarget: EventTarget | null }) => {
      const related = ev.relatedTarget as Node | null;
      if (related && gridContainerRef.current?.contains(related)) return;
      clearHoveredRow();
    },
    [clearHoveredRow],
  );

  const handleRowActionPlus = useCallback(() => {
    if (onAddNewEntry) {
      onAddNewEntry();
    }
  }, [onAddNewEntry]);

  const handleRowActionEdit = useCallback(() => {
    if (onEditEntry) {
      onEditEntry();
    }
  }, [onEditEntry]);

  const handleRowActionDuplicate = useCallback(() => {
    if (!hoveredRow?.node?.data || !onDuplicateSelected) return;
    onDuplicateSelected([hoveredRow.node.data]);
    clearHoveredRow();
  }, [hoveredRow, onDuplicateSelected, clearHoveredRow]);

  const handleRowActionDelete = useCallback(() => {
    if (!hoveredRow?.node?.data || !onDeleteSelected) return;
    onDeleteSelected([hoveredRow.node.data]);
    clearHoveredRow();
  }, [hoveredRow, onDeleteSelected, clearHoveredRow]);

  const getContextMenuItems = useCallback((params: any) => {
    return params.defaultItems || [];
  }, []);

  const approvalCols: ColDef[] = useMemo(() => [
    {
      field: 'Approval Status',
      headerName: 'Approval status',
      enableRowGroup: true,
      editable: false,
      cellRenderer: (params: any) => {
        const raw = String(params.value ?? '').trim();
        if (params.node?.group) {
          return raw || '—';
        }
        const v = raw.toLowerCase();
        const label = v ? v.charAt(0).toUpperCase() + v.slice(1) : '—';
        let variant: 'open' | 'approved' | 'pending' | 'default' = 'default';
        if (v === 'open') variant = 'open';
        else if (v === 'approved') variant = 'approved';
        else if (v === 'pending') variant = 'pending';
        return (
          <span className={`tc-approval-status-badge tc-approval-status-badge--${variant}`}>
            {label}
          </span>
        );
      },
    },
    { field: "Approval Status Changed By Username" },
    { field: "Approved On" },
    {
      headerName: 'Approval status',
      colId: 'ApprovalStatusComputed',
      valueGetter: (params: any) => {
        const node = params.node;
        if (!node?.group || node.field !== approvalGroupField) {
          return '';
        }
        if (isReopenVariant(node)) {
          return isRejectedVariant(node) ? 'Rejected' : 'Approved';
        }
        return 'Pending';
      },
      cellClass: (params: any) => {
        const value = String(params.value || '').toLowerCase();
        if (value === 'approved') return 'tc-approval-status-cell tc-approval-status-cell--approved';
        if (value === 'rejected') return 'tc-approval-status-cell tc-approval-status-cell--rejected';
        if (value === 'pending') return 'tc-approval-status-cell tc-approval-status-cell--pending';
        return 'tc-approval-status-cell';
      },
      cellRenderer: (params: any) => {
        const value = params.value;
        const node = params.node;
        const showIcon =
          isApprovalsView &&
          node?.group &&
          node.field === approvalGroupField &&
          hoveredRow?.node?.key === node?.key &&
          hoveredRow?.node?.field === node?.field;
        return (
          <div className="tc-approval-status-cell-wrapper">
            <span>{value}</span>
            {showIcon && (
              <button
                type="button"
                className="tc-approval-status-icon-btn tc-approval-status-icon-btn--floating"
                onClick={() => openDetailsSheet(node)}
                aria-label="Open approval details"
              >
                <i className="fas fa-file-alt" aria-hidden="true" />
              </button>
            )}
          </div>
        );
      },
    },
  ], [isReopenVariant, isRejectedVariant, isApprovalsView, openDetailsSheet, approvalGroupField, hoveredRow]);

  const tagsCols: ColDef[] = useMemo(() => {
    const fromCsv =
      csvColumnFields?.length ? extractTagColumnFieldsFromCsvHeader(csvColumnFields) : null;
    const fieldNames =
      fromCsv && fromCsv.length > 0 ? fromCsv : DEFAULT_TAG_COLUMN_FIELDS;
    return fieldNames.map((field) => ({
      field,
      enableRowGroup: true,
      /** Cały blok tagów domyślnie ukryty; użytkownik włącza kolumny w panelu Columns. */
      hide: true,
    }));
  }, [csvColumnFields]);

  const customFieldsCols: ColDef[] = useMemo(
    () => [
      /** Domyślnie ukryte w siatce; w Columns availability domyślnie włączone (można wyłączyć w Settings). */
      { field: 'Status', enableRowGroup: true, hide: true },
      { field: 'Type', enableRowGroup: true, hide: true },
    ],
    [],
  );

  const financeCols: ColDef[] = useMemo(() => [
    { 
      field: "Duration",
      headerName: 'Duration (h)',
      aggFunc: 'sum',
      valueParser: (params: any) => {
        if (!params.newValue) return 0;
        return parseFloat(params.newValue.replace(',', '.'));
      },
      valueGetter: (params: any) => {
        if (!params.data || !params.data.Duration) return 0;
        if (typeof params.data.Duration === 'number') return params.data.Duration;
        return parseFloat(String(params.data.Duration).replace(',', '.'));
      },
      valueFormatter: (params: ValueFormatterParams) => {
        if (params.value == null) return '';
        return params.value.toFixed(2) + ' h';
      },
      type: 'numericColumn'
    },
    {
      headerName: "Billable time",
      colId: "billableTime",
      aggFunc: 'sum',
      valueGetter: (params: any) => {
        if (!params.data) return 0;
        const bRaw = String(params.data.Billable ?? '').trim().toLowerCase();
        const isBillable = bRaw === '1' || bRaw === 'true' || bRaw === 'yes';
        if (!isBillable) return 0;

        const duration = params.data.Duration;
        if (duration == null) return 0;
        if (typeof duration === 'number') return duration;
        return parseFloat(String(duration).replace(',', '.'));
      },
      valueFormatter: (params: ValueFormatterParams) => {
        if (params.value == null) return '';
        return params.value.toFixed(2) + ' h';
      },
      type: 'numericColumn',
    },
    {
      headerName: "Unbillable time",
      colId: "unbillableTime",
      aggFunc: 'sum',
      valueGetter: (params: any) => {
        if (!params.data) return 0;
        const bRaw = String(params.data.Billable ?? '').trim().toLowerCase();
        const isBillable = bRaw === '1' || bRaw === 'true' || bRaw === 'yes';
        if (isBillable) return 0;

        const duration = params.data.Duration;
        if (duration == null) return 0;
        if (typeof duration === 'number') return duration;
        return parseFloat(String(duration).replace(',', '.'));
      },
      valueFormatter: (params: ValueFormatterParams) => {
        if (params.value == null) return '';
        return params.value.toFixed(2) + ' h';
      },
      type: 'numericColumn',
    },
    {
      field: "Sum of Revenue Rates",
      aggFunc: 'sum',
      valueGetter: (params: any) => {
        if (!params.data || !params.data["Sum of Revenue Rates"]) return 0;
        return parseFloat(String(params.data["Sum of Revenue Rates"]).replace(',', '.'));
      },
      valueFormatter: (params: ValueFormatterParams) => {
        if (params.value == null) return '';
        return '$' + params.value.toFixed(2);
      },
      type: 'numericColumn'
    },
    {
      field: 'Revenue',
      aggFunc: 'sum',
      valueGetter: (params: any) => {
        if (!params.data) return 0;
        const raw = params.data.Revenue;
        if (raw != null && raw !== '') {
          return parseFloat(String(raw).replace(',', '.'));
        }
        const d = params.data.Duration;
        const r = params.data['Sum of Revenue Rates'];
        const dur = d == null ? 0 : typeof d === 'number' ? d : parseFloat(String(d).replace(',', '.'));
        const rate = r == null ? 0 : parseFloat(String(r).replace(',', '.'));
        return dur * rate;
      },
      valueFormatter: (params: ValueFormatterParams) => {
        if (params.value == null) return '';
        return '$' + params.value.toFixed(2);
      },
      type: 'numericColumn',
    },
    {
      field: "Sum of Cost Rates",
      aggFunc: 'sum',
      valueGetter: (params: any) => {
        if (!params.data || !params.data["Sum of Cost Rates"]) return 0;
        return parseFloat(String(params.data["Sum of Cost Rates"]).replace(',', '.'));
      },
      valueFormatter: (params: ValueFormatterParams) => {
        if (params.value == null) return '';
        return '$' + params.value.toFixed(2);
      },
      type: 'numericColumn'
    },
    {
      field: 'Costs',
      aggFunc: 'sum',
      valueGetter: (params: any) => {
        if (!params.data) return 0;
        const raw = params.data.Costs;
        if (raw != null && raw !== '') {
          return parseFloat(String(raw).replace(',', '.'));
        }
        const d = params.data.Duration;
        const c = params.data['Sum of Cost Rates'];
        const dur = d == null ? 0 : typeof d === 'number' ? d : parseFloat(String(d).replace(',', '.'));
        const rate = c == null ? 0 : parseFloat(String(c).replace(',', '.'));
        return dur * rate;
      },
      valueFormatter: (params: ValueFormatterParams) => {
        if (params.value == null) return '';
        return '$' + params.value.toFixed(2);
      },
      type: 'numericColumn',
    },
    {
      field: "Margin",
      aggFunc: 'sum',
      valueGetter: (params: any) => {
        if (!params.data || !params.data["Margin"]) return 0;
        return parseFloat(String(params.data["Margin"]).replace(',', '.'));
      },
      valueFormatter: (params: ValueFormatterParams) => {
        if (params.value == null) return '';
        return '$' + params.value.toFixed(2);
      },
      type: 'numericColumn'
    },
    {
      headerName: "Margin %",
      colId: "marginPercent",
      valueGetter: (params: any) => {
        if (!params.data) return null;
        const m = parseFloat(String(params.data["Margin"] || '0').replace(',', '.'));
        const r = parseFloat(String(params.data["Sum of Revenue Rates"] || '0').replace(',', '.'));
        return { m, r };
      },
      aggFunc: (params: any) => {
        let m = 0;
        let r = 0;
        params.values.forEach((v: any) => {
          if (v) { m += v.m; r += v.r; }
        });
        return { m, r };
      },
      valueFormatter: (params: any) => {
        if (!params.value) return '';
        const { m, r } = params.value;
        if (!r || r === 0) return '0.00%';
        return ((m / r) * 100).toFixed(2) + '%';
      },
      comparator: (a: any, b: any) => {
        const pa = a && a.r ? a.m / a.r : 0;
        const pb = b && b.r ? b.m / b.r : 0;
        return pa - pb;
      },
      filter: false,
      type: 'numericColumn'
    },
  ], []);

  const userCols: ColDef[] = useMemo(() => [
    { field: "User Id", hide: true },
    {
      field: 'User Name',
      headerName: 'User name',
      enableRowGroup: true,
      rowGroup: true,
      editable: false,
      cellRenderer: (params: any) => {
        const name = String(params.value ?? '').trim();
        if (!name) return '';
        if (params.node?.group) {
          return name;
        }
        const letter = userAvatarLetter(name);
        const bg = userAvatarBackground(name);
        return (
          <span className="tc-user-name-cell">
            <span
              className="tc-user-name-cell-avatar"
              style={{ background: bg }}
              aria-hidden="true"
            >
              {letter}
            </span>
            <span className="tc-user-name-cell-label">{name}</span>
          </span>
        );
      },
    },
    { field: "User Email", enableRowGroup: true },
    { field: "User Status", enableRowGroup: true },
    { field: "User External Id", hide: true },
    { field: "User Organization Main Role", enableRowGroup: true },
  ], []);

  const groupCols: ColDef[] = useMemo(() => [
    { field: "Group Name", enableRowGroup: true },
    { field: "Group Breadcrumb" },
    { field: "Group Level 1", enableRowGroup: true },
    { field: "Group Level 2", enableRowGroup: true },
    { field: "Group Level 3", enableRowGroup: true },
    { field: "Group Level 4", enableRowGroup: true },
    { field: "Group Level 5", enableRowGroup: true },
    { field: "Group Structure Remaining Levels" },
  ], []);

  const taskCols: ColDef[] = useMemo(() => [
    { field: "Task Id", hide: true },
    { field: "Task Name", headerName: 'Task name', enableRowGroup: true },
    { field: "Task Status", enableRowGroup: true },
    { field: "Task Budget Value" },
    { field: "Task Budget Type" },
    { field: "Task Breadcrumb" },
    { field: "Task Structure Name Level 1", headerName: "Project / Level 1", enableRowGroup: true, rowGroup: true },
    { field: "Task Structure Name Level 2", enableRowGroup: true },
    { field: "Task Structure Name Level 3", enableRowGroup: true },
    { field: "Task Structure Name Level 4", enableRowGroup: true },
    { field: "Task Structure Name Level 5", enableRowGroup: true },
    { field: "Task Structure Name Level 6", enableRowGroup: true },
    { field: "Task Structure Name Level 7", enableRowGroup: true },
    { field: "Task Structure Name Level 8", enableRowGroup: true },
    { field: "Task Structure Remaining Levels" },
  ], []);

  const dateCols: ColDef[] = useMemo(() => [
    { field: 'Entry Date', headerName: 'Entry date', filter: 'agDateColumnFilter', enableRowGroup: true },
    { field: "Year", enableRowGroup: true },
    { field: "Quarter", enableRowGroup: true },
    { field: "Month", enableRowGroup: true },
    { field: "Week", enableRowGroup: true },
  ], []);

  const entryColsHead: ColDef[] = useMemo(
    () => [
      { field: 'Entry Id', hide: true },
      { field: 'Entry From', headerName: 'Entry from' },
      { field: 'Entry To', headerName: 'Entry to' },
    ],
    [],
  );

  const entryColsTail: ColDef[] = useMemo(
    () => [
      { field: 'Entry Note', headerName: 'Entry note', tooltipField: 'Entry Note' },
      {
        field: 'Billable',
        editable: false,
        cellRenderer: (params: any) => {
          if (params.node?.group) return '';
          const raw = String(params.data?.Billable ?? '')
            .trim()
            .toLowerCase();
          const on =
            raw === '1' || raw === 'true' || raw === 'yes';
          return (
            <span
              className={`tc-bool-icon-cell ${on ? 'tc-bool-icon-cell--billable-on' : 'tc-bool-icon-cell--muted'}`}
              aria-label={on ? 'Billable' : 'Not billable'}
            >
              <i className="fas fa-dollar-sign" aria-hidden="true" />
            </span>
          );
        },
      },
      {
        field: 'Invoiced',
        editable: false,
        cellRenderer: (params: any) => {
          if (params.node?.group) return '';
          const raw = String(params.data?.Invoiced ?? '')
            .trim()
            .toLowerCase();
          const on =
            raw === '1' || raw === 'true' || raw === 'yes';
          return (
            <span
              className={`tc-bool-icon-cell ${on ? 'tc-bool-icon-cell--invoiced-on' : 'tc-bool-icon-cell--muted'}`}
              aria-label={on ? 'Invoiced' : 'Not invoiced'}
            >
              <i className="fas fa-check" aria-hidden="true" />
            </span>
          );
        },
      },
    ],
    [],
  );

  const sparklineTimeline = useMemo(() => {
    const dates = Array.from(
      new Set(
        rowData
          .map((row) => String(row['Entry Date'] ?? '').trim())
          .filter((v) => v.length > 0),
      ),
    ).sort((a, b) => {
      const ta = new Date(a).getTime();
      const tb = new Date(b).getTime();
      if (Number.isNaN(ta) || Number.isNaN(tb)) return a.localeCompare(b);
      return ta - tb;
    });
    return {
      dateToIndex: new Map(dates.map((d, i) => [d, i] as const)),
      length: dates.length,
    };
  }, [rowData]);

  const sparklineCols: ColDef[] = useMemo(() => showSparklines ? [
    {
      headerName: 'Duration (acc)',
      field: 'durationAcc',
      // Dla wierszy liści używamy surowego Duration (ale w Time in projects i tak pokazujemy głównie grupy)
      valueGetter: (params: any) => {
        const timelineLength = sparklineTimeline.length;
        if (!timelineLength || !params.data) return undefined;
        const dRaw = params.data?.Duration;
        let dVal = 0;
        if (dRaw != null) {
          dVal = typeof dRaw === 'number' ? dRaw : parseFloat(String(dRaw).replace(',', '.')) || 0;
        }
        const date = String(params.data?.['Entry Date'] ?? '').trim();
        const idx = sparklineTimeline.dateToIndex.get(date);
        if (idx == null) return undefined;
        return Array.from({ length: timelineLength }, (_, i) => ({
          x: i,
          y: i < idx ? null : (i === idx ? dVal : dVal),
        }));
      },
      // Dla wierszy grup – budujemy narastającą sumę z dzieci
      aggFunc: (params: any) => {
        const node = params.rowNode;
        const leaves = node.allLeafChildren || [];
        const timelineLength = sparklineTimeline.length;
        if (!leaves.length || !timelineLength) return undefined;

        const perDate = new Array<number>(timelineLength).fill(0);
        for (const leaf of leaves) {
          const dRaw = leaf.data?.Duration;
          let dVal = 0;
          if (dRaw != null) {
            if (typeof dRaw === 'number') {
              dVal = dRaw;
            } else {
              dVal = parseFloat(String(dRaw).replace(',', '.')) || 0;
            }
          }
          const date = String(leaf.data?.['Entry Date'] ?? '').trim();
          const idx = sparklineTimeline.dateToIndex.get(date);
          if (idx != null) {
            perDate[idx] += dVal;
          }
        }

        const points: Array<{ x: number; y: number | null }> = [];
        let cumulative = 0;
        let started = false;
        for (let i = 0; i < timelineLength; i += 1) {
          const val = perDate[i];
          if (val !== 0) {
            started = true;
            cumulative += val;
            points.push({ x: i, y: cumulative });
          } else if (started) {
            points.push({ x: i, y: cumulative });
          } else {
            points.push({ x: i, y: null });
          }
        }
        return points;
      },
      cellRenderer: 'agSparklineCellRenderer',
      cellRendererParams: {
        sparklineOptions: {
          type: 'area',
          xKey: 'x',
          yKey: 'y',
          fill: 'rgba(33, 150, 243, 0.2)',
          stroke: 'rgb(33, 150, 243)',
          lineStrokeWidth: 2,
          padding: { top: 5, right: 5, bottom: 5, left: 5 },
          axis: {
            type: 'number',
            min: 0,
            max: Math.max(0, sparklineTimeline.length - 1),
          },
        },
      },
      width: 140,
      minWidth: 100,
      filter: false,
      sortable: false,
    },
    {
      headerName: 'Revenue (acc)',
      colId: 'revenueAcc',
      valueGetter: () => undefined,
      aggFunc: (params: any) => {
        const node = params.rowNode;
        const leaves = node.allLeafChildren || [];
        const timelineLength = sparklineTimeline.length;
        if (!leaves.length || !timelineLength) return undefined;

        const perDate = new Array<number>(timelineLength).fill(0);
        for (const leaf of leaves) {
          const raw = leaf.data?.['Sum of Revenue Rates'];
          const value = raw == null ? 0 : (typeof raw === 'number' ? raw : parseFloat(String(raw).replace(',', '.')) || 0);
          const date = String(leaf.data?.['Entry Date'] ?? '').trim();
          const idx = sparklineTimeline.dateToIndex.get(date);
          if (idx != null) perDate[idx] += value;
        }

        const points: Array<{ x: number; y: number | null }> = [];
        let cumulative = 0;
        let started = false;
        for (let i = 0; i < timelineLength; i += 1) {
          const val = perDate[i];
          if (val !== 0) {
            started = true;
            cumulative += val;
            points.push({ x: i, y: cumulative });
          } else if (started) {
            points.push({ x: i, y: cumulative });
          } else {
            points.push({ x: i, y: null });
          }
        }
        return points;
      },
      cellRenderer: 'agSparklineCellRenderer',
      cellRendererParams: {
        sparklineOptions: {
          type: 'area',
          xKey: 'x',
          yKey: 'y',
          fill: 'rgba(16, 185, 129, 0.18)',
          stroke: 'rgb(5, 150, 105)',
          lineStrokeWidth: 2,
          padding: { top: 5, right: 5, bottom: 5, left: 5 },
          axis: { type: 'number', min: 0, max: Math.max(0, sparklineTimeline.length - 1) },
        },
      },
      width: 140,
      minWidth: 110,
      filter: false,
      sortable: false,
    },
    {
      headerName: 'Costs (acc)',
      colId: 'costAcc',
      valueGetter: () => undefined,
      aggFunc: (params: any) => {
        const node = params.rowNode;
        const leaves = node.allLeafChildren || [];
        const timelineLength = sparklineTimeline.length;
        if (!leaves.length || !timelineLength) return undefined;

        const perDate = new Array<number>(timelineLength).fill(0);
        for (const leaf of leaves) {
          const raw = leaf.data?.['Sum of Cost Rates'];
          const value = raw == null ? 0 : (typeof raw === 'number' ? raw : parseFloat(String(raw).replace(',', '.')) || 0);
          const date = String(leaf.data?.['Entry Date'] ?? '').trim();
          const idx = sparklineTimeline.dateToIndex.get(date);
          if (idx != null) perDate[idx] += value;
        }

        const points: Array<{ x: number; y: number | null }> = [];
        let cumulative = 0;
        let started = false;
        for (let i = 0; i < timelineLength; i += 1) {
          const val = perDate[i];
          if (val !== 0) {
            started = true;
            cumulative += val;
            points.push({ x: i, y: cumulative });
          } else if (started) {
            points.push({ x: i, y: cumulative });
          } else {
            points.push({ x: i, y: null });
          }
        }
        return points;
      },
      cellRenderer: 'agSparklineCellRenderer',
      cellRendererParams: {
        sparklineOptions: {
          type: 'area',
          xKey: 'x',
          yKey: 'y',
          fill: 'rgba(245, 158, 11, 0.18)',
          stroke: 'rgb(217, 119, 6)',
          lineStrokeWidth: 2,
          padding: { top: 5, right: 5, bottom: 5, left: 5 },
          axis: { type: 'number', min: 0, max: Math.max(0, sparklineTimeline.length - 1) },
        },
      },
      width: 140,
      minWidth: 110,
      filter: false,
      sortable: false,
    },
    {
      headerName: 'Margin (acc)',
      colId: 'marginAcc',
      valueGetter: () => undefined,
      aggFunc: (params: any) => {
        const node = params.rowNode;
        const leaves = node.allLeafChildren || [];
        const timelineLength = sparklineTimeline.length;
        if (!leaves.length || !timelineLength) return undefined;

        const perDate = new Array<number>(timelineLength).fill(0);
        for (const leaf of leaves) {
          const raw = leaf.data?.['Margin'];
          const value = raw == null ? 0 : (typeof raw === 'number' ? raw : parseFloat(String(raw).replace(',', '.')) || 0);
          const date = String(leaf.data?.['Entry Date'] ?? '').trim();
          const idx = sparklineTimeline.dateToIndex.get(date);
          if (idx != null) perDate[idx] += value;
        }

        const points: Array<{ x: number; y: number | null }> = [];
        let cumulative = 0;
        let started = false;
        for (let i = 0; i < timelineLength; i += 1) {
          const val = perDate[i];
          if (val !== 0) {
            started = true;
            cumulative += val;
            points.push({ x: i, y: cumulative });
          } else if (started) {
            points.push({ x: i, y: cumulative });
          } else {
            points.push({ x: i, y: null });
          }
        }
        return points;
      },
      cellRenderer: 'agSparklineCellRenderer',
      cellRendererParams: {
        sparklineOptions: {
          type: 'area',
          xKey: 'x',
          yKey: 'y',
          fill: 'rgba(59, 130, 246, 0.18)',
          stroke: 'rgb(37, 99, 235)',
          lineStrokeWidth: 2,
          padding: { top: 5, right: 5, bottom: 5, left: 5 },
          axis: { type: 'number', min: 0, max: Math.max(0, sparklineTimeline.length - 1) },
        },
      },
      width: 140,
      minWidth: 110,
      filter: false,
      sortable: false,
    },
  ] : [], [showSparklines, sparklineTimeline]);

  const approvalActionsCols: ColDef[] = useMemo(
    () =>
      isApprovalsView &&
      allowRowGrouping &&
      groupByColumns?.includes(approvalGroupField)
        ? [
            {
              headerName: 'Actions',
              colId: 'actions',
              hide: !isApprovalsView,
              filter: false,
              sortable: false,
              minWidth: isApprovalsPlanFree ? 400 : 360,
              width: isApprovalsPlanFree ? 400 : 360,
              cellRenderer: (params: any) => {
                const node = params.node;
                // Pokazuj przyciski tylko dla węzłów grupy na poziomie daty:
                // - node.group === true
                // - node.field === approvalGroupField
                if (!node?.group || node.field !== approvalGroupField) {
                  return null;
                }
                if (isApprovalsPlanFree) {
                  return (
                    <div className="tc-approval-actions-cell tc-approval-actions-cell--upgrade">
                      <button
                        type="button"
                        className="tc-approvals-upgrade-btn tc-approvals-upgrade-btn--sm"
                      >
                        <i className="fas fa-gem" aria-hidden="true" />
                        <span>Upgrade to Ultimate to use approvals</span>
                      </button>
                    </div>
                  );
                }
                const useReopen = isReopenVariant(node);
                if (useReopen) {
                  const rejected = isRejectedVariant(node);
                  return (
                    <div className="tc-approval-actions-cell">
                    <button
                      type="button"
                      className="tc-approval-actions-btn tc-approval-actions-btn--reopen"
                    >
                      Reopen
                    </button>
                    {rejected ? (
                      <button
                        type="button"
                        className="tc-approval-actions-btn tc-approval-actions-btn--approve"
                        onClick={() => openApprovalComment('approve')}
                      >
                        Approve
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="tc-approval-actions-btn tc-approval-actions-btn--reject"
                        onClick={() => openApprovalComment('reject')}
                      >
                        Reject
                      </button>
                    )}
                    </div>
                  );
                }
                return (
                  <div className="tc-approval-actions-cell">
                    <button
                      type="button"
                      className="tc-approval-actions-btn tc-approval-actions-btn--remind"
                    >
                      Send reminder
                    </button>
                    <button
                      type="button"
                      className="tc-approval-actions-btn tc-approval-actions-btn--reject"
                      onClick={() => openApprovalComment('reject')}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="tc-approval-actions-btn tc-approval-actions-btn--approve"
                      onClick={() => openApprovalComment('approve')}
                    >
                      Approve
                    </button>
                  </div>
                );
              },
            },
          ]
        : [],
    [
      isApprovalsView,
      allowRowGrouping,
      groupByColumns,
      openDetailsSheet,
      openApprovalComment,
      isReopenVariant,
      isRejectedVariant,
      isApprovalsPlanFree,
      approvalGroupField,
    ],
  );

  const financeColsWithSparklines = useMemo<(ColDef | ColGroupDef)[]>(() => {
    const durationAccCol = sparklineCols.find((col: any) => col?.field === 'durationAcc');
    const revenueAccCol = sparklineCols.find((col: any) => col?.colId === 'revenueAcc');
    const costAccCol = sparklineCols.find((col: any) => col?.colId === 'costAcc');
    const marginAccCol = sparklineCols.find((col: any) => col?.colId === 'marginAcc');

    const out: (ColDef | ColGroupDef)[] = [];
    financeCols.forEach((col: any) => {
      out.push(col);
      const key = col?.field ?? col?.colId;
      if (key === 'Duration' && durationAccCol) out.push(durationAccCol);
      if (key === 'Sum of Revenue Rates' && revenueAccCol) out.push(revenueAccCol);
      if (key === 'Sum of Cost Rates' && costAccCol) out.push(costAccCol);
      if (key === 'Margin' && marginAccCol) out.push(marginAccCol);
    });
    return out;
  }, [financeCols, sparklineCols]);

  const flatColDefs = useMemo<(ColDef | ColGroupDef)[]>(
    () => [
      ...dateCols,
      ...entryColsHead,
      ...taskCols,
      ...entryColsTail,
      ...financeColsWithSparklines,
      ...approvalCols,
      ...userCols,
      ...groupCols,
      ...tagsCols,
      ...customFieldsCols,
      ...approvalActionsCols,
    ],
    [
      dateCols,
      entryColsHead,
      entryColsTail,
      taskCols,
      financeColsWithSparklines,
      approvalCols,
      userCols,
      groupCols,
      tagsCols,
      customFieldsCols,
      approvalActionsCols,
    ],
  );

  const hierarchicalColDefs = useMemo<(ColDef | ColGroupDef)[]>(() => {
    const entryChildren = [...entryColsHead, ...entryColsTail];
    const parts: (ColDef | ColGroupDef)[] = [
      { headerName: 'Date', children: dateCols },
      { headerName: 'Entry', children: entryChildren },
      { headerName: 'Task', children: taskCols },
      { headerName: 'Finance', children: financeColsWithSparklines as ColDef[] },
      {
        headerName: isApprovalsView ? 'Approval activity' : 'Approvals',
        children: approvalCols,
      },
      { headerName: 'User', children: userCols },
      { headerName: 'Group', children: groupCols },
    ];
    if (tagsCols.length > 0) {
      parts.push({ headerName: 'Tags', children: tagsCols });
    }
    parts.push({ headerName: 'Custom Fields', children: customFieldsCols });
    for (const c of approvalActionsCols) {
      parts.push(c);
    }
    return parts;
  }, [
    dateCols,
    entryColsHead,
    entryColsTail,
    taskCols,
    financeColsWithSparklines,
    approvalCols,
    userCols,
    groupCols,
    tagsCols,
    customFieldsCols,
    approvalActionsCols,
    isApprovalsView,
  ]);

  /** Siatka: zawsze płaska lista kolumn (bez grup nagłówkowych Date / Entry / …). */
  const colDefsBase = flatColDefs;
  const colDefs = useMemo(
    () =>
      isApprovalsView && lockedGroupFields?.length
        ? wrapDefaultGroupingUnderApprovalsHeader(
            colDefsBase,
            lockedGroupFields,
            approvalsHeaderLabel ?? 'Approvals',
          )
        : colDefsBase,
    [colDefsBase, isApprovalsView, lockedGroupFields, approvalsHeaderLabel],
  );
  const renderedColDefs = useMemo(
    () => applyColSettings(colDefs),
    [applyColSettings, colDefs],
  );

  /** Panel boczny „Columns”: ta sama semantyczna hierarchia co wcześniej przy włączonym „hierarchical columns”. */
  const columnsToolPanelLayout = useMemo(() => {
    if (isApprovalsView && lockedGroupFields?.length) {
      return wrapDefaultGroupingUnderApprovalsHeader(
        hierarchicalColDefs,
        lockedGroupFields,
        approvalsHeaderLabel ?? 'Approvals',
      );
    }
    return hierarchicalColDefs;
  }, [hierarchicalColDefs, isApprovalsView, lockedGroupFields, approvalsHeaderLabel]);

  const columnsToolPanelLayoutRef = useRef(columnsToolPanelLayout);
  columnsToolPanelLayoutRef.current = columnsToolPanelLayout;

  const applyColumnsToolPanelLayout = useCallback(() => {
    if (!showSidebar) return;
    const api = gridApiRef.current;
    if (!api) return;
    const panel = api.getToolPanelInstance('columns');
    panel?.setColumnLayout(columnsToolPanelLayoutRef.current);
  }, [showSidebar]);

  const columnsAvailabilityList = useMemo(() => {
    const leaves = flattenLeafColDefs(colDefs);
    const out: { key: string; label: string }[] = [];
    for (const col of leaves) {
      const field = col.field;
      const colId = col.colId;
      const key = colId ?? field;
      if (!key || key === 'ag-Grid-AutoColumn') continue;
      out.push({
        key,
        label: (col.headerName as string) ?? field ?? colId ?? key,
      });
    }
    return out;
  }, [colDefs]);

  const defaultColDef = useMemo<ColDef>(() => ({
    sortable: true,
    filter: true,
    resizable: true,
    floatingFilter: true,
    editable: true,
    enableRowGroup: allowRowGrouping,
  }), [allowRowGrouping]);

  const autoGroupColumnDefMemo = useMemo<ColDef | undefined>(() => {
    if (!allowRowGrouping) return undefined;
    const base: ColDef = firstColumnFlex
      ? { flex: firstColumnFlex, minWidth: 320 }
      : { minWidth: 320 };
    if (showGroupToggle) {
      return {
        ...base,
        headerComponent: GroupCollapseHeader,
        headerComponentParams: {
          expanded: groupsExpanded,
          onToggle: handleGroupExpandCollapse,
        },
      };
    }
    return base;
  }, [
    allowRowGrouping,
    firstColumnFlex,
    showGroupToggle,
    groupsExpanded,
    handleGroupExpandCollapse,
  ]);

  useEffect(() => {
    baseColDefsRef.current = colDefs;
    applyGridSettings();
  }, [colDefs, columnPoolAvailability, applyGridSettings, visible]);

  /**
   * Hierarchia w panelu Columns: setColumnLayout czyści stan panelu (rozwinięcia, scroll).
   * Nie wołaj po każdym renderedColDefs / newColumnsLoaded — to powodowało ciągły reset przy
   * applyGridSettings (floating filter, itp.) i blokowało wybór kolumn.
   * Odśwież tylko przy zmianie widoku (colDefs), drzewa panelu (columnsToolPanelLayout) lub puli kolumn.
   */
  useEffect(() => {
    if (!visible || !showSidebar) return;
    // Podwójny rAF: instancja panelu Columns bywa tworzona po pierwszym malowaniu (każda zakładka / pierwsze otwarcie).
    let id2: number | undefined;
    const id1 = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => {
        applyColumnsToolPanelLayout();
      });
    });
    return () => {
      cancelAnimationFrame(id1);
      if (id2 !== undefined) cancelAnimationFrame(id2);
    };
  }, [
    visible,
    showSidebar,
    columnsToolPanelLayout,
    colDefs,
    columnPoolAvailabilityKey,
    applyColumnsToolPanelLayout,
  ]);

  return (
    <div style={{ flex: 1, display: visible ? 'flex' : 'none', flexDirection: 'column', width: '100%' }}>
      <div className="tc-grid-topbar">
        <div className="tc-grid-topbar-left">
          <div className="tc-period-dropdown" ref={periodMenuRef}>
            <button
              type="button"
              className="tc-toolbar-field tc-toolbar-field--date"
              aria-label="Selected date range"
              aria-haspopup="true"
              aria-expanded={periodMenuOpen}
              onClick={() => setPeriodMenuOpen((prev) => !prev)}
            >
              <i className="fas fa-calendar-days tc-toolbar-field-icon" aria-hidden="true" />
              <span className="tc-toolbar-field-label">
                {PERIOD_OPTIONS.find((option) => option.value === selectedPeriod)?.label}
              </span>
              <i className="fas fa-chevron-down tc-toolbar-field-chevron" aria-hidden="true" />
            </button>
            {periodMenuOpen && (
              <div className="tc-period-menu" role="menu" aria-label="Select period">
                {PERIOD_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`tc-period-menu-item${selectedPeriod === option.value ? ' tc-period-menu-item--active' : ''}`}
                    role="menuitemradio"
                    aria-checked={selectedPeriod === option.value}
                    onClick={() => {
                      setSelectedPeriod(option.value);
                      setPeriodMenuOpen(false);
                    }}
                  >
                    <span>{option.label}</span>
                    {selectedPeriod === option.value && (
                      <i className="fas fa-check tc-period-menu-item-check" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          <label className="tc-toolbar-field tc-toolbar-field--search" aria-label="Search">
            <i className="fas fa-magnifying-glass tc-toolbar-field-icon" aria-hidden="true" />
            <input type="text" className="tc-toolbar-field-input" placeholder="Search" />
          </label>
        </div>
        <div className="tc-grid-topbar-right">
          <button
            type="button"
            className="tc-toolbar-icon-btn"
            disabled={!isViewDirty}
            aria-disabled={!isViewDirty}
            onClick={() => {
              if (!isViewDirty) return;
              restoreDefaultView();
            }}
            aria-label="Restore default view"
            title="Restore default view"
          >
            <i className="fas fa-arrow-rotate-left" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="tc-toolbar-action-btn tc-toolbar-action-btn--secondary tc-topbar-save-btn"
            disabled={!isViewDirty}
            aria-disabled={!isViewDirty}
            title="Save view"
            onClick={() => {
              if (!isViewDirty) return;
              saveView();
            }}
          >
            <i className="fas fa-floppy-disk" aria-hidden="true" />
            <span>Save view</span>
          </button>
          <div className="tc-settings-dropdown" ref={settingsRef}>
            <button
              type="button"
              className="tc-toolbar-icon-btn"
              ref={settingsButtonRef}
              onClick={() => {
                setExportMenuOpen(false);
                setSettingsOpen((prev) => {
                  const next = !prev;
                  if (next) setSettingsView('root');
                  return next;
                });
              }}
              aria-label="More options"
              title="More options"
            >
              <svg
                className="tc-toolbar-custom-icon"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M2 4H14M2 8H14M2 12H14"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <circle cx="5" cy="4" r="1.8" fill="#ffffff" stroke="currentColor" strokeWidth="1.6" />
                <circle cx="10.5" cy="8" r="1.8" fill="#ffffff" stroke="currentColor" strokeWidth="1.6" />
                <circle cx="7" cy="12" r="1.8" fill="#ffffff" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </button>
            {settingsOpen && (
              <div className="tc-settings-panel" style={settingsPanelStyle}>
                <div className="tc-settings-panel-title">Settings</div>
                {settingsView === 'root' && (
                  <>
                    <div className="tc-settings-sheet-group">
                      <div className="tc-settings-sheet-group-title">Table</div>
                      <button
                        type="button"
                        className="tc-settings-sheet-item"
                        onClick={() => setSettingsView('headers')}
                      >
                        <span className="tc-settings-sheet-item-main">
                          <i className="fas fa-table tc-settings-sheet-item-icon" aria-hidden="true" />
                          <span>Headers</span>
                        </span>
                        <i className="fas fa-chevron-right tc-settings-sheet-item-arrow" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="tc-settings-sheet-item"
                        onClick={() => setSettingsView('rows')}
                      >
                        <span className="tc-settings-sheet-item-main">
                          <svg
                            className="tc-settings-sheet-item-icon-svg"
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            aria-hidden="true"
                          >
                            <rect x="2" y="2.5" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                            <path d="M2.75 6H13.25M2.75 9.5H13.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          </svg>
                          <span>Rows</span>
                        </span>
                        <i className="fas fa-chevron-right tc-settings-sheet-item-arrow" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="tc-settings-sheet-item"
                        onClick={() => setSettingsView('other')}
                      >
                        <span className="tc-settings-sheet-item-main">
                          <i className="fas fa-bars-progress tc-settings-sheet-item-icon" aria-hidden="true" />
                          <span>Other</span>
                        </span>
                        <i className="fas fa-chevron-right tc-settings-sheet-item-arrow" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="tc-settings-sheet-group">
                      <div className="tc-settings-sheet-group-title">Columns</div>
                      <button
                        type="button"
                        className="tc-settings-sheet-item"
                        onClick={() => setSettingsView('columnsAvailability')}
                      >
                        <span className="tc-settings-sheet-item-main">
                          <i className="fas fa-table-columns tc-settings-sheet-item-icon" aria-hidden="true" />
                          <span>Columns availability</span>
                        </span>
                        <i className="fas fa-chevron-right tc-settings-sheet-item-arrow" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}

                {settingsView === 'headers' && (
                  <>
                    <button
                      type="button"
                      className="tc-settings-nav-header"
                      onClick={() => setSettingsView('root')}
                      aria-label="Back to settings"
                    >
                      <span className="tc-settings-back-btn">‹</span>
                      <span className="tc-settings-nav-title">Headers</span>
                    </button>

                    <div className="tc-settings-group">
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showSearchInColumns}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showSearchInColumns: e.target.checked }))
                          }
                        />
                        <span>Search in headers</span>
                      </label>
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showFloatingFilter}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showFloatingFilter: e.target.checked }))
                          }
                        />
                        <span>Filtering in headers</span>
                      </label>
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showColumnMenu}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showColumnMenu: e.target.checked }))
                          }
                        />
                        <span>Options in headers</span>
                      </label>
                    </div>
                  </>
                )}

                {settingsView === 'rows' && (
                  <>
                    <button
                      type="button"
                      className="tc-settings-nav-header"
                      onClick={() => setSettingsView('root')}
                      aria-label="Back to settings"
                    >
                      <span className="tc-settings-back-btn">‹</span>
                      <span className="tc-settings-nav-title">Rows</span>
                    </button>

                    <div className="tc-settings-group">
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showRowNumbers}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showRowNumbers: e.target.checked }))
                          }
                        />
                        <span>Row numbers</span>
                      </label>
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showRowCheckboxes}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showRowCheckboxes: e.target.checked }))
                          }
                        />
                        <span>Row selection</span>
                      </label>
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showGrandTotalRow}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showGrandTotalRow: e.target.checked }))
                          }
                        />
                        <span>Grand total row</span>
                      </label>
                    </div>
                  </>
                )}

                {settingsView === 'other' && (
                  <>
                    <button
                      type="button"
                      className="tc-settings-nav-header"
                      onClick={() => setSettingsView('root')}
                      aria-label="Back to settings"
                    >
                      <span className="tc-settings-back-btn">‹</span>
                      <span className="tc-settings-nav-title">Other</span>
                    </button>

                    <div className="tc-settings-group">
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showSidebar}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showSidebar: e.target.checked }))
                          }
                        />
                        <span>Table sidebar</span>
                      </label>
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showFiltersInSidebar}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showFiltersInSidebar: e.target.checked }))
                          }
                        />
                        <span>Filters in sidebar</span>
                      </label>
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={enablePagination}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, enablePagination: e.target.checked }))
                          }
                        />
                        <span>Pagination</span>
                      </label>
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showContextMenu}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showContextMenu: e.target.checked }))
                          }
                        />
                        <span>Context menu</span>
                      </label>
                      <label className="tc-settings-item">
                        <input
                          type="checkbox"
                          checked={showStatusBar}
                          onChange={e =>
                            updateSettings(prev => ({ ...prev, showStatusBar: e.target.checked }))
                          }
                        />
                        <span>Status bar</span>
                      </label>
                    </div>
                  </>
                )}

                {settingsView === 'columnsAvailability' && (
                  <>
                    <button
                      type="button"
                      className="tc-settings-nav-header"
                      onClick={() => setSettingsView('root')}
                      aria-label="Back to settings"
                    >
                      <span className="tc-settings-back-btn">‹</span>
                      <span className="tc-settings-nav-title">Columns availability</span>
                    </button>
                    <div className="tc-settings-columns-availability">
                      {columnsAvailabilityList.map(({ key, label }) => (
                        <label key={key} className="tc-settings-item">
                          <input
                            type="checkbox"
                            checked={columnPoolAvailability[key] !== false}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setColumnPoolAvailability((prev) => ({
                                    ...prev,
                                    [key]: checked,
                                  }));
                              requestAnimationFrame(() => {
                                requestAnimationFrame(() => updateDirtyState());
                              });
                            }}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="tc-export-dropdown" ref={exportMenuRef}>
            <button
              type="button"
              className="tc-toolbar-action-btn tc-toolbar-action-btn--primary"
              aria-haspopup="true"
              aria-expanded={exportMenuOpen}
              onClick={() => {
                setSettingsOpen(false);
                setExportMoreMenuOpen(false);
                setExportMenuOpen((prev) => !prev);
              }}
            >
              <i className="fas fa-download" aria-hidden="true" />
              <span>Export</span>
              <i className="fas fa-chevron-down tc-toolbar-action-chevron" aria-hidden="true" />
            </button>
            {exportMenuOpen && (
              <div className="tc-export-panel" role="menu" aria-label="Export options">
                <button type="button" className="tc-export-panel-link" role="menuitem">
                  <span className="tc-export-panel-link-title">Share report online</span>
                  <span className="tc-export-panel-link-description">
                    Everyone can access this report.
                    <br />
                    No login required
                  </span>
                </button>
                <button type="button" className="tc-export-panel-link" role="menuitem">
                  <span className="tc-export-panel-link-title">Export to Google Sheets</span>
                </button>
                <div className="tc-export-panel-divider" aria-hidden="true" />
                <div className="tc-export-panel-section-title">Download</div>
                <div className="tc-export-panel-controls">
                  <label className="tc-export-select-field">
                    <select
                      aria-label="Export format"
                      className="tc-export-select"
                      value={exportFormat}
                      onChange={(event) => setExportFormat(event.target.value as ExportFormat)}
                    >
                      {EXPORT_FORMAT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <i className="fas fa-chevron-down tc-export-select-icon" aria-hidden="true" />
                  </label>
                  <label className="tc-export-select-field">
                    <select
                      aria-label="Export data scope"
                      className="tc-export-select"
                      value={exportScope}
                      onChange={(event) => setExportScope(event.target.value as ExportScope)}
                    >
                      {EXPORT_SCOPE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <i className="fas fa-chevron-down tc-export-select-icon" aria-hidden="true" />
                  </label>
                  <div className="tc-export-panel-more">
                    <button
                      type="button"
                      className="tc-export-panel-more-btn"
                      aria-label="More export actions"
                      aria-haspopup="true"
                      aria-expanded={exportMoreMenuOpen}
                      onClick={() => setExportMoreMenuOpen((prev) => !prev)}
                    >
                      <i className="fas fa-ellipsis-vertical" aria-hidden="true" />
                    </button>
                    {exportMoreMenuOpen && (
                      <div className="tc-export-panel-more-menu" role="menu" aria-label="More export options">
                        <div className="tc-export-panel-toggle-row" role="menuitemcheckbox" aria-checked={exportWithoutTimeEntries}>
                          <span>Without time entries</span>
                          <label className="tc-switch tc-export-panel-toggle">
                            <input
                              type="checkbox"
                              checked={exportWithoutTimeEntries}
                              onChange={(event) => setExportWithoutTimeEntries(event.target.checked)}
                            />
                            <span className="tc-switch-ui" aria-hidden="true" />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="tc-export-panel-download-btn"
                  onClick={downloadExportReport}
                >
                  <i className="fas fa-download tc-export-panel-download-icon" aria-hidden="true" />
                  <span>Download report</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <div
        ref={gridContainerRef}
        className={`${theme} tc-grid-container${isApprovalsView ? ' tc-grid-container--approvals' : ''}`}
        style={{
          flex: 1,
          width: 'calc(100% - 48px)',
          margin: '0 24px',
          position: 'relative',
          minHeight: 0,
        }}
      >
        <div className="tc-grid-main">
        <AgGridReact
          theme="legacy"
          renderingMode="legacy"
          onCellMouseOver={handleCellMouseOver}
          onCellMouseOut={handleCellMouseOut}
          onBodyScroll={handleBodyScroll}
          onFirstDataRendered={(params) => {
            // ensure we run the default expand once when data is ready
            if (viewId === 'view-2' && !didInitTimeInProjectsExpandRef.current) {
              const api = params?.api as any;
              if (api && groupByColumns && groupByColumns.length >= 2) {
                const maxLevelToExpand = groupByColumns.length - 2;
                api.forEachNode?.((node: any) => {
                  if (node?.group) node.setExpanded(node.level <= maxLevelToExpand);
                });
                didInitTimeInProjectsExpandRef.current = true;
                setGroupsExpanded(true);
              }
            }
            captureDefaultViewSnapshot(params?.api as any);
            fitColumnsIfRoom();
            updateDirtyState();
          }}
          onColumnMoved={updateDirtyState}
          onColumnPinned={updateDirtyState}
          onColumnVisible={updateDirtyState}
          onColumnResized={updateDirtyState}
          onSortChanged={updateDirtyState}
          onFilterChanged={updateDirtyState}
          onColumnPivotModeChanged={updateDirtyState}
          onGridSizeChanged={fitColumnsIfRoom}
          rowData={rowData}
          columnDefs={renderedColDefs}
          defaultColDef={defaultColDef}
          autoGroupColumnDef={autoGroupColumnDefMemo}
          animateRows={false}
          enableCharts={true}
          enableRangeSelection={true}
          rowBuffer={8}
          rowGroupPanelShow={allowRowGrouping && showRowGroupPanel ? 'always' : 'never'}
          pivotPanelShow={'never'}
          grandTotalRow={showGrandTotalRow ? 'bottom' : undefined}
          suppressContextMenu={!showContextMenu}
          getContextMenuItems={showContextMenu ? getContextMenuItems : undefined}
          sideBar={showSidebar ? sideBarConfig : false}
          rowNumbers={showRowNumbers}
          rowSelection={
            isApprovalsView
              ? (() => {
                  return {
                    mode: 'multiRow' as const,
                    checkboxes: true,
                    hideDisabledCheckboxes: true,
                    isRowSelectable: (node: any) =>
                      node.group ? node.field === approvalGroupField : true,
                  };
                })()
              : showRowCheckboxes
                ? {
                    mode: 'multiRow',
                    checkboxes: true,
                    isRowSelectable: (node: any) => !(node?.group),
                  }
                : undefined
          }
          enableRowPinning={enableRowPinning}
          isRowPinnable={() => enableRowPinning}
          pagination={enablePagination}
          paginationPageSize={50}
          paginationPageSizeSelector={[20, 50, 100, 200, 500]}
          undoRedoCellEditing={true}
          undoRedoCellEditingLimit={20}
          pivotMode={!!enablePivot}
          onGridReady={(params) => {
            gridApiRef.current = params.api;
            baseColDefsRef.current = colDefs;
            prevSidebarEnabledRef.current = showSidebar;
            applyGridSettings();
            requestAnimationFrame(() => applyLockedGroupCellsUi());
            // snapshot will be captured on first data rendered, but we can also capture early
            captureDefaultViewSnapshot(params.api as any);
            requestAnimationFrame(updateDirtyState);
            requestAnimationFrame(() => {
              requestAnimationFrame(() => applyColumnsToolPanelLayout());
            });
          }}
          onToolPanelVisibleChanged={(e) => {
            if (e.key !== 'columns' || !e.visible) return;
            requestAnimationFrame(() => {
              requestAnimationFrame(() => applyColumnsToolPanelLayout());
            });
          }}
          onSelectionChanged={handleSelectionChanged}
          onColumnRowGroupChanged={(params) => {
            handleColumnRowGroupChanged(params);
            updateDirtyState();
          }}
          statusBar={showStatusBar ? {
            statusPanels: [
              { statusPanel: 'agTotalAndFilteredRowCountComponent', align: 'left' },
              { statusPanel: 'agTotalRowCountComponent', align: 'center' },
              { statusPanel: 'agAggregationComponent', align: 'right' },
            ]
          } : undefined}
        />
        </div>
        {hoveredRow && !isApprovalsView && (
          <div
            ref={rowActionsIslandRef}
            className="tc-row-actions-island"
            role="toolbar"
            aria-label="Row actions"
            style={{
              top: hoveredRow.top + (hoveredRow.height - 28) / 2,
              left: 'auto',
              right: hoveredRow.containerWidth - hoveredRow.colRight + 4,
            }}
            onMouseEnter={cancelPendingRowHoverClear}
            onMouseLeave={handleRowActionsIslandMouseLeave}
          >
            <div className="tc-row-actions-island-inner">
              <button
                type="button"
                className="tc-row-actions-island-btn"
                onClick={handleRowActionPlus}
                aria-label="Add"
              >
                <i className="fas fa-plus" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="tc-row-actions-island-btn"
                onClick={handleRowActionEdit}
                aria-label="Edit"
              >
                <i className="fas fa-pen" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="tc-row-actions-island-btn"
                onClick={handleRowActionDuplicate}
                aria-label="Duplicate"
              >
                <i className="fas fa-copy" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="tc-row-actions-island-btn"
                onClick={handleRowActionDelete}
                aria-label="Delete"
              >
                <i className="fas fa-trash" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
        {viewId === 'view-1' && !isApprovalsView && onAddNewEntry ? (
          <button type="button" className="tc-grid-add-entry-row" onClick={onAddNewEntry}>
            <i className="fas fa-plus" aria-hidden="true" />
            <span>Add time entry</span>
          </button>
        ) : null}
      </div>
      {visible && isApprovalsView && isDetailsSheetOpen && (
        <div className="tc-sheet-backdrop" onClick={closeDetailsSheet}>
          <aside
            className="tc-sheet tc-sheet--approval-wide"
            onClick={(e) => e.stopPropagation()}
            aria-modal="true"
            role="dialog"
            aria-label="Approval details"
          >
            <div className="tc-sheet-header">
              <h3 className="tc-sheet-title">Approval details</h3>
              <button
                type="button"
                className="tc-sheet-close"
                onClick={closeDetailsSheet}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="tc-sheet-body">
              <section className="tc-approval-status">
                <h4 className="tc-approval-section-title">Status</h4>
                <div
                  className={`tc-approval-status-pill ${
                    detailsStatus === 'approved'
                      ? 'tc-approval-status-pill--approved'
                      : detailsStatus === 'rejected'
                      ? 'tc-approval-status-pill--rejected'
                      : 'tc-approval-status-pill--pending'
                  }`}
                >
                  {detailsStatus === 'approved'
                    ? 'Approved'
                    : detailsStatus === 'rejected'
                    ? 'Rejected'
                    : 'Pending'}
                </div>
              </section>
              <section className="tc-approval-last-actions">
                <h4 className="tc-approval-section-title">Last actions</h4>
                <div className="tc-approval-last-actions-header">
                  <div className="tc-approval-avatar">
                    <span className="tc-approval-avatar-initials">PC</span>
                  </div>
                  <div className="tc-approval-last-actions-header-text">
                    <div className="tc-approval-last-actions-name">Paweł Czaja</div>
                    <div className="tc-approval-last-actions-subtitle">
                      timesheet for 16 - 22 Feb, 2026
                    </div>
                  </div>
                </div>
                <div className="tc-approval-last-actions-table">
                  <div className="tc-approval-last-actions-table-header">
                    <div className="tc-approval-last-actions-col tc-approval-last-actions-col--action">
                      Action
                    </div>
                    <div className="tc-approval-last-actions-col tc-approval-last-actions-col--modified">
                      Modified
                    </div>
                    <div className="tc-approval-last-actions-col tc-approval-last-actions-col--user">
                      User
                    </div>
                    <div className="tc-approval-last-actions-col tc-approval-last-actions-col--comment">
                      Comment
                    </div>
                  </div>
                  <div className="tc-approval-last-actions-table-row">
                    <div className="tc-approval-last-actions-col tc-approval-last-actions-col--action">
                      {detailsStatus === 'approved'
                        ? 'Timesheet approved'
                        : detailsStatus === 'rejected'
                          ? 'Timesheet rejected'
                          : 'Timesheet pending'}
                    </div>
                    <div className="tc-approval-last-actions-col tc-approval-last-actions-col--modified">
                      2026-02-25 16:46
                    </div>
                    <div className="tc-approval-last-actions-col tc-approval-last-actions-col--user">
                      <div className="tc-approval-last-actions-user">
                        <div className="tc-approval-avatar tc-approval-avatar--small">
                          <span className="tc-approval-avatar-initials">PC</span>
                        </div>
                        <span className="tc-approval-last-actions-name">Paweł Czaja</span>
                      </div>
                    </div>
                    <div className="tc-approval-last-actions-col tc-approval-last-actions-col--comment">
                      —
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </aside>
        </div>
      )}
      {visible && isApprovalsView && hasApprovalGroupSelected && (
        <div
          className={`tc-bulk-actions-bar${isApprovalsPlanFree ? ' tc-bulk-actions-bar--plan-free' : ''}`}
        >
          <span className="tc-bulk-actions-count">
            {selectedCount} selected
          </span>
          {isApprovalsPlanFree ? (
            <button type="button" className="tc-approvals-upgrade-btn">
              <i className="fas fa-gem" aria-hidden="true" />
              <span>Upgrade to Ultimate to use approvals</span>
            </button>
          ) : (
            <div className="tc-bulk-actions-buttons">
              <button
                type="button"
                className="tc-bulk-actions-btn"
              >
                <span>Send reminder</span>
              </button>
              <button
                type="button"
                className="tc-bulk-actions-btn"
              >
                <span>Reopen</span>
              </button>
              <button
                type="button"
                className="tc-bulk-actions-btn"
                onClick={() => openApprovalComment('reject', 'bulk')}
              >
                <span>Reject</span>
              </button>
              <button
                type="button"
                className="tc-bulk-actions-btn"
                onClick={() => openApprovalComment('approve', 'bulk')}
              >
                <span>Approve</span>
              </button>
            </div>
          )}
        </div>
      )}
      {visible && selectedCount > 0 && !isApprovalsView && (
        <div className="tc-bulk-actions-bar">
          <button
            type="button"
            className="tc-bulk-actions-close"
            onClick={handleClearSelection}
            aria-label="Close"
          >
            <i className="fas fa-times" aria-hidden="true" />
          </button>
          <span className="tc-bulk-actions-count">
            {selectedCount} selected
          </span>
          <div className="tc-bulk-actions-buttons">
            <button
              type="button"
              className="tc-bulk-actions-btn"
              onClick={handleClearSelection}
            >
              <i className="fas fa-undo" aria-hidden="true" />
              <span>Clear selection</span>
            </button>
            <button
              type="button"
              className="tc-bulk-actions-btn"
              onClick={handleDuplicateSelected}
            >
              <i className="fas fa-copy" aria-hidden="true" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              className="tc-bulk-actions-btn"
              onClick={handleDeleteSelected}
            >
              <i className="fas fa-trash" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}
      {approvalCommentModal.open && (
        <div className="tc-modal-backdrop">
          <div className="tc-modal tc-modal--approval-comment">
            <div className="tc-modal-header">
              <h3 className="tc-modal-title">
                {approvalCommentModal.action === 'approve' ? 'Approve with comment' : 'Reject with comment'}
              </h3>
              <button
                type="button"
                className="tc-modal-close"
                onClick={closeApprovalComment}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="tc-modal-body">
              <textarea
                className="tc-input"
                rows={4}
                placeholder="Add a short comment (optional)..."
              />

              {approvalCommentModal.source === 'bulk' ? (
                <section className="tc-approval-thread-list">
                  <h4 className="tc-approval-section-title">Approval history for selected groups</h4>
                  {approvalCommentModal.targets.map((target) => (
                    <article key={target.id} className="tc-approval-thread">
                      <div className="tc-approval-thread-header">
                        <div className="tc-approval-avatar tc-approval-avatar--small">
                          <span className="tc-approval-avatar-initials">AP</span>
                        </div>
                        <div className="tc-approval-thread-header-text">
                          <div className="tc-approval-thread-title">{target.title}</div>
                          <div className="tc-approval-thread-scope">{target.scope}</div>
                        </div>
                      </div>
                      <div className="tc-approval-thread-comments">
                        {target.history.map((entry, idx) => (
                          <div
                            key={`${target.id}-${idx}`}
                            className="tc-approval-thread-comment"
                          >
                            <div className="tc-approval-thread-comment-meta">
                              <span>{entry.user}</span>
                              <span>{entry.modified}</span>
                            </div>
                            <div className="tc-approval-thread-comment-action">{entry.action}</div>
                            <div className="tc-approval-thread-comment-text">{entry.comment}</div>
                          </div>
                        ))}
                      </div>
                    </article>
                  ))}
                </section>
              ) : (
                <section className="tc-approval-last-actions">
                  <div className="tc-approval-last-actions-table">
                    <div className="tc-approval-last-actions-table-header">
                      <div className="tc-approval-last-actions-col tc-approval-last-actions-col--action">
                        Action
                      </div>
                      <div className="tc-approval-last-actions-col tc-approval-last-actions-col--modified">
                        Modified
                      </div>
                      <div className="tc-approval-last-actions-col tc-approval-last-actions-col--user">
                        User
                      </div>
                      <div className="tc-approval-last-actions-col tc-approval-last-actions-col--comment">
                        Comment
                      </div>
                    </div>
                    <div className="tc-approval-last-actions-table-row">
                      <div className="tc-approval-last-actions-col tc-approval-last-actions-col--action">
                        {approvalCommentModal.action === 'approve'
                          ? 'Timesheet approved'
                          : 'Timesheet rejected'}
                      </div>
                      <div className="tc-approval-last-actions-col tc-approval-last-actions-col--modified">
                        2026-02-25 16:46
                      </div>
                      <div className="tc-approval-last-actions-col tc-approval-last-actions-col--user">
                        <div className="tc-approval-last-actions-user">
                          <div className="tc-approval-avatar tc-approval-avatar--small">
                            <span className="tc-approval-avatar-initials">PC</span>
                          </div>
                          <span className="tc-approval-last-actions-name">Paweł Czaja</span>
                        </div>
                      </div>
                      <div className="tc-approval-last-actions-col tc-approval-last-actions-col--comment">
                        —
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
            <div className="tc-modal-footer">
              <button
                type="button"
                className="tc-modal-btn tc-modal-btn--secondary"
                onClick={closeApprovalComment}
              >
                Cancel
              </button>
              {approvalCommentModal.action === 'approve' ? (
                <button
                  type="button"
                  className="tc-modal-btn tc-modal-btn--approve"
                  onClick={closeApprovalComment}
                >
                  Approve
                </button>
              ) : (
                <button
                  type="button"
                  className="tc-modal-btn tc-modal-btn--reject"
                  onClick={closeApprovalComment}
                >
                  Reject
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const TABS = [
  {
    id: 'view-1',
    label: 'Time entries',
    allowRowGrouping: false,
    groupBy: [] as string[],
    hiddenPrefixes: [
      // kolumny czasowe poza Entry Date i Duration
      'Year',
      'Quarter',
      'Month',
      'Week',
      // wszystkie taski poza Task Name
      'Task Id',
      'Task Status',
      'Task Budget ',
      'Task Breadcrumb',
      'Task Structure Name Level',
      'Task Structure Remaining Levels',
      // approvals (zostaw tylko główne Approval Status)
      'Approved On',
      'Approval Status Changed By Username',
      // user – ukryj wszystko poza User Name
      'User Id',
      'User Email',
      'User Status',
      'User External Id',
      'User Organization Main Role',
      // grupy – wszystko poza Group Name
      'Group Level',
      'Group Breadcrumb',
      'Group Structure Remaining Levels',
      // tagi
      'Taglist ',
      'Tags from taglist ',
      // custom fields
      'Custom Field ',
      // finanse (poza Duration)
      'Sum of Revenue Rates',
      'Revenue',
      'Sum of Cost Rates',
      'Costs',
      'Margin',
      'billableTime',
      'unbillableTime',
      'marginPercent',
    ] as string[],
  },
  {
    id: 'view-2',
    label: 'Time in projects',
    allowRowGrouping: true,
    firstColumnFlex: 0.8,
    showGroupToggle: true,
    groupBy: [
      'Task Structure Name Level 1',
      'Task Structure Name Level 2',
      'Task Structure Name Level 3',
      'Task Structure Name Level 4',
      'Task Structure Name Level 5',
      'Task Structure Name Level 6',
      'Task Structure Name Level 7',
      'Task Structure Name Level 8',
    ] as string[],
    // show only Duration + Duration (acc) column, hide everything else
    allowedFields: ['Duration', 'durationAcc'] as string[],
    hiddenPrefixes: [
      // user & group
      'User ',
      'Group ',
      // approvals
      'Approval Status',
      'Approved On',
      // tags
      'Taglist ',
      'Tags from taglist ',
      // custom fields
      'Custom Field ',
      // task (all task-related columns)
      'Task ',
      'Task Structure Name Level',
      'Task Structure Remaining Levels',
      // finance (excluding Duration)
      'Sum of Revenue Rates',
      'Revenue',
      'Sum of Cost Rates',
      'Costs',
      'Margin',
      'marginPercent',
    ] as string[],
  },
  {
    id: 'view-7',
    label: 'Weekly approvals',
    allowRowGrouping: true,
    firstColumnFlex: 0.8,
    showGroupToggle: true,
    // grupowanie: najpierw użytkownik, potem tydzień
    groupBy: [
      'User Name',
      'Week',
    ] as string[],
    allowedFields: ['Duration', 'actions', 'approvals', 'ApprovalStatusComputed'] as string[],
    hiddenPrefixes: [
      // user & group
      'User ',
      'Group ',
      // approvals
      'Approval Status',
      'Approved On',
      // tags
      'Taglist ',
      'Tags from taglist ',
      // custom fields
      'Custom Field ',
      // task (all task-related columns)
      'Task ',
      'Task Structure Name Level',
      'Task Structure Remaining Levels',
      // finance (excluding Duration)
      'Sum of Revenue Rates',
      'Revenue',
      'Sum of Cost Rates',
      'Costs',
      'Margin',
      'marginPercent',
    ] as string[],
  },
  {
    id: 'view-8',
    label: 'Project approvals',
    allowRowGrouping: true,
    firstColumnFlex: 0.8,
    showGroupToggle: true,
    groupBy: [
      'Task Structure Name Level 1',
      'Task Structure Name Level 2',
      'Task Structure Name Level 3',
      'Task Structure Name Level 4',
      'Task Structure Name Level 5',
      'Task Structure Name Level 6',
      'Task Structure Name Level 7',
      'Task Structure Name Level 8',
      'Entry Date',
    ] as string[],
    allowedFields: ['Duration', 'actions', 'approvals', 'ApprovalStatusComputed'] as string[],
    hiddenPrefixes: [
      // user & group
      'User ',
      'Group ',
      // approvals
      'Approval Status',
      'Approved On',
      // tags
      'Taglist ',
      'Tags from taglist ',
      // custom fields
      'Custom Field ',
      // task (all task-related columns)
      'Task ',
      'Task Structure Name Level',
      'Task Structure Remaining Levels',
      // finance (excluding Duration)
      'Sum of Revenue Rates',
      'Revenue',
      'Sum of Cost Rates',
      'Costs',
      'Margin',
      'marginPercent',
    ] as string[],
  },
  {
    id: 'view-4',
    label: 'People',
    allowRowGrouping: true,
    firstColumnFlex: 0.8,
    showGroupToggle: true,
    groupBy: [
      'Task Structure Name Level 1',
      'Task Structure Name Level 2',
      'Task Structure Name Level 3',
      'Task Structure Name Level 4',
      'Task Structure Name Level 5',
      'Task Structure Name Level 6',
      'Task Structure Name Level 7',
      'Task Structure Name Level 8',
    ] as string[],
    allowedFields: ['Duration', 'User Name'] as string[],
    enablePivot: true,
    pivotColumn: 'User Name',
    hiddenPrefixes: [
      'User Id',
      'User Email',
      'User Status',
      'User External Id',
      'User Organization Main Role',
      'Group ',
      'Approval Status',
      'Approved On',
      'Taglist ',
      'Tags from taglist ',
      'Custom Field ',
      'Task ',
      'Task Structure Name Level',
      'Task Structure Remaining Levels',
      'Sum of Revenue Rates',
      'Revenue',
      'Sum of Cost Rates',
      'Costs',
      'Margin',
      'marginPercent',
      'billableTime',
      'unbillableTime',
      'Entry ',
      'Year',
      'Quarter',
      'Month',
      'Week',
      'Approval Status Changed By Username',
      'Approved On',
    ] as string[],
  },
  {
    id: 'view-5',
    label: 'Days',
    allowRowGrouping: true,
    firstColumnFlex: 0.8,
    showGroupToggle: true,
    groupBy: [
      'Task Structure Name Level 1',
      'Task Structure Name Level 2',
      'Task Structure Name Level 3',
      'Task Structure Name Level 4',
      'Task Structure Name Level 5',
      'Task Structure Name Level 6',
      'Task Structure Name Level 7',
      'Task Structure Name Level 8',
    ] as string[],
    allowedFields: ['Duration', 'Entry Date'] as string[],
    enablePivot: true,
    pivotColumn: 'Entry Date',
    hiddenPrefixes: [
      'User ',
      'Group ',
      'Approval Status',
      'Approved On',
      'Taglist ',
      'Tags from taglist ',
      'Custom Field ',
      'Task ',
      'Task Structure Name Level',
      'Task Structure Remaining Levels',
      'Sum of Revenue Rates',
      'Revenue',
      'Sum of Cost Rates',
      'Costs',
      'Margin',
      'marginPercent',
      'billableTime',
      'unbillableTime',
      'Entry Id',
      'Entry From',
      'Entry To',
      'Entry Note',
      'Year',
      'Quarter',
      'Month',
      'Week',
      'Approval Status Changed By Username',
      'Approved On',
    ] as string[],
  },
  {
    id: 'view-3',
    label: 'Finance',
    allowRowGrouping: true,
    firstColumnFlex: 0.8,
    showGroupToggle: true,
    groupBy: [
      'Task Structure Name Level 1',
      'Task Structure Name Level 2',
      'Task Structure Name Level 3',
      'Task Structure Name Level 4',
      'Task Structure Name Level 5',
      'Task Structure Name Level 6',
      'Task Structure Name Level 7',
      'Task Structure Name Level 8',
    ] as string[],
    allowedFields: [
      'Duration',
      'billableTime',
      'unbillableTime',
      'Sum of Revenue Rates',
      'Revenue',
      'Sum of Cost Rates',
      'Costs',
      'Margin',
      'marginPercent',
      'revenueAcc',
      'costAcc',
      'marginAcc',
    ] as string[],
    hiddenPrefixes: [
      'User ',
      'Group ',
      'Approval Status',
      'Approved On',
      'Taglist ',
      'Tags from taglist ',
      'Custom Field ',
      'Task ',
      'Task Structure Name Level',
      'Task Structure Remaining Levels',
    ] as string[],
  },
  {
    id: 'view-6',
    label: 'Approvals',
    allowRowGrouping: true,
    firstColumnFlex: 0.8,
    showGroupToggle: true,
    // grupowanie: najpierw użytkownik, potem data
    groupBy: [
      'User Name',
      'Entry Date',
    ] as string[],
    // w tabeli widoczne Duration + kolumny trybu approvals (pokazywane warunkowo)
    allowedFields: ['Duration', 'actions', 'approvals', 'ApprovalStatusComputed'] as string[],
    hiddenPrefixes: [
      // user & group
      'User ',
      'Group ',
      // approvals
      'Approval Status',
      'Approved On',
      // tags
      'Taglist ',
      'Tags from taglist ',
      // custom fields
      'Custom Field ',
      // task (all task-related columns)
      'Task ',
      'Task Structure Name Level',
      'Task Structure Remaining Levels',
      // finance (excluding Duration)
      'Sum of Revenue Rates',
      'Revenue',
      'Sum of Cost Rates',
      'Costs',
      'Margin',
      'marginPercent',
    ] as string[],
  },
];

type TabIconPickerCategory = 'all' | 'analytics' | 'time-activity' | 'management' | 'other';

type TabIconOption = {
  iconClass: string;
  label: string;
  category: Exclude<TabIconPickerCategory, 'all'>;
};

const TAB_ICON_CATEGORY_META: { id: Exclude<TabIconPickerCategory, 'all'>; label: string }[] = [
  { id: 'analytics', label: 'Analytics' },
  { id: 'time-activity', label: 'Time & Activity' },
  { id: 'management', label: 'Management' },
  { id: 'other', label: 'Other' },
];

const TAB_ICON_PICKER_TABS: { id: TabIconPickerCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  ...TAB_ICON_CATEGORY_META.map(({ id, label }) => ({ id, label })),
];

const TAB_ICON_OPTIONS: TabIconOption[] = [
  { iconClass: 'fa-table-list', label: 'Table list', category: 'analytics' },
  { iconClass: 'fa-arrow-trend-up', label: 'Arrow trend up', category: 'analytics' },
  { iconClass: 'fa-chart-pie', label: 'Chart pie', category: 'analytics' },
  { iconClass: 'fa-coins', label: 'Coins', category: 'analytics' },
  { iconClass: 'fa-table-cells', label: 'Table pivot', category: 'analytics' },
  { iconClass: 'fa-circle-dollar-to-slot', label: 'Circle dollar', category: 'analytics' },
  { iconClass: 'fa-chart-column', label: 'File chart column', category: 'analytics' },
  { iconClass: 'fa-note-sticky', label: 'Memo', category: 'analytics' },
  { iconClass: 'fa-laptop', label: 'Laptop', category: 'time-activity' },
  { iconClass: 'fa-calendar-days', label: 'Calendar lines', category: 'time-activity' },
  { iconClass: 'fa-clock', label: 'Clock', category: 'time-activity' },
  { iconClass: 'fa-clipboard-check', label: 'Clipboard check', category: 'management' },
  { iconClass: 'fa-users', label: 'Users', category: 'management' },
  { iconClass: 'fa-folder-tree', label: 'Folders', category: 'management' },
  { iconClass: 'fa-gauge-high', label: 'Gauge', category: 'other' },
  { iconClass: 'fa-horse', label: 'Alicorn', category: 'other' },
  { iconClass: 'fa-book', label: 'Book', category: 'other' },
  { iconClass: 'fa-building', label: 'Buildings', category: 'other' },
  { iconClass: 'fa-crown', label: 'Crown', category: 'other' },
  { iconClass: 'fa-flag', label: 'Flag', category: 'other' },
];

function getTabIconPickerSections(pickerTab: TabIconPickerCategory): { title?: string; icons: TabIconOption[] }[] {
  if (pickerTab === 'all') {
    return TAB_ICON_CATEGORY_META.map(({ id, label }) => ({
      title: label,
      icons: TAB_ICON_OPTIONS.filter((option) => option.category === id),
    }));
  }
  return [{ icons: TAB_ICON_OPTIONS.filter((option) => option.category === pickerTab) }];
}

type SidebarMenuItem = {
  id: string;
  label: string;
  iconClass: string;
  tabId?: string;
  hasChevron?: boolean;
};

type SidebarMenuSection = {
  title: string;
  items: SidebarMenuItem[];
};

const SIDEBAR_LOGO_URL = 'https://www.figma.com/api/mcp/asset/4a7ab9ab-101c-46ad-b099-c6c20580b30e';

const SIDEBAR_MENU_SECTIONS: SidebarMenuSection[] = [
  {
    title: 'Track',
    items: [
      { id: 'timesheet', label: 'Timesheet', iconClass: 'fa-clock', tabId: 'view-1' },
      { id: 'expenses', label: 'Expenses', iconClass: 'fa-receipt' },
    ],
  },
  {
    title: 'Reports',
    items: [
      { id: 'time', label: 'Time', iconClass: 'fa-chart-pie', tabId: 'view-1', hasChevron: true },
      { id: 'finance', label: 'Finance', iconClass: 'fa-dollar-sign', tabId: 'view-3', hasChevron: true },
      { id: 'computer-activities', label: 'Computer activities', iconClass: 'fa-laptop', hasChevron: true },
      { id: 'custom', label: 'Custom', iconClass: 'fa-chart-bar' },
    ],
  },
  {
    title: 'Manage',
    items: [
      { id: 'projects', label: 'Projects', iconClass: 'fa-folder-open', tabId: 'view-2' },
    ],
  },
  {
    title: 'Team',
    items: [
      { id: 'schedule', label: 'Schedule', iconClass: 'fa-user-check', hasChevron: true },
      { id: 'timesheet-approvals', label: 'Timesheet approvals', iconClass: 'fa-calendar-check', tabId: 'view-6' },
    ],
  },
];

const TOPBAR_ACCOUNT_ITEMS = [
  { id: 'profile', label: 'Profile', iconClass: 'fa-user' },
  { id: 'general-settings', label: 'General settings', iconClass: 'fa-gear' },
  { id: 'subscription', label: 'Subscription', iconClass: 'fa-credit-card' },
  { id: 'logout', label: 'Log out', iconClass: 'fa-arrow-right-from-bracket' },
] as const;

function App() {
  const [rowData, setRowData] = useState<TimeEntry[]>([]);
  const [csvColumnFields, setCsvColumnFields] = useState<string[] | null>(null);
  const [activeTab, setActiveTab] = useState('view-1');
  const [tabMenuOpen, setTabMenuOpen] = useState<string | null>(null);
  const [tabIconSubmenuOpen, setTabIconSubmenuOpen] = useState<string | null>(null);
  const [tabIconPickerTab, setTabIconPickerTab] = useState<TabIconPickerCategory>('all');
  const [tabIconOverrides, setTabIconOverrides] = useState<Record<string, string>>({});
  const [tabIconSubmenuPos, setTabIconSubmenuPos] = useState<CSSProperties>({});
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const tabIconAnchorRef = useRef<HTMLDivElement>(null);
  const restoreDefaultViewHandlersRef = useRef<Record<string, (() => void) | undefined>>({});
  const [approvalsGranularity, setApprovalsGranularity] = useState<
    'daily' | 'weekly' | 'monthly' | 'project' | 'client' | 'plan-free'
  >(() => {
    if (typeof window === 'undefined') return 'daily';
    const stored = window.localStorage.getItem('tc-approvals-granularity');
    return stored === 'weekly' ||
      stored === 'monthly' ||
      stored === 'project' ||
      stored === 'client' ||
      stored === 'plan-free'
      ? stored
      : 'daily';
  });
  const [projectsGroupBy, setProjectsGroupBy] = useState<string[] | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [gridSettings, setGridSettings] = useState<GridSettings>({
    // zgodnie ze screenem
    showSidebar: true,          // Table sidebar: ON
    showFiltersInSidebar: true, // Filters tab in sidebar: ON
    showSearchInColumns: false, // Search in columns: OFF
    showFloatingFilter: true,   // Filtering in columns: ON
    showColumnMenu: true,       // Options in columns: ON
    showRowNumbers: false,      // Row numbers: OFF
    showRowCheckboxes: false,   // Checkboxy na wierszach: OFF
    enableRowSpanning: false,   // Row spanning: OFF
    enableColumnSpanning: false,// Column spanning: OFF
    enableRowPinning: false,    // Row pinning: OFF
    showGrandTotalRow: true,    // Grand total row: ON
    enablePagination: false,    // Pagination: OFF
    showContextMenu: true,      // Context menu: ON
    showStatusBar: false,       // Status bar: OFF
    // Row group panel – domyślnie WYŁĄCZONY nawet w zakładkach z grupowaniem
    showRowGroupPanel: false,
  });

  const updateGridSettings = useCallback((updater: (prev: GridSettings) => GridSettings) => {
    setGridSettings((prev) => updater(prev));
  }, []);

  const registerRestoreDefaultView = useCallback((id: string, handler: () => void) => {
    restoreDefaultViewHandlersRef.current[id] = handler;
  }, []);

  const saveViewHandlersRef = useRef<Record<string, (() => void) | undefined>>({});
  const registerSaveView = useCallback((id: string, handler: (() => void) | undefined) => {
    saveViewHandlersRef.current[id] = handler;
  }, []);

  const [tabViewDirty, setTabViewDirty] = useState<Record<string, boolean>>({});
  const handleViewDirtyChange = useCallback((viewId: string, dirty: boolean) => {
    setTabViewDirty((prev) => {
      if (prev[viewId] === dirty) return prev;
      return { ...prev, [viewId]: dirty };
    });
  }, []);

  useEffect(() => {
    fetch('/data.csv')
      .then(response => response.text())
      .then(csvText => {
        Papa.parse(csvText, {
          header: true,
          skipEmptyLines: true,
          worker: true,
          complete: (results) => {
            const data = results.data as TimeEntry[];
            const fields = results.meta?.fields;
            startTransition(() => {
              setRowData(data);
              if (fields && Array.isArray(fields)) setCsvColumnFields(fields);
            });
          },
        });
      });
  }, []);

  // Grupuj tylko po tych poziomach Task Structure, które mają sensownie
  // wypełnione dane (min. 30% wierszy) – żeby ograniczyć „(blanks)”.
  const GROUP_LEVEL_MIN_FILL_RATIO = 0.3;
  useEffect(() => {
    if (!rowData.length) return;
    const taskLevels = [
      'Task Structure Name Level 1',
      'Task Structure Name Level 2',
      'Task Structure Name Level 3',
      'Task Structure Name Level 4',
      'Task Structure Name Level 5',
      'Task Structure Name Level 6',
      'Task Structure Name Level 7',
      'Task Structure Name Level 8',
    ];
    const total = rowData.length;
    const counts = new Array(taskLevels.length).fill(0) as number[];
    for (const row of rowData) {
      for (let i = 0; i < taskLevels.length; i += 1) {
        const v = row[taskLevels[i] as keyof TimeEntry];
        if (v !== undefined && v !== null && String(v).trim() !== '') counts[i] += 1;
      }
    }
    let activeLevels = taskLevels.filter((_, i) => counts[i] >= total * GROUP_LEVEL_MIN_FILL_RATIO);
    if (activeLevels.length === 0 && taskLevels.length > 0) {
      activeLevels = [taskLevels[0]];
    }

    setProjectsGroupBy((prev) => {
      if (
        prev &&
        prev.length === activeLevels.length &&
        prev.every((v, i) => v === activeLevels[i])
      ) {
        return prev;
      }
      return activeLevels;
    });
  }, [rowData]);

  const handleDeleteSelected = useCallback((rowsToRemove: TimeEntry[]) => {
    if (rowsToRemove.length === 0) return;
    const ids = new Set(rowsToRemove.map((r) => String(r['Entry Id'] ?? '')));
    setRowData((prev) => prev.filter((row) => !ids.has(String(row['Entry Id'] ?? ''))));
  }, []);

  const handleAddNewEntry = useCallback(() => {
    setIsAddModalOpen(true);
  }, []);

  const handleAddNewView = useCallback(() => {
    // Placeholder until the dedicated add-view flow is implemented.
  }, []);

  const handleEditEntry = useCallback(() => {
    setIsEditModalOpen(true);
  }, []);

  const handleDuplicateSelected = useCallback((rowsToDuplicate: TimeEntry[]) => {
    if (rowsToDuplicate.length === 0) return;
    const suffix = `-copy-${Date.now()}`;
    const copies = rowsToDuplicate.map((row, i) => {
      const copy = { ...row } as TimeEntry;
      const originalId = String(copy['Entry Id'] ?? '');
      copy['Entry Id'] = originalId ? `${originalId}${suffix}-${i}` : `${suffix}-${i}`;
      return copy;
    });
    setRowData((prev) => [...prev, ...copies]);
  }, []);

  const approvalsTabTitle = useMemo(() => {
    switch (approvalsGranularity) {
      case 'weekly':
        return 'Weekly approvals';
      case 'monthly':
        return 'Monthly approvals';
      case 'project':
        return 'Project approvals';
      case 'client':
        return 'Client approvals';
      case 'plan-free':
        return 'Daily approvals';
      default:
        return 'Daily approvals';
    }
  }, [approvalsGranularity]);

  const visibleTabs = useMemo(
    () => TABS.filter((tab: any) => tab.id !== 'view-7' && tab.id !== 'view-8'),
    [],
  );

  const weeklyApprovalsTab = useMemo(
    () => TABS.find((tab: any) => tab.id === 'view-7'),
    [],
  );
  const projectApprovalsTab = useMemo(
    () => TABS.find((tab: any) => tab.id === 'view-8'),
    [],
  );
  const approvalsDefaultGroupBy = useMemo<string[]>(() => {
    if (approvalsGranularity === 'weekly' && weeklyApprovalsTab?.groupBy) {
      return [...(weeklyApprovalsTab.groupBy as string[])];
    }
    if (approvalsGranularity === 'monthly') {
      return ['User Name', 'Month'];
    }
    if (approvalsGranularity === 'project' && projectApprovalsTab?.groupBy) {
      return [...(projectApprovalsTab.groupBy as string[])];
    }
    if (approvalsGranularity === 'client') {
      return ['Group Name', 'User Name', 'Entry Date'];
    }
    const dailyTab = TABS.find((tab: any) => tab.id === 'view-6');
    return [...((dailyTab?.groupBy as string[]) ?? ['User Name', 'Entry Date'])];
  }, [approvalsGranularity, weeklyApprovalsTab, projectApprovalsTab]);
  const [approvalsGroupBy, setApprovalsGroupBy] = useState<string[]>(approvalsDefaultGroupBy);

  useEffect(() => {
    const syncGranularity = () => {
      const stored = window.localStorage.getItem('tc-approvals-granularity');
      const next: 'daily' | 'weekly' | 'monthly' | 'project' | 'client' | 'plan-free' =
        stored === 'weekly' ||
        stored === 'monthly' ||
        stored === 'project' ||
        stored === 'client' ||
        stored === 'plan-free'
          ? stored
          : 'daily';
      setApprovalsGranularity((prev) => (prev === next ? prev : next));
    };

    syncGranularity();
    window.addEventListener('storage', syncGranularity);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncGranularity();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('storage', syncGranularity);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    setApprovalsGroupBy((prev) => {
      if (
        prev.length === approvalsDefaultGroupBy.length &&
        prev.every((v, i) => v === approvalsDefaultGroupBy[i])
      ) {
        return prev;
      }
      return approvalsDefaultGroupBy;
    });
  }, [approvalsDefaultGroupBy]);

  const handleApprovalsGroupByChange = useCallback((nextGroupBy: string[]) => {
    setApprovalsGroupBy((prev) => {
      if (prev.length === nextGroupBy.length && prev.every((v, i) => v === nextGroupBy[i])) {
        return prev;
      }
      return nextGroupBy;
    });
  }, []);

  const getTabIconClass = useCallback((tabId: string) => {
    if (tabIconOverrides[tabId]) return tabIconOverrides[tabId];
    if (tabId === 'view-1') return 'fa-list';
    if (tabId === 'view-2') return 'fa-calendar-week';
    if (tabId === 'view-3') return 'fa-sack-dollar';
    if (tabId === 'view-6') return 'fa-circle-check';
    if (tabId === 'view-4') return 'fa-users';
    if (tabId === 'view-5') return 'fa-calendar-days';
    return 'fa-receipt';
  }, [tabIconOverrides]);

  const closeTabMenu = useCallback(() => {
    setTabMenuOpen(null);
    setTabIconSubmenuOpen(null);
    setTabIconPickerTab('all');
  }, []);

  const handleTabIconSelect = useCallback((tabId: string, iconClass: string) => {
    setTabIconOverrides((prev) => ({ ...prev, [tabId]: iconClass }));
    setTabIconSubmenuOpen(null);
    setTabIconPickerTab('all');
  }, []);

  const updateTabIconSubmenuPosition = useCallback(() => {
    const anchor = tabIconAnchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const submenuWidth = 228;
    const gap = 6;
    const viewportPadding = 8;
    let left = rect.right + gap;
    if (left + submenuWidth > window.innerWidth - viewportPadding) {
      left = Math.max(viewportPadding, rect.left - submenuWidth - gap);
    }
    setTabIconSubmenuPos({
      top: rect.top,
      left,
    });
  }, []);

  useLayoutEffect(() => {
    if (!tabIconSubmenuOpen) {
      setTabIconSubmenuPos({});
      return;
    }
    updateTabIconSubmenuPosition();
    window.addEventListener('resize', updateTabIconSubmenuPosition);
    window.addEventListener('scroll', updateTabIconSubmenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateTabIconSubmenuPosition);
      window.removeEventListener('scroll', updateTabIconSubmenuPosition, true);
    };
  }, [tabIconSubmenuOpen, tabIconPickerTab, updateTabIconSubmenuPosition]);

  useEffect(() => {
    if (!tabMenuOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('.tc-tab-menu')) return;
      closeTabMenu();
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [tabMenuOpen, closeTabMenu]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (accountMenuRef.current?.contains(target)) return;
      setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [accountMenuOpen]);

  const handleSidebarItemClick = useCallback((tabId?: string) => {
    if (!tabId) return;
    setActiveTab(tabId);
    closeTabMenu();
  }, [closeTabMenu]);

  const activeSidebarItemId = useMemo(() => {
    const normalizedTab = activeTab === 'view-7' || activeTab === 'view-8' ? 'view-6' : activeTab;
    switch (normalizedTab) {
      case 'view-2':
        return 'projects';
      case 'view-3':
        return 'finance';
      case 'view-6':
        return 'timesheet-approvals';
      default:
        return 'timesheet';
    }
  }, [activeTab]);

  return (
    <div className="tc-page">
      <aside className="tc-sidebar" aria-label="Primary navigation">
        <div className="tc-sidebar-brand">
          <img
            src={SIDEBAR_LOGO_URL}
            alt="TimeCamp"
            className="tc-sidebar-brand-image"
          />
          <button type="button" className="tc-sidebar-collapse-btn" aria-label="Collapse sidebar">
            <i className="fas fa-table-columns" aria-hidden="true" />
          </button>
        </div>
        <div className="tc-sidebar-scroll">
          {SIDEBAR_MENU_SECTIONS.map((section) => (
            <div key={section.title} className="tc-sidebar-section">
              <div className="tc-sidebar-section-title">{section.title}</div>
              <nav className="tc-sidebar-nav" aria-label={section.title}>
                {section.items.map((item) => (
                  <div key={item.id} className="tc-sidebar-item-group">
                    <button
                      type="button"
                      className={`tc-sidebar-item${activeSidebarItemId === item.id ? ' tc-sidebar-item--active' : ''}`}
                      onClick={() => handleSidebarItemClick(item.tabId)}
                      aria-current={activeSidebarItemId === item.id ? 'page' : undefined}
                    >
                      <span className="tc-sidebar-item-main">
                        <i className={`fas ${item.iconClass} tc-sidebar-item-icon`} aria-hidden="true" />
                        <span className="tc-sidebar-item-label">{item.label}</span>
                      </span>
                      {item.hasChevron && (
                        <span className="tc-sidebar-item-chevron" aria-hidden="true">
                          <i className="fas fa-chevron-right" />
                        </span>
                      )}
                    </button>
                  </div>
                ))}
              </nav>
            </div>
          ))}
          <div className="tc-sidebar-hidden-block">
            <div className="tc-sidebar-divider" />
            <button type="button" className="tc-sidebar-hidden-btn">
              Show hidden
            </button>
          </div>
        </div>
      </aside>

      <div className="tc-page-content">
        <header className="tc-page-header">
          <div className="tc-page-header-top">
            <div className="tc-page-header-title-wrap">
              <div className="tc-page-header-title-main">
                <h2 className="tc-page-title">Operations hub</h2>
              </div>
            </div>

            <div className="tc-page-header-actions">
              <button
                type="button"
                className="tc-topbar-icon-menu-btn"
                aria-label="External apps"
                title="External apps"
              >
                <span className="tc-topbar-external-icon" aria-hidden="true">
                  <i className="fas fa-desktop tc-topbar-external-icon-monitor" />
                  <i className="fas fa-arrow-down tc-topbar-external-icon-arrow" />
                </span>
              </button>
              <button
                type="button"
                className="tc-topbar-icon-menu-btn"
                aria-label="Help"
                title="Help"
              >
                <i className="fas fa-circle-question" aria-hidden="true" />
              </button>

              <div className="tc-topbar-menu tc-topbar-menu--account" ref={accountMenuRef}>
                <button
                  type="button"
                  className="tc-topbar-account-trigger"
                  aria-label="Account menu"
                  title="Account"
                  aria-expanded={accountMenuOpen}
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                >
                  <span className="tc-topbar-account-avatar">W</span>
                </button>
                {accountMenuOpen && (
                  <div className="tc-topbar-popover-menu tc-topbar-popover-menu--account" role="menu" aria-label="Account menu">
                    <div className="tc-topbar-account-card">
                      <div className="tc-topbar-account-avatar tc-topbar-account-avatar--lg">W</div>
                      <div className="tc-topbar-account-meta">
                        <div className="tc-topbar-account-name">Weronika Wozniak</div>
                        <div className="tc-topbar-account-email">weronika@timecamp.com</div>
                      </div>
                    </div>
                    <div className="tc-topbar-popover-divider" />
                    {TOPBAR_ACCOUNT_ITEMS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="tc-topbar-popover-item"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        <i className={`fas ${item.iconClass} tc-topbar-popover-item-icon`} aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="tc-page-header-row">
            <nav className="tc-tabs-bar" aria-label="Views">
              {visibleTabs.map(tab => (
                <div key={tab.id} className="tc-tab-menu">
                  <button
                    type="button"
                    className={`tc-tab${activeTab === tab.id ? ' tc-tab--active' : ''}`}
                    onClick={() => setActiveTab(tab.id)}
                    aria-selected={activeTab === tab.id}
                    aria-current={activeTab === tab.id ? 'page' : undefined}
                  >
                    <i className={`fas ${getTabIconClass(tab.id)} tc-tab-icon`} aria-hidden="true" />
                    {tab.id === 'view-6' ? approvalsTabTitle : tab.label}
                  </button>
                  <div className="tc-tab-dots-anchor">
                    <button
                      type="button"
                      className="tc-tab-dots"
                      aria-label="Tab options"
                      title="Tab options"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (tabMenuOpen === tab.id) {
                          closeTabMenu();
                          return;
                        }
                        setTabIconSubmenuOpen(null);
                        setTabIconPickerTab('all');
                        setTabMenuOpen(tab.id);
                      }}
                    >
                      <i className="fas fa-ellipsis-h" aria-hidden="true" />
                    </button>
                    {tabMenuOpen === tab.id && (
                      <div className="tc-tab-menu-panel" role="menu">
                        <button
                          type="button"
                          className="tc-tab-menu-item"
                          role="menuitem"
                          onClick={() => {
                            restoreDefaultViewHandlersRef.current[tab.id]?.();
                            closeTabMenu();
                          }}
                        >
                          <i className="fas fa-arrow-left tc-tab-menu-item-icon" aria-hidden="true" />
                          Restore tab to default view
                        </button>
                        <button
                          type="button"
                          className="tc-tab-menu-item"
                          role="menuitem"
                          disabled={activeTab !== tab.id || !tabViewDirty[tab.id]}
                          aria-disabled={activeTab !== tab.id || !tabViewDirty[tab.id]}
                          onClick={() => {
                            if (activeTab !== tab.id || !tabViewDirty[tab.id]) return;
                            saveViewHandlersRef.current[tab.id]?.();
                            closeTabMenu();
                          }}
                        >
                          <i className="fas fa-save tc-tab-menu-item-icon" aria-hidden="true" />
                          Save
                        </button>
                        <button type="button" className="tc-tab-menu-item" role="menuitem">
                          <i className="fas fa-pen tc-tab-menu-item-icon" aria-hidden="true" />
                          Rename
                        </button>
                        <div
                          className="tc-tab-menu-item-wrap"
                          ref={tabMenuOpen === tab.id ? tabIconAnchorRef : undefined}
                        >
                          <button
                            type="button"
                            className={`tc-tab-menu-item tc-tab-menu-item--submenu${tabIconSubmenuOpen === tab.id ? ' tc-tab-menu-item--open' : ''}`}
                            role="menuitem"
                            aria-haspopup="menu"
                            aria-expanded={tabIconSubmenuOpen === tab.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setTabIconSubmenuOpen((prev) => {
                                if (prev === tab.id) return null;
                                setTabIconPickerTab('all');
                                return tab.id;
                              });
                            }}
                          >
                            <span className="tc-tab-menu-item-main">
                              <i className="fas fa-shuffle tc-tab-menu-item-icon" aria-hidden="true" />
                              Icon
                            </span>
                            <i className="fas fa-chevron-right tc-tab-menu-item-arrow" aria-hidden="true" />
                          </button>
                        </div>
                        <button type="button" className="tc-tab-menu-item" role="menuitem">
                          <i className="fas fa-copy tc-tab-menu-item-icon" aria-hidden="true" />
                          Duplicate
                        </button>
                        <button type="button" className="tc-tab-menu-item" role="menuitem">
                          <i className="fas fa-trash tc-tab-menu-item-icon tc-tab-menu-item-icon--danger" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    )}
                    {tabIconSubmenuOpen === tab.id && (
                      <div
                        className="tc-tab-icon-submenu"
                        role="menu"
                        aria-label="Choose icon"
                        style={tabIconSubmenuPos}
                      >
                        <div className="tc-tab-icon-submenu-tabs" role="tablist" aria-label="Icon categories">
                          {TAB_ICON_PICKER_TABS.map((pickerTab) => (
                            <button
                              key={pickerTab.id}
                              type="button"
                              role="tab"
                              className={`tc-tab-icon-submenu-tab${tabIconPickerTab === pickerTab.id ? ' tc-tab-icon-submenu-tab--active' : ''}`}
                              aria-selected={tabIconPickerTab === pickerTab.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setTabIconPickerTab(pickerTab.id);
                              }}
                            >
                              {pickerTab.label}
                            </button>
                          ))}
                        </div>
                        <div className="tc-tab-icon-submenu-body">
                          {getTabIconPickerSections(tabIconPickerTab).map((section) => (
                            <div
                              key={section.title ?? tabIconPickerTab}
                              className="tc-tab-icon-submenu-section"
                            >
                              {section.title && (
                                <div className="tc-tab-icon-submenu-section-title">{section.title}</div>
                              )}
                              <div className="tc-tab-icon-submenu-grid">
                                {section.icons.map((option) => {
                                  const isSelected = getTabIconClass(tab.id) === option.iconClass;
                                  return (
                                    <button
                                      key={`${option.category}-${option.iconClass}`}
                                      type="button"
                                      className={`tc-tab-icon-submenu-cell${isSelected ? ' tc-tab-icon-submenu-cell--selected' : ''}`}
                                      role="menuitemradio"
                                      aria-checked={isSelected}
                                      aria-label={option.label}
                                      title={option.label}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleTabIconSelect(tab.id, option.iconClass);
                                      }}
                                    >
                                      <i className={`fas ${option.iconClass}`} aria-hidden="true" />
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div className="tc-tab-add-wrap">
                <button
                  type="button"
                  className="tc-tab-add"
                  aria-label="Add view"
                  title="Add view"
                  onClick={handleAddNewView}
                >
                  +
                </button>
              </div>
            </nav>
            <div className="tc-page-header-filters" />
          </div>
        </header>
        {visibleTabs.map((tab) => {
          if (activeTab !== tab.id) {
            return null;
          }
          const shouldUseDynamicProjectsGroupBy =
            (tab.id === 'view-2' || tab.id === 'view-3') &&
            tab.allowRowGrouping &&
            projectsGroupBy &&
            projectsGroupBy.length;
          const effectiveGroupBy =
            tab.id === 'view-6'
              ? approvalsGroupBy
              : shouldUseDynamicProjectsGroupBy
                ? projectsGroupBy!
                : tab.groupBy;
          return (
            <GridView
              key={tab.id}
              viewId={tab.id}
              rowData={rowData}
              csvColumnFields={csvColumnFields}
              visible
              allowRowGrouping={tab.allowRowGrouping}
              showGroupToggle={tab.showGroupToggle}
              hiddenFieldPrefixes={tab.hiddenPrefixes}
              allowedFields={tab.allowedFields}
              firstColumnFlex={tab.firstColumnFlex}
              groupByColumns={effectiveGroupBy}
              enablePivot={'enablePivot' in tab ? (tab as any).enablePivot : undefined}
              pivotColumn={'pivotColumn' in tab ? (tab as any).pivotColumn : undefined}
              showSparklines={tab.id === 'view-2' || tab.id === 'view-3'}
              onDeleteSelected={handleDeleteSelected}
              onDuplicateSelected={handleDuplicateSelected}
              onAddNewEntry={handleAddNewEntry}
              onEditEntry={handleEditEntry}
              isApprovalsView={tab.id === 'view-6' || tab.id === 'view-7' || tab.id === 'view-8'}
              settings={gridSettings}
              updateSettings={updateGridSettings}
              onGroupByColumnsChange={tab.id === 'view-6' ? handleApprovalsGroupByChange : undefined}
              lockedGroupFields={tab.id === 'view-6' ? approvalsDefaultGroupBy : undefined}
              isApprovalsPlanFree={tab.id === 'view-6' && approvalsGranularity === 'plan-free'}
              approvalsHeaderLabel={
                tab.id === 'view-6'
                  ? approvalsTabTitle
                  : tab.label
              }
              onRegisterRestoreDefaultView={registerRestoreDefaultView}
              onRegisterSaveView={registerSaveView}
              onViewDirtyChange={handleViewDirtyChange}
            />
          );
        })}
        {isAddModalOpen && (
          <div className="tc-modal-backdrop" onClick={() => setIsAddModalOpen(false)}>
            <div
              className="tc-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="tc-modal-header">
                <h3 className="tc-modal-title">Add new time entry</h3>
                <button
                  type="button"
                  className="tc-modal-close"
                  onClick={() => setIsAddModalOpen(false)}
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
              <div className="tc-modal-body">
                {/* Content will be added later */}
              </div>
            </div>
          </div>
        )}
        {isEditModalOpen && (
          <div className="tc-modal-backdrop" onClick={() => setIsEditModalOpen(false)}>
            <div
              className="tc-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="tc-modal-header">
                <h3 className="tc-modal-title">Edit time entry</h3>
                <button
                  type="button"
                  className="tc-modal-close"
                  onClick={() => setIsEditModalOpen(false)}
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
              <div className="tc-modal-body">
                {/* Content will be added later */}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
