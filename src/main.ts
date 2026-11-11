import './styles.css'
import { mountIntro } from './features/intro/screen'

const cleanup = mountIntro(document.querySelector<HTMLElement>('#app')!)
if(import.meta.hot)import.meta.hot.dispose(cleanup)
