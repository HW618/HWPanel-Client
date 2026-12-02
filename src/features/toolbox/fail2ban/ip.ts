const IPV4_RE =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

const HEX_GROUP_RE = /^[0-9a-f]{1,4}$/i;

/**
 * Accepts dotted-quad IPv4 and the usual IPv6 forms, including `::`
 * compression and an embedded IPv4 tail (`::ffff:192.0.2.1`). Hostnames,
 * CIDR ranges and zone ids are rejected: 1Panel's sshd jail takes addresses.
 */
export function isValidIp(raw: string): boolean {
  const value = raw.trim();
  if (value.length === 0) {
    return false;
  }
  if (IPV4_RE.test(value)) {
    return true;
  }
  if (!value.includes(':') || !/^[0-9a-f:.]+$/i.test(value)) {
    return false;
  }

  const doubleColon = value.indexOf('::');
  if (doubleColon !== -1 && value.indexOf('::', doubleColon + 1) !== -1) {
    return false;
  }

  const [head, tail] = doubleColon === -1 ? [value, null] : [value.slice(0, doubleColon), value.slice(doubleColon + 2)];
  const headGroups = head.length === 0 ? [] : head.split(':');
  const tailGroups = tail == null || tail.length === 0 ? [] : tail.split(':');
  const groups = [...headGroups, ...tailGroups];

  let ipv4Groups = 0;
  const last = groups[groups.length - 1];
  if (last != null && last.includes('.')) {
    if (!IPV4_RE.test(last)) {
      return false;
    }
    groups.pop();
    ipv4Groups = 2;
  }

  if (groups.some((group) => !HEX_GROUP_RE.test(group))) {
    return false;
  }

  const total = groups.length + ipv4Groups;
  return tail == null ? total === 8 : total < 8;
}

/** Trimmed, de-duplicated list preserving the panel's order. */
export function addIp(list: readonly string[], ip: string): string[] {
  const value = ip.trim();
  return list.includes(value) ? [...list] : [...list, value];
}

/** Removes one address; the panel replaces the whole list on write. */
export function removeIp(list: readonly string[], ip: string): string[] {
  return list.filter((entry) => entry !== ip);
}
