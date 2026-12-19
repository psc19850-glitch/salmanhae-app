// 에이전트(Claude Code)에 보이는 도구. 값은 절대 돌려주지 않고 상태만 돌려준다.
// 기기 등록·삭제 도구는 일부러 만들지 않는다 (사람만 승인 페이지에서 할 수 있게).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { STATUS } from './keeper.js';

export function buildMcpServer(keeper) {
  const server = new McpServer({ name: 'salmanhae-vault-keeper', version: '1.0.0' });

  const reply = (r) => {
    const out = { status: r.status, meaning: STATUS[r.status] || STATUS.error };
    if (r.status === 'filled') out.filled_fields = r.filled ?? 0;
    if (r.status === 'multiple_matches') out.count = r.count;
    if (r.status === 'error' && r.message) out.message = r.message;
    return { content: [{ type: 'text', text: JSON.stringify(out) }] };
  };

  server.registerTool(
    'fill_login',
    {
      title: '로그인 정보 채우기',
      description:
        '지금 Chrome 탭의 로그인 칸을 Bitwarden 값으로 채워 달라고 요청합니다. 사용자가 등록된 휴대폰 지문으로 승인해야 채워지며, 결과로는 상태만 돌아옵니다(값은 돌아오지 않음). "filled"면 로그인 버튼을 눌러 다음 단계로 진행하세요.',
      inputSchema: {
        site: z.string().max(253).describe('로그인할 사이트 주소, 예: example.com'),
        item_name: z
          .string()
          .max(200)
          .optional()
          .describe('같은 사이트에 계정이 여러 개일 때 Bitwarden 항목 이름'),
      },
    },
    async ({ site, item_name }) => reply(await keeper.fillLogin(site, { itemName: item_name })),
  );

  server.registerTool(
    'fill_signup',
    {
      title: '회원가입 정보 채우기',
      description:
        '지금 Chrome 탭의 회원가입 칸을 채워 달라고 요청합니다. 승인되면 새 비밀번호를 만들어 Bitwarden에 먼저 저장한 뒤, Bitwarden 신원 항목의 이메일·이름·전화·주소와 함께 채웁니다. 결과로는 상태만 돌아옵니다.',
      inputSchema: {
        site: z.string().max(253).describe('가입할 사이트 주소, 예: example.com'),
      },
    },
    async ({ site }) => reply(await keeper.fillSignup(site)),
  );

  server.registerTool(
    'list_devices',
    {
      title: '등록된 승인 기기 보기',
      description: '지문 승인용으로 등록된 휴대폰 이름과 등록 날짜만 보여 줍니다.',
      inputSchema: {},
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify({ devices: keeper.listDevices().map(({ name, createdAt, lastUsedAt }) => ({ name, createdAt, lastUsedAt })) }) }],
    }),
  );

  return server;
}

export async function startMcp(keeper) {
  const server = buildMcpServer(keeper);
  await server.connect(new StdioServerTransport());
  return server;
}
