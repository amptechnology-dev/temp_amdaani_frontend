import React, {
  forwardRef,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { IconButton, Searchbar, TextInput, useTheme } from 'react-native-paper';
import { NavigationContext } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import {
  cancelVoiceSearch,
  startVoiceSearch,
  voiceSearchText,
} from '../utils/voiceSearch';
import { SearchVisibilityContext } from '../context/SearchVisibilityContext';

function useVoiceSearch(props, inputRef) {
  const owner = useRef({}).current;
  const navigation = useContext(NavigationContext);
  const visible = useContext(SearchVisibilityContext);
  const [listening, setListening] = useState(false);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    if (!visible) cancelVoiceSearch(owner);
  }, [visible, owner]);
  useEffect(() => {
    const cancel = () => cancelVoiceSearch(owner);
    const app = AppState.addEventListener('change', state => {
      if (state === 'background') cancel();
    });
    const unsubscribe = navigation?.addListener('blur', cancel);
    return () => {
      cancel();
      app.remove();
      unsubscribe?.();
    };
  }, [owner, navigation]);
  const press = () => {
    if (!visible || props.disabled || props.editable === false) return;
    startVoiceSearch(owner, {
      onListening: setListening,
      onError: text1 => Toast.show({ type: 'info', text1 }),
      onResult: text => {
        const current = latest.current;
        const value = voiceSearchText(
          text,
          current.keyboardType,
          current.maxLength,
        );
        if (!value) {
          Toast.show({
            type: 'info',
            text1: 'No number recognized. Please try again.',
          });
          return;
        }
        // Focus first so customer/vendor suggestion fields select the proper mode.
        inputRef.current?.focus();
        current.onChangeText?.(value);
      },
    });
  };
  return { listening, press };
}

function assignRef(ref, value) {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
}

// Keep row sizing and margins on the outer view so neither input clips its shadow.
function SearchFrame({ field, voice, micColor, children, compact }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const accent = theme.dark ? '#93C5FD' : micColor || '#1565C0';
  const backgroundColor = theme.dark
    ? theme.colors.elevation.level2
    : '#FFFFFF';
  const muted = theme.dark ? theme.colors.onSurfaceVariant : '#64748B';
  const inputProps = {
    placeholderTextColor: muted,
    onFocus: event => {
      setFocused(true);
      field.onFocus?.(event);
    },
    onBlur: event => {
      setFocused(false);
      field.onBlur?.(event);
    },
  };
  return (
    <View
      style={[
        field.style,
        styles.frame,
        compact && styles.compactFrame,
        {
          backgroundColor,
          borderColor: focused
            ? accent
            : theme.dark
            ? theme.colors.outline
            : '#E2E8F0',
          shadowColor: theme.dark ? '#000000' : '#182D49',
        },
      ]}
    >
      {children(inputProps, muted)}
      <IconButton
        icon={voice.listening ? 'stop-circle-outline' : 'microphone'}
        iconColor={voice.listening ? theme.colors.error : accent}
        accessibilityLabel={
          voice.listening ? 'Stop voice search' : 'Search by voice'
        }
        disabled={field.disabled || field.editable === false}
        size={21}
        style={styles.mic}
        onPress={voice.press}
      />
    </View>
  );
}

export const VoiceSearchbar = forwardRef(({ rightMicColor, ...props }, ref) => {
  const input = useRef(null);
  const voice = useVoiceSearch(props, input);
  return (
    <SearchFrame field={props} voice={voice} micColor={rightMicColor}>
      {(events, muted) => (
        <Searchbar
          {...props}
          {...events}
          ref={value => {
            input.current = value;
            assignRef(ref, value);
          }}
          icon="magnify"
          iconColor={muted}
          onIconPress={() => input.current?.focus()}
          elevation={0}
          style={styles.field}
          inputStyle={styles.text}
          right={
            props.right ||
            (() =>
              props.value ? (
                <IconButton
                  icon="close"
                  accessibilityLabel="Clear search"
                  size={18}
                  style={styles.clear}
                  iconColor={muted}
                  onPress={() => props.onChangeText?.('')}
                />
              ) : null)
          }
        />
      )}
    </SearchFrame>
  );
});
VoiceSearchbar.displayName = 'VoiceSearchbar';

export const VoiceSearchInput = forwardRef(
  ({ inputComponent: Input = TextInput, searchBar, compactSearch, ...props }, ref) => {
    const input = useRef(null);
    const voice = useVoiceSearch(props, input);
    const attach = value => {
      input.current = value;
      assignRef(ref, value);
    };
    if (searchBar) {
      return (
        <SearchFrame field={props} voice={voice} compact={compactSearch}>
          {(events, muted) => (
            <Input
              {...props}
              {...events}
              ref={attach}
              placeholder={props.placeholder || props.label}
              label={undefined}
              accessibilityLabel={
                props.accessibilityLabel || props.label || props.placeholder
              }
              mode="outlined"
              dense
              style={[styles.field, compactSearch && { height: 36 }]}
              outlineStyle={styles.outline}
              contentStyle={styles.text}
              left={
                <TextInput.Icon
                  icon="magnify"
                  color={muted}
                  onPress={() => input.current?.focus()}
                />
              }
            />
          )}
        </SearchFrame>
      );
    }
    return (
      <Input
        {...props}
        ref={attach}
        left={
          <TextInput.Icon
            icon={voice.listening ? 'stop-circle-outline' : 'microphone'}
            accessibilityLabel={
              voice.listening ? 'Stop voice search' : 'Search by voice'
            }
            forceTextInputFocus={false}
            disabled={props.disabled || props.editable === false}
            onPress={voice.press}
          />
        }
      />
    );
  },
);
VoiceSearchInput.displayName = 'VoiceSearchInput';

const styles = StyleSheet.create({
  frame: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  compactFrame: { height: 38, borderRadius: 11, elevation: 1, shadowOpacity: 0.06 },
  field: {
    flex: 1,
    minWidth: 0,
    height: 46,
    backgroundColor: 'transparent',
  },
  text: { fontSize: 14, minHeight: 0 },
  outline: { borderWidth: 0, backgroundColor: 'transparent' },
  mic: { margin: 0, marginRight: 3 },
  clear: { margin: 0 },
});
