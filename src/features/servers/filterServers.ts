import type { ServerRecord } from '@/core/servers';

/** Local, case-insensitive filter over the server remark name and address. */
export function filterServers(
  servers: readonly ServerRecord[],
  query: string,
): readonly ServerRecord[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return servers;
  }

  return servers.filter(
    (server) =>
      server.name.toLowerCase().includes(needle) ||
      server.endpoint.toLowerCase().includes(needle),
  );
}
