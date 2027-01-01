import React from 'react';
import { FlatList, View, Pressable } from 'react-native';
import { Button, Text, useTheme, Icon } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import Navbar from '../../components/Navbar';
import { useAuth, permissions } from '../../context/AuthContext';
import { openItemEditor } from '../../utils/itemEditor';
import { importItems } from '../../utils/importItems';

export default function ItemImport({ route, navigation }) {
  const { colors } = useTheme();
  const { hasPermission } = useAuth();
  const draft = route.params.draft;
  const rows = importItems(draft);
  const count = rows.filter(row => row.added).length;
  const canEdit = hasPermission(permissions.CAN_MANAGE_PRODUCTS);
  function edit(row, scanOnOpen = false) {
    if (row.id) openItemEditor(navigation, row, scanOnOpen);
    else
      navigation.navigate('AddItem', {
        name: row.name,
        type: row.type,
        scanOnOpen,
        voicePrice: row.sellingPrice,
      });
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <Navbar title="Item summary" showBackButton />
      <FlatList
        data={rows}
        keyExtractor={(item, index) => String(item.id || index)}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        ListHeaderComponent={
          <View style={{ gap: 6, marginBottom: 8 }}>
            <Text variant="headlineSmall">
              {count
                ? count + (count === 1 ? ' new item added' : ' new items added')
                : 'No new items added'}
            </Text>
            <Text style={{ color: colors.onSurfaceVariant }}>
              Existing items are unchanged. No invoice was created.
            </Text>
            {[...draft.warnings, ...draft.unresolved].map((message, index) => (
              <Text key={index}>{message}</Text>
            ))}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            disabled={!canEdit}
            onPress={() => edit(item)}
            accessibilityRole="button"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.surface,
              padding: 16,
              borderRadius: 14,
              gap: 10,
            }}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="titleMedium">{item.name}{item.type === 'service' ? ' · Service' : ''}</Text>
              <Text
                style={{
                  color: item.added ? colors.primary : colors.onSurfaceVariant,
                }}
              >
                {item.added
                  ? 'Added'
                  : item.id
                  ? 'Already in catalogue'
                  : 'Needs manual entry'}{' '}
                · {item.unit || 'Piece'}
              </Text>
            </View>
            {item.added && item.price != null && (
              <Text variant="titleMedium">
                ₹{Number(item.price).toFixed(2)}
              </Text>
            )}
            {canEdit && (
              <Pressable accessibilityRole="button" accessibilityLabel={'Scan barcode for ' + item.name}
                style={{ padding: 10 }} onPress={() => edit(item, true)}>
                <Icon source="barcode-scan" size={22} color={colors.primary} />
              </Pressable>
            )}
            {canEdit && (
              <Icon
                source={item.id ? 'pencil-outline' : 'plus-circle-outline'}
                size={22}
                color={colors.primary}
              />
            )}
          </Pressable>
        )}
      />
      <Button
        mode="contained"
        style={{ margin: 16 }}
        onPress={() => navigation.goBack()}
      >
        Done
      </Button>
    </SafeAreaView>
  );
}
