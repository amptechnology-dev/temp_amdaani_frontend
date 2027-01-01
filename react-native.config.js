module.exports = {
  dependencies: {
    'react-native-nitro-sound': {
      platforms: {
        android: {
          packageImportPath: 'import com.margelo.nitro.sound.*;',
          packageInstance: 'new com.margelo.nitro.sound.SoundPackage()',
        },
      },
    },
  },
  assets: ['./assets/fonts'],
};
