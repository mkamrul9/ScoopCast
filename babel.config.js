module.exports = function (api) {
  api.cache(true);
  return {
    // zustand's web build uses import.meta, which a classic script can't parse.
    presets: [['babel-preset-expo', { unstable_transformImportMeta: true }]],
  };
};
