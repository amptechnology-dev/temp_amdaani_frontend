import React from 'react';
import {Keyboard, Pressable, View, ScrollView} from 'react-native';
import {Text, useTheme} from 'react-native-paper';

export default function PartySuggestions({records, query, onSelect, onEndReached}) {
  const {colors} = useTheme();
  const term = String(query ?? '').trim().toLowerCase();
  const [limit, setLimit] = React.useState(30);
  React.useEffect(() => setLimit(30), [term]);
  const matches = [];
  for (const row of records) {
    if (!row.name && !row.mobile) continue;
    if (term && ![row.name, row.mobile].some(v => String(v ?? '').toLowerCase().includes(term))) continue;
    matches.push(row);
    if (matches.length > limit) break;
  }
  if (!matches.length) return null;
  return (
    <View style={{backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1,
      borderColor: colors.outlineVariant, marginTop: 4, overflow: 'hidden'}}>
      <ScrollView key={term} nestedScrollEnabled keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none" style={{maxHeight: 210}} scrollEventThrottle={64}
        onScroll={({nativeEvent: {contentOffset, contentSize, layoutMeasurement}}) => {
          if (contentOffset.y + layoutMeasurement.height < contentSize.height - 80) return;
          if (matches.length > limit) setLimit(limit + 30);
          else onEndReached?.();
        }}>
      {matches.slice(0, limit).map((row, i) => (
        <Pressable key={row._id || i} accessibilityRole="button"
          onPress={() => { onSelect(row); Keyboard.dismiss(); }}
          style={({pressed}) => ({backgroundColor: pressed ? colors.surfaceVariant : colors.surface,
            flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 42,
            borderTopWidth: i ? 0.5 : 0, borderColor: colors.outlineVariant})}>
          <Text numberOfLines={1} style={{flex: 1, fontWeight: '600'}}>{row.name}</Text>
          <Text style={{color: colors.onSurfaceVariant}}>{row.mobile}</Text>
        </Pressable>
      ))}
      </ScrollView>
    </View>
  );
}
