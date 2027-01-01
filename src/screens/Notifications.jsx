import React, {memo, useCallback, useState} from 'react';
import {FlatList, Pressable, StyleSheet, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ActivityIndicator, Button, Icon, IconButton, Text, useTheme} from 'react-native-paper';
import {useFocusEffect} from '@react-navigation/native';
import CustomAlert from '../components/CustomAlert';
import Navbar from '../components/Navbar';
import {useInbox} from '../context/InboxContext';

const keyOf = item => item.id;
const timestamp = new Intl.DateTimeFormat('en-IN', {
  day:'numeric', month:'short', hour:'numeric', minute:'2-digit',
});

const NotificationCard = memo(function NotificationCard({item, markRead, confirm}) {
  const {colors} = useTheme();
  const [expanded, setExpanded] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{expanded}}
      accessibilityLabel={[item.read ? 'Read' : 'Unread', item.title, item.body].filter(Boolean).join(', ')}
      onPress={() => {
        if (!item.read) markRead(item.id);
        setExpanded(open => !open);
      }}
      style={({pressed}) => [s.card, {backgroundColor:colors.surface,
        borderColor:colors.outlineVariant, opacity:pressed ? 0.8 : 1}]}>
      <View style={[s.icon,{backgroundColor:item.read ? colors.surfaceVariant : colors.primaryContainer}]}>
        <Icon source={item.read ? 'bell-check-outline' : 'bell-outline'} size={20}
          color={item.read ? colors.onSurfaceVariant : colors.onPrimaryContainer} />
      </View>
      <View style={s.content}>
        <Text variant="titleSmall" numberOfLines={expanded ? undefined : 2}
          style={{fontWeight:item.read ? '500' : '700'}}>{item.title || 'Amdaani'}</Text>
        {!!item.body && <Text variant="bodyMedium" numberOfLines={expanded ? undefined : 3}
          style={{color:colors.onSurfaceVariant}}>{item.body}</Text>}
        <Text variant="bodySmall" style={{color:colors.onSurfaceVariant}}>{timestamp.format(item.time)}</Text>
      </View>
      <View style={{alignItems:'center'}}>
        {!item.read && <View style={[s.dot,{backgroundColor:colors.primary}]} />}
        <IconButton icon="trash-can-outline" size={18} style={{margin:0}}
          accessibilityLabel="Delete notification" onPress={event => {
            event.stopPropagation();
            confirm({id:item.id});
          }} />
      </View>
    </Pressable>
  );
});

export default function Notifications() {
  const {colors} = useTheme();
  const {rows, unread, loading, error, markRead, remove, refresh} = useInbox();
  const [target, confirm] = useState(null);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  const render = useCallback(({item}) => <NotificationCard item={item} markRead={markRead} confirm={confirm} />, [markRead]);
  return (
    <SafeAreaView style={[s.page,{backgroundColor:colors.background}]}>
      <Navbar title="Notifications" rightComponent={rows.length > 0 ?
        <IconButton icon="delete-sweep-outline" accessibilityLabel="Delete all notifications"
          onPress={() => confirm({})} /> : null} />
      {target && <CustomAlert visible type="warning" onDismiss={() => confirm(null)}
        title={target.id ? 'Delete notification?' : 'Delete all notifications?'}
        message="This action cannot be undone."
        actions={[
          {label:'Cancel',mode:'outlined',color:colors.primary,onPress:() => confirm(null)},
          {label:'Delete',mode:'contained',color:colors.error,onPress:() => {
            remove(target.id);
            confirm(null);
          }},
        ]} />}
      {error && <Button textColor={colors.error} onPress={refresh}>Couldn’t sync notifications. Retry</Button>}
      {rows.length > 0 && <View style={s.toolbar}>
        <Text variant="labelLarge" style={{color:colors.onSurfaceVariant}}>
          {unread ? unread + ' unread' : 'All caught up'}
        </Text>
        {unread > 0 && <Button compact icon="check-all" onPress={() => markRead()}>Mark all as read</Button>}
      </View>}
      <FlatList data={rows} renderItem={render} keyExtractor={keyOf}
        initialNumToRender={7} maxToRenderPerBatch={6} windowSize={7}
        contentContainerStyle={s.list} showsVerticalScrollIndicator={false}
        ListEmptyComponent={<View style={s.empty}>
          {loading ? <ActivityIndicator /> : <>
            <View style={[s.hero,{backgroundColor:colors.primaryContainer}]}>
              <Icon source="bell-outline" size={34} color={colors.onPrimaryContainer} />
            </View>
            <Text variant="titleMedium" style={s.heading}>No notifications yet</Text>
            <Text variant="bodyMedium" style={[s.note,{color:colors.onSurfaceVariant}]}>
              New alerts will appear here.
            </Text>
          </>}
        </View>} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page:{flex:1},
  toolbar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:18,minHeight:48},
  list:{flexGrow:1,paddingHorizontal:14,paddingBottom:24},
  card:{flexDirection:'row',gap:12,padding:14,borderWidth:1,borderRadius:16,marginBottom:10},
  icon:{width:36,height:36,borderRadius:12,alignItems:'center',justifyContent:'center'},
  content:{flex:1,gap:5},
  dot:{height:8,width:8,borderRadius:4,marginTop:6},
  empty:{flex:1,alignItems:'center',justifyContent:'center',paddingBottom:64},
  hero:{width:74,height:74,borderRadius:37,alignItems:'center',justifyContent:'center',marginBottom:16},
  heading:{fontWeight:'700'},
  note:{textAlign:'center',marginTop:5},
});
