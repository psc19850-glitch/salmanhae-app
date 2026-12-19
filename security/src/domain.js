// 사이트 주소 비교. 에이전트가 요청한 사이트, Bitwarden 항목의 주소, 실제로 채울
// 탭의 주소가 모두 같은 사이트일 때만 채운다.

/** "example.com", "https://www.example.com/login" 등을 소문자 호스트로 바꾼다. */
export function normalizeHost(input) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('사이트 주소가 비었습니다');
  let s = input.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  let url;
  try {
    url = new URL(s);
  } catch {
    throw new Error('사이트 주소 형식이 올바르지 않습니다');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('http/https 주소만 허용합니다');
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || !host.includes('.') && host !== 'localhost') {
    throw new Error('사이트 주소 형식이 올바르지 않습니다');
  }
  return host;
}

/**
 * 탭 호스트가 요청 사이트와 같거나 그 하위 도메인이면 true.
 * 예: 요청 example.com → www.example.com, accounts.example.com 허용,
 *     evil-example.com, example.com.evil.net 거부.
 */
export function hostMatches(requestedHost, candidateHost) {
  const a = normalizeHost(requestedHost);
  const b = normalizeHost(candidateHost);
  return b === a || b.endsWith(`.${a}`);
}

/** Bitwarden 항목의 저장 주소 목록 중 하나라도 요청 사이트와 맞는지. */
export function itemMatchesHost(item, requestedHost) {
  const uris = item?.login?.uris || [];
  for (const u of uris) {
    if (!u?.uri) continue;
    try {
      const h = normalizeHost(u.uri);
      if (hostMatches(requestedHost, h) || hostMatches(h, requestedHost)) return true;
    } catch {
      // 잘못 저장된 주소는 무시
    }
  }
  return false;
}
