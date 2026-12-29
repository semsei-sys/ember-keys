import { createRoot } from 'react-dom/client'
import { App } from './App'
import { connect, files, watch } from './native'
import { createStore } from './store'
import './theme.css'

const store = createStore({ connect, files })
watch(() => { if (store.getState().status === 'disconnected') store.reconnect() }, store.disconnected)
store.reconnect()
createRoot(document.getElementById('root')!).render(<App store={store} />)
