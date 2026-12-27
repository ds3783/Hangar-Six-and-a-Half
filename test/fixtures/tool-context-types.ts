// Type fixture, checked by `npm run typecheck`, never executed (AS-TC-047). A wrong argument type on the tool
// context must not compile: if a signature is loosened, the unused @ts-expect-error below fails the check.
import type { ToolModule } from '../../src/main/tools'

export const typedContextSample: ToolModule = {
  id: 'sample',
  title: 'Sample',
  register(ctx) {
    ctx.ipc.handle('go', async () => {
      const hosts = await ctx.hosts.list()
      const id = hosts[0]!.id
      const r = await ctx.ssh.exec(id, 'id')
      await ctx.ssh.upload(id, Buffer.from('x'), '/tmp/x', 0o600)
      ctx.notify.notify('t', `code ${r.code} ${r.stdout}`)
      // @ts-expect-error the command is a string
      await ctx.ssh.exec(id, 42)
      // @ts-expect-error the content is a Buffer
      await ctx.ssh.upload(id, 'x', '/tmp/x', 0o600)
      // @ts-expect-error the title is a string
      ctx.notify.notify(123, 'body')
    })
  }
}
