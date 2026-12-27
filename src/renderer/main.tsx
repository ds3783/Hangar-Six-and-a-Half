import { createRoot } from 'react-dom/client'
import { Root } from './Root'
import './tokens.css'
import './styles.css'

createRoot(document.getElementById('root') as HTMLElement).render(<Root />)
