import React, { useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, ScrollView, View } from 'react-native';
import { Button, Text, TextInput, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import Navbar from '../../components/Navbar';
import { useAuth } from '../../context/AuthContext';
import { createRecording } from '../../utils/invoiceRecording';
import { navigateByVoice, voiceInvoiceError } from '../../utils/voiceInvoice';
import api from '../../utils/api';

import { allowed, openDestination } from '../../utils/voiceDestination';
export default function VoiceNavigation({ navigation }) {
  const { colors } = useTheme();
  const { planStatus, hasPermission } = useAuth();
  const [text, setText] = useState('');
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('');
  const [options, setOptions] = useState([]);
  const job = useRef(null);
  const listening = state === 'recording',
    busy = state !== 'idle' && !listening;
  function cancel() {
    const current = job.current;
    job.current = null;
    current?.controller?.abort();
    current?.audio?.dispose();
    setState('idle');
  }
  useEffect(() => {
    const blur = navigation.addListener('blur', cancel);
    const sub = AppState.addEventListener('change', value => {
      if (value === 'background') cancel();
    });
    return () => {
      blur();
      sub.remove();
      cancel();
    };
  }, [navigation]);
  const open = option =>
    openDestination(option, {
      navigation,
      planStatus,
      hasPermission,
      setMessage,
    });
  async function run(voice) {
    if (job.current && (!voice || !listening || job.current.controller)) return;
    Keyboard.dismiss();
    setOptions([]);
    setMessage('');
    const task = job.current || {};
    job.current = task;
    try {
      if (voice && !task.audio) {
        setState('starting');
        task.audio = createRecording();
        await task.audio.record();
        if (job.current === task) setState('recording');
        return;
      }
      setState('sending');
      task.controller = new AbortController();
      const input = voice ? { uri: await task.audio.finalize() } : { text };
      if (job.current !== task) return;
      const result = await navigateByVoice(api, input, task.controller.signal);
      if (job.current !== task) return;
      if (result.found && allowed(result)) open(result);
      else {
        const matches = Array.isArray(result.options)
          ? result.options.filter(allowed)
          : [];
        setOptions(matches);
        setMessage(
          matches.length
            ? 'Which page did you mean?'
            : 'Try another page name.',
        );
      }
    } catch (error) {
      if (job.current === task) {
        setMessage(
          error.code === 'audio_limit'
            ? error.message
            : error.code === 'permission'
            ? 'Allow microphone access to speak a command.'
            : task.controller
            ? voiceInvoiceError(error)
            : 'Could not start recording.',
        );
        cancel();
      }
    } finally {
      if (task.controller && job.current === task) cancel();
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <Navbar title="Voice navigation" showBackButton />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, gap: 16 }}
      >
        <Text variant="headlineSmall">Where would you like to go?</Text>
        <Text style={{ color: colors.onSurfaceVariant }}>
          Try “GST report this month” or “New purchase”.
        </Text>
        <TextInput
          mode="outlined"
          label="Type a command"
          maxLength={300}
          value={text}
          onChangeText={setText}
          editable={state === 'idle'}
          onSubmitEditing={() => text.trim() && run(false)}
        />
        <View style={{ gap: 10 }}>
          <Button
            mode="contained"
            icon={listening ? 'stop' : 'microphone'}
            loading={busy}
            disabled={busy}
            onPress={() => run(true)}
          >
            {listening ? 'Stop and send' : 'Speak a command'}
          </Button>
          {state === 'idle' ? (
            <Button
              mode="outlined"
              disabled={!text.trim()}
              onPress={() => run(false)}
            >
              Send text
            </Button>
          ) : (
            <Button onPress={cancel}>Cancel</Button>
          )}
        </View>
        {!!message && <Text accessibilityLiveRegion="polite">{message}</Text>}
        {options.map(o => (
          <Button key={o.screen} mode="outlined" onPress={() => open(o)}>
            {o.title || o.screen}
          </Button>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
