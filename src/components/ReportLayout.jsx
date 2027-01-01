import { TourTarget } from './TourTarget';
import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import {
  Text,
  Button,
  IconButton,
  Icon,
  useTheme,
  ActivityIndicator,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import Navbar from './Navbar';
import GraphLoader from './GraphLoader';

// ── Screen shell (SafeArea + Navbar + export buttons) ───────────────────────
export const ReportScreen = ({
  title,
  onExportPDF,
  onExportExcel,
  exportDisabled,
  extraActions,
  busy,
  children,
}) => {
  const theme = useTheme();
  return (
    <SafeAreaView
      style={[s.screen, { backgroundColor: theme.colors.background }]}
    >
      <Navbar
        showBackButton
        title={title}
        rightComponent={
          busy ? (
            <ActivityIndicator size="small" style={{ marginRight: 12 }} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <IconButton
                icon="file-pdf-box"
                iconColor="red"
                onPress={onExportPDF}
                disabled={exportDisabled}
                accessibilityLabel="Export PDF"
              />
              <IconButton
                icon="file-excel"
                iconColor="green"
                onPress={onExportExcel}
                disabled={exportDisabled}
                accessibilityLabel="Export Excel"
              />
              {extraActions}
            </View>
          )
        }
      />
      {children}
    </SafeAreaView>
  );
};

// ── Filter container ────────────────────────────────────────────────────────
export const ReportFilters = ({ children }) => {
  const theme = useTheme();
  return (
    <View
      style={[
        s.filters,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outlineVariant,
        },
      ]}
    >
      {children}
    </View>
  );
};

// ── Label above any input ───────────────────────────────────────────────────
export const FieldBlock = ({ label, children }) => {
  const theme = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[s.fieldLabel, { color: theme.colors.onSurfaceVariant }]}>
        {label}
      </Text>
      {children}
    </View>
  );
};

// ── Big tappable date box ───────────────────────────────────────────────────
const DateField = ({ label, value, onPress }) => {
  const theme = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      style={[
        s.dateField,
        {
          borderColor: value ? theme.colors.primary : theme.colors.outline,
        },
      ]}
    >
      <Icon source="calendar" size={22} color={theme.colors.primary} />
      <View style={{ marginLeft: 10, flex: 1 }}>
        <Text
          style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}
        >
          {label}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 16,
            fontWeight: '600',
            color: value
              ? theme.colors.onSurface
              : theme.colors.onSurfaceVariant,
          }}
        >
          {value || 'Select date'}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

export const DateRangeFilter = ({
  startDate,
  endDate,
  formatDate,
  onPressStart,
  onPressEnd,
  onClear,
  clearDisabled,
}) => (
  <FieldBlock label="DATE RANGE">
    <TourTarget hint="Choose the start and end dates for this report." style={s.row}>
      <View style={{ flex: 1 }}>
        <DateField
          label="From"
          value={startDate ? formatDate(startDate) : null}
          onPress={onPressStart}
        />
      </View>
      <View style={{ flex: 1 }}>
        <DateField
          label="To"
          value={endDate ? formatDate(endDate) : null}
          onPress={onPressEnd}
        />
      </View>
      <IconButton
        icon="close-circle-outline"
        size={24}
        onPress={onClear}
        disabled={clearDisabled}
        style={{ margin: 0 }}
        accessibilityLabel="Clear dates"
      />
    </TourTarget>
  </FieldBlock>
);

// ── Quick presets ───────────────────────────────────────────────────────────
export const PresetChips = ({ presets }) => {
  const theme = useTheme();
  return (
    <TourTarget hint="Pick a preset to fill the dates quickly." style={s.row}>
      {presets.map(p => (
        <TouchableOpacity
          key={p.label}
          activeOpacity={0.7}
          onPress={p.onPress}
          style={[
            s.chip,
            { backgroundColor: theme.colors.surfaceVariant },
          ]}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: '600',
              color: theme.colors.onSurfaceVariant,
            }}
          >
            {p.label}
          </Text>
        </TouchableOpacity>
      ))}
    </TourTarget>
  );
};

// ── Generate button ─────────────────────────────────────────────────────────
export const GenerateButton = ({ loading, onPress, disabled }) => {
  const theme = useTheme();
  return (
    <TourTarget hint="Run the report again after changing filters."><Button
      mode="contained"
      onPress={onPress}
      disabled={disabled}
      icon={loading ? 'progress-clock' : 'refresh'}
      contentStyle={{ height: 50 }}
      style={{ borderRadius: 12 }}
      labelStyle={{ fontSize: 16, color: theme.colors.onPrimary }}
    >
      {loading ? 'Loading…' : 'Generate Report'}
    </Button></TourTarget>
  );
};

// ── Summary card: 2-column grid ─────────────────────────────────────────────
export const SummaryCard = ({ period, badge, stats }) => {
  const theme = useTheme();
  return (
    <View
      style={[
        s.summary,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outlineVariant,
        },
      ]}
    >
      <TourTarget hint="Check the summary for the selected period." style={s.summaryTop}>
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 12,
            color: theme.colors.onSurfaceVariant,
          }}
        >
          {period}
        </Text>
        {badge ? (
          <View
            style={[
              s.badge,
              { backgroundColor: theme.colors.primaryContainer },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: theme.colors.primary,
              }}
            >
              {badge}
            </Text>
          </View>
        ) : null}
      </TourTarget>
      <TourTarget hint="Compare these totals before looking at individual entries." style={s.grid}>
        {stats.map(st => (
          <View key={st.label} style={s.gridItem}>
            <Text
              style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}
            >
              {st.label}
            </Text>
            <Text
              style={{
                fontSize: 17,
                fontWeight: '700',
                color: st.color || theme.colors.onSurface,
              }}
            >
              {st.value}
            </Text>
          </View>
        ))}
      </TourTarget>
    </View>
  );
};

// ── Simple stat row for list cards (no divider lines) ───────────────────────
export const StatRow = ({ stats }) => {
  const theme = useTheme();
  return (
    <View
      style={[
        s.statRow,
        { borderTopColor: theme.colors.outlineVariant },
      ]}
    >
      {stats.map(st => (
        <View key={st.label} style={{ flex: 1, alignItems: 'center' }}>
          <Text
            style={{
              fontSize: 11,
              color: st.labelColor || theme.colors.onSurfaceVariant,
            }}
          >
            {st.label}
          </Text>
          <Text
            style={{
              fontSize: 13,
              fontWeight: '700',
              color: st.color || theme.colors.onSurface,
            }}
          >
            {st.value}
          </Text>
        </View>
      ))}
    </View>
  );
};

// ── Loading / empty / content switch ────────────────────────────────────────
export const ReportBody = ({ loading, isEmpty, emptyMessage, children }) => {
  const theme = useTheme();
  if (loading) {
    return (
      <View style={s.center}>
        <GraphLoader label="Loading report…" />
      </View>
    );
  }
  if (isEmpty) {
    return (
      <View style={s.center}>
        <Icon
          source="file-chart-outline"
          size={48}
          color={theme.colors.outline}
        />
        <Text
          style={{
            marginTop: 10,
            textAlign: 'center',
            color: theme.colors.onSurfaceVariant,
          }}
        >
          {emptyMessage}
        </Text>
      </View>
    );
  }
  return <View style={{ flex: 1 }}>{children}</View>;
};

const s = StyleSheet.create({
  screen: { flex: 1 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  filters: {
    marginHorizontal: 12,
    marginTop: 8,
    padding: 16,
    gap: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 10,
  },
  fieldLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 10,
    minHeight: 56,
  },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 20,
  },
  summary: {
    marginHorizontal: 12,
    marginTop: 10,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  gridItem: { width: '50%', paddingVertical: 6 },
  statRow: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
});