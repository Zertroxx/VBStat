import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Każda zmiana w src/ odświeża całą stronę. Domyślna podmiana kodu w działającej
// karcie zostawia stary mecz w pamięci, a nowy kod zapisuje go w złym formacie
// (np. po zmianie brancha). Dotyczy tylko `npm run dev`.
const reloadWholePage = {
  name: 'vbstat-reload-whole-page',
  apply: 'serve',
  handleHotUpdate({ file, server }) {
    if (/\/src\/.*\.tsx?$/.test(file)) {
      server.ws.send({ type: 'full-reload' })
      return []
    }
  },
}

// Ta sama wersja trafia do pliku obok strony, żeby otwarta karta mogła
// sprawdzić, czy opublikowano nowszą (src/app/useNewVersion.ts).
const versionFile = (version) => ({
  name: 'vbstat-version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
  },
})

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  // Wersja to czas budowania. W `npm run dev` i w testach nie ma numeru.
  const version = command === 'build' ? new Date().toISOString() : 'dev'
  return {
    define: { __APP_VERSION__: JSON.stringify(version) },
    devtools: {
      // Remove this `apply` property to enable devtools for build as well
      apply: 'serve',
    },
    // Dwie strony: aplikacja i podgląd dla oglądających (/ogladaj).
    build: { rolldownOptions: { input: ['index.html', 'ogladaj.html'] } },
    plugins: [react(), reloadWholePage, versionFile(version)],
  }
})
