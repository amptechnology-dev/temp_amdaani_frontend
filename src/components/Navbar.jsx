import { useNavigation } from '@react-navigation/native';
import { BlurView } from '@react-native-community/blur';
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { IconButton, Text, useTheme } from 'react-native-paper';

const Navbar = ({
  title,
  containerStyle,
  showBackButton = true,
  rightComponent,
  onBackPress,
  help, // can be boolean or object/string like { tag: 'Home' } or 'Home'
}) => {
  const navigation = useNavigation();
  const theme = useTheme();

  const handleBack = () => {
    if (onBackPress) {
      onBackPress();
      return;
    }

    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs' }],
      });
    }
  };

  const handleHelpPress = () => {
    // If help is string or object, pass it as param
    if (typeof help === 'string') {
      navigation.navigate('TagTutorial', { from: help });
    } else if (typeof help === 'object' && help.tag) {
      navigation.navigate('TagTutorial', { from: help.tag });
    } else {
      navigation.navigate('TagTutorial');
    }
  };

  const isDark = theme.dark;
  const tint = isDark ? 'rgba(28,28,32,0.35)' : 'rgba(255,255,255,0.40)';
  const chip = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.55)';
  const borderColor = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.70)';

  return (
    <View style={[styles.shadow, containerStyle]}>
      <View style={[styles.glass, { borderColor }]}>
        <BlurView
          style={StyleSheet.absoluteFill}
          blurType={isDark ? 'dark' : 'light'}
          blurAmount={20}
          overlayColor="transparent"
          reducedTransparencyFallbackColor={isDark ? '#1c1c20' : '#ffffff'}
        />
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: tint }]}
        />

        <View style={styles.row}>
          {showBackButton && (
            <IconButton
              icon="arrow-left"
              size={20}
              onPress={handleBack}
              containerColor={chip}
              iconColor={theme.colors.onSurface}
              style={styles.backButton}
            />
          )}

          <Text
            numberOfLines={1}
            style={[styles.title, { color: theme.colors.onSurface }]}
          >
            {title}
          </Text>

          <View style={styles.rightContainer}>
            {rightComponent}
            {help && (
              <IconButton
                icon="help-circle-outline"
                size={20}
                onPress={handleHelpPress}
                containerColor={chip}
                iconColor={theme.colors.onSurface}
                style={styles.helpButton}
              />
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  shadow: {
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 6,
    borderRadius: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
  },
  glass: {
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 8,
  },
  backButton: {
    margin: 0,
    marginRight: 8,
  },
  helpButton: {
    margin: 0,
    marginLeft: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    flex: 1,
    letterSpacing: 0.2,
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});

export default Navbar;
