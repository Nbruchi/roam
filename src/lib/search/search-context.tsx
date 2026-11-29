import { createContext, use, useState, type ReactNode } from "react";

import { emptyFilters, type Filters } from "./parse";
import type { SearchRequest } from "./request";
import type { Sort } from "./sort";

type SearchState = {
  query: string;
  /** Increments on every submit, so result rows can replay their entrance. */
  searchId: number;
  /** Increments on every refinement (chips, filter sheet, sort), so rows reflow instead of re-entering. */
  revision: number;
  /** What the active filters say. Empty while Jev reads a new sentence. */
  filters: Filters;
  sort: Sort;
  /** What the results hook sends to /api/search. Null until the first search. */
  request: SearchRequest | null;
  /** Session-only until saved stays have a backend. */
  saved: Set<string>;
  submit: (text: string) => void;
  setFilters: (filters: Filters) => void;
  setSort: (sort: Sort) => void;
  /** Takes the filters the route read from `request`'s sentence, if it is still the active request. */
  adoptReading: (request: SearchRequest, filters: Filters) => void;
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
  const [request, setRequest] = useState<SearchRequest | null>(null);

  // A new sentence goes to the route as text; Jev's reading comes back through adoptReading.
  const submit = (text: string) => {
    setQuery(text);
    setFiltersState(emptyFilters());
    setSortState("best");
    setRequest({ text, sort: "best" });
    setSearchId((n) => n + 1);
  };

  // Refinements send structured filters, so Jev doesn't run again.
  const setFilters = (next: Filters) => {
    setRevision((r) => r + 1);
    setFiltersState(next);
    setRequest({ filters: next, sort });
  };

  const setSort = (next: Sort) => {
    setRevision((r) => r + 1);
    setSortState(next);
    // While Jev is still reading a sentence, keep the sentence and only change the sort.
    setRequest(request && "text" in request ? { text: request.text, sort: next } : { filters, sort: next });
  };

  const adoptReading = (from: SearchRequest, read: Filters) => {
    if (from !== request) return;
    setFiltersState(read);
    setRequest({ filters: read, sort: from.sort });
  };

  const toggleSaved = (id: string) =>
    setSaved((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <SearchContext
      value={{ query, searchId, revision, filters, sort, request, saved, submit, setFilters, setSort, adoptReading, toggleSaved }}
    >
      {children}
    </SearchContext>
  );
}

export function useSearch() {
  const ctx = use(SearchContext);
  if (!ctx) throw new Error("useSearch must be used inside SearchProvider ((app)/_layout.tsx).");
  return ctx;
}
