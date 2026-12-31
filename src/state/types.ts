export type ActiveGroup = 'now' | 'later';
export type ItemGroup = ActiveGroup | 'done';

export interface ShoppingItem {
  id: string;
  name: string;
  group: ItemGroup;
  previousGroup?: ActiveGroup;
  order: number;
}

export interface PersistedStateV1 {
  version: 1;
  items: ShoppingItem[];
}

export type AddOutcome =
  | 'added'
  | 'promoted'
  | 'skipped-now'
  | 'skipped-later'
  | 'skipped-done'
  | 'invalid';

export interface AddItemResult {
  outcome: AddOutcome;
  item?: ShoppingItem;
}

export interface AddItemInput {
  name: string;
  group?: ActiveGroup;
}

export interface AddManyResult {
  added: string[];
  promoted: string[];
  skippedNow: string[];
  skippedDone: string[];
  invalid: number;
}

export interface AddItemsResult extends AddManyResult {
  skippedLater: string[];
}

export type RenameOutcome = 'renamed' | 'duplicate' | 'invalid' | 'not-found';

export interface RenameItemResult {
  outcome: RenameOutcome;
  item?: ShoppingItem;
}

export interface Recipe {
  slug: string;
  title: string;
  shopping: string[];
  bodyHtml: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}
