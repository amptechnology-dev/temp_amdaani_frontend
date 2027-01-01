import { TourTarget } from './TourTarget';
import {useInbox} from '../context/InboxContext';
import React from 'react';
import { View, StyleSheet, Platform, TouchableOpacity, Image } from 'react-native';
import { Text, Appbar, IconButton, Avatar, useTheme } from 'react-native-paper';
import PropTypes from 'prop-types';
import { useNavigation } from '@react-navigation/native';

export const APP_HEADER_HEIGHT = 52;

function NotificationBell({color}) {
  const navigation = useNavigation();
  const {unread} = useInbox();
  return (
    <View style={styles.bell}>
      <IconButton icon="bell-outline" size={22} iconColor={color}
        accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        style={styles.headerIcon} onPress={() => navigation.navigate('Notifications')} />
      {unread > 0 && <View pointerEvents="none" style={styles.dot} />}
    </View>
  );
}

const AppHeader = ({
  title,
  tagline,
  logoUrl,
  logoSource,
  avatarUri,
  onSettingsPress,
  showAvatar = true,
  showSettings = true,
  overlay = false,
  showBell = overlay || showSettings,
  showAvataronRight = false,
  customLeftContent,
  customRightContent,
  style,
  statusBarHeight,
}) => {
  const navigation = useNavigation();
  const theme = useTheme();
  const contentColor = overlay ? '#fff' : theme.colors.primary;
  const profileUri = logoUrl || avatarUri;

  const goProfile = () => navigation.navigate('Profile');

  return (
    <Appbar.Header
      statusBarHeight={statusBarHeight}
      style={[
        styles.bar,
        overlay ? styles.overlay : { backgroundColor: theme.colors.surface },
        style,
      ]}
    >
      <View style={styles.header}>
        {/* Left: profile */}
        <View style={[styles.side, showBell && showSettings && styles.wideSide]}>
          {customLeftContent
            ? customLeftContent
            : showAvatar && (
                <TourTarget as={TouchableOpacity} hint="Open your profile to review business details." hitSlop={8} accessibilityLabel="Profile" activeOpacity={0.8} onPress={goProfile}>
                  {profileUri ? (
                    <Avatar.Image
                      size={30}
                      source={{ uri: profileUri }}
                      style={[styles.profileImage, { borderColor: contentColor }]}
                    />
                  ) : (
                    <Avatar.Icon
                      size={30}
                      icon="account"
                      style={[styles.profileImage, { borderColor: contentColor }]}
                    />
                  )}
                </TourTarget>
              )}
        </View>

        {/* Center: logo + name */}
        <View style={styles.center}>
          {logoSource ? (
            <Image source={logoSource} style={{ width: 28, height: 28, borderRadius: 8 }} resizeMode="contain" />
          ) : logoUrl ? (
            <Avatar.Image
              size={30}
              source={{ uri: logoUrl }}
              style={styles.logoImage}
            />
          ) : null}
          <Text
            variant="titleLarge"
            numberOfLines={1}
            style={[styles.headerTitle, { color: contentColor }]}
          >
            {title}
          </Text>
        </View>

        {/* Right: settings */}
        <View style={[styles.side, showBell && showSettings && styles.wideSide, styles.actions]}>
          {showBell && <NotificationBell color={contentColor} />}
          {customRightContent
            ? customRightContent
            : showSettings && (
                <IconButton
                  size={22}
                  icon="cog-outline"
                  accessibilityLabel="Settings"
                  iconColor={contentColor}
                  style={styles.headerIcon}
                  onPress={onSettingsPress || (() => navigation.navigate('Settings'))}
                />
              )}
        </View>
      </View>
    </Appbar.Header>
  );
};

AppHeader.propTypes = {
  logoSource: PropTypes.oneOfType([PropTypes.number, PropTypes.object, PropTypes.array]),
  title: PropTypes.string,
  logoUrl: PropTypes.string,
  onSettingsPress: PropTypes.func,
  showAvatar: PropTypes.bool,
  showBell: PropTypes.bool,
  showSettings: PropTypes.bool,
  customLeftContent: PropTypes.node,
  customRightContent: PropTypes.node,
  style: PropTypes.oneOfType([PropTypes.object, PropTypes.array]),
};

const styles = StyleSheet.create({
  bar: { height: APP_HEADER_HEIGHT },
  overlay: {
    backgroundColor: 'transparent',
    elevation: 0,
    shadowOpacity: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 8,
  },
  side: {
    width: 44,
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  logoImage: {
    backgroundColor: 'transparent',
  },
  profileImage: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
  },
  headerTitle: {
    fontSize: 18,
    lineHeight: 24,
    flexShrink: 1,
    fontWeight: '800',
    letterSpacing: 0.15,
  },
  headerIcon: {
    margin: 0,
  },
  wideSide: {width: 86, alignItems: 'flex-start'},
  actions: {flexDirection:'row', alignItems:'center', justifyContent:'flex-end'},
  bell: {position:'relative'},
  dot: {position:'absolute', top:7, right:8, width:10, height:10,
    borderRadius:5, backgroundColor:'#FF495F', borderWidth:1.5, borderColor:'#fff'},
});

export default AppHeader;
