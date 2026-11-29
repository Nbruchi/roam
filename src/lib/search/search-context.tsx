import { createContext, use, useState, type ReactNode } from "react";

import { useCities } from "@/lib/sanity/hooks";

import { emptyFilters, parse, type Filters } from "./parse";
import type { Sort } from "./sort";

type SearchState = {
  query: string;
  /** Increments on every submit, so result rows can replay their entrance. */
  searchId: number;
  /** Increments on every refinement (chips, filter sheet, sort), so rows reflow instead of re-entering. */
  revision: number;
  filters: Filters;
  sort: Sort;
  /** Session-only until saved stays have a backend. */
  saved: Set<string>;
  submit: (text: string) => void;
  setFilters: (filters: Filters) => void;
  setSort: (sort: Sort) => void;
  toggleSaved: (id: string) => void;
};

const SearchContext = createContext<SearchState | null>(null);

export function SearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const [searchId, setSearchId] = useState(0);
  const [revision, setRevision] = useState(0);
  const [filters, setFiltersState] = useState<Filters>(emptyFilters);
  const [sort, setSortState] = useState<Sort>("best");
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  // Live city names so "cabins in Asheville" reads Asheville as a place. Empty until loaded.
  const { data: cities = [] } = useCities();

  const submit = (text: string) => {
    setQuery(text);
    setFiltersState(parse(text, cities));
    setSortState("best");
    setSearchId((n) => n + 1);
  };

  const setFilters = (next: Filters) => {
    setRevision((r) => r + 1);
    setFiltersState(next);
  };

  const setSort = (next: Sort) => {
    setRevision((r) => r + 1);
    setSortState(next);
  };

  const toggleSaved = (id: string) =>
    setSaved((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <SearchContext value={{ query, searchId, revision, filters, sort, saved, submit, setFilters, setSort, toggleSaved }}>
      {children}
    </SearchContext>
  );
}

export function useSearch() {
  const ctx = use(SearchContext);
  if (!ctx) throw new Error("useSearch must be used inside SearchProvider ((app)/_layout.tsx).");
  return ctx;
}
