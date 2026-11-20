import React from 'react';
import { StyleSheet, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export default function PremiumBadge() {
  return (
    <View pointerEvents="none" style={styles.badge}>
      <MaterialCommunityIcons name="crown" size={14} color="#C58A13" />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 16,
    height: 16,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
