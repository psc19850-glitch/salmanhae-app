// 페이지 안에서 실행되는 채우기 함수. chrome.scripting.executeScript로 주입된다.
// 반환값은 채운 칸 수(숫자)뿐이다.
export function fillPage(mode, fields) {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.disabled && !el.readOnly;
  };
  const inputs = [...document.querySelectorAll('input, textarea, select')].filter(visible);
  const setValue = (el, value) => {
    if (value == null || value === '') return false;
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    el.focus();
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
    return true;
  };
  const text = (el) => [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), el.autocomplete]
    .filter(Boolean).join(' ').toLowerCase();
  const has = (el, re) => re.test(text(el));
  const used = new Set();
  let filled = 0;
  const put = (el, v) => {
    if (el && !used.has(el) && setValue(el, v)) { used.add(el); filled += 1; }
  };

  const passwords = inputs.filter((el) => el.type === 'password');
  if (mode === 'login') {
    const pw = passwords[0];
    const before = pw ? inputs.slice(0, inputs.indexOf(pw)) : inputs;
    const user = inputs.find((el) => /username|email/.test(el.autocomplete || ''))
      || [...before].reverse().find((el) => ['text', 'email', 'tel'].includes(el.type));
    put(user, fields.username);
    put(pw, fields.password);
    const otp = inputs.find((el) => el.autocomplete === 'one-time-code' || has(el, /otp|totp|2fa|인증\s?코드/));
    if (fields.totp) put(otp, fields.totp);
    return filled;
  }

  // 회원가입: 비밀번호 칸(확인 칸 포함)은 모두 같은 새 비밀번호
  for (const pw of passwords) put(pw, fields.password);
  const rules = [
    [/(^|\s)email/, fields.email || fields.username],
    [/username|user.?id|아이디|login.?id/, fields.username],
    [/given-name|first.?name|이름(?!.*성)/, fields.givenName],
    [/family-name|last.?name|성씨/, fields.familyName],
    [/(^|\s)name(\s|$)|full.?name|성명|이름/, fields.name],
    [/tel|phone|mobile|휴대폰|전화/, fields.phone],
    [/postal-code|zip|우편/, fields.postalCode],
    [/address-line1|street|address1|주소(?!.*상세)/, fields.address1],
    [/address-line2|address2|상세\s?주소/, fields.address2],
    [/address-level2|city|시군구/, fields.city],
    [/address-level1|state|province|시도/, fields.state],
  ];
  for (const el of inputs) {
    if (used.has(el) || el.type === 'password' || el.type === 'checkbox' || el.type === 'radio' || el.type === 'hidden') continue;
    if (el.type === 'email') { put(el, fields.email || fields.username); continue; }
    for (const [re, v] of rules) {
      if (v && has(el, re)) { put(el, v); break; }
    }
  }
  return filled;
}
