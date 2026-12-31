'use client';

import { useApp } from './AppProvider';
import { HomeScreen } from './screens/HomeScreen';

export function HomeRoute() {
  const app = useApp();
  return <HomeScreen
    onNavigate={app.navigate}
    onSearchQuerySubmit={(query) => app.push(`/search?q=${encodeURIComponent(query)}`)}
    onSearchFilters={(params) => app.push(`/search?${params}`)}
    savedIds={app.savedIds}
    onToggleSave={app.toggleSave}
    onAddToCompare={app.toggleCompare}
    comparedIds={app.compared.map((listing) => listing.id)}
  />;
}
