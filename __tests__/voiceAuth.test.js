import NativeFormData from 'react-native/Libraries/Network/FormData';
import { voiceStatus, enrollVoice, removeVoice } from '../src/utils/voiceAuth';
const original = global.FormData;
beforeAll(() => {
  global.FormData = NativeFormData;
});
afterAll(() => {
  global.FormData = original;
});
const clips = ['file:///first.m4a', 'file:///second.m4a'];
test('enrolls with two separate audio fields and accepts server sample count', async () => {
  const data = { enrolled: true, samples: 3 };
  const api = { post: jest.fn().mockResolvedValue({ success: true, data }) };
  await expect(enrollVoice(api, clips)).resolves.toEqual(data);
  const [path, form] = api.post.mock.calls[0];
  expect(path).toBe('/v1/voice-auth/enroll');
  expect(form.getParts().map(({ fieldName, uri }) => [fieldName, uri])).toEqual(
    clips.map(uri => ['audio', uri]),
  );
});
test('forwards a mismatch and blocks incomplete enrollment', async () => {
  const api = {
    post: jest
      .fn()
      .mockResolvedValue({
        success: false,
        message: 'The clips do not sound like the same person.',
      }),
  };
  await expect(enrollVoice(api, clips.slice(1))).rejects.toThrow(
    /two separate/,
  );
  await expect(enrollVoice(api, clips)).rejects.toThrow(/same person/);
  expect(api.post).toHaveBeenCalledTimes(1);
});
test('versioned status and removal', async () => {
  const api = {
    defaults: { baseURL: 'https://example.test/api/v1/' },
    get: jest
      .fn()
      .mockResolvedValue({ success: true, data: { enrolled: true } }),
    delete: jest.fn().mockResolvedValue({ success: true }),
  };
  expect(await voiceStatus(api)).toEqual({ enrolled: true });
  expect(api.get.mock.calls[0][0]).toBe('/voice-auth/status');
  expect(await removeVoice(api)).toEqual({ enrolled: false });
  expect(api.delete.mock.calls[0][0]).toBe('/voice-auth');
});
