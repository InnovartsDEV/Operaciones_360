import {
  combinePresetAndAppleSplashScreens,
  defineConfig,
  minimal2023Preset,
} from '@vite-pwa/assets-generator/config'

export default defineConfig({
  headLinkOptions: {
    preset: '2023',
  },
  preset: combinePresetAndAppleSplashScreens(minimal2023Preset, {
    padding: 0.4,
    resizeOptions: { background: '#fafafa', fit: 'contain' },
    linkMediaOptions: {
      log: true,
      addMediaScreen: true,
      basePath: '/',
      xhtml: false,
    },
    png: {
      compressionLevel: 9,
      quality: 60,
    },
  }),
  images: ['public/Logo-bioger.webp'],
})
