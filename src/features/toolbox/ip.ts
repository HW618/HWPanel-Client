function validIpv4(value: string): boolean {
  const parts = value.split('.');
  return (
    parts.length === 4 &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255)
  );
}

function validIpv6(value: string): boolean {
  if (value.length === 0 || value.includes(':::') || !value.includes(':')) {
    return false;
  }
  const compressionCount = value.split('::').length - 1;
  if (compressionCount > 1) {
    return false;
  }
  const sections = value.split(':');
  const nonEmpty = sections.filter((section) => section.length > 0);
  if (nonEmpty.some((section) => !/^[0-9a-fA-F]{1,4}$/.test(section))) {
    return false;
  }
  return compressionCount === 1 ? nonEmpty.length < 8 : nonEmpty.length === 8;
}

/** Accepts IPv4, IPv6, and CIDR forms used by the official Fail2ban form. */
export function isValidIpOrCidr(value: string): boolean {
  const trimmed = value.trim();
  const slash = trimmed.indexOf('/');
  if (slash === -1) {
    return validIpv4(trimmed) || validIpv6(trimmed);
  }
  const address = trimmed.slice(0, slash);
  const prefixText = trimmed.slice(slash + 1);
  if (!/^\d{1,3}$/.test(prefixText)) {
    return false;
  }
  const prefix = Number(prefixText);
  return validIpv4(address)
    ? prefix >= 0 && prefix <= 32
    : validIpv6(address) && prefix >= 0 && prefix <= 128;
}

export function parseIpLines(value: string): { invalid: string[]; ips: string[] } {
  const entries = value
    .split(/[\n,]/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  const invalid = entries.filter((entry) => !isValidIpOrCidr(entry));
  return {
    invalid,
    ips: Array.from(new Set(entries.filter(isValidIpOrCidr))),
  };
}
