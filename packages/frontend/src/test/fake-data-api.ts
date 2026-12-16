/**
 * An in-memory stand-in for the Rayfin data API, for unit tests only.
 *
 * It reproduces the behaviour the data-access layer has to cope with:
 *
 * - a query returns only the selected fields, one page at a time;
 * - a date comes back as an ISO string and a boolean as `'true'`/`'false'`;
 * - a create or update returns the primary key and the fields that were sent;
 * - `source.displayName` selects a field of the related source;
 * - a foreign key or a check constraint refuses a change with the wording
 *   that the deployed service was seen to use.
 *
 * It is not the data service. The deployed data API is exercised separately,
 * by the end-to-end check described in the development guide.
 */

type Row = Record<string, unknown> & { id: string };
type Filter = Record<string, { eq: unknown }>;
type Order = Record<string, 'asc' | 'desc'>;

const DEPENDENCY_REFUSAL =
  'GraphQL errors: Cannot complete this operation because other items depend on this record. Remove the dependent items first.';
const CONSTRAINT_REFUSAL =
  'GraphQL errors: The value provided does not meet the required constraints.';

/** The checks that the database applies to a row that is about to change. */
function assertConstraints(
  table: FakeTable,
  values: Record<string, unknown>
): void {
  for (const field of ['assetsDiscovered', 'assetsUpdated']) {
    const value = values[field];
    if (typeof value === 'number' && value < 0) {
      throw new Error(CONSTRAINT_REFUSAL);
    }
  }
  const sourceId = values.source_id;
  if (
    sourceId !== undefined &&
    !table.database.MetadataSource.rows.some((row) => row.id === sourceId)
  ) {
    throw new Error(DEPENDENCY_REFUSAL);
  }
}

export interface RecordedRequest {
  entity: string;
  operation: string;
  detail?: unknown;
}

function toWire(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      value instanceof Date
        ? value.toISOString()
        : typeof value === 'boolean'
          ? String(value)
          : value,
    ])
  );
}

class FakeQuery {
  private filter: Filter = {};
  private order: Order = {};
  private pageSize = 100;
  private cursor = 0;

  constructor(
    private readonly table: FakeTable,
    private readonly fields: readonly string[]
  ) {}

  where(filter: Filter): this {
    this.filter = filter;
    return this;
  }

  orderBy(order: Order): this {
    this.order = order;
    return this;
  }

  first(count: number): this {
    this.pageSize = count;
    return this;
  }

  after(cursor: string): this {
    this.cursor = Number(cursor);
    return this;
  }

  private matching(): Row[] {
    const rows = this.table.rows.filter((row) =>
      Object.entries(this.filter).every(
        ([field, condition]) => row[field] === condition.eq
      )
    );
    const [field, direction] = Object.entries(this.order)[0] ?? [];
    if (field) {
      rows.sort(
        (a, b) =>
          String(a[field]).localeCompare(String(b[field])) *
          (direction === 'desc' ? -1 : 1)
      );
    }
    return rows;
  }

  private project(row: Row): Row {
    const result: Row = { id: row.id };
    for (const field of this.fields) {
      const [relationship, leaf] = field.split('.');
      if (leaf === undefined) {
        result[field] = row[field] ?? null;
        continue;
      }
      const related = this.table.database
        .related(relationship)
        .rows.find((candidate) => candidate.id === row[`${relationship}_id`]);
      result[relationship] = related ? { [leaf]: related[leaf] } : null;
    }
    return result;
  }

  async executePaginated() {
    this.table.record('executePaginated', {
      fields: this.fields,
      filter: this.filter,
      order: this.order,
      first: this.pageSize,
      after: this.cursor,
    });
    const rows = this.matching();
    const end = this.cursor + this.pageSize;
    return {
      items: rows.slice(this.cursor, end).map((row) => this.project(row)),
      hasNextPage: end < rows.length,
      endCursor: end < rows.length ? String(end) : null,
    };
  }

  async findFirst() {
    this.table.record('findFirst', {
      fields: this.fields,
      filter: this.filter,
    });
    const [row] = this.matching();
    return row ? this.project(row) : null;
  }
}

export class FakeTable {
  rows: Row[] = [];
  private nextId = 1;

  constructor(
    readonly entity: string,
    readonly database: FakeDatabase
  ) {}

  record(operation: string, detail?: unknown): void {
    this.database.requests.push({ entity: this.entity, operation, detail });
    if (this.database.failure !== null) throw this.database.failure;
  }

  select(fields: readonly string[]): FakeQuery {
    return new FakeQuery(this, fields);
  }

  async create(input: Record<string, unknown>) {
    this.record('create', input);
    assertConstraints(this, input);
    const id = `00000000-0000-4000-8000-${String(this.nextId++).padStart(12, '0')}`;
    const stored = { id, ...toWire(input) };
    this.rows.push(stored);
    return { ...stored };
  }

  async update(where: { id: string }, patch: Record<string, unknown>) {
    this.record('update', { where, patch });
    const row = this.rows.find((candidate) => candidate.id === where.id);
    if (!row) throw new Error('GraphQL errors: item not found');
    assertConstraints(this, patch);
    Object.assign(row, toWire(patch));
    return { id: row.id, ...toWire(patch) };
  }

  async delete(where: { id: string }) {
    this.record('delete', where);
    if (this.database.dependents(this, where.id) > 0) {
      throw new Error(DEPENDENCY_REFUSAL);
    }
    this.rows = this.rows.filter((candidate) => candidate.id !== where.id);
    return { id: where.id };
  }
}

export class FakeDatabase {
  readonly requests: RecordedRequest[] = [];
  /** When set, every request fails with this value. */
  failure: unknown = null;

  readonly MetadataSource = new FakeTable('MetadataSource', this);
  readonly CatalogAsset = new FakeTable('CatalogAsset', this);
  readonly ScanRun = new FakeTable('ScanRun', this);

  related(relationship: string): FakeTable {
    if (relationship === 'source') return this.MetadataSource;
    throw new Error(`The fake has no relationship named "${relationship}".`);
  }

  /** The number of rows that refer to a row through a foreign key. */
  dependents(table: FakeTable, id: string): number {
    if (table !== this.MetadataSource) return 0;
    return [...this.CatalogAsset.rows, ...this.ScanRun.rows].filter(
      (row) => row.source_id === id
    ).length;
  }

  operations(entity?: string): string[] {
    return this.requests
      .filter((request) => entity === undefined || request.entity === entity)
      .map((request) => request.operation);
  }
}