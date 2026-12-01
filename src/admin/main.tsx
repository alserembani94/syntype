import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/admin.css'
import { Toaster } from '@/components/composites/toast'
import { startTheme } from '@/themes'
import { Admin } from './Admin'

startTheme()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Toaster>
      <Admin />
    </Toaster>
  </StrictMode>,
)
