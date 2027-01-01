import {useAuth} from '../../context/AuthContext';
import {catalogueKey} from '../../utils/itemCatalogue';
import { VoiceSearchbar } from '../VoiceSearch';
// components/BottomSheet/CategorySelectorBottomSheet.jsx
import React, {
  useMemo,
  useState,
  useCallback,
  useEffect,
  useImperativeHandle,
} from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
} from 'react-native';
import {
  List,
  Divider,
  Icon,
  Text,
  useTheme,
  IconButton,
  Button,
} from 'react-native-paper';
import BaseBottomSheet from './BaseBottomSheet';
import api from '../../utils/api';
import { useFocusEffect } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import CustomAlert from '../CustomAlert';
import { useItemPages } from '../../hooks/useItemPages';

const toCountItem = item => ({ id: item._id, category: item.category });

const CategorySelectorBottomSheet = React.forwardRef(
  (
    {
      onCategorySelect,
      onAddNewCategory,
      selectedCategory = null,
      showSearch = true,
      placeholder = 'Search categories...',
      title = 'Select Category',
      refreshKey = null,
      ...props
    },
    ref,
  ) => {
    const theme = useTheme();
    const [searchQuery, setSearchQuery] = useState('');
    const {authState} = useAuth();
    const { fetchItems } = useItemPages(toCountItem, true, catalogueKey(authState?.user));
    const [itemCounts, setItemCounts] = useState(null);

    useEffect(() => {
      let active = true;
      (async () => {
        const all = await fetchItems();
        if (!active || !all) return;
        console.log('count items:', all.length, all[0]);
        const counts = {};
        all.forEach(({ category }) => {
          const id = category?._id || category;
          if (id) counts[id] = (counts[id] || 0) + 1;
        });
        setItemCounts(counts);
      })();
      return () => {
        active = false;
      };
    }, [fetchItems, refreshKey]);
    const [isAddingNew, setIsAddingNew] = useState(false);
    const [isUpdating, setIsUpdating] = useState(false);

    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(false);
    const [alertVisible, setAlertVisible] = useState(false);
    const [selectedCategoryToDelete, setSelectedCategoryToDelete] =
      useState(null);

    useEffect(() => {
      fetchCategories();
    }, [refreshKey]);

    const fetchCategories = async () => {
      // console.log('Fetching categories...');
      try {
        setLoading(true);
        const res = await api.get('/category');
        // console.log('Categories fetched:', res);
        if (res.success) {
          setCategories(res.data);
        }
      } catch (error) {
        console.error('Error fetching categories:', error);
      } finally {
        setLoading(false);
      }
    };

    // Filter categories based on search
    const filteredCategories = useMemo(() => {
      let filtered = categories;

      if (searchQuery) {
        filtered = filtered.filter(
          category =>
            category.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (category.description &&
              category.description
                .toLowerCase()
                .includes(searchQuery.toLowerCase())),
        );
      }

      return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    }, [categories, searchQuery]);

    const handleCategorySelect = useCallback(
      category => {
        if (selectedCategory && selectedCategory._id === category._id) {
          // Deselect if same category tapped again
          onCategorySelect(null);
        } else {
          onCategorySelect(category);
        }
        setSearchQuery('');
      },
      [onCategorySelect, selectedCategory],
    );

    const handleClose = useCallback(() => {
      setSearchQuery('');
      if (ref?.current) {
        ref.current.close();
      }
    }, [ref]);

    const handleAddNewCategory = useCallback(async () => {
      if (isAddingNew) return; // Prevent multiple calls

      setIsAddingNew(true);

      try {
        setSearchQuery('');
        await onAddNewCategory?.();
        fetchCategories();
      } catch (error) {
        console.error('Error in handleAddNewCategory:', error);
      } finally {
        setTimeout(() => setIsAddingNew(false), 500);
      }
    }, [onAddNewCategory, isAddingNew]);

    const handleUpdateCategory = useCallback(
      async category => {
        if (isUpdating) return;
        setIsUpdating(true);
        try {
          setSearchQuery('');
          await onAddNewCategory?.(category);
          fetchCategories();
        } catch (error) {
          console.error('Error in handleUpdateCategory:', error);
        } finally {
          setTimeout(() => setIsUpdating(false), 500);
        }
      },
      [onAddNewCategory, isUpdating],
    );

    // Handle Delete
    // const handleDelete = useCallback(category => {
    //   Alert.alert(
    //     'Confirm Delete',
    //     `Are you sure you want to delete category "${category.name}"?`,
    //     [
    //       {
    //         text: 'Cancel',
    //         style: 'cancel',
    //       },
    //       {
    //         text: 'Delete',
    //         style: 'destructive',
    //         onPress: async () => {
    //           try {
    //             setLoading(true);
    //             res = await api.delete(`/category/id/${category._id}`);
    //             if (res.success) {
    //               Toast.show({
    //                 type: 'success',
    //                 text1: 'Success',
    //                 text2: 'Category deleted successfully!',
    //               });
    //               fetchCategories();
    //             } else {
    //               Toast.show({
    //                 type: 'error',
    //                 text1: 'Failed',
    //                 text2: res.message || 'Failed to delete category.',
    //               });
    //             }
    //           } catch (error) {
    //             console.error('Error deleting category:', error);
    //           } finally {
    //             setLoading(false);
    //           }
    //         },
    //       },
    //     ],
    //     { cancelable: true },
    //   );
    // }, []);
    const handleDelete = useCallback(category => {
      setSelectedCategoryToDelete(category);
      setAlertVisible(true);
    }, []);

    const confirmDelete = async () => {
      if (!selectedCategoryToDelete) return;
      try {
        setLoading(true);
        const res = await api.delete(
          `/category/id/${selectedCategoryToDelete._id}`,
        );
        if (res.success) {
          Toast.show({
            type: 'success',
            text1: 'Success',
            text2: 'Category deleted successfully!',
          });
          fetchCategories();
        } else {
          Toast.show({
            type: 'error',
            text1: 'Failed',
            text2: res.message || 'Failed to delete category.',
          });
        }
      } catch (error) {
        console.error('Error deleting category:', error);
      } finally {
        setLoading(false);
        setAlertVisible(false);
        setSelectedCategoryToDelete(null);
      }
    };

    const isSelected = useCallback(
      category => {
        if (!selectedCategory) return false;
        return selectedCategory._id == category._id;
      },
      [selectedCategory],
    );

    const renderCategoryItem = useCallback(
      ({ item }) => {
        const selected = isSelected(item);
        return (
          <TouchableOpacity
  activeOpacity={0.8}
  onPress={() => handleCategorySelect(item)}
  accessibilityRole="button"
  accessibilityState={{ selected }}
  style={[styles.categoryItem, selected && styles.categoryItemSelected]}
>
  <View style={styles.categoryIcon}>
    <Icon source={selected ? 'check-bold' : 'shape'} size={32} color="#2563EB" />
  </View>
  <View style={{ flex: 1, marginLeft: 12 }}>
    <Text numberOfLines={1} style={styles.categoryName}>
      {item.name}
    </Text>
    <Text style={{ fontSize: 12, color: '#64748B' }}>
      {!itemCounts
        ? '…'
        : `${itemCounts[item._id] || 0} ${itemCounts[item._id] === 1 ? 'item' : 'items'}`}
    </Text>
  </View>
  <IconButton
    icon="square-edit-outline"
    size={17}
    iconColor="#475569"
    style={styles.actionButton}
    accessibilityLabel={`Edit ${item.name}`}
    onPress={() => handleUpdateCategory(item)}
  />
  <IconButton
    icon="trash-can-outline"
    size={17}
    iconColor="#F87171"
    style={styles.actionButton}
    accessibilityLabel={`Delete ${item.name}`}
    onPress={() => handleDelete(item)}
  />
  <Icon source="chevron-right" size={28} color="#93B4E8" />
</TouchableOpacity>
        );
      },
      [
        handleCategorySelect,
        isSelected,
        handleUpdateCategory,
        handleDelete,
        itemCounts,
      ],
    );

    const renderHeader = useMemo(
      () => (
        <View style={[styles.customHeader, { backgroundColor: '#F2F7FF' }]}>
          <View style={styles.titleHeader}>
            <Text style={[styles.title, { color: '#0F172A', textAlign: 'center', paddingLeft: 40 }]}>
              {title}
            </Text>
            <IconButton
              icon="close"
              size={24}
              iconColor="#0F172A"
              onPress={handleClose}
              style={styles.closeButton}
            />
          </View>

          <View style={styles.searchRow}>
            {showSearch && (
              <VoiceSearchbar
                placeholder={placeholder}
                onChangeText={setSearchQuery}
                value={searchQuery}
                style={styles.searchBar}
                inputStyle={styles.searchInput}
                iconColor={theme.colors.primary}
              />
            )}
            <Button
                  mode="contained"
    buttonColor="#2563EB"
    textColor="#FFFFFF"
    icon="plus"
              compact
              onPress={handleAddNewCategory}
              disabled={isAddingNew}
              loading={isAddingNew}
              style={styles.addButton}
              contentStyle={styles.addButtonContent}
              labelStyle={styles.addButtonLabel}
              accessibilityLabel="Add new category"
            >
              Add
            </Button>
          </View>
        </View>
      ),
      [
        showSearch,
        searchQuery,
        placeholder,
        theme,
        title,
        handleClose,
        handleAddNewCategory,
        isAddingNew,
      ],
    );

    const emptyComponent = useMemo(
      () => (
        <View style={styles.emptyContainer}>
          <Icon
            source="folder-search-outline"
            size={48}
            color={theme.colors.outline}
          />
          <Text style={[styles.emptyText, { color: theme.colors.outline }]}>
            No categories found
          </Text>
          <Text style={[styles.emptySubtext, { color: theme.colors.outline }]}>
            Try different search terms or add a new category
          </Text>
        </View>
      ),
      [theme],
    );

    return (
      <>
        <CustomAlert
          visible={alertVisible}
          onDismiss={() => {
            setAlertVisible(false);
            setSelectedCategoryToDelete(null);
          }}
          title="Confirm Delete"
          message={`Are you sure you want to delete "${selectedCategoryToDelete?.name}"?`}
          type="warning"
          actions={[
            {
              label: 'Cancel',
              mode: 'outlined',
              color: '#6b7280',
              onPress: () => {
                setAlertVisible(false);
                setSelectedCategoryToDelete(null);
              },
            },
            {
              label: 'Delete',
              mode: 'contained',
              color: '#ef4444',
              onPress: confirmDelete,
            },
          ]}
        />
        <BaseBottomSheet
          ref={ref}
          title={title}
          contentType="flatlist"
          enableContentPanningGesture
          data={filteredCategories}
          renderItem={renderCategoryItem}
          keyExtractor={item => item._id.toString()}
          headerComponent={renderHeader}
          backgroundStyle={{ backgroundColor: '#F2F7FF' }}
          handleIndicatorStyle={{ backgroundColor: '#93B4E8' }}
          initialSnapIndex={
            props.initialSnapIndex !== undefined ? props.initialSnapIndex : -1
          }
          {...props}
        >
          {loading && (
            <View style={{ padding: 20, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
          )}
          {!loading && filteredCategories.length === 0 && emptyComponent}
        </BaseBottomSheet>
      </>
    );
  },
);

const styles = StyleSheet.create({
  customHeader: {},
  titleHeader: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    paddingTop: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    flex: 1,
  },
  closeButton: {
    margin: 0,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  searchBar: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    elevation: 0,
    backgroundColor: '#FFFFFF',
    marginTop: 0,
    marginBottom: 0,
  },
  searchInput: { fontSize: 14, minHeight: 0, alignSelf: 'center' },
  addButton: { borderRadius: 12 },
  addButtonContent: { height: 44, paddingHorizontal: 6 },
  addButtonLabel: { fontSize: 14, fontWeight: '700' },
categoryItem: {
  flexDirection: 'row',
  alignItems: 'center',
  height: 72,
  marginHorizontal: 16,
  marginVertical: 8,
  paddingRight: 6,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: '#D6E4FB',
  backgroundColor: '#FFFFFF',
  elevation: 4,
  shadowColor: '#1E3A8A',
  shadowOpacity: 0.15,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 4 },
},
categoryItemSelected: { borderColor: '#2563EB', borderWidth: 2 },
categoryIcon: {
  width: 76,
  height: '100%',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#E8F1FF',
  borderTopLeftRadius: 13,
  borderBottomLeftRadius: 13,
},
categoryName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
actionButton: { margin: 0, width: 30, height: 30 },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '500',
    marginTop: 16,
    marginBottom: 4,
  },
  emptySubtext: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});

export default CategorySelectorBottomSheet;
