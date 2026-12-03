import { useCallback, useEffect, useRef, useState } from 'react';
import type { EventDto } from '@vo/shared';
import { api } from '../lib/api';
import { useOfficeStore } from '../store/officeStore';

/** Paginated timeline of one session (newest first) + live events from the store feed. */
export function useSessionTimeline(sessionId: string | null) {
  const [events, setEvents] = useState<EventDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [done, setDone] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0);

  const load = useCallback(
    async (from: string | null) => {
      if (!sessionId) return;
      const id = ++reqId.current;
      setLoading(true);
      setError(null);
      try {
        const page = await api.session(sessionId, from);
        if (id !== reqId.current) return;
        setEvents((prev) => {
          const base = from ? prev : [];
          const seen = new Set(base.map((e) => e.id));
          return [...base, ...page.events.filter((e) => !seen.has(e.id))];
        });
        setCursor(page.nextCursor);
        setDone(!page.nextCursor);
      } catch (e) {
        if (id === reqId.current) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    setEvents([]);
    setCursor(null);
    setDone(!sessionId);
    void load(null);
  }, [sessionId, load]);

  // Live: prepend new events of this session as they arrive in the feed.
  const feed = useOfficeStore((s) => s.feed);
  useEffect(() => {
    if (!sessionId) return;
    const fresh = feed.filter((e) => e.sessionId === sessionId);
    if (fresh.length === 0) return;
    setEvents((prev) => {
      const seen = new Set(prev.map((e) => e.id));
      const add = fresh.filter((e) => !seen.has(e.id));
      return add.length ? [...add, ...prev] : prev;
    });
  }, [feed, sessionId]);

  const loadMore = useCallback(() => {
    if (!loading && !done && cursor) void load(cursor);
  }, [loading, done, cursor, load]);

  return { events, loading, error, done, loadMore };
}
