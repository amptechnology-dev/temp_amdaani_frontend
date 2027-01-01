module.exports = {
  presets: ['module:@react-native/babel-preset'],
  overrides: [{
        test: /[\\/]src[\\/]|[\\/]App\.jsx$/,
        exclude: /[\\/]node_modules[\\/]/,
        env: {production: {plugins: ['./scripts/release-logging.cjs']}},
  }],
  plugins: ['react-native-paper/babel','react-native-worklets/plugin'],
};
