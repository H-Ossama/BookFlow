describe('optional Redis', () => {
  const originalUrl = process.env.REDIS_URL;

  afterAll(() => {
    if (originalUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = originalUrl;
  });

  it('fails fast and degrades when Redis is unavailable', async () => {
    jest.resetModules();
    process.env.REDIS_URL = 'redis://127.0.0.1:6399';

    const mod = await import('../../src/config/redis');
    const started = Date.now();
    const ready = await mod.initRedis();
    const elapsed = Date.now() - started;

    expect(ready).toBe(false);
    expect(elapsed).toBeLessThan(5000);
    expect(mod.isRedisAvailable()).toBe(false);

    await expect(mod.setRedisKey('key', 60, 'value')).resolves.toBe(false);
    await expect(mod.getRedisKey('key')).resolves.toBeNull();
    await expect(mod.deleteRedisKey('key')).resolves.toBeUndefined();
  }, 10000);
});
