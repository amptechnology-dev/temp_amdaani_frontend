import { TourTarget } from '../../components/TourTarget';
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  FlatList,
  Image,
  Modal,
  ScrollView,
  Linking,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import {
  Text,
  Button,
  Chip,
  Surface,
  ActivityIndicator,
  useTheme,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import MCIcon from 'react-native-vector-icons/MaterialCommunityIcons';
import Navbar from '../../components/Navbar';

// ⚠️ Fill these in with the same values the web uses
const PRODUCTS_API_URL = 'https://YOUR-PRODUCTS-API-URL';
const PRODUCTS_STORE_ID = 'YOUR_PRODUCTS_STORE_ID';
const WHATSAPP_NUMBER = '918697972001';

// ─── Helpers (same as web) ───
const toNum = (v, fallback = 0) => {
  if (v === null || v === undefined || v === '') return fallback;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const formatINR = n => `₹${toNum(n).toLocaleString('en-IN')}`;
const isVideo = (url = '') => /\.(mp4|webm|mov)(\?|$)/i.test(url);

const normalizeProduct = p => {
  const flat = [];
  (p.variants || []).forEach((v, vi) => {
    if (v?.isActive === false) return;
    const vImage = v.images?.[0] || '';
    if (Array.isArray(v.sizeVariants) && v.sizeVariants.length > 0) {
      v.sizeVariants.forEach((sv, si) => {
        if (sv?.isActive === false) return;
        flat.push({
          key: sv._id || `${vi}-${si}`,
          label: [v.color, sv.size, sv.weight && `${sv.weight}`]
            .filter(Boolean)
            .join(' · '),
          image: vImage,
          mrp: toNum(sv.mrp),
          price: toNum(sv.offerPrice) || toNum(sv.mrp),
          stock: toNum(sv.currentStock ?? sv.stock),
        });
      });
    } else {
      flat.push({
        key: v._id || String(vi),
        label: [v.color, v.size, v.weight && `${v.weight}`]
          .filter(Boolean)
          .join(' · '),
        image: vImage,
        mrp: toNum(v.mrp),
        price: toNum(v.offerPrice) || toNum(v.mrp),
        stock: toNum(v.currentStock ?? v.stock),
      });
    }
  });

  const candidates = [];
  const baseOffer = toNum(p.offerPrice);
  const baseMrp = toNum(p.mrp);
  if (baseOffer > 0 || baseMrp > 0) {
    candidates.push({ price: baseOffer || baseMrp, mrp: baseMrp });
  }
  flat.forEach(v => {
    if (v.price > 0) candidates.push({ price: v.price, mrp: v.mrp });
  });
  candidates.sort((a, b) => a.price - b.price);

  let price = candidates[0]?.price || 0;
  let mrp = candidates[0]?.mrp || 0;
  const hasRange = new Set(candidates.map(c => c.price)).size > 1;

  const tiers = Array.isArray(p.priceTiers)
    ? p.priceTiers.filter(t => toNum(t.price) > 0)
    : [];

  if (price <= 0 && toNum(p.minOfferPrice) > 0) price = toNum(p.minOfferPrice);
  if (price <= 0 && toNum(p.minTierPrice) > 0) price = toNum(p.minTierPrice);

  const priceOnRequest = Boolean(p.priceOnRequest) || price <= 0;
  if (mrp <= price) mrp = 0;

  const media = Array.from(
    new Set([...(p.images || []), ...flat.map(v => v.image)].filter(Boolean)),
  );
  const cover = media.find(m => !isVideo(m)) || '';

  const stockTracked = Boolean(p.hasStockManagement) && flat.length > 0;
  const totalStock = stockTracked ? flat.reduce((s, v) => s + v.stock, 0) : null;

  return {
    id: String(p._id ?? p.id),
    name: p.name || 'Unnamed product',
    description: p.description || '',
    category: p.category?.name || '',
    unit: p.unit || '',
    productCode: p.productCode || '',
    price,
    mrp,
    hasRange,
    priceOnRequest,
    tiers,
    variants: flat,
    media: media.filter(m => !isVideo(m)),
    cover,
    totalStock,
    rating: toNum(p.averageRating),
    reviews: toNum(p.totalReviews),
  };
};

// Plain fetch on purpose: our own auth token must not go to the external server
const fetchProducts = async signal => {
  const res = await fetch(
    `${PRODUCTS_API_URL}/api/product/store/${encodeURIComponent(
      PRODUCTS_STORE_ID,
    )}/products`,
    { signal },
  );
  if (!res.ok) throw new Error('Failed to load products. Please try again.');
  const data = await res.json();
  const list = Array.isArray(data) ? data : data?.products || data?.data || [];
  return list.map(normalizeProduct);
};

const openWhatsApp = item => {
  const priceText = item.priceOnRequest
    ? 'Please share the price.'
    : `Price: ${item.hasRange ? 'from ' : ''}${formatINR(item.price)}.`;
  const message = `Hello! I am interested in *${item.name}*${
    item.productCode ? ` (${item.productCode})` : ''
  }. ${priceText} Please share more details.`;
  Linking.openURL(
    `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`,
  );
};

// ─── UI pieces ───
const ProductImage = ({ uri, name, style }) => {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  if (!uri || failed) {
    return (
      <View
        style={[
          style,
          styles.placeholder,
          { backgroundColor: theme.colors.surfaceVariant },
        ]}
      >
        <Text style={{ fontSize: 40, fontWeight: '900', opacity: 0.3 }}>
          {name?.charAt(0).toUpperCase() || 'P'}
        </Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={style}
      resizeMode="contain"
      onError={() => setFailed(true)}
    />
  );
};

const PriceBlock = ({ item, large }) => {
  const theme = useTheme();
  const discount =
    item.mrp > item.price
      ? Math.round(((item.mrp - item.price) / item.mrp) * 100)
      : 0;

  if (item.priceOnRequest) {
    return (
      <Text variant={large ? 'titleLarge' : 'titleSmall'} style={{ fontWeight: '700' }}>
        Price on request
      </Text>
    );
  }
  return (
    <View style={styles.priceRow}>
      {item.hasRange && (
        <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
          FROM
        </Text>
      )}
      <Text
        variant={large ? 'headlineMedium' : 'titleLarge'}
        style={{ color: theme.colors.primary, fontWeight: '800' }}
      >
        {formatINR(item.price)}
      </Text>
      {item.mrp > 0 && (
        <Text
          variant="bodySmall"
          style={{
            color: theme.colors.onSurfaceVariant,
            textDecorationLine: 'line-through',
          }}
        >
          {formatINR(item.mrp)}
        </Text>
      )}
      {discount > 0 && (
        <Text variant="labelSmall" style={{ color: '#059669', fontWeight: '700' }}>
          {discount}% OFF
        </Text>
      )}
    </View>
  );
};

const StockBadge = ({ stock }) => {
  if (stock === null) return null;
  const out = stock <= 0;
  return (
    <Text
      variant="labelSmall"
      style={{ color: out ? '#DC2626' : '#059669', fontWeight: '700' }}
    >
      ● {out ? 'Out of stock' : 'In stock'}
    </Text>
  );
};

const Rating = ({ rating, reviews }) => {
  if (rating <= 0) return null;
  return (
    <View style={styles.inlineRow}>
      <MCIcon name="star" size={14} color="#FBBF24" />
      <Text variant="labelMedium" style={{ fontWeight: '600' }}>
        {rating.toFixed(1)}
      </Text>
      {reviews > 0 && <Text variant="labelSmall">({reviews})</Text>}
    </View>
  );
};

const ProductCard = ({ item, onOpen }) => {
  const theme = useTheme();
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={() => onOpen(item)}>
      <Surface style={[styles.card, { backgroundColor: theme.colors.surface }]} elevation={1}>
        <View>
          <ProductImage uri={item.cover} name={item.name} style={styles.cardImage} />
          {!!item.category && (
            <Chip compact style={styles.categoryChip} textStyle={{ fontSize: 10 }}>
              {item.category}
            </Chip>
          )}
          {item.tiers.length > 0 && (
            <Chip
              compact
              style={styles.bulkChip}
              textStyle={{ fontSize: 10, color: '#fff' }}
            >
              Bulk price
            </Chip>
          )}
        </View>

        <TourTarget hint="Read the product name and description." style={styles.cardBody}>
          <Text variant="titleMedium" numberOfLines={1} style={{ fontWeight: '700' }}>
            {item.name}
          </Text>
          {!!item.description && (
            <Text
              variant="bodySmall"
              numberOfLines={2}
              style={{ color: theme.colors.onSurfaceVariant, marginTop: 2 }}
            >
              {item.description}
            </Text>
          )}

          <View style={styles.metaRow}>
            <Rating rating={item.rating} reviews={item.reviews} />
            <StockBadge stock={item.totalStock} />
            {item.variants.length > 0 && (
              <Text variant="labelSmall">
                {item.variants.length} option{item.variants.length > 1 ? 's' : ''}
              </Text>
            )}
            {!!item.unit && <Text variant="labelSmall">{item.unit}</Text>}
          </View>

          <TourTarget hint="Review the price before opening purchase options." style={styles.cardFooter}>
            <View style={{ flex: 1 }}>
              <PriceBlock item={item} />
            </View>
            <Button
              mode="contained"
              compact
              icon="whatsapp"
              onPress={() => openWhatsApp(item)}
            >
              Buy Now
            </Button>
          </TourTarget>
        </TourTarget>
      </Surface>
    </TouchableOpacity>
  );
};

const ProductDetail = ({ item, onClose }) => {
  const theme = useTheme();
  const [index, setIndex] = useState(0);
  const media = item.media.length > 0 ? item.media : [''];

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View style={styles.detailTop}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <MCIcon name="close" size={24} color={theme.colors.onSurface} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
          <ProductImage uri={media[index]} name={item.name} style={styles.detailImage} />
          {media.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
              {media.map((m, i) => (
                <TouchableOpacity key={m + i} onPress={() => setIndex(i)}>
                  <Image
                    source={{ uri: m }}
                    style={[
                      styles.thumb,
                      { borderColor: i === index ? theme.colors.primary : 'transparent' },
                    ]}
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {!!item.category && (
            <Text variant="labelSmall" style={{ marginTop: 8, opacity: 0.6 }}>
              {item.category.toUpperCase()}
              {item.productCode ? `  •  ${item.productCode}` : ''}
            </Text>
          )}
          <Text variant="headlineSmall" style={{ fontWeight: '800', marginTop: 4 }}>
            {item.name}
          </Text>
          <View style={[styles.metaRow, { marginVertical: 8 }]}>
            <Rating rating={item.rating} reviews={item.reviews} />
            <StockBadge stock={item.totalStock} />
            {!!item.unit && <Text variant="labelMedium">Unit: {item.unit}</Text>}
          </View>

          <PriceBlock item={item} large />

          {!!item.description && (
            <Surface style={styles.section} elevation={0}>
              <Text variant="labelSmall" style={styles.sectionTitle}>DESCRIPTION</Text>
              <Text variant="bodyMedium">{item.description}</Text>
            </Surface>
          )}

          {item.variants.length > 0 && (
            <View style={{ marginTop: 16 }}>
              <Text variant="labelSmall" style={styles.sectionTitle}>AVAILABLE OPTIONS</Text>
              {item.variants.map(v => (
                <TourTarget hint="Choose a product variant."
                  key={v.key}
                  style={[styles.variantRow, { borderColor: theme.colors.outlineVariant }]}
                >
                  {!!v.image && !isVideo(v.image) && (
                    <Image source={{ uri: v.image }} style={styles.variantImg} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyMedium" style={{ fontWeight: '600' }}>
                      {v.label || 'Standard'}
                    </Text>
                    {item.totalStock !== null && (
                      <Text
                        variant="labelSmall"
                        style={{ color: v.stock > 0 ? '#059669' : '#DC2626' }}
                      >
                        {v.stock > 0 ? `${v.stock} in stock` : 'Out of stock'}
                      </Text>
                    )}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    {v.price > 0 ? (
                      <>
                        <Text style={{ color: theme.colors.primary, fontWeight: '800' }}>
                          {formatINR(v.price)}
                        </Text>
                        {v.mrp > v.price && (
                          <Text
                            variant="labelSmall"
                            style={{ textDecorationLine: 'line-through', opacity: 0.6 }}
                          >
                            {formatINR(v.mrp)}
                          </Text>
                        )}
                      </>
                    ) : (
                      <Text variant="labelMedium">On request</Text>
                    )}
                  </View>
                </TourTarget>
              ))}
            </View>
          )}

          {item.tiers.length > 0 && (
            <TourTarget hint="Check the prices for larger quantities." style={{ marginTop: 16 }}>
              <Text variant="labelSmall" style={styles.sectionTitle}>BULK PRICING</Text>
              {item.tiers.map((t, i) => (
                <View
                  key={i}
                  style={[styles.variantRow, { borderColor: theme.colors.outlineVariant }]}
                >
                  <Text style={{ flex: 1 }}>
                    {t.maxQty ? `${t.minQty} – ${t.maxQty}` : `${t.minQty}+`}
                  </Text>
                  <Text style={{ fontWeight: '800' }}>{formatINR(t.price)} / unit</Text>
                </View>
              ))}
            </TourTarget>
          )}
        </ScrollView>

        <View style={{ padding: 16 }}>
          <Button
            mode="contained"
            icon="whatsapp"
            contentStyle={{ paddingVertical: 6 }}
            onPress={() => openWhatsApp(item)}
          >
            {item.priceOnRequest ? 'Ask for price on WhatsApp' : 'Buy Now on WhatsApp'}
          </Button>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

// ─── Screen ───
const OurProduct = () => {
  const theme = useTheme();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async (signal, isRefresh = false) => {
    try {
      isRefresh ? setRefreshing(true) : setLoading(true);
      setError(null);
      setProducts(await fetchProducts(signal));
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err?.message || 'Failed to load products. Please try again.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Navbar title="Our Products" />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text variant="titleMedium" style={{ fontWeight: '700' }}>
            Could not load products
          </Text>
          <Text style={{ marginVertical: 8, textAlign: 'center' }}>{error}</Text>
          <Button mode="contained" onPress={() => load(undefined)}>
            Try again
          </Button>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={item => item.id}
          renderItem={({ item }) => <ProductCard item={item} onOpen={setSelected} />}
          contentContainerStyle={{ padding: 16, gap: 14 }}
          refreshing={refreshing}
          onRefresh={() => load(undefined, true)}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', marginTop: 60, opacity: 0.6 }}>
              No products available right now.
            </Text>
          }
        />
      )}

      {selected && <ProductDetail item={selected} onClose={() => setSelected(null)} />}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 16, overflow: 'hidden' },
  cardImage: { width: '100%', height: 190 },
  categoryChip: { position: 'absolute', top: 10, left: 10 },
  bulkChip: { position: 'absolute', top: 10, right: 10, backgroundColor: '#7C3AED' },
  cardBody: { padding: 14, gap: 4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 6 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 6 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  detailTop: { alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 4 },
  closeBtn: { padding: 6 },
  detailImage: { width: '100%', height: 280 },
  thumb: { width: 56, height: 56, borderRadius: 8, marginRight: 8, borderWidth: 2 },
  section: { marginTop: 16, padding: 12, borderRadius: 12 },
  sectionTitle: { opacity: 0.6, marginBottom: 6, letterSpacing: 1 },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  variantImg: { width: 36, height: 36, borderRadius: 6 },
});

export default OurProduct;