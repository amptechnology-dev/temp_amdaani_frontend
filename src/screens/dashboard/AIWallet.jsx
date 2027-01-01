import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Alert,
  ScrollView,
  RefreshControl,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { useTheme } from 'react-native-paper';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';

const count = n =>
  Number(n).toLocaleString('en-IN', { maximumFractionDigits: 6 });
const validCount = n =>
  (typeof n === 'number' || (typeof n === 'string' && n.trim() !== '')) &&
  Number.isFinite(Number(n));

// Reflective bands around a tilted glass ring, cropped at the card edge.
const cardArt = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 210" preserveAspectRatio="none">
<defs>
  <linearGradient id="foil" x1="0%" y1="0%" x2="95%" y2="30%">
    <stop stop-color="#b495ff"/><stop offset=".09" stop-color="#fff4fd"/>
    <stop offset=".19" stop-color="#56eeff"/><stop offset=".26" stop-color="#f7ffff"/>
    <stop offset=".34" stop-color="#5788ff"/><stop offset=".59" stop-color="#171a9d"/>
    <stop offset=".78" stop-color="#a6baff"/><stop offset=".9" stop-color="#fbffff"/>
    <stop offset="1" stop-color="#64faff"/>
  </linearGradient>
  <linearGradient id="glass" x1="0%" y1="80%" x2="100%" y2="10%">
    <stop stop-color="#a9faff"/><stop offset=".25" stop-color="#e3d5ff"/>
    <stop offset=".55" stop-color="#6076ff"/><stop offset=".9" stop-color="#53f3ff"/>
  </linearGradient>
</defs>
<g transform="rotate(26 336 4)" fill="none">
  <ellipse cx="336" cy="4" rx="181" ry="85" stroke="#ffffff" stroke-opacity=".18"/>
  <ellipse cx="336" cy="4" rx="166" ry="76" stroke="#ffffff" stroke-opacity=".34"/>
  <ellipse cx="336" cy="4" rx="146" ry="63" stroke="url(#foil)" stroke-width="21"/>
  <ellipse cx="336" cy="4" rx="146" ry="61" stroke="#101c83" stroke-width="12"/>
  <ellipse cx="336" cy="4" rx="146" ry="63" stroke="url(#foil)" stroke-width="4"/>
  <ellipse cx="336" cy="4" rx="146" ry="54" stroke="#64fcff" stroke-width="3"/>
  <ellipse cx="336" cy="-8" rx="134" ry="51" stroke="url(#glass)" stroke-width="27"/>
  <ellipse cx="336" cy="-8" rx="147" ry="64" stroke="white" stroke-width="1.8"/>
  <ellipse cx="336" cy="-8" rx="120" ry="37" stroke="#263dab" stroke-width="2"/>
  <ellipse cx="336" cy="-8" rx="117" ry="34" stroke="#ceffff" stroke-width="2"/>
</g>
</svg>`;

function UsageCard({ voice = false, limits, rates }) {
  const { colors, dark } = useTheme();
  const accent = voice
    ? dark
      ? '#99caff'
      : '#135bc7'
    : dark
    ? '#cab3ff'
    : '#683cca';
  const tint = voice
    ? dark
      ? '#172e4a'
      : '#eaf4ff'
    : dark
    ? '#302449'
    : '#f2ecff';
  const minutes =
    voice &&
    validCount(limits.audioMinutes) &&
    (rates?.audioUnit === 'minute' || !validCount(limits.audioRequests));
  const remaining = !voice
    ? limits.images
    : minutes
    ? limits.audioMinutes
    : limits.audioRequests;
  const unit = !voice ? 'image' : minutes ? 'minute' : 'request';
  const price = voice ? rates?.audioRate : rates?.imageRate;
  const priceUnit = voice ? rates?.audioUnit || unit : 'image';
  return (
    <LinearGradient
      colors={[tint, colors.surface]}
      start={{ x: 1, y: 0 }}
      end={{ x: 0.3, y: 1 }}
      style={[s.limit, { borderColor: accent + '22' }]}
    >
      <View style={s.row}>
        <LinearGradient
          colors={voice ? ['#41b6ff', '#1558e6'] : ['#af84ff', '#6132db']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.75, y: 1 }}
          style={s.usageIcon}
        >
          <Icon name={voice ? 'microphone' : 'image'} color="#fff" size={20} />
        </LinearGradient>
        <Text style={[s.label, { color: colors.onSurface, flexShrink: 1 }]}>
          {voice ? 'Voice' : 'Image'}
        </Text>
      </View>
      <View style={s.allowance}>
        {validCount(remaining) ? (
          <>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[s.quantity, { color: colors.onSurface }]}
            >
              {count(remaining)}
            </Text>
            <Text style={[s.unit, { color: colors.onSurfaceVariant }]}>
              {unit}
              {Number(remaining) === 1 ? '' : 's'} left
            </Text>
          </>
        ) : (
          <Text style={[s.unit, { color: colors.onSurfaceVariant }]}>
            Limit unavailable
          </Text>
        )}
      </View>
      {validCount(price) && (
        <Text style={[s.price, { color: accent, backgroundColor: tint }]}>
          ₹{count(price)} per {priceUnit}
        </Text>
      )}
    </LinearGradient>
  );
}

export default function AIWallet({ navigation }) {
  const { colors } = useTheme();
  const { authState } = useAuth();
  const storeId = authState?.user?.store?._id;
  const businessName = authState?.user?.store?.name?.trim() || 'Amdaani';
  const [wallet, setWallet] = useState(null);
  const [plan, setPlan] = useState(null);
  const [amount, setAmount] = useState('');
  useEffect(() => setAmount(''), [storeId]);
  const [paying, setPaying] = useState(false);
  const pending = React.useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refresh = () => setAttempt(n => n + 1);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError(false);
    setPlan(null);

    api
      .get('/invoice/ai-credit', { signal })
      .then(({ success, data }) => {
        if (signal.aborted) return;
        if (
          !success ||
          !validCount(data?.balance) ||
          !validCount(data?.freeLeft)
        )
          throw new Error('Invalid wallet');
        setWallet({
          storeId,
          balance: data.balance,
          freeLeft: data.freeLeft,
          rates: data.rates,
          limits: data.limits,
        });
      })
      .catch(() => {
        if (!signal.aborted) setError(true);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    api
      .get('/subscription/ai-plan', { signal })
      .then(({ success, data }) => {
        if (signal.aborted) return;
        const planId = data?.planId || data?._id;
        if (!success || !planId) throw new Error();
        const min = Math.max(0, Number(data.minAmount) || 0);
        const max = Math.max(0, Number(data.maxAmount) || 0);
        const presets = Array.isArray(data.presets) ? data.presets : [];
        const suggestions = [
          ...new Set(
            presets
              .map(p => Number(p?.amount ?? p))
              .filter(
                n =>
                  Number.isFinite(n) && n > 0 && n >= min && (!max || n <= max),
              ),
          ),
        ];
        setPlan({ planId, storeId, min, max, suggestions });
      })
      .catch(() => {
        if (!signal.aborted) setPlan(false);
      });
    return () => controller.abort();
  }, [storeId, attempt, focused]);
  const current = wallet?.storeId === storeId ? wallet : null;
  const activePlan = plan && plan.storeId === storeId ? plan : null;
  const value = Number(amount);
  const invalid =
    !/^\d+(?:\.\d{0,2})?$/.test(amount) || !Number.isFinite(value) || value <= 0
      ? 'Enter a positive amount with up to two decimal places.'
      : value < activePlan?.min
      ? 'Minimum recharge is ₹' + count(activePlan.min)
      : activePlan?.max && value > activePlan.max
      ? 'Maximum recharge is ₹' + count(activePlan.max)
      : '';
  const enabled = !!activePlan && !invalid && !paying;
  async function recharge() {
    if (pending.current || !enabled) return;
    pending.current = true;
    setPaying(true);
    try {
      const result = await api.post('/subscription/initiate-payment', {
        planId: activePlan.planId,
        platform: 'web',
        amount: value,
      });
      const { paymentUrl, formData } = result?.data || {};
      if (!result?.success || !paymentUrl || !formData?.txnid)
        throw new Error(
          result?.message || 'Could not start checkout. Please retry.',
        );
      if (navigation.isFocused())
        navigation.navigate('PaymentScreen', {
          paymentUrl,
          formData,
          aiPlanId: activePlan.planId,
        });
    } catch (err) {
      Alert.alert('AI recharge', err.response?.data?.message || err.message);
    } finally {
      pending.current = false;
      setPaying(false);
    }
  }
  const ink = { color: colors.onSurface };
  const muted = { color: colors.onSurfaceVariant };
  const iconButton = (name, label, action) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={s.icon}
      onPress={action}
    >
      <Icon name={name} color={colors.primary} size={24} />
    </Pressable>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={s.header}>
        {iconButton('arrow-left', 'Back', () => navigation.goBack())}
        <Text style={[s.title, ink, { flex: 1 }]}>AI Wallet</Text>
        {loading ? (
          <ActivityIndicator style={s.icon} color={colors.primary} />
        ) : (
          iconButton('refresh', 'Refresh credits', refresh)
        )}
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={loading && !!current}
              onRefresh={refresh}
            />
          }
        >
          <LinearGradient
            colors={['#7641dc', '#4640cf', '#2269dd', '#23c6f7', '#49edff']}
            locations={[0, 0.29, 0.63, 0.91, 1]}
            start={{ x: 0, y: 1 }}
            end={{ x: 1, y: 0 }}
            style={s.hero}
          >
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <SvgXml xml={cardArt} width="100%" height="100%" />
            </View>
            <View style={s.row}>
              <Icon name="wallet-outline" size={20} color="white" />
              <Text style={s.white}>AI credit balance</Text>
            </View>
            <Text style={s.balance} adjustsFontSizeToFit numberOfLines={1}>
              {current ? count(current.balance) : '—'}
            </Text>
            <View style={s.footer}>
              <Text
                style={s.business}
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
              >
                {businessName}
              </Text>
              <View style={s.free}>
                <Text style={s.freeLabel}>Free uses left</Text>
                <Text style={s.white}>
                  {current ? count(current.freeLeft) : '—'}
                </Text>
              </View>
            </View>
          </LinearGradient>
          {!!current?.limits && (
            <View style={s.usage}>
              <UsageCard voice limits={current.limits} rates={current.rates} />
              <UsageCard limits={current.limits} rates={current.rates} />
            </View>
          )}
          {error && (
            <Pressable accessibilityRole="button" onPress={refresh}>
              <Text style={[s.note, { color: colors.error }]}>
                {current
                  ? 'Couldn’t refresh. Showing the last balance.'
                  : 'Couldn’t load AI credits.'}{' '}
                Tap to retry.
              </Text>
            </Pressable>
          )}

          <View style={s.bannerSlot}>
            <View style={s.banner}>
              <Image
                source={require('../../assets/automatic_billing_banner.png')}
                accessibilityLabel="Next Gen automatic billing"
                accessible
                resizeMode="stretch"
                style={{ width: '100%', height: '100%' }}
              />
            </View>
          </View>
          <View style={[s.recharge, { backgroundColor: colors.surface }]}>
            <Text style={[s.title, ink]}>Add funds</Text>
            <View style={[s.input, { borderColor: colors.outlineVariant }]}>
              <Text style={[s.title, ink]}>₹</Text>
              <TextInput
                accessibilityLabel="Recharge amount"
                keyboardType="decimal-pad"
                placeholder="Enter amount"
                placeholderTextColor={colors.onSurfaceVariant}
                value={amount}
                onChangeText={setAmount}
                editable={!paying}
                maxLength={12}
                style={[{ flex: 1, fontSize: 19, paddingVertical: 12 }, ink]}
              />
            </View>
            {!!amount && !!invalid && (
              <Text style={{ color: colors.error }}>{invalid}</Text>
            )}
            {!!activePlan?.suggestions.length && (
              <>
                <Text style={[muted, { fontSize: 13 }]}>Suggested amounts</Text>
                <View style={s.grid}>
                  {activePlan.suggestions.map(n => (
                    <Pressable
                      key={n}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: n === value }}
                      disabled={paying}
                      onPress={() => setAmount(String(n))}
                      style={[
                        s.option,
                        {
                          backgroundColor:
                            n === value ? colors.primary : colors.surface,
                          borderColor:
                            n === value
                              ? colors.primary
                              : colors.outlineVariant,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          s.label,
                          {
                            color:
                              n === value ? colors.onPrimary : colors.primary,
                          },
                        ]}
                      >
                        ₹{count(n)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            {plan === false && (
              <Pressable onPress={refresh}>
                <Text style={{ color: colors.error }}>
                  Couldn’t load recharge details. Tap to retry.
                </Text>
              </Pressable>
            )}
            <Pressable
              accessibilityLabel="Recharge AI wallet"
              accessibilityRole="button"
              disabled={!enabled}
              onPress={recharge}
              style={[
                s.pay,
                {
                  backgroundColor: colors.primary,
                  opacity: enabled ? 1 : 0.55,
                },
              ]}
            >
              {paying || plan === null ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={[s.label, { color: colors.onPrimary }]}>
                  {!invalid
                    ? 'Proceed to pay ₹' + count(value)
                    : 'Proceed to payment'}
                </Text>
              )}
            </Pressable>
            <Text style={[muted, { fontSize: 12, textAlign: 'center' }]}>
              Review the final amount including taxes at checkout.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  usage: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginHorizontal: 12,
    marginTop: 12,
  },
  limit: {
    flexGrow: 1,
    flexBasis: 130,
    padding: 13,
    borderWidth: 1,
    gap: 10,
  },
  usageIcon: {
    height: 32,
    width: 32,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  allowance: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: 5,
    minHeight: 32,
    flexGrow: 1,
    alignContent: 'center',
  },
  quantity: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.7,
    fontVariant: ['tabular-nums'],
    maxWidth: '100%',
  },
  unit: { fontSize: 12, fontWeight: '500', lineHeight: 18 },
  price: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '600',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  recharge: {
    padding: 16,
    marginHorizontal: 12,
    marginTop: 12,
    borderRadius: 18,
    gap: 10,
  },
  bannerSlot: {
    marginHorizontal: 12,
    marginTop: 12,
  },
  banner: {
    width: '100%',
    aspectRatio: 466 / 220,
    borderRadius: 18,
    overflow: 'hidden',
  },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: 'center',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 12,
  },
  pay: { padding: 14, borderRadius: 24, alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  icon: {
    height: 46,
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '700' },
  body: { paddingBottom: 32, paddingHorizontal: 4 },
  hero: {
    marginHorizontal: 12,
    marginTop: 12,
    padding: 20,
    borderRadius: 22,
    overflow: 'hidden',
    minHeight: 194,
    justifyContent: 'space-between',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  white: { color: 'white', fontWeight: '600', fontSize: 14 },
  balance: {
    color: 'white',
    fontSize: 39,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 12,
    marginBottom: 30,
    width: '79%',
    fontVariant: ['tabular-nums'],
  },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  business: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: 'white',
    letterSpacing: 0.15,
  },
  free: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ffffff52',
    backgroundColor: '#1123754d',
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  freeLabel: { fontSize: 12, color: 'white', fontWeight: '500' },
  note: {
    fontSize: 14,
    textAlign: 'center',
    marginHorizontal: 16,
    marginTop: 15,
    marginBottom: 10,
  },
  label: { fontSize: 15, fontWeight: '600' },
});
