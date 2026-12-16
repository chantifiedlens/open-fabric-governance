/**
 * An in-memory stand-in for the Rayfin data client, for the tests of the
 * scan operations only.
 *
 * It answers the way the data API does where that matters to the code under
 * test: a query returns only the selected fields, one page at a time, and a
 * date comes back as an ISO string. It is not the data service.
 */
import type { CatalogueData } from '../src/fabric-scanner/catalogue-store.js';

type Row = Record<string, unknown> & { id: string };
type Filter = Record<string, { eq: unknown }>;
type Order = Record<string, 'asc' | 'desc'>;

function toWire(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      value instanceof Date ? value.toISOString() : value,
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
    for (const field of this.fields) result[field] = row[field] ?? null;
    return result;
  }

  async executePaginated() {
    this.table.reads += 1;
    const rows = this.matching();
    const end = this.cursor + this.pageSize;
    return {
      items: rows.slice(this.cursor, end).map((row) => this.project(row)),
      hasNextPage: end < rows.length,
      endCursor: end < rows.length ? String(end) : null,
    };
  }

  async findFirst() {
    this.table.reads += 1;
    const [row] = this.matching();
    return row ? this.project(row) : null;
  }
}

export class FakeTable {
  rows: Row[] = [];
  reads = 0;
  creates = 0;
  updates = 0;
  private nextId = 1;

  constructor(private readonly prefix: string) {}

  select(fields: readonly string[]): FakeQuery {
    return new FakeQuery(this, fields);
  }

  async create(input: Record<string, unknown>) {
    this.creates += 1;
    const id = `${this.prefix}-0000-4000-8000-${String(this.nextId++).padStart(12, '0')}`;
    const stored = { id, ...toWire(input) };
    this.rows.push(stored);
    return { ...stored };
  }

  async update(where: { id: string }, patch: Record<string, unknown>) {
    this.updates += 1;
    const row = this.rows.find((candidate) => candidate.id === where.id);
    if (!row) throw new Error('GraphQL errors: item not found');
    Object.assign(row, toWire(patch));
    return { id: row.id, ...toWire(patch) };
  }

  /** The stored row with this identifier. Fails the test when it is absent. */
  get(id: string): Row {
    const row = this.rows.find((candidate) => candidate.id === id);
    if (!row) throw new Error(`No row ${id}`);
    return row;
  }
}

export class FakeCatalogue {
  readonly MetadataSource = new FakeTable('aaaaaaaa');
  readonly CatalogAsset = new FakeTable('bbbbbbbb');
  readonly ScanRun = new FakeTable('cccccccc');

  /** The fake, typed as the data client that the operations expect. */
  get client(): CatalogueData {
    return this as unknown as CatalogueData;
  }

  /** Everything that is stored, as text, for searching it. */
  dump(): string {
    return JSON.stringify([
      this.MetadataSource.rows,
      this.CatalogAsset.rows,
      this.ScanRun.rows,
    ]);
  }
}
