// Puts the installer and latest.json, which the update button reads, into dist/.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const { version, productName } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
const built = `src-tauri/target/release/bundle/nsis/${productName}_${version}_x64-setup.exe`
const name = `Ember-Keys-${version}-setup.exe`
mkdirSync('dist', { recursive: true })
copyFileSync(built, `dist/${name}`)
writeFileSync('dist/latest.json', JSON.stringify({
  version, pub_date: new Date().toISOString(),
  platforms: { 'windows-x86_64': { signature: readFileSync(`${built}.sig`, 'utf8'), url: `https://github.com/semsei-sys/ember-keys/releases/download/v${version}/${name}` } },
}, null, 2))
console.log(`dist/${name} and dist/latest.json`)
