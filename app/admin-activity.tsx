"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { SupabaseClient } from "@supabase/supabase-js";

type ActivityEvent = {
  id: string;
  user_id: string;
  event_type: string;
  path: string;
  created_at: string;
  profiles: { full_name: string | null; role: string } | null;
};

type ActivitySession = {
  user_id: string;
  session_id: string;
  current_path: string;
  started_at: string;
  last_seen_at: string;
  profiles: { full_name: string | null; role: string } | null;
};

function ActivityContent({ db }: { db: SupabaseClient }) {
  const queryClient = useQueryClient();
  const scrollRef = useRef<HTMLDivElement>(null);

  const eventsQuery = useQuery({
    queryKey: ["admin-activity-events"],
    queryFn: async () => {
      const { data, error } = await db
        .from("user_activity_events")
        .select("id,user_id,event_type,path,created_at,profiles(full_name,role)")
        .order("created_at", { ascending: false })
        .limit(250);
      if (error) throw error;
      return (data ?? []) as unknown as ActivityEvent[];
    },
    refetchInterval: 30000,
    staleTime: 10000
  });

  const sessionsQuery = useQuery({
    queryKey: ["admin-activity-sessions"],
    queryFn: async () => {
      const { data, error } = await db
        .from("user_activity_sessions")
        .select("user_id,session_id,current_path,started_at,last_seen_at,profiles(full_name,role)")
        .order("last_seen_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as ActivitySession[];
    },
    refetchInterval: 30000,
    staleTime: 10000
  });

  useEffect(() => {
    const channel = db
      .channel("admin-user-activity-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "user_activity_events" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["admin-activity-events"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "user_activity_sessions" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["admin-activity-sessions"] });
      })
      .subscribe();

    return () => {
      void db.removeChannel(channel);
    };
  }, [db, queryClient]);

  const events = eventsQuery.data ?? [];
  const sessions = sessionsQuery.data ?? [];
  const activeSessions = sessions.filter(
    (session) => Date.now() - new Date(session.last_seen_at).getTime() < 90000
  );
  const activeUsers = new Set(activeSessions.map((session) => session.user_id)).size;
  const pageViewsToday = events.filter(
    (event) => event.event_type === "page_view" &&
      Date.now() - new Date(event.created_at).getTime() < 86400000
  ).length;

  const columns = useMemo(() => {
    const column = createColumnHelper<ActivityEvent>();
    return [
    column.accessor((row) => row.profiles?.full_name || row.user_id.slice(0, 8), {
      id: "user",
      header: "USER"
    }),
    column.accessor("event_type", {
      header: "ACTIVITY",
      cell: (info) => info.getValue().replaceAll("_", " ")
    }),
    column.accessor("path", { header: "LOCATION" }),
    column.accessor("created_at", {
      header: "TIME",
      cell: (info) => new Date(info.getValue()).toLocaleString()
    })
    ];
  }, []);
  const table = useReactTable({
    data: events,
    columns,
    getCoreRowModel: getCoreRowModel()
  });
  const rows = table.getRowModel().rows;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48,
    overscan: 8
  });

  const failed = eventsQuery.error || sessionsQuery.error;

  return (
    <section className="workspace-panel activity-panel">
      <div className="activity-heading">
        <div>
          <small>ADMIN ONLY · LIVE USER TELEMETRY</small>
          <h2>Realtime activity</h2>
          <p className="muted">Signed-in user sessions and in-app navigation. Active means seen within the last 90 seconds.</p>
        </div>
        <button type="button" onClick={() => {
          void eventsQuery.refetch();
          void sessionsQuery.refetch();
        }}>Refresh</button>
      </div>
      {failed && <p className="error">Activity data could not be loaded. Check the admin session and Supabase RLS policies.</p>}
      <div className="metric-grid">
        <article><small>ACTIVE USERS</small><strong>{activeUsers}</strong></article>
        <article><small>ACTIVE SESSIONS</small><strong>{activeSessions.length}</strong></article>
        <article><small>PAGE VIEWS · 24H</small><strong>{pageViewsToday}</strong></article>
        <article><small>RECENT EVENTS</small><strong>{events.length}</strong></article>
      </div>
      <div className="activity-sessions">
        <div className="conversation-head"><small>ACTIVE SESSIONS</small><span>{activeSessions.length} live</span></div>
        {activeSessions.length === 0 ? <p className="muted">No users have been active in the last 90 seconds.</p> :
          activeSessions.slice(0, 12).map((session) => (
            <article key={session.user_id + session.session_id}>
              <span className="online-dot" />
              <b>{session.profiles?.full_name || session.user_id.slice(0, 8)}</b>
              <span>{session.current_path}</span>
              <small>{new Date(session.last_seen_at).toLocaleTimeString()}</small>
            </article>
          ))}
      </div>
      <div className="activity-table-wrap" ref={scrollRef}>
        {eventsQuery.isLoading ? <p className="muted">Loading activity…</p> :
          <table className="activity-table">
            <thead>{table.getHeaderGroups().map((group) => (
              <tr key={group.id}>{group.headers.map((header) => (
                <th key={header.id}>{flexRender(header.column.columnDef.header, header.getContext())}</th>
              ))}</tr>
            ))}</thead>
            <tbody style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const row = rows[virtualRow.index];
                return (
                  <tr key={row.id} style={{
                    position: "absolute",
                    transform: `translateY(${virtualRow.start}px)`,
                    display: "flex",
                    width: "100%",
                    minHeight: 48
                  }}>
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} style={{ flex: 1 }}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>}
        {!eventsQuery.isLoading && events.length === 0 && <p className="muted">No activity has been recorded yet. User activity appears as people sign in and navigate the app.</p>}
      </div>
      <p className="muted">Showing up to 250 recent events and 500 session records. Event metadata excludes ticket message content and passwords.</p>
    </section>
  );
}

export default function AdminActivityDashboard({ db }: { db: SupabaseClient }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } }
  }));
  return (
    <QueryClientProvider client={client}>
      <ActivityContent db={db} />
    </QueryClientProvider>
  );
}
