function endpoint(api) {
  return /\/v1\/?$/.test(api.defaults?.baseURL || '')
    ? '/voice-auth'
    : '/v1/voice-auth';
}

function checked(reply, fallback) {
  if (!reply?.success) throw new Error(reply?.message || fallback);
  return reply.data;
}

export async function voiceStatus(api, signal) {
  const data = checked(
    await api.get(endpoint(api) + '/status', { signal }),
    'Could not load voice status.',
  );
  if (typeof data?.enrolled !== 'boolean')
    throw new Error('Voice status unavailable.');
  return data;
}

export async function enrollVoice(api, clips, signal) {
  if (
    clips.length !== 2 ||
    clips.some(uri => !uri?.startsWith('file://')) ||
    clips[0] === clips[1]
  )
    throw new Error('Record two separate voice samples.');
  const form = new FormData();
  clips.forEach((uri, index) =>
    form.append('audio', {
      uri,
      type: 'audio/mp4',
      name: 'sample-' + (index + 1) + '.m4a',
    }),
  );
  const data = checked(
    await api.post(endpoint(api) + '/enroll', form, {
      signal,
      timeout: 60000,
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
    'Could not register your voice.',
  );
  if (data?.enrolled !== true)
    throw new Error('Voice registration was not confirmed.');
  return data;
}

export async function removeVoice(api, signal) {
  checked(
    await api.delete(endpoint(api), { signal }),
    'Could not remove your voice.',
  );
  return { enrolled: false };
}
