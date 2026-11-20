import React from 'react';
import { View, StyleSheet, Platform, TouchableOpacity, Image } from 'react-native';
import { Text, Appbar, IconButton, Avatar, useTheme } from 'react-native-paper';
import PropTypes from 'prop-types';
import { useNavigation } from '@react-navigation/native';

const AppHeader = ({
  title,
  tagline,
  logoUrl,
  logoSource,
  avatarUri,
  onBellPress,
  onSettingsPress,
  showAvatar = true,
  showBell = true,
  showSettings = true,
  overlay = false,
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
        overlay ? styles.overlay : { backgroundColor: theme.colors.surface },
        style,
      ]}
    >
      <View style={styles.header}>
        {/* Left: settings */}
        <View style={styles.side}>
          {customLeftContent
            ? customLeftContent
            : showSettings && (
                <IconButton
                  size={26}
                  icon="cog-outline"
                  iconColor={contentColor}
                  style={styles.headerIcon}
                  onPress={onSettingsPress}
                />
              )}
        </View>

        {/* Center: logo + name */}
        <View style={styles.center}>
          {logoSource ? (
            <Image source={logoSource} style={{ width: 34, height: 34, borderRadius: 8 }} resizeMode="contain" />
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

        {/* Right: profile */}
        <View style={[styles.side, { alignItems: 'flex-end' }]}>
          {customRightContent
            ? customRightContent
            : showAvatar && (
                <TouchableOpacity activeOpacity={0.8} onPress={goProfile}>
                  {profileUri ? (
                    <Avatar.Image
                      size={36}
                      source={{ uri: profileUri }}
                      style={[styles.profileImage, { borderColor: contentColor }]}
                    />
                  ) : (
                    <Avatar.Icon
                      size={36}
                      icon="account"
                      style={[styles.profileImage, { borderColor: contentColor }]}
                    />
                  )}
                </TouchableOpacity>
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
  onBellPress: PropTypes.func,
  onSettingsPress: PropTypes.func,
  showAvatar: PropTypes.bool,
  showBell: PropTypes.bool,
  showSettings: PropTypes.bool,
  customLeftContent: PropTypes.node,
  customRightContent: PropTypes.node,
  style: PropTypes.oneOfType([PropTypes.object, PropTypes.array]),
};

const styles = StyleSheet.create({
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
    width: 52,
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoImage: {
    backgroundColor: 'transparent',
  },
  profileImage: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
  },
  headerTitle: {
    fontWeight: '800',
    letterSpacing: 0.15,
  },
  headerIcon: {
    margin: 0,
  },
});

export default AppHeader;
