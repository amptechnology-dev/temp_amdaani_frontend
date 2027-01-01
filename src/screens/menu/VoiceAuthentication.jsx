import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { AgentSwitch } from '../../components/VoiceAgent';
import { setAgentEnabled, agentKey } from '../../utils/agentCommand';
import { useAuth } from '../../context/AuthContext';
import Navbar from '../../components/Navbar';
import api from '../../utils/api';
import { createRecording } from '../../utils/invoiceRecording';
import { voiceStatus, enrollVoice, removeVoice } from '../../utils/voiceAuth';

export default function VoiceAuthentication() {
  const { authState } = useAuth();
  const key = agentKey(authState.user);
  const { colors } = useTheme();
  const [status, setStatus] = useState(null);
  const [ready, setReady] = useState([false, false]);
  const [phase, setPhase] = useState('loading');
  const [error, setError] = useState('');
  const active = useRef(null);
  const clips = useRef([]);
  const busy = phase !== 'idle';
  const clear = useCallback(() => {
    clips.current.forEach(c => c?.dispose());
    clips.current = [];
  }, []);
  const request = useCallback(
    async action => {
      if (active.current) return;
      const controller = new AbortController();
      active.current = controller;
      setPhase(action);
      setError('');
      try {
        const result =
          action === 'loading'
            ? await voiceStatus(api, controller.signal)
            : action === 'removing'
            ? await removeVoice(api, controller.signal)
            : await enrollVoice(
                api,
                clips.current.map(c => c.uri),
                controller.signal,
              );
        if (active.current !== controller) return;
        clear();
        setReady([false, false]);
        setStatus(result);
        if (!result.enrolled) await setAgentEnabled(key, false);
      } catch (e) {
        if (active.current === controller)
          setError(
            e.response?.data?.message || e.message || 'Please try again.',
          );
      } finally {
        if (active.current === controller) {
          active.current = null;
          setPhase('idle');
        }
      }
    },
    [clear, key],
  );
  useFocusEffect(
    useCallback(() => {
      setStatus(null);
      setReady([false, false]);
      request('loading');
      const sub = AppState.addEventListener('change', state => {
        const current = active.current;
        if (state === 'background' && current?.recorder) {
          active.current = null;
          current.recorder.dispose();
          setPhase('idle');
          setError('Recording interrupted. Please record that sample again.');
        }
      });
      return () => {
        sub.remove();
        const current = active.current;
        active.current = null;
        current?.abort?.();
        clear();
      };
    }, [clear, request]),
  );

  async function record(index) {
    if (active.current) return;
    const recorder = createRecording();
    const task = { recorder, index };
    active.current = task;
    clips.current[index]?.dispose();
    clips.current[index] = recorder;
    setReady(prev => prev.map((v, i) => (i === index ? false : v)));
    setError('');
    setPhase('starting');
    try {
      await recorder.record();
      if (active.current === task) setPhase('recording');
    } catch (e) {
      if (active.current !== task) return;
      recorder.dispose();
      active.current = null;
      setPhase('idle');
      setError(
        e.code === 'permission'
          ? 'Allow microphone access to record your voice.'
          : 'Could not start recording. Try again.',
      );
    }
  }
  async function stop() {
    const task = active.current;
    if (!task?.recorder || task.stopping) return;
    task.stopping = true;
    setPhase('stopping');
    try {
      const uri = await task.recorder.finalize();
      if (active.current !== task) return;
      task.recorder.uri = uri;
      setReady(prev => prev.map((v, i) => (i === task.index ? true : v)));
    } catch (e) {
      if (active.current !== task) return;
      task.recorder.dispose();
      setError(
        e.code === 'audio_limit'
          ? e.message
          : 'Could not save the sample. Please record again.',
      );
    } finally {
      if (active.current === task) {
        active.current = null;
        setPhase('idle');
      }
    }
  }
  const enrolled = status?.enrolled;
  const canRegister = !busy && ready.every(Boolean);
  const missing = ready.findIndex(done => !done);
  const panel = {
    padding: 18,
    borderRadius: 20,
    backgroundColor: colors.surface,
    gap: 14,
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <Navbar title="Voice Authentication" showBackButton />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <View style={panel}>
          <View
            style={{
              alignSelf: 'center',
              padding: 18,
              borderRadius: 40,
              backgroundColor: colors.primaryContainer,
            }}
          >
            <Icon
              source={enrolled ? 'check-decagram' : 'waveform'}
              size={40}
              color={colors.onPrimaryContainer}
            />
          </View>
          <Text variant="titleLarge" style={{ textAlign: 'center' }}>
            {!status
              ? busy
                ? 'Checking voice status…'
                : 'Status unavailable'
              : enrolled
              ? 'Voice registered'
              : 'Register your voice'}
          </Text>
          {enrolled ? (
            <View style={{ gap: 8 }}>
              {status.samples != null && (
                <Text>Samples registered: {status.samples}</Text>
              )}
              {status.enrolledAt && (
                <Text>
                  Registered on{' '}
                  {new Date(status.enrolledAt).toLocaleDateString()}
                </Text>
              )}
              {status.lastVerifiedAt && (
                <Text>
                  Last verified on{' '}
                  {new Date(status.lastVerifiedAt).toLocaleDateString()}
                </Text>
              )}
            </View>
          ) : status ? (
            <Text style={{ color: colors.onSurfaceVariant }}>
              In a quiet place, record the same phrase twice in your own voice.
              Speak naturally in any language.
            </Text>
          ) : null}
        </View>
        {enrolled && <AgentSwitch storageKey={key} />}
        {status && !enrolled && (
          <>
            <View style={panel}>
              <Text variant="labelLarge" style={{ color: colors.primary }}>
                Suggested phrase
              </Text>
              <Text variant="titleMedium">
                My voice helps me access my account.
              </Text>
              {ready.map((done, index) => {
                const recording =
                  phase === 'recording' && active.current?.index === index;
                return (
                  <View
                    key={index}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Icon
                      source={done ? 'check-circle' : 'microphone-outline'}
                      color={done ? colors.primary : colors.onSurfaceVariant}
                      size={22}
                    />
                    <Text style={{ flex: 1 }}>Sample {index + 1}</Text>
                    <Button
                      mode={recording ? 'contained' : 'outlined'}
                      disabled={busy && !recording}
                      onPress={recording ? stop : () => record(index)}
                      accessibilityLabel={
                        (recording ? 'Stop' : done ? 'Retake' : 'Record') +
                        ' sample ' +
                        (index + 1)
                      }
                    >
                      {recording ? 'Stop' : done ? 'Retake' : 'Record'}
                    </Button>
                  </View>
                );
              })}
            </View>
            <Text style={{ color: colors.onSurfaceVariant }}>
              Registering uploads both recordings to your account. Leaving this
              page discards unsent recordings.
            </Text>
          </>
        )}
        {!!error && (
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: colors.error }}
          >
            {error}
          </Text>
        )}
        {!status ? (
          <Button
            loading={busy}
            disabled={busy}
            onPress={() => request('loading')}
          >
            Retry
          </Button>
        ) : enrolled ? (
          <Button
            mode="outlined"
            textColor={colors.error}
            loading={busy}
            disabled={busy}
            onPress={() =>
              Alert.alert(
                'Remove registered voice?',
                'You will need to record two new samples to register again.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () => request('removing'),
                  },
                ],
              )
            }
          >
            Remove voice
          </Button>
        ) : (
          <View style={{ gap: 10 }}>
            {missing >= 0 && (
              <Text
                accessibilityLiveRegion="polite"
                style={{ textAlign: 'center', color: colors.onSurfaceVariant }}
              >
                {phase === 'recording'
                  ? 'Tap Stop to finish your sample.'
                  : ready.some(Boolean)
                  ? `Record Sample ${missing + 1} to enable registration.`
                  : 'Record both samples to enable registration.'}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Register voice"
              accessibilityState={{
                disabled: !canRegister,
                busy: phase === 'saving',
              }}
              disabled={!canRegister}
              onPress={() => request('saving')}
              style={({ pressed }) => ({
                minHeight: 54,
                borderRadius: 27,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 9,
                backgroundColor: canRegister
                  ? pressed
                    ? '#1146B6'
                    : '#165BE4'
                  : '#DAE7FF',
                borderWidth: 1,
                borderColor: canRegister ? '#165BE4' : '#AAC6FA',
              })}
            >
              {phase === 'saving' ? (
                <ActivityIndicator color="#34588E" />
              ) : (
                <Icon
                  source={
                    canRegister ? 'check-circle-outline' : 'microphone-outline'
                  }
                  size={21}
                  color={canRegister ? '#FFFFFF' : '#34588E'}
                />
              )}
              <Text
                style={{
                  fontWeight: '700',
                  fontSize: 16,
                  color: canRegister ? '#FFFFFF' : '#34588E',
                }}
              >
                {phase === 'saving' ? 'Registering…' : 'Register voice'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
