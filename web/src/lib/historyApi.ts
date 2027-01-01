import { apiClient, currentUserKey } from "./api";

export interface HistoryPage {
  items: unknown[];
  next: string | null;
}

export type HistorySearch = (query: string, cursor: string | null) => Promise<HistoryPage>;

export const HISTORY_PAGE = 100;

export const searchHistory: HistorySearch = async (query, cursor) => {
  const user_id = currentUserKey();
  const res = await apiClient.get("/verify/history", {
    params: { limit: HISTORY_PAGE, ...(user_id && { user_id }), ...(query && { q: query }), ...(cursor && { cursor }) },
  });
  const { data, next_cursor } = (res.data ?? {}) as { data?: unknown; next_cursor?: unknown };
  return { items: Array.isArray(data) ? data : [], next: typeof next_cursor === "string" ? next_cursor : null };
};
