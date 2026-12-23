const mockListeners = new Set<(event: any) => void>();
let mockFinishVideo: ((result: object) => void) | null = null;

const mockNative = {
  isAvailable: jest.fn(() => true),
  getPolicy: jest.fn(async () => 'simpleInterventions'),
  analyzeImage: jest.fn(async (_uri: string) => ({ isSensitive: false }) as object),
  analyzeVideo: jest.fn(
    (_uri: string, _options: object) =>
      new Promise((resolve) => {
        mockFinishVideo = resolve;
      })
  ),
  cancel: jest.fn(),
  addListener: jest.fn((_event: string, listener: (event: any) => void) => {
    mockListeners.add(listener);
    return { remove: () => mockListeners.delete(listener) };
  }),
};
jest.mock('../ExpoSensitiveContentModule', () => ({
  __esModule: true,
  get default() {
    return mockNative;
  },
}));

const api: typeof import('../index') = require('../index');

const emit = (event: object) => mockListeners.forEach((listener) => listener(event));

beforeEach(() => {
  jest.clearAllMocks();
  mockListeners.clear();
});

test('getPolicy passes the setting through', async () => {
  await expect(api.getPolicy()).resolves.toBe('simpleInterventions');
});

test('analyzeImage: before iOS 26 only isSensitive comes back, with no undefined keys', async () => {
  mockNative.analyzeImage.mockResolvedValueOnce({ isSensitive: true });
  const result = await api.analyzeImage('file:///photo.jpg');
  expect(mockNative.analyzeImage).toHaveBeenCalledWith('file:///photo.jpg');
  expect(result).toEqual({ isSensitive: true });
});

test('analyzeImage: null fields from native are left out, like missing ones', async () => {
  mockNative.analyzeImage.mockResolvedValueOnce({
    isSensitive: false,
    detectedTypes: null,
    shouldIndicateSensitivity: null,
    shouldInterruptVideo: null,
    shouldMuteAudio: null,
  });
  await expect(api.analyzeImage('file:///photo.jpg')).resolves.toEqual({ isSensitive: false });
});

test('analyzeImage: iOS 27 adds the types found and the advice flags', async () => {
  mockNative.analyzeImage.mockResolvedValueOnce({
    isSensitive: true,
    detectedTypes: ['sexuallyExplicit'],
    shouldIndicateSensitivity: true,
    shouldInterruptVideo: false,
    shouldMuteAudio: false,
  });
  await expect(api.analyzeImage('https://example.com/a.jpg')).resolves.toEqual({
    isSensitive: true,
    detectedTypes: ['sexuallyExplicit'],
    shouldIndicateSensitivity: true,
    shouldInterruptVideo: false,
    shouldMuteAudio: false,
  });
});

test('analyzeVideo reports progress for its own job only, then stops listening', async () => {
  const progress: number[] = [];
  const done = api.analyzeVideo('file:///clip.mov', { onProgress: (f) => progress.push(f) });

  const [, options] = mockNative.analyzeVideo.mock.calls[0] as [string, any];
  expect(options.reportProgress).toBe(true);
  emit({ jobId: options.jobId, fraction: 0.5 });
  emit({ jobId: 'someone-else', fraction: 0.9 });

  mockFinishVideo!({ isSensitive: false });
  await expect(done).resolves.toEqual({ isSensitive: false });
  expect(progress).toEqual([0.5]);
  expect(mockListeners.size).toBe(0);
});

test('aborting rejects at once with ERR_CANCELLED and tells Swift to stop that job', async () => {
  const controller = new AbortController();
  const done = api.analyzeVideo('file:///clip.mov', { signal: controller.signal });
  const [, options] = mockNative.analyzeVideo.mock.calls[0] as [string, any];

  controller.abort();
  await expect(done).rejects.toMatchObject({ code: 'ERR_CANCELLED' });
  expect(mockNative.cancel).toHaveBeenCalledWith(options.jobId);
});

test('an already-aborted signal never reaches Swift', async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(
    api.analyzeVideo('file:///clip.mov', { signal: controller.signal })
  ).rejects.toMatchObject({
    code: 'ERR_CANCELLED',
  });
  expect(mockNative.analyzeVideo).not.toHaveBeenCalled();
});

test('without signal or onProgress there is no job id', async () => {
  const done = api.analyzeVideo('file:///clip.mov');
  expect(mockNative.analyzeVideo).toHaveBeenCalledWith('file:///clip.mov', {
    jobId: null,
    reportProgress: false,
  });
  mockFinishVideo!({ isSensitive: true });
  await expect(done).resolves.toEqual({ isSensitive: true });
});
