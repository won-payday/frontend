import { useEffect, useState, useSyncExternalStore } from 'react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { LoadingState } from './LoadingState';
import './route-loading-overlay.css';

/**
 * Cover a newly opened route while its uncached queries are resolving.
 * Cached data remains visible during background refreshes; routes with no
 * pending initial queries (such as a static menu transition) render normally.
 */
export function RouteLoadingOverlay() {
  const { pathname, search, hash } = useLocation();
  const locationKey = `${pathname}${search}${hash}`;

  return <RouteLoadingForLocation key={locationKey} />;
}

function RouteLoadingForLocation() {
  const queryCache = useQueryClient().getQueryCache();
  const pendingInitialQueries = useIsFetching({
    type: 'active',
    predicate: query => query.state.data === undefined && query.queryKey[0] !== 'auth-profile',
  });
  const hasFailedInitialQuery = useSyncExternalStore(
    listener => queryCache.subscribe(listener),
    () => queryCache.getAll().some(query => query.isActive() && query.state.data === undefined && query.state.status === 'error' && query.queryKey[0] !== 'auth-profile'),
    () => false,
  );
  const hasPendingInitialQueries = pendingInitialQueries > 0;
  const [tracking, setTracking] = useState(true);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!tracking) return;

    // Ignore fast navigation. Once shown, wait for a brief quiet period so
    // dependent initial queries can start before revealing the page.
    const timer = window.setTimeout(() => {
      if (hasPendingInitialQueries) {
        setVisible(true);
      } else {
        setVisible(false);
        setTracking(false);
      }
    }, hasPendingInitialQueries ? 180 : visible ? 180 : 250);

    return () => window.clearTimeout(timer);
  }, [hasPendingInitialQueries, tracking, visible]);

  if (!visible || hasFailedInitialQuery) return null;

  return (
    <div className="app-route-loading" role="presentation">
      <LoadingState label="화면을 준비하고 있어요." transition delayMs={0} />
    </div>
  );
}

