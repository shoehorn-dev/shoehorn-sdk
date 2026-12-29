import { describe, expect, it } from 'vitest';
import { createMockCtx } from './mock-ctx.js';

const manifest = (...scopes: string[]): object => ({
  metadata: { slug: 'crawl', version: '1.0.0' },
  addon: { permissions: { shoehorn: ['entities:read', ...scopes] } },
});
const entity = (id: string, owner?: string) => ({ serviceId: `crawl:${id}`, name: id, type: 'service' as const, owner });

describe('the owner an addon writes', () => {
  it('owns the entity when it is a team and the addon may set owners', () => {
    const { ctx } = createMockCtx({ manifest: manifest('entities:write', 'entities:own'), teams: ['payments'] });
    ctx.entities.upsertMany([entity('1', 'payments'), entity('2', 'nobody'), entity('3', 'Payments'), entity('4')]);

    expect(ctx.entities.list({ owner: 'payments' }).entities.map(e => e.serviceId)).toEqual(['crawl:1']);
    expect(ctx.entities.list({ owner: 'nobody' }).total).toBe(0);
    expect(ctx.entities.list({ owner: 'Payments' }).total).toBe(0);
    expect(ctx.entities.get('crawl:2').entity?.owner).toBe('nobody');
  });

  it.each([['entities:write'], ['entities:admin']])('is a label with %s alone', scope => {
    const { ctx } = createMockCtx({ manifest: manifest(scope), teams: ['payments'] });
    ctx.entities.upsert(entity('1', 'payments'));

    expect(ctx.entities.list({ owner: 'payments' }).total).toBe(0);
    expect(ctx.entities.get('crawl:1').entity?.owner).toBe('payments');
  });

  it("doesn't change whose the other entities are", () => {
    const { ctx } = createMockCtx({
      manifest: manifest('entities:own'),
      entities: [{ serviceId: 'checkout', name: 'Checkout', type: 'service', owner: 'web' }],
    });
    expect(ctx.entities.list({ owner: 'web' }).total).toBe(1);
  });

  it("doesn't let the addon write by itself", () => {
    const { ctx } = createMockCtx({ manifest: manifest('entities:own'), teams: ['payments'] });
    expect(() => ctx.entities.upsert(entity('1', 'payments'))).toThrow(/entities:write/);
  });
});
