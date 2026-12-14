import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { i18n } from './i18n'
import { router } from './router'
import { boot } from './app/boot'

const app = createApp(App)
app.use(createPinia())
app.use(i18n)

// Stores are ready (pinia installed); load the device before the first route resolves.
void boot(router).finally(() => {
  app.use(router)
  app.mount('#app')
})
