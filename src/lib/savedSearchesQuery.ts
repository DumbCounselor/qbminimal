import { qbitClient } from './api'

// The searches qBittorrent keeps, for the Search sidebar.
export const SAVED_SEARCHES = { queryKey: ['search', 'status'], queryFn: () => qbitClient.getSearchStatus() }
