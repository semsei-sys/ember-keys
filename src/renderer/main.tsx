import { createRoot } from 'react-dom/client'
import { App } from './App'
import { connect, files, newerVersion, watch, windowTheme } from './native'
import { createStore } from './store'
import { applyTheme, readTheme } from './theme'
import { createUpdater } from './update'
import './theme.css'

windowTheme(applyTheme(readTheme(localStorage.getItem('theme'))))

const store = createStore({ connect, files })
watch(() => { if (store.getState().status === 'disconnected') store.reconnect() }, store.disconnected)
store.reconnect()
const updater = createUpdater({ check: newerVersion, idle: store.idle })
updater.look(true)
createRoot(document.getElementById('root')!).render(<App store={store} updater={updater} />)
