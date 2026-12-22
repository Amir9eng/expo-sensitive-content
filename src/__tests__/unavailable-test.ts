jest.mock('../ExpoSensitiveContentModule', () => ({ __esModule: true, default: null }));

const api: typeof import('../index') = require('../index');

test('on Android and web: nothing crashes, the policy is disabled, and checks say why they cannot run', async () => {
  expect(api.isAvailable()).toBe(false);
  await expect(api.getPolicy()).resolves.toBe('disabled');
  await expect(api.analyzeImage('file:///a.jpg')).rejects.toMatchObject({
    code: 'ERR_UNAVAILABLE',
  });
  await expect(api.analyzeVideo('file:///a.mov')).rejects.toMatchObject({
    code: 'ERR_UNAVAILABLE',
  });
});
