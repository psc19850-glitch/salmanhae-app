// 테스트용 가짜 Bitwarden. 마스터 비밀번호가 맞을 때만 열린다.
export class FakeBitwarden {
  constructor({ masterPassword = 'correct horse battery staple', items = [] } = {}) {
    this.masterPassword = masterPassword;
    this.items = items;
    this.unlockCount = 0;
    this.lockCount = 0;
    this.created = [];
  }

  async withUnlocked(mp, fn) {
    if (mp !== this.masterPassword) throw new Error('bw unlock 실패(1): Invalid master password.');
    this.unlockCount += 1;
    const self = this;
    try {
      return await fn({
        sync: async () => {},
        // 실제 bw는 기본 도메인 기준으로 넓게 찾으므로, 거르는 일은 금고 지기가 한다.
        listItemsByUrl: async () => self.items.filter((i) => i.type === 1),
        findItemByName: async (name) => self.items.find((i) => i.name === name) || null,
        generatePassword: async () => 'Gen3rated!Passw0rd#xyz',
        createItem: async (item) => {
          self.created.push(item);
          self.items.push({ id: `new${self.created.length}`, ...item });
          return item;
        },
        totp: async () => '123456',
      });
    } finally {
      this.lockCount += 1;
    }
  }
}
